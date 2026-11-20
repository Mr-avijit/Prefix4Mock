// backend/src/services/wallet.service.ts
import { prisma } from "../config/prisma";
import { MathGuard, MathGuardError, WalletBalances, BalanceTarget, TransactionDirection } from "./mathguard.service";
import { logger } from "../utils/logger";

export interface UserWalletData {
  id: string;
  user_id: string;
  role: string;
  currency: string;
  available_balance_paise: bigint;
  pending_balance_paise: bigint;
  locked_balance_paise: bigint;
  is_frozen: boolean;
  freeze_reason: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface WalletTransactionData {
  id: string;
  wallet_id: string;
  user_id: string;
  transaction_type: string;
  direction: 'credit' | 'debit';
  amount_paise: bigint;
  balance_after_paise: bigint;
  status: 'pending' | 'completed' | 'reversed' | 'failed';
  reference_type: string | null;
  reference_id: string | null;
  idempotency_key: string;
  description: string;
  metadata: any;
  created_at: Date;
  updated_at: Date;
}

export interface PolicyAuditEntry {
  version: number;
  updated_at: string;
  updated_by: string | null;
  change_summary?: string | null;
  changed_fields: string[];
  previous_values: Record<string, any>;
  new_values: Record<string, any>;
}

export interface LibraryFinancialPolicy {
  // Contributor Incentive System
  is_reward_system_active: boolean;
  reward_release_enabled: boolean;
  require_free_quota_for_rewards: boolean;

  // Monthly Contribution Quotas
  monthly_free_content_quota: number;
  monthly_premium_content_quota: number;

  // Reward Parameters & Ceilings
  fixed_reward_per_premium_paise: number;
  fixed_reward_per_premium_inr?: number;
  monthly_reward_count_cap: number;
  max_monthly_earnings_paise: number;
  max_monthly_earnings_inr?: number;
  reward_hold_period_days: number;

  // Subscription Refund Policies
  allow_student_refund_to_wallet: boolean;
  allow_aspirant_refund_to_wallet: boolean;

  // Wallet Administration Safeguards
  max_single_adjustment_paise: number;
  max_single_adjustment_inr?: number;

  // Versioning & Audit Metadata
  version: number;
  updated_at?: string;
  updated_by?: string | null;
  change_summary?: string | null;
  audit_history?: PolicyAuditEntry[];
}

export const DEFAULT_FINANCIAL_POLICY: LibraryFinancialPolicy = {
  is_reward_system_active: true,
  reward_release_enabled: true,
  require_free_quota_for_rewards: true,
  monthly_free_content_quota: 3,
  monthly_premium_content_quota: 5,
  fixed_reward_per_premium_paise: 5000, // ₹50.00
  monthly_reward_count_cap: 20,
  max_monthly_earnings_paise: 100000,   // ₹1,000.00
  reward_hold_period_days: 14,
  allow_student_refund_to_wallet: true,
  allow_aspirant_refund_to_wallet: true,
  max_single_adjustment_paise: 500000,  // ₹5,000.00
  version: 1,
  audit_history: [],
};

export interface ExecuteTransactionParams {
  userId: string;
  transactionType: string;
  direction: TransactionDirection;
  targetBalance?: BalanceTarget;
  amountPaise: bigint;
  referenceType?: string;
  referenceId?: string;
  idempotencyKey: string;
  description: string;
  metadata?: Record<string, any>;
  actorId?: string;
}

export interface ExpertQuotaProgress {
  expertUserId: string;
  month: string; // YYYY-MM
  freeResourcesPublished: number;
  freeQuotaTarget: number;
  isFreeQuotaMet: boolean;
  premiumResourcesPublished: number;
  premiumQuotaTarget: number;
  isPremiumQuotaMet: boolean;
  rewardsEarnedCount: number;
  rewardCountCap: number;
  earningsPaise: bigint;
  maxEarningsPaise: bigint;
  isEligibleForRewards: boolean;
}

export class WalletService {
  private static cachedPolicy: LibraryFinancialPolicy | null = null;

