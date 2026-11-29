// src/services/mock.service.ts
import { Prisma } from '@prisma/client';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import crypto from 'crypto';
import { prisma } from '../config/prisma';
import { r2Client, R2_BUCKET, isR2Configured } from '../config/r2';
import { StorageService } from './storage.service';
import { LiveMock, MockStatus } from '../types/mock';
import { QuizKeyService } from './quiz-key.service';
import {
  ReservationService,
  ReservationBadRequestError,
  ReservationConflictError,
  ReservationForbiddenError,
  ReservationNotFoundError,
  isTerminalOrReleasedStatus,
} from './reservation.service';
import {
  resolveDateRange,
  buildEffectiveSessionDateWhere,
  addDaysYmd,
  diffDaysInclusiveYmd,
  getAppDateParts,
  istStartOfDayUtc,
  istEndOfDayUtc,
  DateRangeValidationError,
  isValidYmd,
} from '../utils/dateRange';

export interface SessionTrendPoint {
  key: string;
  label: string;
  tooltipTitle: string;
  mock: number;
  quiz: number;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return `${MONTH_SHORT[mIdx]} '${yStr.slice(-2)}`;
}

function formatMonthTooltip(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  return `${MONTH_SHORT[mIdx]} ${yStr}`;
}

function formatYmdLabel(ymd: string, showWeekday: boolean): { label: string; tooltip: string } {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const wdIdx = utc.getUTCDay();
  const shortDate = `${MONTH_SHORT[m - 1]} ${d}`;
  return {
    label: showWeekday ? WEEKDAY_SHORT[wdIdx] : shortDate,
    tooltip: `${WEEKDAY_FULL[wdIdx]}, ${shortDate}, ${y}`,
  };
}

