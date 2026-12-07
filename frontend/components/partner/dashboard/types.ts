// frontend/components/partner/dashboard/types.ts

export type PartnerTab =
  | "overview"
  | "referrals"
  | "coupons"
  | "performance"
  | "earnings"
  | "profile";

export type PartnerAnalyticsRange = "7d" | "30d" | "90d" | "all";
export type PartnerAnalyticsGroupBy = "day" | "month";

export interface PartnerProfileData {
  id: string;
  partnerCode: string;
  displayName: string;
  contactEmail: string;
  contactPhone: string | null;
  sharePercentage: number;
  status: "active" | "paused" | "suspended" | "terminated";
  createdAt: string;
}

export interface PartnerCouponData {
  id: string;
  partner_id: string;
  coupon_id: string;
  assigned_at: string;
  coupon_code?: string;
  discount_type?: "percentage" | "fixed" | string;
  discount_value?: number;
  coupon_status?: "active" | "paused" | "expired" | "draft" | string;
  usage_limit?: number | null;
  per_user_limit?: number | null;
  starts_at?: string | null;
  ends_at?: string | null;
  times_redeemed?: number;
  max_discount?: number | string | null;
  minimum_order_value?: number | string | null;
  display_title?: string | null;
  campaign_name?: string | null;
}

export interface PartnerDashboardContextData {
  partner: PartnerProfileData;
  assignedCouponsCount: number;
  dashboardEligible: boolean;
  status: string;
  capabilities: {
    canViewCoupons: boolean;
    canViewEarnings: boolean;
  };
}

export interface PartnerAnalyticsCouponItem {
  couponId: string;
  couponCode: string;
  displayTitle: string | null;
  campaignName: string | null;
  status: string;
  discountType: string;
  discountValue: number;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  timesRedeemedLifetime: number;
  utilizationPercent: number | null;
  periodRedemptions: number;
  periodConfirmedPaidRedemptions: number;
  periodRefundedOrCancelledRedemptions: number;
}

export interface PartnerAnalyticsTrendBucket {
  bucket: string;
  clicks: number;
  uniqueVisitors: number;
  attributedSignups: number;
  couponRedemptions: number;
  paidAttributedOrders: number;
  refundedOrCancelledOrders: number;
}

export interface PartnerPerformanceSummaryData {
  partnerId: string;
  assignedCouponsCount: number;
  totalAttributedOrders: number;
  lifetimeEarnedPaise: string | null;
  pendingEarningsPaise: string | null;
  paidEarningsPaise: string | null;
  attributionOperational: boolean;
  earningsOperational?: boolean;
  dateRange?: {
    preset: "7d" | "30d" | "90d" | "all" | "custom";
    startAt: string | null;
    endAt: string;
    timezone: "UTC";
    groupBy: PartnerAnalyticsGroupBy;
  };
  readiness?: {
    referralTrackingReady: boolean;
    couponUsageReady: boolean;
    paymentAttributionReady: boolean;
    commissionPolicyApproved: boolean;
    qualifiedConversionRuleApproved: boolean;
    missingElements: string[];
    policyBlockers: string[];
    statusReason: string;
  };
  referralFunnel?: {
    totalClicks: number;
    uniqueVisitors: number | null;
    duplicateClicks: number | null;
    attributedSignups: number;
    pendingAttributions: number;
    invalidOrRevokedAttributions: number;
    clickToSignupRatePercent: number | null;
    uniqueVisitorToSignupRatePercent: number | null;
    conversionRateFormula: {
      numerator: "attributedSignups";
      denominator: "totalClicks";
    };
    qualifiedConversions: number | null;
    qualifiedConversionsUnavailableReason: string | null;
  };
  couponPerformance?: {
    assignedCount: number;
    activeCount: number;
    expiredCount: number;
    pausedOrInactiveCount: number;
    totalTimesRedeemedLifetime: number;
    periodUsageCount: number;
    periodConfirmedPaidUsageCount: number;
    periodRefundedOrCancelledCount: number;
    items: PartnerAnalyticsCouponItem[];
  };
  orderActivity?: {
    recordedAttributedPayments: number;
    paidOrders: number;
    refundedOrCancelledOrders: number;
    pendingOrFailedOrders: number;
    bySource: {
      partnerCoupon: number;
      referralAttribution: number;
      directAssignment: number;
    };
  };
  trends?: PartnerAnalyticsTrendBucket[];
}

export type PartnerEarningStatus =
  | "pending"
  | "available"
  | "reserved"
  | "paid"
  | "cancelled_refunded"
  | "reversed"
  | "disputed";

export interface PartnerEarningEventData {
  id: string;
  eventType: string;
  amountPaise: string;
  balanceBucket: string;
  balanceAfterPaise: string;
  reason: string;
  createdAt: string;
}