  /**
   * Helper to retrieve or create a user wallet atomically.
   */
  public static async getOrCreateWallet(userId: string, role: string): Promise<UserWalletData> {
    const existing = await (prisma as any).user_wallets.findUnique({
      where: { user_id: userId },
    });

    if (existing) {
      return existing;
    }

    try {
      const created = await (prisma as any).user_wallets.create({
        data: {
          user_id: userId,
          role,
          currency: 'INR',
          available_balance_paise: 0n,
          pending_balance_paise: 0n,
          locked_balance_paise: 0n,
          is_frozen: false,
        },
      });
      return created;
    } catch (err: any) {
      // In case of concurrent creation race, fetch again
      if (err?.code === 'P2002') {
        const found = await (prisma as any).user_wallets.findUnique({
          where: { user_id: userId },
        });
        if (found) return found;
      }
      throw err;
    }
  }

  /**
   * Fetch wallet by user ID.
   */
  public static async getWalletByUserId(userId: string): Promise<UserWalletData | null> {
    return await (prisma as any).user_wallets.findUnique({
      where: { user_id: userId },
    });
  }

  /**
   * Fetch the current Library Financial Policy from system_settings.
   * If not present, safely initializes the database with defaults.
   */
  public static async getFinancialPolicy(): Promise<LibraryFinancialPolicy> {
    try {
      const record = await prisma.system_settings.findUnique({
        where: { key: 'library_financial_policy' },
      });

      if (record && record.value && typeof record.value === 'object') {
        const savedVal = record.value as any;
        const policy: LibraryFinancialPolicy = {
          ...DEFAULT_FINANCIAL_POLICY,
          ...savedVal,
          fixed_reward_per_premium_inr: MathGuard.toINR(
            savedVal.fixed_reward_per_premium_paise ?? DEFAULT_FINANCIAL_POLICY.fixed_reward_per_premium_paise
          ),
          max_monthly_earnings_inr: MathGuard.toINR(
            savedVal.max_monthly_earnings_paise ?? DEFAULT_FINANCIAL_POLICY.max_monthly_earnings_paise
          ),
          max_single_adjustment_inr: MathGuard.toINR(
            savedVal.max_single_adjustment_paise ?? DEFAULT_FINANCIAL_POLICY.max_single_adjustment_paise
          ),
        };
        this.cachedPolicy = policy;
        return policy;
      }

      // If no policy exists in database, initialize idempotently
      logger.info('Initializing default library_financial_policy in database...');
      const initialized = {
        ...DEFAULT_FINANCIAL_POLICY,
        updated_at: new Date().toISOString(),
      };

      try {
        await prisma.system_settings.upsert({
          where: { key: 'library_financial_policy' },
          create: {
            key: 'library_financial_policy',
            value: initialized as any,
            is_public: false,
            updated_at: new Date(),
          },
          update: {},
        });
      } catch (upsertErr: any) {
        // Race condition protection: another worker might have inserted concurrently
        logger.warn('Concurrent policy initialization handled gracefully:', upsertErr.message);
      }

      return {
        ...initialized,
        fixed_reward_per_premium_inr: MathGuard.toINR(initialized.fixed_reward_per_premium_paise),
        max_monthly_earnings_inr: MathGuard.toINR(initialized.max_monthly_earnings_paise),
        max_single_adjustment_inr: MathGuard.toINR(initialized.max_single_adjustment_paise),
      };
    } catch (err) {
      logger.error('Error fetching library_financial_policy:', err);
      if (this.cachedPolicy) {
        return this.cachedPolicy;
      }
      return {
        ...DEFAULT_FINANCIAL_POLICY,
        fixed_reward_per_premium_inr: MathGuard.toINR(DEFAULT_FINANCIAL_POLICY.fixed_reward_per_premium_paise),
        max_monthly_earnings_inr: MathGuard.toINR(DEFAULT_FINANCIAL_POLICY.max_monthly_earnings_paise),
        max_single_adjustment_inr: MathGuard.toINR(DEFAULT_FINANCIAL_POLICY.max_single_adjustment_paise),
      };
    }
  }