function addMonthsYm(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export class MockService {
  /**
   * Fetch comprehensive session overview KPI metrics and trend series derived from real database tables.
   */
  static async getSessionDashboardSummary(
    userOrUserId: string | { userId: string; role: string },
    roleOrOptions?:
      | string
      | {
          role?: string;
          date_range?: string;
          start_date?: string;
          end_date?: string;
        }
  ) {
    const userId =
      typeof userOrUserId === 'string' ? userOrUserId : userOrUserId.userId;
    const role =
      typeof userOrUserId === 'string'
        ? (typeof roleOrOptions === 'string' ? roleOrOptions : roleOrOptions?.role) || 'admin'
        : userOrUserId.role;

    const filterOpts =
      typeof roleOrOptions === 'object' && roleOrOptions !== null ? roleOrOptions : {};

    const range = resolveDateRange({
      date_range: filterOpts.date_range,
      start_date: filterOpts.start_date,
      end_date: filterOpts.end_date,
      defaultPreset: 'all',
    });

    const roleWhere: any = role === 'expert' ? { created_by: userId } : {};
    const dateWhere = buildEffectiveSessionDateWhere(range.startUtc, range.endUtc);
    const baseWhere: any = dateWhere ? { ...roleWhere, ...dateWhere } : roleWhere;

    // 1. Session counts by status & session_type strictly within resolved date range
    const [
      totalSessions,
      scheduledSessions,
      liveSessions,
      completedSessions,
      pendingApprovals,
      globalPendingApprovals,
      mockSessionsCount,
      quizSessionsCount,
      matchingMocks,
    ] = await Promise.all([
      prisma.mocks.count({ where: baseWhere }),
      prisma.mocks.count({ where: { ...baseWhere, status: 'scheduled' } }),
      prisma.mocks.count({ where: { ...baseWhere, status: 'live' } }),
      prisma.mocks.count({ where: { ...baseWhere, status: 'completed' } }),
      prisma.mocks.count({
        where: {
          ...baseWhere,
          status: 'pending_review',
          session_type: 'mock',
        },
      }),
      prisma.mocks.count({
        where: {
          ...roleWhere,
          status: 'pending_review',
          session_type: 'mock',
        },
      }),
      prisma.mocks.count({ where: { ...baseWhere, session_type: 'mock' } }),
      prisma.mocks.count({ where: { ...baseWhere, session_type: 'quiz' } }),
      prisma.mocks.findMany({
        where: baseWhere,
        select: { id: true },
      }),
    ]);

    const mockIds = matchingMocks.map((m) => m.id);

    // 2. Pre-registered participants & attempt metrics scoped to matching sessions
    let totalRegisteredParticipants = 0;
    let totalStartedAttempts = 0;
    let totalCompletedAttempts = 0;
    let avgCompletionRate = 0;

    if (mockIds.length > 0) {
      const [regCount, startedCount, completedCount] = await Promise.all([
        prisma.session_registrations.findMany({
          where: { mock_id: { in: mockIds }, status: 'registered' },
          distinct: ['user_id'],
          select: { user_id: true },
        }),
        prisma.test_sessions.count({
          where: {
            mock_id: { in: mockIds },
            status: { in: ['active', 'paused', 'submitted', 'force_submitted', 'expired'] },
          },
        }),
        prisma.test_sessions.count({
          where: {
            mock_id: { in: mockIds },
            status: { in: ['submitted', 'force_submitted', 'expired'] },
          },
        }),
      ]);

      totalRegisteredParticipants = regCount.length;
      totalStartedAttempts = startedCount;
      totalCompletedAttempts = completedCount;
      avgCompletionRate =
        startedCount > 0 ? Math.round((completedCount / startedCount) * 100) : 0;
    }

    // 3. Database-backed Trend Series aggregated in Asia/Kolkata timezone
    const trend = await MockService.getAggregatedTrendSeries({
      role,
      userId,
      range,
    });

    return {
      success: true,
      summary: {
        totalSessions,
        scheduledSessions,
        liveSessions,
        completedSessions,
        totalParticipants: totalRegisteredParticipants,
        totalStartedAttempts,
        totalCompletedAttempts,
        avgCompletionRate,
        pendingApprovals,
        globalPendingApprovals,
        breakdown: {
          mockCount: mockSessionsCount,
          quizCount: quizSessionsCount,
        },
        appliedRange: {
          preset: range.preset,
          timezone: range.timezone,
          label: range.label,
          startDate: range.startDate,
          endDate: range.endDate,
          granularity: range.granularity,
        },
        trend,
      },
    };
  }

  /**
   * Aggregates Mock vs Quiz session counts directly inside PostgreSQL across hourly, daily, or monthly buckets.
   */
  private static async getAggregatedTrendSeries(params: {
    role: string;
    userId: string;
    range: ReturnType<typeof resolveDateRange>;
  }): Promise<SessionTrendPoint[]> {
    const { role, userId, range } = params;
    const roleCond =
      role === 'expert' && userId
        ? Prisma.sql`AND created_by = ${userId}::uuid`
        : Prisma.empty;
    const dateCond =
      range.startUtc && range.endUtc
        ? Prisma.sql`AND COALESCE(scheduled_at, created_at) >= ${range.startUtc} AND COALESCE(scheduled_at, created_at) <= ${range.endUtc}`
        : Prisma.empty;

    if (range.granularity === 'hour') {
      const rows = await prisma.$queryRaw<
        Array<{ slot: number; mock_count: number; quiz_count: number }>
      >(Prisma.sql`
        SELECT
          (FLOOR(EXTRACT(HOUR FROM (COALESCE(scheduled_at, created_at) AT TIME ZONE 'Asia/Kolkata')) / 4)::int * 4) AS slot,
          COUNT(*) FILTER (WHERE session_type = 'mock')::int AS mock_count,
          COUNT(*) FILTER (WHERE session_type = 'quiz')::int AS quiz_count
        FROM public.mocks
        WHERE 1=1
          ${roleCond}
          ${dateCond}
        GROUP BY 1
        ORDER BY 1 ASC
      `);

      const bySlot = new Map<number, { mock: number; quiz: number }>();
      for (const r of rows) {
        bySlot.set(Number(r.slot), {
          mock: Number(r.mock_count || 0),
          quiz: Number(r.quiz_count || 0),
        });
      }

      const slots = [0, 4, 8, 12, 16, 20];
      return slots.map((slot) => {
        const counts = bySlot.get(slot) || { mock: 0, quiz: 0 };
        const startLabel = `${String(slot).padStart(2, '0')}:00`;
        const endLabel = `${String((slot + 4) % 24).padStart(2, '0')}:00`;
        return {
          key: `${range.startDate}-${slot}`,
          label: startLabel,
          tooltipTitle: `${range.startDate} (${startLabel}–${slot + 4 === 24 ? '24:00' : endLabel} IST)`,
          mock: counts.mock,
          quiz: counts.quiz,
        };
      });
    }

    if (range.granularity === 'day' && range.startDate && range.endDate) {
      const rows = await prisma.$queryRaw<
        Array<{ bucket_key: string; mock_count: number; quiz_count: number }>
      >(Prisma.sql`
        SELECT
          to_char(COALESCE(scheduled_at, created_at) AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS bucket_key,
          COUNT(*) FILTER (WHERE session_type = 'mock')::int AS mock_count,
          COUNT(*) FILTER (WHERE session_type = 'quiz')::int AS quiz_count
        FROM public.mocks
        WHERE 1=1
          ${roleCond}
          ${dateCond}
        GROUP BY 1
        ORDER BY 1 ASC
      `);

      const byDay = new Map<string, { mock: number; quiz: number }>();
      for (const r of rows) {
        byDay.set(r.bucket_key, {
          mock: Number(r.mock_count || 0),
          quiz: Number(r.quiz_count || 0),
        });
      }

      const spanDays = diffDaysInclusiveYmd(range.startDate, range.endDate);
      const showWeekday = spanDays <= 7;
      const points: SessionTrendPoint[] = [];
      let cursor = range.startDate;
      while (cursor <= range.endDate) {
        const counts = byDay.get(cursor) || { mock: 0, quiz: 0 };
        const formatted = formatYmdLabel(cursor, showWeekday);
        points.push({
          key: cursor,
          label: formatted.label,
          tooltipTitle: formatted.tooltip,
          mock: counts.mock,
          quiz: counts.quiz,
        });
        cursor = addDaysYmd(cursor, 1);
      }
      return points;
    }

    // Monthly buckets (for 90d, this_year, all, or >45 day custom ranges)
    const rows = await prisma.$queryRaw<
      Array<{ bucket_key: string; mock_count: number; quiz_count: number }>
    >(Prisma.sql`
      SELECT
        to_char(COALESCE(scheduled_at, created_at) AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS bucket_key,
        COUNT(*) FILTER (WHERE session_type = 'mock')::int AS mock_count,
        COUNT(*) FILTER (WHERE session_type = 'quiz')::int AS quiz_count
      FROM public.mocks
      WHERE 1=1
        ${roleCond}
        ${dateCond}
      GROUP BY 1
      ORDER BY 1 ASC
    `);

    const byMonth = new Map<string, { mock: number; quiz: number }>();
    for (const r of rows) {
      byMonth.set(r.bucket_key, {
        mock: Number(r.mock_count || 0),
        quiz: Number(r.quiz_count || 0),
      });
    }

    const todayYm = getAppDateParts().ymd.slice(0, 7);
    let startYm = range.startDate ? range.startDate.slice(0, 7) : todayYm;
    let endYm = range.endDate ? range.endDate.slice(0, 7) : todayYm;

    if (!range.startDate || !range.endDate) {
      if (rows.length > 0) {
        const firstDataYm = rows[0].bucket_key;
        const lastDataYm = rows[rows.length - 1].bucket_key;
        const threeMonthsBack = addMonthsYm(todayYm, -3);
        startYm = firstDataYm < threeMonthsBack ? firstDataYm : threeMonthsBack;
        endYm = lastDataYm > todayYm ? lastDataYm : todayYm;
      } else {
        startYm = addMonthsYm(todayYm, -3);
        endYm = todayYm;
      }
    }

    const points: SessionTrendPoint[] = [];
    let cursorYm = startYm;
    let safety = 0;
    while (cursorYm <= endYm && safety < 60) {
      safety += 1;
      const counts = byMonth.get(cursorYm) || { mock: 0, quiz: 0 };
      points.push({
        key: cursorYm,
        label: formatMonthLabel(cursorYm),
        tooltipTitle: formatMonthTooltip(cursorYm),
        mock: counts.mock,
        quiz: counts.quiz,
      });
      cursorYm = addMonthsYm(cursorYm, 1);
    }

    return points;
  }

  /**
   * Fetch list of mock & quiz sessions filtered by status, session_type, creator, taxonomy, or global/single date.
   */
  static async getMocksList(params: {
    role?: string;
    userId?: string;
    session_type?: string;
    status?: string;
    search?: string;
    class_id?: string;
    subject_id?: string;
    exam_category_id?: string;
    target_role?: string;
    creator_role?: string;
    created_by?: string;
    creator_scope?: string;
    date?: string;
    date_range?: string;
    start_date?: string;
    end_date?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, params.limit || 10);
    const skip = (page - 1) * limit;
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    const where: any = {};
    const andClauses: any[] = [];

    // 1. Role ownership & Creator filtering (strictly enforced server-side):
    // Experts ALWAYS see ONLY their own sessions.
    if (params.role === 'expert' && params.userId) {
      where.created_by = params.userId;
    } else {
      const scope = (params.creator_scope || '').trim();
      const createdByParam = (params.created_by || '').trim();
      if (scope === 'mine' && params.userId) {
        where.created_by = params.userId;
      } else if (createdByParam === 'me' && params.userId) {
        where.created_by = params.userId;
      } else if (createdByParam && UUID_RE.test(createdByParam)) {
        where.created_by = createdByParam;
      } else if (scope === 'admin' || scope === 'expert') {
        where.owner_role = scope;
      } else if (params.creator_role && params.creator_role !== 'all') {
        where.owner_role = params.creator_role;
      }
    }

    // 2. Status filter
    if (params.status && params.status !== 'all') {
      where.status = params.status as any;
    }

    // 3. Taxonomy filters
    if (params.class_id && params.class_id !== 'all') {
      where.class_id = params.class_id;
    }
    if (params.subject_id && params.subject_id !== 'all') {
      where.subject_id = params.subject_id;
    }
    if (params.exam_category_id && params.exam_category_id !== 'all') {
      where.exam_category_id = params.exam_category_id;
    }

    // 4. Target Audience filter
    if (params.target_role && params.target_role !== 'all') {
      where.target_role = { in: [params.target_role, 'all'] };
    }

    // 5. Search query (composed safely into AND array)
    if (typeof params.search === 'string' && params.search.trim()) {
      const term = params.search.trim();
      andClauses.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { mock_code: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    // 6. Global Date Range filter (Asia/Kolkata, COALESCE(scheduled_at, created_at) + recently created upcoming sessions)
    if (params.date_range) {
      const resolvedRange = resolveDateRange({
        date_range: params.date_range,
        start_date: params.start_date,
        end_date: params.end_date,
        defaultPreset: 'all',
      });
      const globalDateWhere = buildEffectiveSessionDateWhere(
        resolvedRange.startUtc,
        resolvedRange.endUtc
      );
      if (globalDateWhere && resolvedRange.startUtc && resolvedRange.endUtc) {
        const rollingPresets = new Set([
          'today',
          '7d',
          '30d',
          '90d',
          'this_month',
          'this_year',
        ]);
        if (rollingPresets.has(resolvedRange.preset)) {
          andClauses.push({
            OR: [
              ...(Array.isArray(globalDateWhere.OR) ? globalDateWhere.OR : [globalDateWhere]),
              {
                scheduled_at: { gt: resolvedRange.endUtc },
                created_at: { gte: resolvedRange.startUtc, lte: resolvedRange.endUtc },
              },
            ],
          });
        } else {
          andClauses.push(globalDateWhere);
        }
      }
    }

    // 7. Toolbar single-day Date filter (Asia/Kolkata boundaries)
    if (params.date) {
      const trimmedDate = params.date.trim();
      if (!isValidYmd(trimmedDate)) {
        throw new DateRangeValidationError('Invalid date filter format. Expected YYYY-MM-DD.');
      }
      const singleDayWhere = buildEffectiveSessionDateWhere(
        istStartOfDayUtc(trimmedDate),
        istEndOfDayUtc(trimmedDate)
      );
      if (singleDayWhere) {
        andClauses.push(singleDayWhere);
      }
    }

    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    const baseTabWhere = { ...where };
    if (params.session_type && params.session_type !== 'all') {
      where.session_type = params.session_type;
    }

    const [rawMocks, total, mockCount, quizCount] = await Promise.all([
      prisma.mocks.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: {
          users: {
            select: {
              id: true,
              email: true,
              user_profiles: {
                select: { display_name: true, first_name: true, last_name: true },
              },
            },
          },
          classes: { select: { id: true, name: true, code: true } },
          subjects: { select: { id: true, name: true, code: true } },
          exams: { select: { id: true, name: true, code: true } },
          exam_categories: { select: { id: true, name: true, code: true } },
          mock_schedules: true,
          mock_questions: { select: { id: true } },
          session_registrations: { select: { id: true, user_id: true } },
          test_sessions: { select: { id: true, status: true } },
        },
      }),
      prisma.mocks.count({ where }),
      prisma.mocks.count({ where: { ...baseTabWhere, session_type: 'mock' } }),
      prisma.mocks.count({ where: { ...baseTabWhere, session_type: 'quiz' } }),
    ]);

    const mocks = rawMocks.map((m) => {
      const creatorProfile = m.users?.user_profiles;
      const creatorName =
        creatorProfile?.display_name ||
        `${creatorProfile?.first_name || ''} ${creatorProfile?.last_name || ''}`.trim() ||
        m.users?.email ||
        'Platform Admin';

      const registeredCount = new Set(m.session_registrations?.map((r) => r.user_id) || []).size;
      const joinedCount = m.test_sessions?.filter((s) => s.status !== 'created').length || 0;
      const completedCount =
        m.test_sessions?.filter((s) =>
          ['submitted', 'force_submitted', 'expired'].includes(s.status)
        ).length || 0;

      return {
        id: m.id,
        mock_code: m.mock_code,
        title: m.title,
        description: m.description,
        created_by: m.created_by,
        creator_name: creatorName,
        creator: m.users ? { id: m.users.id, email: m.users.email, name: creatorName } : null,
        owner_role: m.owner_role,
        session_type: m.session_type || 'mock',
        status: m.status,
        mock_type: m.mock_type,
        duration_seconds: m.duration_seconds,
        est_duration_mins: m.est_duration_mins || Math.round(m.duration_seconds / 60),
        total_marks: Number(m.total_marks || 0),
        negative_marks: Number(m.negative_marks || 0),
        language: m.language,
        target_role: m.target_role,
        visibility: m.visibility,
        difficulty_level: m.difficulty_level,
        scheduled_at: m.scheduled_at ? m.scheduled_at.toISOString() : null,
        starts_at: m.starts_at ? m.starts_at.toISOString() : null,
        ends_at: m.ends_at ? m.ends_at.toISOString() : null,
        created_at: m.created_at.toISOString(),
        updated_at: m.updated_at.toISOString(),
        class_info: m.classes,
        subject_info: m.subjects,
        exam_info: m.exams,
        category_info: m.exam_categories,
        schedule: m.mock_schedules,
        questionsCount: m.mock_questions?.length || 0,
        registeredCount,
        joinedCount,
        completedCount,
        rejection_reason: m.rejection_reason,
        rejection_instruction: (m as any).rejection_instruction || null,
        rejection_priority: (m as any).rejection_priority || null,
        rejection_category: (m as any).rejection_category || null,
        rejection_notes: (m as any).rejection_notes || null,
      };
    });

    return {
      mocks,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      tabCounts: {
        mockCount,
        quizCount,
        totalAllTypes: mockCount + quizCount,
      },
    };
  }

  /**
   * Fetch list of Admin & Expert session creators for Admin Manage Sessions filter dropdown.
   */
  static async getSessionCreators() {
    const users = await prisma.public_users.findMany({
      where: {
        OR: [
          { user_roles: { some: { roles: { code: { in: ['admin', 'expert'] } } } } },
          { mocks: { some: {} } },
        ],
      },
      select: {
        id: true,
        email: true,
        user_profiles: {
          select: { display_name: true, first_name: true, last_name: true },
        },
        user_roles: {
          include: { roles: { select: { code: true } } },
        },
      },
      orderBy: { email: 'asc' },
    });

    return users.map((u) => {
      const profile = u.user_profiles;
      const name =
        profile?.display_name ||
        `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() ||
        u.email;
      const roleCodes = (u.user_roles || []).map((ur) => ur.roles?.code).filter(Boolean) as string[];
      const primaryRole = roleCodes.includes('admin')
        ? 'admin'
        : roleCodes.includes('expert')
        ? 'expert'
        : 'expert';
      return {
        id: u.id,
        email: u.email,
        name,
        role: primaryRole,
      };
    });
  }

  /**
   * Fetch a single Live Mock or Quiz by ID with full relations (Schedule, Rules, Registration, Ordered Questions + Reservations).
   * Intended strictly for authenticated Admin / Expert studio & review views (never expose directly to Student endpoints).
   */
  static async getMockById(id: string): Promise<LiveMock | null> {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    const m = await prisma.mocks.findUnique({
      where: isUuid ? { id } : { mock_code: id },
      include: {
        users: {
          select: {
            id: true,
            email: true,
            user_profiles: {
              select: { display_name: true, first_name: true, last_name: true },
            },
          },
        },
        classes: { select: { id: true, name: true, code: true } },
        subjects: { select: { id: true, name: true, code: true } },
        exams: { select: { id: true, name: true, code: true } },
        exam_categories: { select: { id: true, name: true, code: true } },
        mock_schedules: true,
        mock_rules_and_security: true,
        mock_registrations: true,
        mock_media_mock_media_mock_idTomocks: true,
        session_question_reservations: {
          where: { status: { in: ['active', 'reserved_soft', 'reserved_persistent'] } },
          select: { question_id: true, lock_reason: true, reserved_at: true },
        },
        mock_questions: {
          orderBy: { question_order: 'asc' },
          include: {
            questions: {
              include: {
                difficulties: { select: { id: true, name: true, code: true } },
                languages: { select: { id: true, name: true, code: true } },
                classes: { select: { id: true, name: true, code: true } },
                question_subjects: {
                  include: { subjects: { select: { id: true, name: true, code: true } } },
                },
                question_options: {
                  orderBy: { sort_order: 'asc' },
                },
              },
            },
          },
        },
      },
    });

    if (!m) {
      return null;
    }

    const creatorProfile = m.users?.user_profiles;
    const creatorName =
      creatorProfile?.display_name ||
      `${creatorProfile?.first_name || ''} ${creatorProfile?.last_name || ''}`.trim() ||
      m.users?.email ||
      'Platform Admin';

    const activeLockMap = new Map(
      (m.session_question_reservations || []).map((r) => [r.question_id, r])
    );

    const mappedQuestions = (m.mock_questions || []).map((mq) => {
      const q = mq.questions;
      const resInfo = activeLockMap.get(mq.question_id);
      const subjectInfo = q?.question_subjects?.[0]?.subjects || null;
      return {
        id: mq.id,
        mock_id: mq.mock_id,
        question_id: mq.question_id,
        question_order: mq.question_order,
        marks_override: mq.marks_override ? Number(mq.marks_override) : null,
        negative_marks_override: mq.negative_marks_override
          ? Number(mq.negative_marks_override)
          : null,
        is_hidden: Boolean(mq.is_hidden),
        is_locked: Boolean(mq.is_locked || resInfo),
        lock_reason: resInfo?.lock_reason || null,
        question: q
          ? {
              id: q.id,
              question_code: q.question_code,
              statement: q.statement || '',
              statement_html: (q as any).statement_html || null,
              explanation: q.explanation || null,
              status: q.status,
              question_type: q.question_type,
              marks: Number(q.marks || 1),
              negative_marks: Number(q.negative_marks || 0),
              difficulty: q.difficulties ? { id: q.difficulties.id, name: q.difficulties.name } : undefined,
              language: q.languages ? { id: q.languages.id, name: q.languages.name } : undefined,
              class_info: q.classes ? { id: q.classes.id, name: q.classes.name } : undefined,
              subject: subjectInfo ? { id: subjectInfo.id, name: subjectInfo.name } : undefined,
              options: (q.question_options || []).map((o) => ({
                id: o.id,
                option_key: o.option_key,
                option_text: o.option_text,
                option_image_url: (o as any).option_image_url || null,
                is_correct: Boolean(o.is_correct),
                sort_order: o.sort_order,
              })),
            }
          : undefined,
      };
    });

    let quizKey: string | null = null;
    if (m.session_type === 'quiz') {
      try {
        quizKey = await QuizKeyService.getPlaintextKey(m.id);
      } catch (err) {
        console.warn('[MockService.getMockById] Failed to load quiz entry key:', err);
      }
    }

    return {
      id: m.id,
      mock_code: m.mock_code,
      title: m.title,
      description: m.description,
      created_by: m.created_by,
      creator_name: creatorName,
      creator: m.users
        ? { id: m.users.id, email: m.users.email, display_name: creatorName, name: creatorName }
        : null,
      owner_role: m.owner_role,
      session_type: (m.session_type || 'mock') as 'mock' | 'quiz',
      status: m.status as MockStatus,
      mock_type: m.mock_type,
      duration_seconds: m.duration_seconds,
      est_duration_mins: m.est_duration_mins || Math.round(m.duration_seconds / 60),
      total_marks: Number(m.total_marks || 0),
      negative_marks: Number(m.negative_marks || 0),
      instructions: m.instructions,
      language: m.language || 'Bengali',
      target_role: (m.target_role || 'all') as any,
      visibility: (m.visibility || 'public') as any,
      tags: m.tags,
      passing_percentage: m.passing_percentage ? Number(m.passing_percentage) : 33,
      difficulty_level: (m.difficulty_level || 'Mixed') as any,
      scheduled_at: m.scheduled_at ? m.scheduled_at.toISOString() : null,
      starts_at: m.starts_at ? m.starts_at.toISOString() : null,
      ends_at: m.ends_at ? m.ends_at.toISOString() : null,
      published_at: m.published_at ? m.published_at.toISOString() : null,
      created_at: m.created_at.toISOString(),
      updated_at: m.updated_at.toISOString(),
      class_id: m.class_id,
      subject_id: m.subject_id,
      exam_id: m.exam_id,
      exam_category_id: m.exam_category_id,
      class_info: m.classes,
      subject_info: m.subjects,
      exam_info: m.exams,
      category_info: m.exam_categories,
      schedule: m.mock_schedules as any,
      rules_and_security: m.mock_rules_and_security as any,
      registration: m.mock_registrations as any,
      venue: m.venue || null,
      profile_image_url:
        (m as any).mock_media_mock_media_mock_idTomocks?.find(
          (mm: any) => mm.media_type === 'poster'
        )?.public_url || null,
      banner_image_url:
        (m as any).mock_media_mock_media_mock_idTomocks?.find(
          (mm: any) => mm.media_type === 'banner'
        )?.public_url || null,
      questions: mappedQuestions as any,
      questionsCount: mappedQuestions.length,
      rejection_reason: m.rejection_reason,
      rejection_instruction: m.rejection_instruction,
      rejection_priority: m.rejection_priority,
      rejection_category: m.rejection_category,
      rejection_notes: m.rejection_notes,
      quiz_key: quizKey,
    } as LiveMock & { quiz_key?: string | null };
  }

  /**
   * Create or update a Draft session (Step 1 Configure Session / Save as Draft) inside PostgreSQL transaction.
   * Allows saving draft with 0+ questions and reserving any supplied questions atomically.
   */
  static async saveDraftSession(payload: {
    id?: string;
    session_type?: 'mock' | 'quiz';
    title: string;
    description?: string | null;
    language?: string;
    target_role?: string;
    visibility?: string;
    est_duration_mins?: number;
    total_marks?: number;
    negative_marks?: number;
    difficulty_level?: string;
    difficulty?: string;
    passing_percentage?: number;
    instructions?: string | null;
    venue?: string | null;
    profile_image_url?: string | null;
    banner_image_url?: string | null;
    schedule?: any;
    registration?: any;
    rules?: any;
    class_id?: string | null;
    subject_id?: string | null;
    exam_id?: string | null;
    exam_category_id?: string | null;
    question_ids?: string[];
    userId: string;
    role: string;
  }) {
    const sessionType = payload.session_type === 'quiz' ? 'quiz' : 'mock';
    const durationMins = Math.max(1, Number(payload.est_duration_mins || (sessionType === 'quiz' ? 15 : 60)));
    const title = (payload.title || '').trim() || `Untitled ${sessionType === 'quiz' ? 'Quiz' : 'Mock'} Draft`;
    const diffLevel = payload.difficulty_level || (payload as any).difficulty || 'Mixed';
    const passPct = payload.passing_percentage !== undefined ? Number(payload.passing_percentage) : undefined;

    const sessionId = await prisma.$transaction(
      async (tx) => {
        let targetId = payload.id;

        if (targetId) {
          const existingRows = await tx.$queryRaw<
            Array<{ id: string; created_by: string | null; status: string; session_type: string }>
          >(Prisma.sql`
            SELECT id::text AS id, created_by::text AS created_by, status::text AS status, session_type
            FROM public.mocks
            WHERE id = ${targetId}::uuid
            FOR UPDATE
          `);

          const existing = existingRows[0];
          if (!existing) {
            throw new ReservationNotFoundError('Draft session not found.');
          }
          if (payload.role !== 'admin' && existing.created_by !== payload.userId) {
            throw new ReservationForbiddenError('Forbidden: You can only edit your own draft sessions.');
          }
          if (['live', 'completed', 'archived'].includes(existing.status)) {
            throw new ReservationBadRequestError(`Cannot save draft for a ${existing.status} session.`);
          }

          const updateMockData: any = {
            title,
            description: payload.description ?? undefined,
            session_type: sessionType,
            language: payload.language || 'Bengali',
            target_role: payload.target_role || 'all',
            visibility: payload.visibility || 'public',
            difficulty_level: diffLevel,
            ...(passPct !== undefined ? { passing_percentage: passPct } : {}),
            est_duration_mins: durationMins,
            duration_seconds: durationMins * 60,
            negative_marks: Number(payload.negative_marks ?? 0),
            instructions: payload.instructions ?? undefined,
            venue: payload.venue !== undefined ? (payload.venue || null) : undefined,
            class_id: payload.class_id === '' ? null : payload.class_id ?? undefined,
            subject_id: payload.subject_id === '' ? null : payload.subject_id ?? undefined,
            exam_id: payload.exam_id === '' ? null : payload.exam_id ?? undefined,
            exam_category_id:
              payload.exam_category_id === '' ? null : payload.exam_category_id ?? undefined,
            updated_at: new Date(),
          };

          await tx.mocks.update({
            where: { id: targetId },
            data: updateMockData,
          });

          if (Array.isArray(payload.question_ids)) {
            const syncRes = await ReservationService.syncSessionQuestionsTx(tx, {
              sessionId: targetId,
              questionIds: payload.question_ids,
              userId: payload.userId,
              role: payload.role,
              sessionType,
              sessionStatus: existing.status,
            });
            await tx.mocks.update({
              where: { id: targetId },
              data: { total_marks: syncRes.totalMarks },
            });
          }
        } else {
          const codePrefix = sessionType === 'quiz' ? 'LQZ' : 'LMCK';
          const sessionCode = `${codePrefix}-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;

          const created = await tx.mocks.create({
            data: {
              mock_code: sessionCode,
              title,
              description: payload.description || null,
              created_by: payload.userId,
              owner_role: payload.role,
              session_type: sessionType,
              status: 'draft',
              mock_type: 'full_length',
              duration_seconds: durationMins * 60,
              est_duration_mins: durationMins,
              total_marks: Number(payload.total_marks || 0),
              negative_marks: Number(payload.negative_marks ?? 0),
              difficulty_level: diffLevel,
              ...(passPct !== undefined ? { passing_percentage: passPct } : {}),
              instructions: payload.instructions || null,
              venue: payload.venue || null,
              language: payload.language || 'Bengali',
              target_role: payload.target_role || 'all',
              visibility: payload.visibility || 'public',
              class_id: payload.class_id || null,
              subject_id: payload.subject_id || null,
              exam_id: payload.exam_id || null,
              exam_category_id: payload.exam_category_id || null,
            },
          });

          targetId = created.id;

          const now = new Date();
          await tx.mock_schedules.create({
            data: {
              mock_id: targetId,
              exam_type: 'scheduled',
              scheduled_start: now,
              scheduled_end: new Date(now.getTime() + durationMins * 60_000),
              duration_mins: durationMins,
              grace_time_mins: 10,
              created_by: payload.userId,
            },
          });
          await tx.mock_rules_and_security.create({
            data: {
              mock_id: targetId,
              question_navigation: 'free',
              random_question_order: false,
              random_option_order: false,
              calculator_allowed: false,
            },
          });
          await tx.mock_registrations.create({
            data: { mock_id: targetId },
          });

          if (Array.isArray(payload.question_ids) && payload.question_ids.length > 0) {
            const syncRes = await ReservationService.syncSessionQuestionsTx(tx, {
              sessionId: targetId,
              questionIds: payload.question_ids,
              userId: payload.userId,
              role: payload.role,
              sessionType,
              sessionStatus: 'draft',
            });
            await tx.mocks.update({
              where: { id: targetId },
              data: { total_marks: syncRes.totalMarks },
            });
          }
        }

        // Upsert media if profile/banner URLs provided
        if (payload.profile_image_url) {
          const existingMedia = await tx.mock_media.findFirst({
            where: { mock_id: targetId, media_type: 'poster' },
          });
          if (existingMedia) {
            await tx.mock_media.update({
              where: { id: existingMedia.id },
              data: { public_url: payload.profile_image_url },
            });
          } else {
            const createdMedia = await tx.mock_media.create({
              data: {
                mock_id: targetId,
                media_type: 'poster',
                storage_key: `mocks/poster/${targetId}`,
                public_url: payload.profile_image_url,
                mime_type: 'image/png',
                file_size: BigInt(1024),
                created_by: payload.userId,
              },
            });
            await tx.mocks.update({
              where: { id: targetId },
              data: { poster_media_id: createdMedia.id },
            });
          }
        }

        if (payload.banner_image_url) {
          const existingBanner = await tx.mock_media.findFirst({
            where: { mock_id: targetId, media_type: 'banner' },
          });
          if (existingBanner) {
            await tx.mock_media.update({
              where: { id: existingBanner.id },
              data: { public_url: payload.banner_image_url },
            });
          } else {
            await tx.mock_media.create({
              data: {
                mock_id: targetId,
                media_type: 'banner',
                storage_key: `mocks/banner/${targetId}`,
                public_url: payload.banner_image_url,
                mime_type: 'image/png',
                file_size: BigInt(1024),
                created_by: payload.userId,
              },
            });
          }
        }

        // Upsert schedule if provided
        if (payload.schedule) {
          await tx.mock_schedules.upsert({
            where: { mock_id: targetId },
            create: {
              mock_id: targetId,
              exam_type: payload.schedule.exam_type || 'scheduled',
              scheduled_start: new Date(),
              scheduled_end: new Date(Date.now() + durationMins * 60_000),
              exam_date: payload.schedule.exam_date ? new Date(payload.schedule.exam_date) : null,
              start_time: payload.schedule.start_time
                ? new Date(`1970-01-01T${payload.schedule.start_time}:00Z`)
                : null,
              duration_mins: payload.schedule.duration_mins || durationMins,
              grace_time_mins: Number(payload.schedule.grace_time_mins || 10),
              created_by: payload.userId,
            },
            update: {
              exam_type: payload.schedule.exam_type || 'scheduled',
              exam_date: payload.schedule.exam_date ? new Date(payload.schedule.exam_date) : null,
              start_time: payload.schedule.start_time
                ? new Date(`1970-01-01T${payload.schedule.start_time}:00Z`)
                : null,
              duration_mins: payload.schedule.duration_mins || durationMins,
              grace_time_mins: Number(payload.schedule.grace_time_mins || 10),
            },
          });
        }

        // Upsert registrations if provided (venue / max participants / reg dates)
        if (payload.registration) {
          await tx.mock_registrations.upsert({
            where: { mock_id: targetId },
            create: {
              mock_id: targetId,
              registration_required: payload.registration.registration_required ?? true,
              reg_open_date: payload.registration.reg_open_date ? new Date(payload.registration.reg_open_date) : null,
              reg_close_date: payload.registration.reg_close_date ? new Date(payload.registration.reg_close_date) : null,
              max_participants: payload.registration.max_participants ? Number(payload.registration.max_participants) : null,
              unlimited_participants: payload.registration.unlimited_participants ?? true,
            },
            update: {
              registration_required: payload.registration.registration_required ?? true,
              reg_open_date: payload.registration.reg_open_date ? new Date(payload.registration.reg_open_date) : null,
              reg_close_date: payload.registration.reg_close_date ? new Date(payload.registration.reg_close_date) : null,
              max_participants: payload.registration.max_participants ? Number(payload.registration.max_participants) : null,
              unlimited_participants: payload.registration.unlimited_participants ?? true,
            },
          });
        }

        // Upsert rules if provided
        if (payload.rules) {
          await tx.mock_rules_and_security.upsert({
            where: { mock_id: targetId },
            create: {
              mock_id: targetId,
              question_navigation: payload.rules.question_navigation || 'free',
              random_question_order: payload.rules.random_question_order ?? false,
              random_option_order: payload.rules.random_option_order ?? false,
              calculator_allowed: payload.rules.calculator_allowed ?? false,
            },
            update: {
              question_navigation: payload.rules.question_navigation || undefined,
              random_question_order: payload.rules.random_question_order ?? undefined,
              random_option_order: payload.rules.random_option_order ?? undefined,
              calculator_allowed: payload.rules.calculator_allowed ?? undefined,
            },
          });
        }

        return targetId!;
      },
      { timeout: 15000 }
    );

    return this.getMockById(sessionId);
  }

  /**
   * Discard a draft/rejected session and atomically release all its reserved questions.
   */
  static async discardDraftSession(id: string, userId: string, role: string) {
    await prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{ id: string; created_by: string | null; status: string }>
        >(Prisma.sql`
          SELECT id::text AS id, created_by::text AS created_by, status::text AS status
          FROM public.mocks
          WHERE id = ${id}::uuid
          FOR UPDATE
        `);
        const session = rows[0];
        if (!session) {
          throw new ReservationNotFoundError('Draft session not found.');
        }
        if (role !== 'admin' && session.created_by !== userId) {
          throw new ReservationForbiddenError('Forbidden: You can only discard your own draft sessions.');
        }
        if (['live', 'completed'].includes(session.status)) {
          throw new ReservationBadRequestError(`Cannot discard a ${session.status} session.`);
        }
        if (role === 'expert' && !['draft', 'rejected', 'pending_review'].includes(session.status)) {
          throw new ReservationBadRequestError(`Cannot discard session in '${session.status}' status.`);
        }

        await ReservationService.releaseAllForSessionTx(tx, id, 'draft_discarded');
        await tx.mocks.delete({ where: { id } });
      },
      { timeout: 15000 }
    );

    return { success: true };
  }

  /**
   * Upload mock/quiz session media (Profile 1:1 or Banner 16:9/21:9) to Cloudflare R2
   */
  static async uploadMockMedia(params: {
    mockId?: string | null;
    mediaType: 'poster' | 'banner';
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    userId: string;
    role: string;
  }): Promise<{
    mediaId?: string;
    publicUrl: string;
    storageKey: string;
    mediaType: string;
    width: number;
    height: number;
    fileSize: number;
  }> {
    const { mockId, mediaType, fileName, mimeType, buffer, userId } = params;

    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!allowedMimes.has(mimeType)) {
      throw new ReservationBadRequestError(
        `Invalid file format (${mimeType}). Only JPG, PNG, and WebP are allowed.`
      );
    }

    const maxBytes = mediaType === 'poster' ? 2 * 1024 * 1024 : 5 * 1024 * 1024;
    if (buffer.length > maxBytes) {
      const maxMb = mediaType === 'poster' ? '2 MB' : '5 MB';
      throw new ReservationBadRequestError(
        `File size exceeds ${maxMb} limit (Uploaded: ${(buffer.length / (1024 * 1024)).toFixed(2)} MB).`
      );
    }

    let meta: any;
    try {
      meta = await sharp(buffer).metadata();
    } catch {
      throw new ReservationBadRequestError('Corrupt or invalid image file binary.');
    }

    const width = meta.width || (mediaType === 'poster' ? 400 : 1280);
    const height = meta.height || (mediaType === 'poster' ? 400 : 720);

    const ext = fileName.split('.').pop()?.toLowerCase() || (mimeType === 'image/webp' ? 'webp' : 'png');
    const storageKey = `mocks/${mediaType}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;

    if (isR2Configured()) {
      const putCmd = new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: storageKey,
        Body: buffer,
        ContentType: mimeType,
      });
      await r2Client.send(putCmd);
    }

    const downloadInfo = await StorageService.generateDownloadUrl({ key: storageKey });
    const publicUrl = downloadInfo.downloadUrl;

    let mediaId: string | undefined;
    if (mockId) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mockId);
      if (isUuid) {
        const existing = await prisma.mock_media.findFirst({
          where: { mock_id: mockId, media_type: mediaType },
        });
        if (existing) {
          const updated = await prisma.mock_media.update({
            where: { id: existing.id },
            data: {
              storage_key: storageKey,
              public_url: publicUrl,
              mime_type: mimeType,
              file_size: BigInt(buffer.length),
              width,
              height,
            },
          });
          mediaId = updated.id;
        } else {
          const created = await prisma.mock_media.create({
            data: {
              mock_id: mockId,
              media_type: mediaType,
              storage_key: storageKey,
              public_url: publicUrl,
              mime_type: mimeType,
              file_size: BigInt(buffer.length),
              width,
              height,
              created_by: userId,
            },
          });
          mediaId = created.id;
        }

        if (mediaType === 'poster' && mediaId) {
          await prisma.mocks.update({
            where: { id: mockId },
            data: { poster_media_id: mediaId },
          });
        }
      }
    }

    return {
      mediaId,
      publicUrl,
      storageKey,
      mediaType,
      width,
      height,
      fileSize: buffer.length,
    };
  }

  /**
   * Create a new Live Mock or Quiz session with full schedule, rules, and transactional question locking.
   */
  static async createMock(payload: {
    session_type?: 'mock' | 'quiz';
    title: string;
    description?: string;
    banner_url?: string | null;
    profile_image_url?: string | null;
    banner_image_url?: string | null;
    venue?: string | null;
    mock_type?: string;
    language?: string;
    target_role?: string;
    visibility?: string;
    est_duration_mins?: number;
    total_marks?: number;
    negative_marks?: number;
    difficulty_level?: string;
    instructions?: string;
    status?: MockStatus;
    question_ids?: string[];
    schedule?: any;
    rules?: any;
    registration?: any;
    class_id?: string | null;
    subject_id?: string | null;
    exam_id?: string | null;
    exam_category_id?: string | null;
    created_by: string;
    owner_role: string;
  }) {
    const sessionType = payload.session_type === 'quiz' ? 'quiz' : 'mock';
    const codePrefix = sessionType === 'quiz' ? 'LQZ' : 'LMCK';
    const sessionCode = `${codePrefix}-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;

    const questionIds = Array.from(new Set(payload.question_ids || []));

    // Status Assignment & Approval Workflow Enforcement:
    // - MOCK: Admin -> approved/scheduled/live, Expert -> pending_review (mandatory Admin approval) or draft
    // - QUIZ: Admin -> approved/scheduled/live, Expert -> scheduled/live (DIRECT ACTIVATION, NO Admin approval) or draft
    let initialStatus: MockStatus;
    if (sessionType === 'mock') {
      if (payload.owner_role === 'expert') {
        if (
          payload.status &&
          ['live', 'scheduled', 'approved'].includes(payload.status)
        ) {
          throw new ReservationForbiddenError(
            'Forbidden: Experts cannot directly approve, publish, schedule, activate, or create live/scheduled Mock Sessions. Mock sessions require Platform Admin approval.'
          );
        }
        initialStatus = payload.status === 'draft' ? 'draft' : 'pending_review';
      } else {
        initialStatus = payload.status || 'approved';
      }
    } else {
      initialStatus = payload.status === 'draft' ? 'draft' : payload.status || 'approved';
    }

    // Enforce minimum question rules on non-draft publish/submission
    if (initialStatus !== 'draft') {
      if (sessionType === 'mock' && questionIds.length < 10) {
        throw new ReservationBadRequestError(
          `A minimum of 10 questions is required to submit or schedule a Live Mock (Provided: ${questionIds.length}).`
        );
      }
      if (sessionType === 'quiz' && questionIds.length < 3) {
        throw new ReservationBadRequestError(
          `A minimum of 3 questions is required to publish or schedule a Quiz Session (Provided: ${questionIds.length}).`
        );
      }
    }

    const durationMins =
      Number(payload.est_duration_mins) || (sessionType === 'quiz' ? 15 : 60);

    // Calculate schedule timestamps (Asia/Kolkata unambiguous offset when exam_date + start_time provided)
    const schedDate =
      payload.schedule?.exam_date ||
      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const startTime = payload.schedule?.start_time || '10:00';
    const startDateObj =
      payload.schedule?.exam_type === 'instant'
        ? new Date()
        : new Date(`${schedDate}T${startTime}:00+05:30`);
    const safeStart = Number.isNaN(startDateObj.getTime()) ? new Date() : startDateObj;
    const safeEnd = new Date(safeStart.getTime() + durationMins * 60 * 1000);

    if (initialStatus === 'approved') {
      if (payload.schedule?.exam_type === 'instant') {
        initialStatus = 'live';
      } else {
        initialStatus = safeStart.getTime() <= Date.now() ? 'live' : 'scheduled';
      }
    }

    const createdId = await prisma.$transaction(
      async (tx) => {
        const created = await tx.mocks.create({
          data: {
            mock_code: sessionCode,
            title: payload.title,
            description: payload.description || null,
            created_by: payload.created_by,
            owner_role: payload.owner_role,
            session_type: sessionType,
            status: initialStatus as any,
            mock_type: (payload.mock_type as any) || 'full_length',
            duration_seconds: durationMins * 60,
            est_duration_mins: durationMins,
            total_marks: Number(
              payload.total_marks ?? (sessionType === 'quiz' ? questionIds.length : 100)
            ),
            negative_marks: Number(payload.negative_marks || 0),
            difficulty_level: payload.difficulty_level || 'Mixed',
            instructions: payload.instructions || null,
            venue: payload.venue || null,
            language: payload.language || 'Bengali',
            target_role: payload.target_role || 'all',
            visibility: payload.visibility || 'public',
            class_id: payload.class_id || null,
            subject_id: payload.subject_id || null,
            exam_id: payload.exam_id || null,
            exam_category_id: payload.exam_category_id || null,
            scheduled_at: safeStart,
            starts_at: safeStart,
            ends_at: safeEnd,
            published_at: ['scheduled', 'live', 'approved'].includes(initialStatus)
              ? new Date()
              : null,
          },
        });

        if (questionIds.length > 0) {
          const syncRes = await ReservationService.syncSessionQuestionsTx(tx, {
            sessionId: created.id,
            questionIds,
            userId: payload.created_by,
            role: payload.owner_role,
            sessionType,
            sessionStatus: initialStatus,
          });
          await tx.mocks.update({
            where: { id: created.id },
            data: { total_marks: syncRes.totalMarks },
          });
        }

        await tx.mock_schedules.create({
          data: {
            mock_id: created.id,
            scheduled_start: safeStart,
            scheduled_end: safeEnd,
            exam_type: payload.schedule?.exam_type || 'scheduled',
            exam_date: payload.schedule?.exam_date ? new Date(schedDate) : null,
            start_time: payload.schedule?.start_time ? new Date(`1970-01-01T${startTime}:00Z`) : null,
            duration_mins: durationMins,
            grace_time_mins: Number(payload.schedule?.grace_time_mins || 10),
            created_by: payload.created_by,
          },
        });

        await tx.mock_rules_and_security.create({
          data: {
            mock_id: created.id,
            question_navigation: payload.rules?.question_navigation || 'free',
            random_question_order: payload.rules?.random_question_order ?? false,
            random_option_order: payload.rules?.random_option_order ?? false,
            calculator_allowed: payload.rules?.calculator_allowed ?? false,
            fullscreen_required: payload.rules?.fullscreen_required ?? true,
            tab_switch_detection: payload.rules?.tab_switch_detection ?? true,
          },
        });

        await tx.mock_registrations.create({
          data: { mock_id: created.id },
        });

        if (sessionType !== 'quiz') {
          await tx.mock_workflows.create({
            data: {
              mock_id: created.id,
              from_status: null,
              to_status: initialStatus,
              changed_by: payload.created_by,
              user_role: payload.owner_role,
              notes: `${sessionType.toUpperCase()} session created with ${questionIds.length} questions. Status: ${initialStatus}.`,
            },
          });
        }

        return created.id;
      },
      { timeout: 15000 }
    );

    // Auto-generate 4-character Entry Key for scheduled or live Quiz sessions outside tx
    if (sessionType === 'quiz' && (initialStatus === 'scheduled' || initialStatus === 'live')) {
      try {
        await QuizKeyService.ensureQuizKey(createdId);
      } catch (keyErr) {
        console.error('[MockService.createMock] Quiz key generation error:', keyErr);
      }
    }

    return this.getMockById(createdId);
  }

  /**
   * Update Live Mock/Quiz metadata, schedule, rules, and questions inside a PostgreSQL transaction.
   * Handles status transitions cleanly and enforces reservation locking/release guarantees.
   */
  static async updateMock(
    id: string,
    payload: {
      title?: string;
      description?: string;
      venue?: string | null;
      profile_image_url?: string | null;
      banner_image_url?: string | null;
      mock_type?: string;
      language?: string;
      target_role?: string;
      visibility?: string;
      est_duration_mins?: number;
      total_marks?: number;
      negative_marks?: number;
      difficulty_level?: string;
      difficulty?: string;
      passing_percentage?: number;
      instructions?: string;
      status?: MockStatus;
      schedule?: any;
      rules?: any;
      registration?: any;
      question_ids?: string[];
      class_id?: string | null;
      subject_id?: string | null;
      exam_id?: string | null;
      exam_category_id?: string | null;
      updated_by: string;
      user_role: string;
    }
  ) {
    const updatedInfo = await prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{
            id: string;
            created_by: string | null;
            session_type: string;
            status: string;
            est_duration_mins: number | null;
          }>
        >(Prisma.sql`
          SELECT id::text AS id, created_by::text AS created_by, session_type,
                 status::text AS status, est_duration_mins
          FROM public.mocks
          WHERE id = ${id}::uuid
          FOR UPDATE
        `);
        const currentMock = rows[0];
        if (!currentMock) throw new ReservationNotFoundError('Session not found.');

        if (payload.user_role === 'expert') {
          if (currentMock.created_by && currentMock.created_by !== payload.updated_by) {
            throw new ReservationForbiddenError('Forbidden: You can only edit your own sessions.');
          }
          if (currentMock.session_type === 'quiz') {
            if (currentMock.status === 'completed') {
              throw new ReservationBadRequestError('Cannot edit a completed quiz session.');
            }
            if (currentMock.status === 'live' && payload.status !== 'completed' && payload.status !== 'archived') {
              throw new ReservationBadRequestError(
                'Cannot edit question content or settings of an active live quiz session.'
              );
            }
          } else {
            if (
              !['draft', 'rejected', 'pending_review'].includes(currentMock.status) &&
              payload.status !== 'archived'
            ) {
              throw new ReservationBadRequestError(
                `Experts can only edit mock sessions in 'draft', 'pending_review' or 'rejected' status. Current status: ${currentMock.status}`
              );
            }
            if (payload.status && ['live', 'scheduled', 'approved'].includes(payload.status)) {
              throw new ReservationForbiddenError(
                'Forbidden: Experts cannot directly approve, publish, schedule, activate, or transition Mock Sessions to live. Mock sessions require Platform Admin approval.'
              );
            }
          }
        }

        const durationMins =
          payload.est_duration_mins !== undefined
            ? Number(payload.est_duration_mins)
            : Number(currentMock.est_duration_mins || 60);

        // Compute normalized target status if publishing/scheduling/submitting
        let nextStatus = payload.status ? String(payload.status) : currentMock.status;
        if (nextStatus === 'ready_for_review' || nextStatus === 'resubmitted') {
          nextStatus = 'pending_review';
        }

        let safeStart: Date | undefined;
        let safeEnd: Date | undefined;
        if (payload.schedule) {
          if (payload.schedule.exam_type === 'instant') {
            safeStart = new Date();
            safeEnd = new Date(safeStart.getTime() + durationMins * 60 * 1000);
          } else if (payload.schedule.exam_date && payload.schedule.start_time) {
            const d = new Date(`${payload.schedule.exam_date}T${payload.schedule.start_time}:00+05:30`);
            if (!Number.isNaN(d.getTime())) {
              safeStart = d;
              safeEnd = new Date(d.getTime() + durationMins * 60 * 1000);
            }
          }
        }

        if (nextStatus === 'approved') {
          if (payload.schedule?.exam_type === 'instant') {
            nextStatus = 'live';
          } else if (safeStart) {
            nextStatus = safeStart.getTime() <= Date.now() ? 'live' : 'scheduled';
          }
        }

        // Enforce minimum questions when finalizing/publishing/submitting a session
        const attachedCount = Array.isArray(payload.question_ids)
          ? new Set(payload.question_ids).size
          : await tx.mock_questions.count({ where: { mock_id: id } });

        if (['pending_review', 'approved', 'scheduled', 'live'].includes(nextStatus)) {
          if (currentMock.session_type === 'mock' && attachedCount < 10) {
            throw new ReservationBadRequestError(
              `A minimum of 10 questions is required for a Live Mock (Currently: ${attachedCount}).`
            );
          }
          if (currentMock.session_type === 'quiz' && attachedCount < 3) {
            throw new ReservationBadRequestError(
              `A minimum of 3 questions is required for a Quiz Session (Currently: ${attachedCount}).`
            );
          }
        }

        // Strict assessment eligibility: active sessions (scheduled, live, approved) must contain ONLY approved questions
        if (['scheduled', 'live', 'approved'].includes(nextStatus)) {
          const targetQIds = Array.isArray(payload.question_ids)
            ? payload.question_ids
            : (await tx.mock_questions.findMany({
                where: { mock_id: id },
                select: { question_id: true }
              })).map((mq: any) => mq.question_id);

          if (targetQIds.length > 0) {
            const unapproved = await tx.questions.findFirst({
              where: {
                id: { in: targetQIds },
                status: { not: 'approved' }
              },
              select: { id: true, question_code: true, status: true }
            });

            if (unapproved) {
              throw new ReservationBadRequestError(
                `Question ${unapproved.question_code} cannot be published in an active session because its status is '${unapproved.status}'. Only Admin-approved questions are eligible for scheduled or live assessments.`
              );
            }
          }
        }

        const updateData: any = { updated_at: new Date() };
        if (payload.title !== undefined) updateData.title = payload.title;
        if (payload.description !== undefined) updateData.description = payload.description;
        if (payload.mock_type !== undefined) updateData.mock_type = payload.mock_type;
        if (payload.language !== undefined) updateData.language = payload.language;
        if (payload.target_role !== undefined) updateData.target_role = payload.target_role;
        if (payload.visibility !== undefined) updateData.visibility = payload.visibility;
        const diffLevel = payload.difficulty_level || (payload as any).difficulty;
        if (diffLevel !== undefined) updateData.difficulty_level = diffLevel;
        if (payload.passing_percentage !== undefined) {
          updateData.passing_percentage = Number(payload.passing_percentage);
        }
        if (payload.est_duration_mins !== undefined) {
          updateData.est_duration_mins = durationMins;
          updateData.duration_seconds = durationMins * 60;
        }
        if (payload.total_marks !== undefined) updateData.total_marks = payload.total_marks;
        if (payload.negative_marks !== undefined) updateData.negative_marks = payload.negative_marks;
        if (payload.instructions !== undefined) updateData.instructions = payload.instructions;
        if (payload.venue !== undefined) updateData.venue = payload.venue || null;
        if (payload.class_id !== undefined) updateData.class_id = payload.class_id || null;
        if (payload.subject_id !== undefined) updateData.subject_id = payload.subject_id || null;
        if (payload.exam_id !== undefined) updateData.exam_id = payload.exam_id || null;
        if (payload.exam_category_id !== undefined) {
          updateData.exam_category_id = payload.exam_category_id || null;
        }
        if (safeStart && safeEnd) {
          updateData.scheduled_at = safeStart;
          updateData.starts_at = safeStart;
          updateData.ends_at = safeEnd;
        }
        if (payload.status !== undefined) {
          updateData.status = nextStatus as any;
          if (['scheduled', 'live', 'approved'].includes(nextStatus)) {
            updateData.published_at = new Date();
          }
          if (nextStatus === 'pending_review') {
            updateData.rejection_reason = null;
          }
        }

        await tx.mocks.update({
          where: { id },
          data: updateData,
        });

        // Upsert media if profile/banner URLs provided
        if (payload.profile_image_url) {
          const existingMedia = await tx.mock_media.findFirst({
            where: { mock_id: id, media_type: 'poster' },
          });
          if (existingMedia) {
            await tx.mock_media.update({
              where: { id: existingMedia.id },
              data: { public_url: payload.profile_image_url },
            });
          } else {
            const createdMedia = await tx.mock_media.create({
              data: {
                mock_id: id,
                media_type: 'poster',
                storage_key: `mocks/poster/${id}`,
                public_url: payload.profile_image_url,
                mime_type: 'image/png',
                file_size: BigInt(1024),
                created_by: payload.updated_by,
              },
            });
            await tx.mocks.update({
              where: { id },
              data: { poster_media_id: createdMedia.id },
            });
          }
        }

        if (payload.banner_image_url) {
          const existingBanner = await tx.mock_media.findFirst({
            where: { mock_id: id, media_type: 'banner' },
          });
          if (existingBanner) {
            await tx.mock_media.update({
              where: { id: existingBanner.id },
              data: { public_url: payload.banner_image_url },
            });
          } else {
            await tx.mock_media.create({
              data: {
                mock_id: id,
                media_type: 'banner',
                storage_key: `mocks/banner/${id}`,
                public_url: payload.banner_image_url,
                mime_type: 'image/png',
                file_size: BigInt(1024),
                created_by: payload.updated_by,
              },
            });
          }
        }

        // Update Schedule
        if (payload.schedule) {
          await tx.mock_schedules.upsert({
            where: { mock_id: id },
            create: {
              mock_id: id,
              exam_type: payload.schedule.exam_type || 'scheduled',
              scheduled_start: safeStart || new Date(),
              scheduled_end: safeEnd || new Date(Date.now() + durationMins * 60_000),
              exam_date: payload.schedule.exam_date ? new Date(payload.schedule.exam_date) : null,
              start_time: payload.schedule.start_time
                ? new Date(`1970-01-01T${payload.schedule.start_time}:00Z`)
                : null,
              duration_mins: payload.schedule.duration_mins || durationMins,
              grace_time_mins: Number(payload.schedule.grace_time_mins || 0),
              countdown_enabled: payload.schedule.countdown_enabled ?? true,
              late_entry_policy: payload.schedule.late_entry_policy || 'block',
              auto_start: payload.schedule.auto_start ?? false,
              auto_end: payload.schedule.auto_end ?? true,
              timezone: payload.schedule.timezone || 'Asia/Kolkata',
              created_by: payload.updated_by,
            },
            update: {
              exam_type: payload.schedule.exam_type || 'scheduled',
              scheduled_start: safeStart || undefined,
              scheduled_end: safeEnd || undefined,
              exam_date: payload.schedule.exam_date ? new Date(payload.schedule.exam_date) : null,
              start_time: payload.schedule.start_time
                ? new Date(`1970-01-01T${payload.schedule.start_time}:00Z`)
                : null,
              duration_mins: payload.schedule.duration_mins || durationMins,
              grace_time_mins: Number(payload.schedule.grace_time_mins || 0),
              countdown_enabled: payload.schedule.countdown_enabled ?? true,
              late_entry_policy: payload.schedule.late_entry_policy || 'block',
              auto_start: payload.schedule.auto_start ?? false,
              auto_end: payload.schedule.auto_end ?? true,
              timezone: payload.schedule.timezone || 'Asia/Kolkata',
            },
          });
        }

        // Update Rules and Security
        if (payload.rules) {
          await tx.mock_rules_and_security.upsert({
            where: { mock_id: id },
            create: {
              mock_id: id,
              question_navigation: payload.rules.question_navigation || 'free',
              random_question_order: payload.rules.random_question_order ?? false,
              random_option_order: payload.rules.random_option_order ?? false,
              negative_marking_enabled: payload.rules.negative_marking_enabled ?? true,
              calculator_allowed: payload.rules.calculator_allowed ?? false,
              fullscreen_required: payload.rules.fullscreen_required ?? true,
              auto_submit: payload.rules.auto_submit ?? true,
              resume_allowed: payload.rules.resume_allowed ?? false,
              retake_allowed: payload.rules.retake_allowed ?? false,
              question_review_allowed: payload.rules.question_review_allowed ?? true,
              tab_switch_detection: payload.rules.tab_switch_detection ?? true,
              fullscreen_exit_detection: payload.rules.fullscreen_exit_detection ?? true,
              copy_paste_block: payload.rules.copy_paste_block ?? true,
              right_click_block: payload.rules.right_click_block ?? true,
              devtools_detection_warning: payload.rules.devtools_detection_warning ?? true,
              multiple_login_prevention: payload.rules.multiple_login_prevention ?? true,
              single_device_session: payload.rules.single_device_session ?? true,
              ip_logging: payload.rules.ip_logging ?? true,
            },
            update: {
              question_navigation: payload.rules.question_navigation || 'free',
              random_question_order: payload.rules.random_question_order ?? false,
              random_option_order: payload.rules.random_option_order ?? false,
              negative_marking_enabled: payload.rules.negative_marking_enabled ?? true,
              calculator_allowed: payload.rules.calculator_allowed ?? false,
              fullscreen_required: payload.rules.fullscreen_required ?? true,
              auto_submit: payload.rules.auto_submit ?? true,
              resume_allowed: payload.rules.resume_allowed ?? false,
              retake_allowed: payload.rules.retake_allowed ?? false,
              question_review_allowed: payload.rules.question_review_allowed ?? true,
              tab_switch_detection: payload.rules.tab_switch_detection ?? true,
              fullscreen_exit_detection: payload.rules.fullscreen_exit_detection ?? true,
              copy_paste_block: payload.rules.copy_paste_block ?? true,
              right_click_block: payload.rules.right_click_block ?? true,
              devtools_detection_warning: payload.rules.devtools_detection_warning ?? true,
              multiple_login_prevention: payload.rules.multiple_login_prevention ?? true,
              single_device_session: payload.rules.single_device_session ?? true,
              ip_logging: payload.rules.ip_logging ?? true,
            },
          });
        }

        // Update Registration Config
        if (payload.registration) {
          await tx.mock_registrations.upsert({
            where: { mock_id: id },
            create: {
              mock_id: id,
              registration_required: payload.registration.registration_required ?? true,
              reg_open_date: payload.registration.reg_open_date || null,
              reg_close_date: payload.registration.reg_close_date || null,
              max_participants: payload.registration.max_participants || null,
              unlimited_participants: payload.registration.unlimited_participants ?? true,
              invitation_only: payload.registration.invitation_only ?? false,
              open_for_everyone: payload.registration.open_for_everyone ?? true,
            },
            update: {
              registration_required: payload.registration.registration_required ?? true,
              reg_open_date: payload.registration.reg_open_date || null,
              reg_close_date: payload.registration.reg_close_date || null,
              max_participants: payload.registration.max_participants || null,
              unlimited_participants: payload.registration.unlimited_participants ?? true,
              invitation_only: payload.registration.invitation_only ?? false,
              open_for_everyone: payload.registration.open_for_everyone ?? true,
            },
          });
        }

        // Sync Questions & Reservations atomically
        if (Array.isArray(payload.question_ids)) {
          const syncRes = await ReservationService.syncSessionQuestionsTx(tx, {
            sessionId: id,
            questionIds: payload.question_ids,
            userId: payload.updated_by,
            role: payload.user_role,
            sessionType: currentMock.session_type,
            sessionStatus: nextStatus,
          });
          await tx.mocks.update({
            where: { id },
            data: { total_marks: syncRes.totalMarks },
          });
        } else if (isTerminalOrReleasedStatus(nextStatus)) {
          const releaseReason =
            nextStatus === 'rejected'
              ? 'rejected_by_admin'
              : nextStatus === 'completed'
              ? 'session_completed'
              : 'session_cancelled';
          await ReservationService.releaseAllForSessionTx(tx, id, releaseReason);
        } else if (payload.status !== undefined) {
          await ReservationService.updateLockReasonForSessionTx(tx, id, nextStatus);
        }

        if (currentMock.session_type !== 'quiz' && payload.status && payload.status !== currentMock.status) {
          await tx.mock_workflows.create({
            data: {
              mock_id: id,
              from_status: currentMock.status,
              to_status: nextStatus,
              changed_by: payload.updated_by,
              user_role: payload.user_role,
              notes: `Session transitioned from ${currentMock.status} to ${nextStatus}.`,
            },
          });
        }

        return { sessionType: currentMock.session_type, nextStatus };
      },
      { timeout: 15000 }
    );

    if (
      updatedInfo.sessionType === 'quiz' &&
      ['scheduled', 'live'].includes(updatedInfo.nextStatus)
    ) {
      try {
        await QuizKeyService.ensureQuizKey(id);
      } catch (keyErr) {
        console.error('[MockService.updateMock] Quiz key generation error:', keyErr);
      }
    }

    return this.getMockById(id);
  }

  /**
   * Delete a session atomically, releasing all question reservations first.
   */
  static async deleteMock(id: string, userId: string, userRole: string) {
    await prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{ id: string; created_by: string | null; status: string }>
        >(Prisma.sql`
          SELECT id::text AS id, created_by::text AS created_by, status::text AS status
          FROM public.mocks
          WHERE id = ${id}::uuid
          FOR UPDATE
        `);
        const mock = rows[0];
        if (!mock) throw new ReservationNotFoundError('Session not found.');

        if (userRole === 'expert' && mock.created_by !== userId) {
          throw new ReservationForbiddenError('Forbidden: You can only delete your own sessions.');
        }

        if (['live'].includes(mock.status)) {
          throw new ReservationBadRequestError('Cannot delete an ongoing live session.');
        }

        await ReservationService.releaseAllForSessionTx(tx, id, 'session_deleted');
        await tx.mocks.delete({ where: { id } });
      },
      { timeout: 15000 }
    );

    return { success: true };
  }

  /**
   * Submit mock test for Admin review (Expert Action). Retains active question reservations.
   */
  static async submitMockForReview(id: string, expertId: string) {
    return await prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{ id: string; created_by: string | null; session_type: string; status: string }>
        >(Prisma.sql`
          SELECT id::text AS id, created_by::text AS created_by, session_type, status::text AS status
          FROM public.mocks
          WHERE id = ${id}::uuid
          FOR UPDATE
        `);
        const mock = rows[0];
        if (!mock) {
          throw new ReservationNotFoundError('Mock test not found.');
        }
        if (mock.created_by !== expertId) {
          throw new ReservationForbiddenError('Unauthorized to submit this mock.');
        }
        if (mock.session_type === 'quiz') {
          throw new ReservationConflictError(
            'Quiz sessions are direct-published and do not require administrative review.'
          );
        }
        if (!['draft', 'rejected', 'pending_review'].includes(mock.status)) {
          throw new ReservationConflictError(
            `Only draft or rejected mocks can be submitted for review. Current status: ${mock.status}`
          );
        }

        const qRows = await tx.mock_questions.findMany({
          where: { mock_id: id },
          orderBy: { question_order: 'asc' },
          select: { question_id: true },
        });
        const qIds = qRows.map((r) => r.question_id);

        if (qIds.length < 10) {
          throw new ReservationBadRequestError(
            `A minimum of 10 questions is required to submit a Mock session for review (Currently: ${qIds.length}).`
          );
        }

        // Re-sync/ensure reservations are held cleanly under pending_review lock
        await ReservationService.syncSessionQuestionsTx(tx, {
          sessionId: id,
          questionIds: qIds,
          userId: expertId,
          role: 'expert',
          sessionType: 'mock',
          sessionStatus: 'pending_review',
        });

        await tx.mocks.update({
          where: { id },
          data: {
            status: 'pending_review',
            rejection_reason: null,
            rejection_instruction: null,
            rejection_notes: null,
            updated_at: new Date(),
          },
        });

        await tx.mock_workflows.create({
          data: {
            mock_id: id,
            from_status: mock.status,
            to_status: 'pending_review',
            changed_by: expertId,
            user_role: 'expert',
            notes:
              mock.status === 'rejected'
                ? 'Resubmitted for Admin review after revisions.'
                : 'Submitted for Admin approval by expert.',
          },
        });

        return { status: 'success', newStatus: 'pending_review' as MockStatus };
      },
      { timeout: 15000 }
    );
  }

  /**
   * Approve an Expert-created mock test (Admin Action). Retains question reservations cleanly.
   */
  static async approveMock(id: string, adminId: string) {
    return await prisma.$transaction(
      async (tx) => {
        const mock = await tx.mocks.findUnique({
          where: { id },
          include: {
            mock_schedules: true,
            mock_questions: {
              include: {
                questions: {
                  select: { id: true, status: true, is_active: true }
                }
              }
            }
          },
        });
        if (!mock) throw new ReservationNotFoundError('Mock test not found.');

        if (mock.session_type === 'quiz') {
          throw new ReservationConflictError(
            'Quiz sessions are direct-published and do not require administrative approval.'
          );
        }

        if (!['pending_review', 'draft'].includes(mock.status)) {
          throw new ReservationConflictError(
            `Mock is not in a reviewable status. Current status: ${mock.status}`
          );
        }

        // Safety Invariant: Check attached questions
        const attachedQuestions = mock.mock_questions || [];
        const rejectedQuestions = attachedQuestions.filter(
          (mq) => mq.questions && mq.questions.status === 'rejected'
        );
        if (rejectedQuestions.length > 0) {
          throw new ReservationConflictError(
            `Cannot approve session: ${rejectedQuestions.length} attached question(s) are currently marked as Rejected. Please edit or replace rejected questions before approval.`
          );
        }

        // Auto-approve any attached questions in pending_review or draft state so live session has only approved questions
        const pendingQuestionIds = attachedQuestions
          .filter((mq) => mq.questions && ['pending_review', 'draft'].includes(mq.questions.status))
          .map((mq) => mq.question_id);

        if (pendingQuestionIds.length > 0) {
          await tx.questions.updateMany({
            where: { id: { in: pendingQuestionIds } },
            data: { status: 'approved', updated_at: new Date() },
          });
        }

        let newStatus: MockStatus = 'approved';
        if (mock.mock_schedules) {
          if (mock.mock_schedules.exam_type === 'instant') {
            newStatus = 'live';
          } else if (mock.scheduled_at) {
            newStatus = mock.scheduled_at.getTime() <= Date.now() ? 'live' : 'scheduled';
          } else {
            newStatus = 'scheduled';
          }
        } else if (mock.scheduled_at) {
          newStatus = mock.scheduled_at.getTime() <= Date.now() ? 'live' : 'scheduled';
        }

        await tx.mocks.update({
          where: { id },
          data: {
            status: newStatus as any,
            rejection_reason: null,
            rejection_instruction: null,
            rejection_priority: null,
            rejection_category: null,
            rejection_notes: null,
            published_at: new Date(),
            updated_at: new Date(),
          },
        });

        await ReservationService.updateLockReasonForSessionTx(tx, id, newStatus);

        await tx.mock_workflows.create({
          data: {
            mock_id: id,
            from_status: mock.status,
            to_status: newStatus,
            changed_by: adminId,
            user_role: 'admin',
            notes: `Admin approved mock test. Transitioned status to: ${newStatus}`,
          },
        });

        await tx.mock_reviews.create({
          data: {
            mock_id: id,
            reviewer_id: adminId,
            action: 'approved',
            comment: 'Admin approved mock test for platform usage.',
          },
        });

        return { status: 'success', newStatus };
      },
      { timeout: 15000 }
    );
  }

  /**
   * Reject an Expert-created mock test with mandatory feedback (Admin Action) and release all reserved questions.
   */
  static async rejectMock(
    id: string,
    adminId: string,
    feedback: {
      reason: string;
      instruction?: string;
      priority?: string;
      category?: string;
      notes?: string;
    }
  ) {
    if (!feedback?.reason || !feedback.reason.trim()) {
      throw new ReservationBadRequestError('Rejection reason is required.');
    }

    return await prisma.$transaction(
      async (tx) => {
        const mock = await tx.mocks.findUnique({ where: { id } });
        if (!mock) throw new ReservationNotFoundError('Mock test not found.');

        if (mock.session_type === 'quiz') {
          throw new ReservationConflictError(
            'Quiz sessions cannot be placed in the mock approval queue.'
          );
        }

        if (!['pending_review', 'draft'].includes(mock.status)) {
          throw new ReservationConflictError(
            `Mock is not in a reviewable status. Current status: ${mock.status}`
          );
        }

        const releasedCount = await ReservationService.releaseAllForSessionTx(
          tx,
          id,
          'rejected_by_admin'
        );

        await tx.mocks.update({
          where: { id },
          data: {
            status: 'rejected',
            rejection_reason: feedback.reason.trim(),
            rejection_instruction: feedback.instruction || null,
            rejection_priority: feedback.priority || 'Medium',
            rejection_category: feedback.category || 'General',
            rejection_notes: feedback.notes || null,
            updated_at: new Date(),
          },
        });

        await tx.mock_workflows.create({
          data: {
            mock_id: id,
            from_status: mock.status,
            to_status: 'rejected',
            changed_by: adminId,
            user_role: 'admin',
            notes: `Rejected by Admin. Reason: ${feedback.reason.trim()}. Released ${releasedCount} reserved question(s).`,
          },
        });

        await tx.mock_reviews.create({
          data: {
            mock_id: id,
            reviewer_id: adminId,
            action: 'rejected',
            comment: feedback.reason.trim(),
          },
        });

        return { status: 'success', newStatus: 'rejected' as MockStatus, releasedCount };
      },
      { timeout: 15000 }
    );
  }

  /**
   * Count of mocks waiting for Admin review.
   */
  static async getPendingApprovalsCount(): Promise<number> {
    return await prisma.mocks.count({
      where: {
        status: 'pending_review',
        session_type: 'mock',
      },
    });
  }
}