export interface PartnerEarningLedgerItemData {
  id: string;
  maskedPaymentRef: string;
  orderAmountPaise: string;
  discountAmountPaise: string;
  netRevenuePaise: string;
  sharePercentage: string;
  earnedAmountPaise: string;
  currency: string;
  attributionSource: string;
  status: PartnerEarningStatus;
  statusDescription: string;
  availableAt: string;
  createdAt: string;
  hasPayoutReservation: boolean;
  events: PartnerEarningEventData[];
}

export interface PartnerEarningsBalancesData {
  currency: "INR";
  recordedTotalPaise: string;
  pendingMaturityPaise: string;
  availableRecordedPaise: string;
  reservedPaise: string;
  paidPaise: string;
  reversedPaise: string;
  disputedPaise: string;
  outstandingClawbackPaise: string;
}

export interface PartnerLedgerDiscrepancyData {
  code: string;
  severity: "critical" | "warning" | "info";
  entityType: string;
  recordRef: string;
  partnerSafeRef: string;
  expectedCondition: string;
  actualCondition: string;
  detectedAt: string;
}

export interface PartnerLedgerReconciliationData {
  partnerId: string;
  partnerSafeRef: string;
  operational: boolean;
  readOnly: true;
  autoRepairPerformed: false;
  checkedAt: string;
  missingElements: string[];
  countsChecked: {
    earnings: number;
    events: number;
    payouts: number;
    reversals: number;
    clawbackAllocations: number;
  };
  discrepanciesCount: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  isClean: boolean;
  outstandingClawbackPaise: string;
  discrepancies: PartnerLedgerDiscrepancyData[];
}

export interface PartnerEarningsLedgerData {
  partnerId: string;
  ledgerOperational: boolean;
  policyBlocked: boolean;
  withdrawableBalanceAvailable: false;
  hasRecordedEntries: boolean;
  dateRange: {
    preset: "7d" | "30d" | "90d" | "all" | "custom";
    startAt: string | null;
    endAt: string;
    timezone: "UTC";
    groupBy: PartnerAnalyticsGroupBy;
  };
  filters: {
    status: PartnerEarningStatus | null;
  };
  policyStatus: {
    commissionPolicyApproved: boolean;
    blockedPolicies: string[];
    statusReason: string;
  };
  balances: PartnerEarningsBalancesData | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: PartnerEarningLedgerItemData[];
  reconciliation: PartnerLedgerReconciliationData;
}

export interface PartnerPayoutEligibilityBlockerData {
  code: string;
  category: string;
  severity: "blocking";
  message: string;
  ref?: string;
}

export interface PartnerPayoutEligibilityData {
  eligible: boolean;
  blocked: boolean;
  blockers: PartnerPayoutEligibilityBlockerData[];
  checkedAt: string;
  policyReadiness: {
    commissionApprovalStatus: string;
    approvedPoliciesCount: number;
    totalPoliciesCount: number;
    missingRequiredPolicies: string[];
    missingBdrs: string[];
    minThresholdConfigured: boolean;
    frequencyConfigured: boolean;
    tdsPolicyApproved: boolean;
  };
  kycReadiness: {
    profileExists: boolean;
    preferredMethod: "bank_transfer" | "upi" | null;
    maskedDestination: string | null;
    kycStatus: string | null;
    bankVerificationStatus: string | null;
    kycMutationAuthorized: boolean;
  };
  payoutReadiness: {
    operational: boolean;
    mutationEnabled: boolean;
    providerConfigured: boolean;
    migration0079Applied: boolean;
    rbacOperatorsReady: boolean;
    cryptoConfigured: boolean;
    partnerStatus: string | null;
    activePayoutId: string | null;
    availableRecordedCount: number;
    availableRecordedPaise: string | null;
    reservedRecordedPaise: string | null;
    disputedCount: number;
    outstandingClawbackPaise: string;
    openDiscrepanciesCount: number;
  };
}

export interface PartnerPayoutHistoryItemData {
  id: string;
  payoutNumber: string;
  status: string;
  payoutMethod: string;
  maskedDestination: string | null;
  currency: string;
  reservedEarningsPaise: string;
  clawbackOffsetPaise: string;
  grossAmountPaise: string;
  tdsRateBps: number;
  tdsPaise: string;
  netPayablePaise: string;
  failureReason: string | null;
  reviewedAt: string | null;
  settledAt: string | null;
  createdAt: string;
  updatedAt: string;
  timeline: Array<{
    id: string;
    action: string;
    actorRole: string;
    fromStatus: string | null;
    toStatus: string | null;
    reason: string | null;
    createdAt: string;
  }>;
}

export interface PartnerPayoutHistoryData {
  readOnly: true;
  remittanceAuthorized: false;
  remittanceBlockedReason: string;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: PartnerPayoutHistoryItemData[];
}