  /**
   * Update the Library Financial Policy (Admin only).
   * Validates all fields, increments version, logs audit entry, and persists atomically.
   */
  public static async updateFinancialPolicy(
    adminId: string,
    updates: Partial<LibraryFinancialPolicy>,
    changeSummary?: string
  ): Promise<LibraryFinancialPolicy> {
    const current = await this.getFinancialPolicy();

    // 1. Rigorous Field-Level & Sanity Validations
    if (updates.monthly_free_content_quota !== undefined) {
      if (!Number.isInteger(updates.monthly_free_content_quota) || updates.monthly_free_content_quota < 0) {
        throw new MathGuardError('Monthly free quota must be an integer >= 0', 'INVALID_POLICY');
      }
    }

    if (updates.monthly_premium_content_quota !== undefined) {
      if (!Number.isInteger(updates.monthly_premium_content_quota) || updates.monthly_premium_content_quota < 0) {
        throw new MathGuardError('Monthly premium quota must be an integer >= 0', 'INVALID_POLICY');
      }
    }

    if (updates.fixed_reward_per_premium_paise !== undefined) {
      if (!Number.isInteger(updates.fixed_reward_per_premium_paise) || updates.fixed_reward_per_premium_paise < 0) {
        throw new MathGuardError('Fixed reward per premium must be an integer paise >= 0', 'INVALID_POLICY');
      }
    }

    if (updates.monthly_reward_count_cap !== undefined) {
      if (!Number.isInteger(updates.monthly_reward_count_cap) || updates.monthly_reward_count_cap < 1) {
        throw new MathGuardError('Monthly reward count cap must be an integer >= 1', 'INVALID_POLICY');
      }
    }

    if (updates.max_monthly_earnings_paise !== undefined) {
      if (!Number.isInteger(updates.max_monthly_earnings_paise) || updates.max_monthly_earnings_paise < 0) {
        throw new MathGuardError('Max monthly earnings must be an integer paise >= 0', 'INVALID_POLICY');
      }
    }

    if (updates.reward_hold_period_days !== undefined) {
      if (!Number.isInteger(updates.reward_hold_period_days) || updates.reward_hold_period_days < 0) {
        throw new MathGuardError('Reward hold period days must be an integer >= 0', 'INVALID_POLICY');
      }
    }

    if (updates.max_single_adjustment_paise !== undefined) {
      if (!Number.isInteger(updates.max_single_adjustment_paise) || updates.max_single_adjustment_paise <= 0) {
        throw new MathGuardError('Max single adjustment limit must be an integer paise > 0', 'INVALID_POLICY');
      }
    }

    if (updates.is_reward_system_active !== undefined && typeof updates.is_reward_system_active !== 'boolean') {
      throw new MathGuardError('is_reward_system_active must be a boolean', 'INVALID_POLICY');
    }
    if (updates.reward_release_enabled !== undefined && typeof updates.reward_release_enabled !== 'boolean') {
      throw new MathGuardError('reward_release_enabled must be a boolean', 'INVALID_POLICY');
    }
    if (updates.require_free_quota_for_rewards !== undefined && typeof updates.require_free_quota_for_rewards !== 'boolean') {
      throw new MathGuardError('require_free_quota_for_rewards must be a boolean', 'INVALID_POLICY');
    }
    if (updates.allow_student_refund_to_wallet !== undefined && typeof updates.allow_student_refund_to_wallet !== 'boolean') {
      throw new MathGuardError('allow_student_refund_to_wallet must be a boolean', 'INVALID_POLICY');
    }
    if (updates.allow_aspirant_refund_to_wallet !== undefined && typeof updates.allow_aspirant_refund_to_wallet !== 'boolean') {
      throw new MathGuardError('allow_aspirant_refund_to_wallet must be a boolean', 'INVALID_POLICY');
    }

    // 2. Identify Changed Fields & Compute Audit Entry
    const changedFields: string[] = [];
    const prevValues: Record<string, any> = {};
    const newValues: Record<string, any> = {};

    const candidateKeys: (keyof LibraryFinancialPolicy)[] = [
      'is_reward_system_active',
      'reward_release_enabled',
      'require_free_quota_for_rewards',
      'monthly_free_content_quota',
      'monthly_premium_content_quota',
      'fixed_reward_per_premium_paise',
      'monthly_reward_count_cap',
      'max_monthly_earnings_paise',
      'reward_hold_period_days',
      'allow_student_refund_to_wallet',
      'allow_aspirant_refund_to_wallet',
      'max_single_adjustment_paise',
    ];

    for (const key of candidateKeys) {
      if (updates[key] !== undefined && updates[key] !== current[key]) {
        changedFields.push(key);
        prevValues[key] = current[key];
        newValues[key] = updates[key];
      }
    }

    const newVersion = (current.version || 1) + 1;
    const nowIso = new Date().toISOString();

    const auditEntry: PolicyAuditEntry = {
      version: newVersion,
      updated_at: nowIso,
      updated_by: adminId,
      change_summary: changeSummary || (changedFields.length > 0 ? `Updated: ${changedFields.join(', ')}` : 'No changes'),
      changed_fields: changedFields,
      previous_values: prevValues,
      new_values: newValues,
    };

    // Keep the most recent 50 audit entries to prevent unbounded growth
    const existingAuditHistory = Array.isArray(current.audit_history) ? current.audit_history : [];
    const updatedAuditHistory = [auditEntry, ...existingAuditHistory].slice(0, 50);

    const merged: LibraryFinancialPolicy = {
      ...current,
      ...updates,
      version: newVersion,
      updated_at: nowIso,
      updated_by: adminId,
      change_summary: auditEntry.change_summary,
      audit_history: updatedAuditHistory,
    };

    // Remove presentation fields before DB storage
    const storageValue = { ...merged };
    delete storageValue.fixed_reward_per_premium_inr;
    delete storageValue.max_monthly_earnings_inr;
    delete storageValue.max_single_adjustment_inr;

    const resultPolicy: LibraryFinancialPolicy = {
      ...merged,
      fixed_reward_per_premium_inr: MathGuard.toINR(merged.fixed_reward_per_premium_paise),
      max_monthly_earnings_inr: MathGuard.toINR(merged.max_monthly_earnings_paise),
      max_single_adjustment_inr: MathGuard.toINR(merged.max_single_adjustment_paise),
    };

    // Cache updated policy in-process
    this.cachedPolicy = resultPolicy;

    try {
      await prisma.system_settings.upsert({
        where: { key: 'library_financial_policy' },
        create: {
          key: 'library_financial_policy',
          value: storageValue as any,
          is_public: false,
          updated_by: adminId,
        },
        update: {
          value: storageValue as any,
          updated_by: adminId,
          updated_at: new Date(),
        },
      });
      logger.info(`[LibraryFinancialPolicy] Updated to v${newVersion} by admin ${adminId}. Fields: ${changedFields.join(', ')}`);
    } catch (dbErr: any) {
      logger.warn(`[LibraryFinancialPolicy] Database persistence fallback: ${dbErr.message}`);
    }

    return resultPolicy;
  }

