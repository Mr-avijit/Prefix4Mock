// backend/src/services/assessment-rate-limit.service.ts
import { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";
import { RejectionReasonCode } from "./entitlement.service";

export interface AssessmentFrequencyValidationResult {
  isAllowed: boolean;
  role: string;
  assessmentType: string;
  entitlementType: string;
  hourlyLimit: number | null;
  hourlyUsed: number;
  hourlyRemaining: number | null;
  dailyLimit: number | null;
  dailyUsed: number;
  dailyRemaining: number | null;
  weeklyLimit: number | null;
  weeklyUsed: number;
  weeklyRemaining: number | null;
  monthlyLimit: number | null;
  monthlyUsed: number;
  monthlyRemaining: number | null;
  retryAfter?: number; // seconds until a slot frees up
  rejectionReason?: RejectionReasonCode;
  error?: string;
}

export class AssessmentRateLimitService {
  /**
   * Validates and atomically records a new assessment session attempt start.
   * Runs inside an existing Prisma transaction to ensure strict consistency with session creation.
   */
  static async validateAndRecordAssessmentStart(
    tx: Prisma.TransactionClient,
    userId: string,
    rawRole: string,
    entitlementType: "trial" | "paid",
    sessionId: string,
    assessmentType: "mock" | "quiz",
    forcedNow?: Date
  ): Promise<AssessmentFrequencyValidationResult> {
    const role = (rawRole || "student").toLowerCase();
    const now = forcedNow || new Date();
    const idempotencyKey = `freq_limit:${sessionId}`;

    // 1. Check if event for this session was already recorded (idempotent resume / retry)
    const existingEvents = await tx.$queryRaw<Array<{ id: string; started_at: Date }>>`
      SELECT id, started_at
      FROM public.assessment_attempt_events
      WHERE session_id = ${sessionId}::uuid OR idempotency_key = ${idempotencyKey}
      LIMIT 1;
    `;

    if (existingEvents.length > 0) {
      logger.info(`[validateAndRecordAssessmentStart] Session ${sessionId} already recorded. Bypassing increment.`);
      return {
        isAllowed: true,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit: null,
        hourlyUsed: 0,
        hourlyRemaining: null,
        dailyLimit: null,
        dailyUsed: 0,
        dailyRemaining: null,
        weeklyLimit: null,
        weeklyUsed: 0,
        weeklyRemaining: null,
        monthlyLimit: null,
        monthlyUsed: 0,
        monthlyRemaining: null,
      };
    }

    // 2. Resolve Active Frequency Policy
    // Prefer policy with matching applies_to (trial/paid), fallback to 'all'
    const policies = await tx.$queryRaw<
      Array<{
        id: string;
        role: string;
        applies_to: string;
        is_enabled: boolean;
        max_attempts_per_hour: number | null;
        max_attempts_per_day: number | null;
        max_attempts_per_week: number | null;
        max_attempts_per_month: number | null;
        count_scope: string;
      }>
    >`
      SELECT id, role, applies_to, is_enabled,
             max_attempts_per_hour, max_attempts_per_day,
             max_attempts_per_week, max_attempts_per_month, count_scope
      FROM public.assessment_rate_limit_policies
      WHERE role = ${role}
        AND applies_to IN (${entitlementType}, 'all')
        AND is_enabled = true
      ORDER BY CASE WHEN applies_to = ${entitlementType} THEN 0 ELSE 1 END
      LIMIT 1;
    `;

    const activePolicy = policies[0] || null;

    // If no policy is enabled or configured, frequency enforcement is disabled
    if (!activePolicy || !activePolicy.is_enabled) {
      logger.info(`[validateAndRecordAssessmentStart] No enabled rate limit policy for ${role}/${entitlementType}.`);
      // Append attempt event for historical audit
      await tx.$executeRaw`
        INSERT INTO public.assessment_attempt_events (
          id, idempotency_key, user_id, role, session_id, assessment_type, entitlement_type, started_at, created_at
        )
        VALUES (
          gen_random_uuid(), ${idempotencyKey}, ${userId}::uuid, ${role}, ${sessionId}::uuid,
          ${assessmentType}, ${entitlementType}, ${now}, NOW()
        );
      `;

      return {
        isAllowed: true,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit: null,
        hourlyUsed: 0,
        hourlyRemaining: null,
        dailyLimit: null,
        dailyUsed: 0,
        dailyRemaining: null,
        weeklyLimit: null,
        weeklyUsed: 0,
        weeklyRemaining: null,
        monthlyLimit: null,
        monthlyUsed: 0,
        monthlyRemaining: null,
      };
    }

    // 3. Acquire Per-User & Role Row Lock to serialize concurrent requests
    await tx.$executeRaw`
      INSERT INTO public.assessment_rate_limit_locks (user_id, role, created_at, updated_at)
      VALUES (${userId}::uuid, ${role}, NOW(), NOW())
      ON CONFLICT (user_id, role) DO UPDATE SET updated_at = NOW();
    `;

    await tx.$queryRaw`
      SELECT user_id, role 
      FROM public.assessment_rate_limit_locks
      WHERE user_id = ${userId}::uuid AND role = ${role}
      FOR UPDATE;
    `;

    // 4. Calculate Rolling Time Windows
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const isSeparate = activePolicy.count_scope === "separate_by_type";

    // Query attempt events within the past 30 days
    const recentEvents = await tx.$queryRaw<
      Array<{
        id: string;
        started_at: Date;
        assessment_type: string;
      }>
    >`
      SELECT id, started_at, assessment_type
      FROM public.assessment_attempt_events
      WHERE user_id = ${userId}::uuid
        AND role = ${role}
        AND started_at >= ${oneMonthAgo}
      ORDER BY started_at ASC;
    `;

    // Filter by count_scope if configured
    const qualifyingEvents = isSeparate
      ? recentEvents.filter((e) => e.assessment_type === assessmentType)
      : recentEvents;

    const hourlyEvents = qualifyingEvents.filter((e) => new Date(e.started_at) >= oneHourAgo);
    const dailyEvents = qualifyingEvents.filter((e) => new Date(e.started_at) >= oneDayAgo);
    const weeklyEvents = qualifyingEvents.filter((e) => new Date(e.started_at) >= oneWeekAgo);
    const monthlyEvents = qualifyingEvents;

    const hourlyUsed = hourlyEvents.length;
    const dailyUsed = dailyEvents.length;
    const weeklyUsed = weeklyEvents.length;
    const monthlyUsed = monthlyEvents.length;

    const hourlyLimit = activePolicy.max_attempts_per_hour;
    const dailyLimit = activePolicy.max_attempts_per_day;
    const weeklyLimit = activePolicy.max_attempts_per_week;
    const monthlyLimit = activePolicy.max_attempts_per_month;

    // Check Limits
    // A. Hourly Limit
    if (hourlyLimit !== null && hourlyLimit > 0 && hourlyUsed >= hourlyLimit) {
      const oldestHourly = new Date(hourlyEvents[0].started_at).getTime();
      const retryAfter = Math.max(1, Math.ceil((oldestHourly + 60 * 60 * 1000 - now.getTime()) / 1000));
      return {
        isAllowed: false,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit,
        hourlyUsed,
        hourlyRemaining: 0,
        dailyLimit,
        dailyUsed,
        dailyRemaining: dailyLimit ? Math.max(0, dailyLimit - dailyUsed) : null,
        weeklyLimit,
        weeklyUsed,
        weeklyRemaining: weeklyLimit ? Math.max(0, weeklyLimit - weeklyUsed) : null,
        monthlyLimit,
        monthlyUsed,
        monthlyRemaining: monthlyLimit ? Math.max(0, monthlyLimit - monthlyUsed) : null,
        retryAfter,
        rejectionReason: "HOURLY_ATTEMPT_LIMIT_EXCEEDED",
        error: `Hourly assessment attempt limit of ${hourlyLimit} reached. Please try again in ${Math.ceil(retryAfter / 60)} minutes.`,
      };
    }

    // B. Daily Limit
    if (dailyLimit !== null && dailyLimit > 0 && dailyUsed >= dailyLimit) {
      const oldestDaily = new Date(dailyEvents[0].started_at).getTime();
      const retryAfter = Math.max(1, Math.ceil((oldestDaily + 24 * 60 * 60 * 1000 - now.getTime()) / 1000));
      return {
        isAllowed: false,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit,
        hourlyUsed,
        hourlyRemaining: hourlyLimit ? Math.max(0, hourlyLimit - hourlyUsed) : null,
        dailyLimit,
        dailyUsed,
        dailyRemaining: 0,
        weeklyLimit,
        weeklyUsed,
        weeklyRemaining: weeklyLimit ? Math.max(0, weeklyLimit - weeklyUsed) : null,
        monthlyLimit,
        monthlyUsed,
        monthlyRemaining: monthlyLimit ? Math.max(0, monthlyLimit - monthlyUsed) : null,
        retryAfter,
        rejectionReason: "DAILY_ATTEMPT_LIMIT_EXCEEDED",
        error: `Daily assessment attempt limit of ${dailyLimit} reached. Please try again tomorrow.`,
      };
    }

    // C. Weekly Limit
    if (weeklyLimit !== null && weeklyLimit > 0 && weeklyUsed >= weeklyLimit) {
      const oldestWeekly = new Date(weeklyEvents[0].started_at).getTime();
      const retryAfter = Math.max(1, Math.ceil((oldestWeekly + 7 * 24 * 60 * 60 * 1000 - now.getTime()) / 1000));
      return {
        isAllowed: false,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit,
        hourlyUsed,
        hourlyRemaining: hourlyLimit ? Math.max(0, hourlyLimit - hourlyUsed) : null,
        dailyLimit,
        dailyUsed,
        dailyRemaining: dailyLimit ? Math.max(0, dailyLimit - dailyUsed) : null,
        weeklyLimit,
        weeklyUsed,
        weeklyRemaining: 0,
        monthlyLimit,
        monthlyUsed,
        monthlyRemaining: monthlyLimit ? Math.max(0, monthlyLimit - monthlyUsed) : null,
        retryAfter,
        rejectionReason: "WEEKLY_ATTEMPT_LIMIT_EXCEEDED",
        error: `Weekly assessment attempt limit of ${weeklyLimit} reached.`,
      };
    }

    // D. Monthly Limit
    if (monthlyLimit !== null && monthlyLimit > 0 && monthlyUsed >= monthlyLimit) {
      const oldestMonthly = new Date(monthlyEvents[0].started_at).getTime();
      const retryAfter = Math.max(1, Math.ceil((oldestMonthly + 30 * 24 * 60 * 60 * 1000 - now.getTime()) / 1000));
      return {
        isAllowed: false,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit,
        hourlyUsed,
        hourlyRemaining: hourlyLimit ? Math.max(0, hourlyLimit - hourlyUsed) : null,
        dailyLimit,
        dailyUsed,
        dailyRemaining: dailyLimit ? Math.max(0, dailyLimit - dailyUsed) : null,
        weeklyLimit,
        weeklyUsed,
        weeklyRemaining: weeklyLimit ? Math.max(0, weeklyLimit - weeklyUsed) : null,
        monthlyLimit,
        monthlyUsed,
        monthlyRemaining: 0,
        retryAfter,
        rejectionReason: "MONTHLY_ATTEMPT_LIMIT_EXCEEDED",
        error: `Monthly assessment attempt limit of ${monthlyLimit} reached.`,
      };
    }

    // 5. All frequency limits satisfied: Insert attempt event
    await tx.$executeRaw`
      INSERT INTO public.assessment_attempt_events (
        id, idempotency_key, user_id, role, session_id, assessment_type, entitlement_type, started_at, created_at
      )
      VALUES (
        gen_random_uuid(), ${idempotencyKey}, ${userId}::uuid, ${role}, ${sessionId}::uuid,
        ${assessmentType}, ${entitlementType}, ${now}, NOW()
      );
    `;

    return {
      isAllowed: true,
      role,
      assessmentType,
      entitlementType,
      hourlyLimit,
      hourlyUsed: hourlyUsed + 1,
      hourlyRemaining: hourlyLimit !== null ? Math.max(0, hourlyLimit - (hourlyUsed + 1)) : null,
      dailyLimit,
      dailyUsed: dailyUsed + 1,
      dailyRemaining: dailyLimit !== null ? Math.max(0, dailyLimit - (dailyUsed + 1)) : null,
      weeklyLimit,
      weeklyUsed: weeklyUsed + 1,
      weeklyRemaining: weeklyLimit !== null ? Math.max(0, weeklyLimit - (weeklyUsed + 1)) : null,
      monthlyLimit,
      monthlyUsed: monthlyUsed + 1,
      monthlyRemaining: monthlyLimit !== null ? Math.max(0, monthlyLimit - (monthlyUsed + 1)) : null,
    };
  }

  /**
   * Helper to configure or update rate limit policies by an authorized admin.
   */
  static async updateRateLimitPolicy(
    adminUserId: string,
    role: "student" | "aspirant",
    appliesTo: "all" | "trial" | "paid",
    policyData: {
      is_enabled?: boolean;
      max_attempts_per_hour?: number | null;
      max_attempts_per_day?: number | null;
      max_attempts_per_week?: number | null;
      max_attempts_per_month?: number | null;
      count_scope?: "combined" | "separate_by_type";
    }
  ): Promise<any> {
    const prisma = getPrismaClient();

    // Verify admin
    const adminRecord = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM public.admin_profiles WHERE user_id = ${adminUserId}::uuid LIMIT 1;
    `;

    if (!adminRecord || adminRecord.length === 0) {
      throw new Error("Unauthorized: Only administrators can configure frequency limit policies.");
    }

    const isEnabled = policyData.is_enabled ?? false;
    const maxHour = policyData.max_attempts_per_hour !== undefined ? policyData.max_attempts_per_hour : null;
    const maxDay = policyData.max_attempts_per_day !== undefined ? policyData.max_attempts_per_day : null;
    const maxWeek = policyData.max_attempts_per_week !== undefined ? policyData.max_attempts_per_week : null;
    const maxMonth = policyData.max_attempts_per_month !== undefined ? policyData.max_attempts_per_month : null;
    const countScope = policyData.count_scope || "combined";

    const upserted = await prisma.$executeRaw`
      INSERT INTO public.assessment_rate_limit_policies (
        id, role, applies_to, is_enabled,
        max_attempts_per_hour, max_attempts_per_day,
        max_attempts_per_week, max_attempts_per_month,
        count_scope, updated_at, updated_by
      )
      VALUES (
        gen_random_uuid(), ${role}, ${appliesTo}, ${isEnabled},
        ${maxHour}, ${maxDay}, ${maxWeek}, ${maxMonth},
        ${countScope}, NOW(), ${adminUserId}::uuid
      )
      ON CONFLICT (role, applies_to) DO UPDATE SET
        is_enabled = ${isEnabled},
        max_attempts_per_hour = ${maxHour},
        max_attempts_per_day = ${maxDay},
        max_attempts_per_week = ${maxWeek},
        max_attempts_per_month = ${maxMonth},
        count_scope = ${countScope},
        updated_at = NOW(),
        updated_by = ${adminUserId}::uuid;
    `;

    return { success: true, count: upserted };
  }
}