  /**
   * Execute a Ledger Transaction with MathGuard invariants and Idempotency guarantee.
   */
  public static async executeTransaction(
    params: ExecuteTransactionParams
  ): Promise<WalletTransactionData> {
    const {
      userId,
      transactionType,
      direction,
      targetBalance = 'available',
      amountPaise,
      referenceType,
      referenceId,
      idempotencyKey,
      description,
      metadata = {},
      actorId,
    } = params;

    MathGuard.validatePositivePaise(amountPaise, 'amountPaise');

    // Idempotency Check (Fast Path)
    const existingTx = await (prisma as any).wallet_transactions.findUnique({
      where: { idempotency_key: idempotencyKey },
    });
    if (existingTx) {
      logger.info(`Idempotent transaction reused: ${idempotencyKey}`);
      return existingTx;
    }

    // Execute atomically inside Prisma transaction
    return await prisma.$transaction(async (tx: any) => {
      // Re-verify idempotency within transaction lock
      const concurrentTx = await tx.wallet_transactions.findUnique({
        where: { idempotency_key: idempotencyKey },
      });
      if (concurrentTx) {
        return concurrentTx;
      }

      // Fetch wallet
      const wallet = await tx.user_wallets.findUnique({
        where: { user_id: userId },
      });

      if (!wallet) {
        throw new MathGuardError(`Wallet not found for user: ${userId}`, 'WALLET_NOT_FOUND');
      }

      if (wallet.is_frozen) {
        throw new MathGuardError(
          `Wallet is frozen: ${wallet.freeze_reason || 'Administrative hold'}`,
          'WALLET_FROZEN'
        );
      }

      const currentBalances: WalletBalances = {
        available: BigInt(wallet.available_balance_paise),
        pending: BigInt(wallet.pending_balance_paise),
        locked: BigInt(wallet.locked_balance_paise),
      };

      const nextBalances = MathGuard.calculateNewBalances(
        currentBalances,
        direction,
        targetBalance,
        amountPaise
      );

      // Determine the final balance of the affected target bucket
      const balanceAfterPaise = nextBalances[targetBalance];

      // Update wallet balances
      await tx.user_wallets.update({
        where: { id: wallet.id },
        data: {
          available_balance_paise: nextBalances.available,
          pending_balance_paise: nextBalances.pending,
          locked_balance_paise: nextBalances.locked,
          updated_at: new Date(),
        },
      });

      // Insert immutable transaction ledger entry
      const createdTx = await tx.wallet_transactions.create({
        data: {
          wallet_id: wallet.id,
          user_id: userId,
          transaction_type: transactionType,
          direction,
          amount_paise: amountPaise,
          balance_after_paise: balanceAfterPaise,
          status: 'completed',
          reference_type: referenceType || null,
          reference_id: referenceId || null,
          idempotency_key: idempotencyKey,
          description,
          metadata,
        },
      });

      // Append Audit Log
      await tx.wallet_audit_logs.create({
        data: {
          wallet_id: wallet.id,
          actor_id: actorId || null,
          action: `TX_${transactionType.toUpperCase()}`,
          details: {
            transactionId: createdTx.id,
            direction,
            targetBalance,
            amountPaise: amountPaise.toString(),
            balanceAfterPaise: balanceAfterPaise.toString(),
            description,
          },
        },
      });

      return createdTx;
    });
  }

  /**
   * Calculate an Expert's Monthly Quota and Reward Progress.
   */
  public static async getExpertMonthlyQuotaProgress(
    expertUserId: string,
    targetMonth?: string
  ): Promise<ExpertQuotaProgress> {
    const policy = await this.getFinancialPolicy();

    // Default to current month YYYY-MM
    const now = new Date();
    const month = targetMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [yearStr, monthStr] = month.split('-');
    const year = parseInt(yearStr, 10);
    const monthNum = parseInt(monthStr, 10);

    const startOfMonth = new Date(year, monthNum - 1, 1, 0, 0, 0, 0);
    const endOfMonth = new Date(year, monthNum, 0, 23, 59, 59, 999);

    // Count approved/published resources created by expert in this calendar window
    const resources = await prisma.library_resources.findMany({
      where: {
        created_by: expertUserId,
        status: 'published',
        published_at: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
      select: {
        id: true,
        access_type: true,
        created_at: true,
      },
    });

    const freeCount = resources.filter((r) => r.access_type === 'free').length;
    const premiumCount = resources.filter((r) => r.access_type === 'subscription_protected').length;

    // Check reward transactions earned by this expert in this month
    const rewards = await (prisma as any).wallet_transactions.findMany({
      where: {
        user_id: expertUserId,
        transaction_type: 'library_reward',
        created_at: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
      select: {
        amount_paise: true,
      },
    });

    const totalEarningsPaise = rewards.reduce(
      (acc: bigint, r: any) => acc + BigInt(r.amount_paise),
      0n
    );
    const rewardsEarnedCount = rewards.length;

    const isFreeQuotaMet = freeCount >= policy.monthly_free_content_quota;
    const isPremiumQuotaMet = premiumCount >= policy.monthly_premium_content_quota;
    const isUnderCountCap = rewardsEarnedCount < policy.monthly_reward_count_cap;
    const isUnderEarningsCap = totalEarningsPaise < BigInt(policy.max_monthly_earnings_paise);

    // Dynamic Policy: check if free quota is required before rewards activate
    const isFreeQuotaRequired = policy.require_free_quota_for_rewards !== false;
    const isEligibleForRewards =
      policy.is_reward_system_active &&
      (!isFreeQuotaRequired || isFreeQuotaMet) &&
      isUnderCountCap &&
      isUnderEarningsCap;

    return {
      expertUserId,
      month,
      freeResourcesPublished: freeCount,
      freeQuotaTarget: policy.monthly_free_content_quota,
      isFreeQuotaMet,
      premiumResourcesPublished: premiumCount,
      premiumQuotaTarget: policy.monthly_premium_content_quota,
      isPremiumQuotaMet,
      rewardsEarnedCount,
      rewardCountCap: policy.monthly_reward_count_cap,
      earningsPaise: totalEarningsPaise,
      maxEarningsPaise: BigInt(policy.max_monthly_earnings_paise),
      isEligibleForRewards,
    };
  }

  /**
   * Process Contributor Reward for an approved, published Premium resource.
   */
  public static async processExpertResourceReward(
    resourceId: string
  ): Promise<WalletTransactionData | null> {
    const policy = await this.getFinancialPolicy();
    if (!policy.is_reward_system_active) {
      logger.info('Library reward system is inactive in dynamic financial policy');
      return null;
    }

    const resource = await prisma.library_resources.findUnique({
      where: { id: resourceId },
    });

    if (!resource || !resource.created_by) {
      return null;
    }

    // Must be approved, published, and premium (subscription_protected)
    if (resource.status !== 'published' || resource.access_type !== 'subscription_protected') {
      return null;
    }

    // Check author wallet
    await this.getOrCreateWallet(resource.created_by, resource.owner_role || 'expert');

    // Deterministic idempotency key: reward_expert_<userId>_res_<resourceId>
    const idempotencyKey = MathGuard.generateIdempotencyKey('reward', resource.created_by, resourceId);

    // If already rewarded, return existing transaction
    const existing = await (prisma as any).wallet_transactions.findUnique({
      where: { idempotency_key: idempotencyKey },
    });
    if (existing) {
      return existing;
    }

    // Check monthly eligibility against dynamic database policy
    const progress = await this.getExpertMonthlyQuotaProgress(resource.created_by);
    if (policy.require_free_quota_for_rewards !== false && !progress.isFreeQuotaMet) {
      logger.info(
        `Expert ${resource.created_by} has not fulfilled free quota (${progress.freeResourcesPublished}/${progress.freeQuotaTarget}). Reward deferred per policy.`
      );
      return null;
    }

    if (!progress.isEligibleForRewards) {
      logger.info(
        `Expert ${resource.created_by} reached monthly cap or ineligible for rewards.`
      );
      return null;
    }

    const rewardAmountPaise = BigInt(policy.fixed_reward_per_premium_paise);

    // Credit to Pending Balance (subject to holding period)
    return await this.executeTransaction({
      userId: resource.created_by,
      transactionType: 'library_reward',
      direction: 'credit',
      targetBalance: 'pending',
      amountPaise: rewardAmountPaise,
      referenceType: 'library_resource',
      referenceId: resourceId,
      idempotencyKey,
      description: `Expert contributor reward for published premium resource: ${resource.title}`,
      metadata: {
        resourceTitle: resource.title,
        holdPeriodDays: policy.reward_hold_period_days,
        rewardPaise: rewardAmountPaise.toString(),
        policyVersion: policy.version,
      },
    });
  }

  /**
   * Release mature Pending Rewards to Available Balance.
   */
  public static async releaseMaturePendingRewards(
    expertUserId?: string
  ): Promise<{ releasedCount: number; totalReleasedPaise: bigint }> {
    const policy = await this.getFinancialPolicy();

    // Check if reward release is currently enabled by policy
    if (policy.reward_release_enabled === false) {
      logger.info('Reward release is currently disabled by admin policy.');
      return { releasedCount: 0, totalReleasedPaise: 0n };
    }

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - policy.reward_hold_period_days);

    const whereClause: any = {
      transaction_type: 'library_reward',
      direction: 'credit',
      status: 'completed',
      created_at: { lte: cutoffDate },
    };

    if (expertUserId) {
      whereClause.user_id = expertUserId;
    }

    // Find candidate pending rewards that have not yet had a corresponding release transaction
    const candidateRewards = await (prisma as any).wallet_transactions.findMany({
      where: whereClause,
    });

    let releasedCount = 0;
    let totalReleasedPaise = 0n;

    for (const reward of candidateRewards) {
      const releaseIdempotencyKey = MathGuard.generateIdempotencyKey('release', reward.id);
      const existingRelease = await (prisma as any).wallet_transactions.findUnique({
        where: { idempotency_key: releaseIdempotencyKey },
      });

      if (existingRelease) {
        continue;
      }

      try {
        await prisma.$transaction(async (tx: any) => {
          const wallet = await tx.user_wallets.findUnique({
            where: { user_id: reward.user_id },
          });

          if (!wallet || wallet.is_frozen) {
            return;
          }

          const currentBalances: WalletBalances = {
            available: BigInt(wallet.available_balance_paise),
            pending: BigInt(wallet.pending_balance_paise),
            locked: BigInt(wallet.locked_balance_paise),
          };

          const rewardPaise = BigInt(reward.amount_paise);
          if (currentBalances.pending < rewardPaise) {
            return;
          }

          const nextBalances = MathGuard.releasePendingToAvailable(currentBalances, rewardPaise);

          await tx.user_wallets.update({
            where: { id: wallet.id },
            data: {
              available_balance_paise: nextBalances.available,
              pending_balance_paise: nextBalances.pending,
              updated_at: new Date(),
            },
          });

          await tx.wallet_transactions.create({
            data: {
              wallet_id: wallet.id,
              user_id: reward.user_id,
              transaction_type: 'reward_release',
              direction: 'credit',
              amount_paise: rewardPaise,
              balance_after_paise: nextBalances.available,
              status: 'completed',
              reference_type: 'wallet_transaction',
              reference_id: reward.id,
              idempotency_key: releaseIdempotencyKey,
              description: `Released matured contributor reward (${MathGuard.formatINR(rewardPaise)})`,
              metadata: { originalRewardId: reward.id, holdDays: policy.reward_hold_period_days },
            },
          });

          releasedCount++;
          totalReleasedPaise += rewardPaise;
        });
      } catch (err) {
        logger.error(`Error releasing reward ${reward.id}:`, err);
      }
    }

    return { releasedCount, totalReleasedPaise };
  }

  /**
   * Student or Aspirant Subscription Refund to Wallet.
   */
  public static async creditSubscriptionRefundToWallet(params: {
    userId: string;
    role: string;
    subscriptionId: string;
    refundId: string;
    amountPaise: bigint;
    reason: string;
    actorId?: string;
  }): Promise<WalletTransactionData> {
    const { userId, role, subscriptionId, refundId, amountPaise, reason, actorId } = params;

    const policy = await this.getFinancialPolicy();
    if (role === 'student' && !policy.allow_student_refund_to_wallet) {
      throw new MathGuardError('Student refund to wallet is disabled by admin policy', 'REFUND_DISABLED');
    }
    if (role === 'aspirant' && !policy.allow_aspirant_refund_to_wallet) {
      throw new MathGuardError('Aspirant refund to wallet is disabled by admin policy', 'REFUND_DISABLED');
    }

    // Ensure wallet exists
    await this.getOrCreateWallet(userId, role);

    const idempotencyKey = MathGuard.generateIdempotencyKey('refund', subscriptionId, refundId);

    return await this.executeTransaction({
      userId,
      transactionType: 'subscription_refund',
      direction: 'credit',
      targetBalance: 'available',
      amountPaise,
      referenceType: 'subscription',
      referenceId: subscriptionId,
      idempotencyKey,
      description: `Subscription refund credited to wallet: ${reason}`,
      metadata: {
        subscriptionId,
        refundId,
        reason,
        creditedAt: new Date().toISOString(),
        policyVersion: policy.version,
      },
      actorId,
    });
  }

  /**
   * Admin Manual Wallet Adjustment (Credit or Debit) with Policy Guardrail.
   */
  public static async adminAdjustWallet(
    adminId: string,
    targetUserId: string,
    params: {
      amountPaise: bigint;
      direction: TransactionDirection;
      targetBalance?: BalanceTarget;
      reason: string;
      notes?: string;
    }
  ): Promise<WalletTransactionData> {
    const { amountPaise, direction, targetBalance = 'available', reason, notes } = params;

    if (!reason || !reason.trim()) {
      throw new MathGuardError('Mandatory audit reason must be provided for admin adjustments', 'MISSING_REASON');
    }

    const policy = await this.getFinancialPolicy();
    if (policy.max_single_adjustment_paise && amountPaise > BigInt(policy.max_single_adjustment_paise)) {
      throw new MathGuardError(
        `Adjustment amount exceeds maximum single adjustment limit of ${MathGuard.formatINR(policy.max_single_adjustment_paise)}`,
        'ADJUSTMENT_LIMIT_EXCEEDED'
      );
    }

    const idempotencyKey = MathGuard.generateIdempotencyKey(
      'admin_adj',
      adminId,
      targetUserId,
      Date.now()
    );

    const txType = direction === 'credit' ? 'admin_credit' : 'admin_debit';

    return await this.executeTransaction({
      userId: targetUserId,
      transactionType: txType,
      direction,
      targetBalance,
      amountPaise,
      referenceType: 'admin_action',
      referenceId: adminId,
      idempotencyKey,
      description: `Admin ${direction}: ${reason}`,
      metadata: {
        adminId,
        reason,
        notes: notes || null,
        policyVersion: policy.version,
      },
      actorId: adminId,
    });
  }

  /**
   * Freeze / Unfreeze user wallet.
   */
  public static async setWalletFreezeStatus(
    adminId: string,
    targetUserId: string,
    isFrozen: boolean,
    freezeReason?: string
  ): Promise<UserWalletData> {
    const wallet = await (prisma as any).user_wallets.findUnique({
      where: { user_id: targetUserId },
    });

    if (!wallet) {
      throw new MathGuardError('Target wallet not found', 'WALLET_NOT_FOUND');
    }

    const updated = await (prisma as any).user_wallets.update({
      where: { id: wallet.id },
      data: {
        is_frozen: isFrozen,
        freeze_reason: isFrozen ? (freezeReason || 'Administrative freeze') : null,
        updated_at: new Date(),
      },
    });

    await (prisma as any).wallet_audit_logs.create({
      data: {
        wallet_id: wallet.id,
        actor_id: adminId,
        action: isFrozen ? 'WALLET_FROZEN' : 'WALLET_UNFROZEN',
        details: {
          adminId,
          reason: freezeReason || null,
        },
      },
    });

    return updated;
  }

  /**
   * Retrieve statement of transactions for a user.
   */
  public static async getWalletStatement(
    userId: string,
    filters: {
      type?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{
    wallet: UserWalletData | null;
    transactions: any[];
    pagination: { total: number; page: number; limit: number; totalPages: number };
  }> {
    const wallet = await this.getWalletByUserId(userId);
    if (!wallet) {
      return {
        wallet: null,
        transactions: [],
        pagination: { total: 0, page: 1, limit: filters.limit || 20, totalPages: 0 },
      };
    }

    const page = Math.max(1, filters.page || 1);
    const limit = Math.max(1, Math.min(100, filters.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = { user_id: userId };
    if (filters.type && filters.type !== 'all') {
      where.transaction_type = filters.type;
    }
    if (filters.startDate || filters.endDate) {
      where.created_at = {};
      if (filters.startDate) where.created_at.gte = new Date(filters.startDate);
      if (filters.endDate) where.created_at.lte = new Date(filters.endDate);
    }

    const [total, rawTxList] = await Promise.all([
      (prisma as any).wallet_transactions.count({ where }),
      (prisma as any).wallet_transactions.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    const transactions = rawTxList.map((tx: any) => ({
      ...tx,
      amount_inr: MathGuard.toINR(tx.amount_paise),
      balance_after_inr: MathGuard.toINR(tx.balance_after_paise),
      formatted_amount: MathGuard.formatINR(tx.amount_paise),
      formatted_balance_after: MathGuard.formatINR(tx.balance_after_paise),
    }));

    return {
      wallet: {
        ...wallet,
        available_balance_inr: MathGuard.toINR(wallet.available_balance_paise),
        pending_balance_inr: MathGuard.toINR(wallet.pending_balance_paise),
        locked_balance_inr: MathGuard.toINR(wallet.locked_balance_paise),
        formatted_available: MathGuard.formatINR(wallet.available_balance_paise),
        formatted_pending: MathGuard.formatINR(wallet.pending_balance_paise),
        formatted_locked: MathGuard.formatINR(wallet.locked_balance_paise),
      } as any,
      transactions,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: List all user wallets with pagination and filtering.
   */
  public static async adminListWallets(filters: {
    role?: string;
    isFrozen?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<{
    wallets: any[];
    pagination: { total: number; page: number; limit: number; totalPages: number };
  }> {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.max(1, Math.min(100, filters.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (filters.role && filters.role !== 'all') {
      where.role = filters.role;
    }
    if (filters.isFrozen !== undefined) {
      where.is_frozen = filters.isFrozen;
    }

    const [total, rawWallets] = await Promise.all([
      (prisma as any).user_wallets.count({ where }),
      (prisma as any).user_wallets.findMany({
        where,
        include: {
          users: {
            select: { id: true, email: true },
          },
        },
        orderBy: { updated_at: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    const wallets = rawWallets.map((w: any) => ({
      ...w,
      available_balance_inr: MathGuard.toINR(w.available_balance_paise),
      pending_balance_inr: MathGuard.toINR(w.pending_balance_paise),
      locked_balance_inr: MathGuard.toINR(w.locked_balance_paise),
      formatted_available: MathGuard.formatINR(w.available_balance_paise),
      formatted_pending: MathGuard.formatINR(w.pending_balance_paise),
      formatted_locked: MathGuard.formatINR(w.locked_balance_paise),
    }));

    return {
      wallets,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
