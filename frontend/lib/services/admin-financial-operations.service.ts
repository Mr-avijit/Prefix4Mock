// frontend/lib/services/admin-financial-operations.service.ts
export class AdminFinancialOpsApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "AdminFinancialOpsApiError";
    this.status = status;
    this.code = code;
  }
}

export interface AdminFinancialOverviewData {
  generatedAt: string;
  readOnly: true;
  payoutExecutionActive: false;
  kycMutationsActive: false;
  partners: {
    total: number;
    active: number;
    paused: number;
    suspended: number;
    terminated: number;
  } | null;
  kycSummary: {
    visible: boolean;
    requiredCapability: "PAYOUT_KYC_VIEW";
    pendingReview: number | null;
    verified: number | null;
    rejected: number | null;
    unverified: number | null;
    bankVerified: number | null;
    bankPending: number | null;
  };
  recordedLedger: {
    available: boolean;
    totalEntries: number | null;
    totalEarnedPaise: string | null;
    statusBreakdown: {
      pending: { count: number; paise: string };
      available: { count: number; paise: string };
      reserved: { count: number; paise: string };
      paid: { count: number; paise: string };
      reversed: { count: number; paise: string };
      disputed: { count: number; paise: string };
    } | null;
  };
  reconciliationSummary: {
    available: boolean;
    openDiscrepanciesCount: number | null;
    criticalAlertsCount: number | null;
    lastRunAt: string | null;
    lastRunStatus: string | null;
  };
  policyReadiness: {
    totalPolicies: number;
    approvedPolicies: number;
    pendingReviewPolicies: number;
    allPoliciesLocked: boolean;
    commissionApprovalStatus: string;
    blockingReasons: string[];
  };
  unavailableData: string[];
}

export interface AdminPartnerLedgerDiscrepancyItem {
  code: string;
  severity: "critical" | "warning" | "info";
  entityType: string;
  recordRef: string;
  expectedCondition: string;
  actualCondition: string;
  detectedAt: string;
}

export interface AdminFinancialReconData {
  checkedAt: string;
  readOnly: true;
  autoRepairPerformed: false;
  partnerOptions: Array<{
    id: string;
    partnerCode: string;
    displayName: string;
    status: string;
  }>;
  selectedPartnerId: string | null;
  appliedFilters: {
    code: string;
    severity: string;
    from: string | null;
    to: string | null;
  };
  report: {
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
    discrepancies: AdminPartnerLedgerDiscrepancyItem[];
  } | null;
  filteredDiscrepancies: AdminPartnerLedgerDiscrepancyItem[];
  recentPersistedRuns: Array<{
    id: string;
    runType: string;
    status: string;
    earningsChecked: number;
    discrepanciesCount: number;
    criticalCount: number;
    warningCount: number;
    startedAt: string;
    completedAt: string | null;
  }>;
  unavailableData: string[];
}

export interface AdminFinancialPolicyItem {
  id: string;
  policyKey: string;
  title: string;
  category: string;
  categoryLabel: string;
  description: string;
  status: string;
  risk: string;
  currentConfiguredValue: string;
  recommendedValue: string;
  requiredReviewerRoles: string[];
  requiredApprovalCount: number;
  requiresExternalValidation: boolean;
  externalValidationType: string | null;
  parentPolicyIds: string[];
  childPolicyIds: string[];
  dependentFeatures: string[];
  blockingReason: string;
  approvalActionsEnabled: false;
}

export interface AdminFinancialPoliciesData {
  readOnly: true;
  total: number;
  approvedCount: number;
  items: AdminFinancialPolicyItem[];
}

export interface AdminKycWorkflowReadinessData {
  readOnly: true;
  mutationEndpointsActive: false;
  twoActorVerificationEnabled: true;
  optionModel: "OPTION_B_TWO_ACTOR_VERIFICATION";
  requiredCapabilities: {
    view: "PAYOUT_KYC_VIEW";
    verify: "PAYOUT_KYC_VERIFY";
    reveal: "PAYOUT_KYC_REVEAL";
  };
  policyBlockers: Array<{
    id: string;
    title: string;
    status: string;
    reason: string;
  }>;
  workflowStages: Array<{
    stage: number;
    name: string;
    capability: string;
    status: "active_read_only" | "blocked_by_policy";
    notes: string;
  }>;
}

export interface AdminFinancialAuditEventItem {
  id: string;
  category: "kyc" | "reconciliation" | "policy" | "payout";
  sourceTable: string;
  partnerId: string | null;
  partnerCode: string | null;
  entityRef: string;
  action: string;
  actorRole: string;
  transitionSummary: string | null;
  reasonOrNotes: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface AdminFinancialAuditHistoryData {
  readOnly: true;
  kycAuditIncluded: boolean;
  appliedFilters: {
    category: "all" | "kyc" | "reconciliation" | "policy" | "payout";
    partnerId: string | null;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: AdminFinancialAuditEventItem[];
  unavailableSources: string[];
}

export interface AdminPayoutListData {
  readOnly: true;
  mutationEndpointsActive: false;
  dbStatusConstraint: readonly string[];
  constraintNote: string;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: Array<{
    id: string;
    payoutNumber: string;
    partnerId: string;
    partnerCode: string | null;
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
    reviewedAt: string | null;
    settledAt: string | null;
    createdAt: string;
  }>;
  unavailableData: string[];
}

export type BillingVerificationStatus = "PASSED" | "FAILED" | "BLOCKED" | "NOT_VERIFIED";

export interface AdminBillingIntegrityFindingItem {
  code: string;
  severity: "critical" | "warning" | "info";
  entityType: "invoice" | "payment" | "refund" | "audit_log";
  recordRef: string;
  invoiceId: string | null;
  paymentId: string | null;
  expectedCondition: string;
  actualCondition: string;
  differencePaise: string;
  detectedAt: string;
}

export interface AdminBillingAuditStreamCheck {
  stream: string;
  tableName: string;
  status: BillingVerificationStatus;
  rowCount: number | null;
  latestEventAt: string | null;
  appendOnlyTriggerVerified: boolean | null;
  rlsEnabled: boolean | null;
  anomaliesDetected: number;
  notes: string;
}

export interface AdminBillingIntegrityInvoiceItem {
  id: string;
  invoiceNumber: string;
  planName: string;
  userRef: string;
  maskedEmail: string;
  paymentId: string | null;
  gateway: string | null;
  gatewayPaymentRef: string | null;
  paymentMethod: string | null;
  amountPaise: string;
  discountPaise: string;
  gstPaise: string;
  finalAmountPaise: string;
  refundedPaise: string;
  couponCode: string | null;
  invoiceStatus: string;
  paymentStatus: string | null;
  invoiceDate: string;
  integrityStatus: BillingVerificationStatus;
  findingCodes: string[];
  taxClassificationStatus: "BLOCKED" | "UNAVAILABLE";
}

export interface AdminBillingIntegrityData {
  generatedAt: string;
  readOnly: true;
  autoRepairPerformed: false;
  taxGovernanceStatus: "BLOCKED_PENDING_POLICY";
  taxGovernanceNote: string;
  summary: {
    overallStatus: BillingVerificationStatus;
    invoicesChecked: number;
    paymentsChecked: number;
    refundsChecked: number;
    healthyInvoices: number;
    flaggedInvoices: number;
    openFindingsCount: number;
    criticalCount: number;
    warningCount: number;
    infoCount: number;
    grossBilledPaise: string;
    totalRefundedPaise: string;
  };
  paymentRefundConsistency: {
    status: BillingVerificationStatus;
    paidPaymentsMissingInvoice: number;
    duplicateInvoicePaymentLinks: number;
    duplicateInvoiceNumbers: number;
    invoicePaymentMismatches: number;
    refundOverflows: number;
    refundStatusMismatches: number;
    refundReversalGaps: number | null;
  };
  auditIntegrity: {
    status: BillingVerificationStatus;
    streamsChecked: number;
    passedCount: number;
    failedCount: number;
    blockedCount: number;
    notVerifiedCount: number;
    totalAnomalies: number;
    checks: AdminBillingAuditStreamCheck[];
    findings: Array<{
      code: string;
      severity: "critical" | "warning" | "info";
      stream: string;
      recordRef: string;
      description: string;
    }>;
  };
  appliedFilters: {
    status: string;
    integrityStatus: string;
    findingCode: string;
    severity: string;
    search: string;
    page: number;
    limit: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  invoices: AdminBillingIntegrityInvoiceItem[];
  findings: AdminBillingIntegrityFindingItem[];
  unavailableData: string[];
}

export interface AdminSubscriptionRecoveryAlertItem {
  code: string;
  severity: "critical" | "warning" | "info";
  entityType: "payment" | "subscription" | "webhook" | "renewal";
  recordRef: string;
  userRef: string | null;
  expectedCondition: string;
  actualCondition: string;
  differencePaise: string;
  detectedAt: string;
}

export interface AdminPaymentLifecycleRowItem {
  id: string;
  orderRef: string;
  gatewayPaymentRef: string | null;
  gateway: string;
  userRef: string;
  maskedEmail: string;
  subscriptionId: string | null;
  subscriptionStatus: string | null;
  amountPaise: string;
  currency: string;
  paymentStatus: string;
  latestTransitionState: string | null;
  transitionCount: number;
  refundStatus: string | null;
  recoveryStatus: BillingVerificationStatus;
  alertCodes: string[];
  createdAt: string;
  paidAt: string | null;
}

export interface AdminWebhookTimelineItem {
  eventId: string;
  eventType: string;
  signatureValid: boolean;
  processed: boolean;
  jobStatus: string | null;
  attemptCount: number;
  hasError: boolean;
  receivedAt: string;
  processedAt: string | null;
}

export interface AdminSubscriptionOpsData {
  generatedAt: string;
  readOnly: true;
  autoRepairPerformed: false;
  manualMutationsBlocked: true;
  summary: {
    overallStatus: BillingVerificationStatus;
    automatedRecoveryStatus: "BLOCKED";
    paymentsChecked: number;
    subscriptionsChecked: number;
    webhooksChecked: number;
    transitionsChecked: number;
    refundsChecked: number;
    stuckPendingCount: number;
    missingWebhookCount: number;
    failedPaymentsCount: number;
    uncertainPaymentsCount: number;
    duplicateActiveSubsCount: number;
    openAlertsCount: number;
    criticalCount: number;
    warningCount: number;
  };
  appliedFilters: {
    status: string;
    severity: string;
    code: string;
    from: string | null;
    to: string | null;
    search: string;
    page: number;
    limit: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  alerts: AdminSubscriptionRecoveryAlertItem[];
  paymentLifecycles: AdminPaymentLifecycleRowItem[];
  webhookTimeline: AdminWebhookTimelineItem[];
  unavailableData: string[];
}

function mapStatusMessage(status: number, rawMessage?: string): string {
  if (status === 401) {
    return "Your session has expired or is unauthenticated. Please sign in again.";
  }
  if (status === 403) {
    return rawMessage || "Access denied. Required financial capability is missing.";
  }
  if (status === 429) {
    return "Too many financial operations requests. Please wait a moment and retry.";
  }
  if (status === 503) {
    return rawMessage || "Financial schema prerequisites are not yet ready.";
  }
  return rawMessage || "Unable to load financial operations data.";
}

async function fetchFinancialOpsJson<T>(
  path: string,
  options?: { signal?: AbortSignal }
): Promise<T> {
  const response = await fetch(path, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "application/json",
    },
    signal: options?.signal,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const rawMsg =
      typeof payload?.error === "string"
        ? payload.error
        : typeof payload?.message === "string"
          ? payload.message
          : undefined;
    throw new AdminFinancialOpsApiError(
      mapStatusMessage(response.status, rawMsg),
      response.status,
      typeof payload?.code === "string" ? payload.code : undefined
    );
  }

  return payload.data as T;
}

export async function fetchAdminFinancialOverview(options?: {
  signal?: AbortSignal;
}): Promise<AdminFinancialOverviewData> {
  return fetchFinancialOpsJson<AdminFinancialOverviewData>(
    "/api/admin/financial-operations/overview",
    options
  );
}

export async function fetchAdminFinancialReconciliation(
  params?: {
    partnerId?: string;
    code?: string;
    severity?: string;
    from?: string;
    to?: string;
  },
  options?: { signal?: AbortSignal }
): Promise<AdminFinancialReconData> {
  const qs = new URLSearchParams();
  if (params?.partnerId) qs.set("partnerId", params.partnerId);
  if (params?.code && params.code !== "all") qs.set("code", params.code);
  if (params?.severity && params.severity !== "all") qs.set("severity", params.severity);
  if (params?.from && params?.to) {
    qs.set("from", params.from);
    qs.set("to", params.to);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return fetchFinancialOpsJson<AdminFinancialReconData>(
    `/api/admin/financial-operations/reconciliation${suffix}`,
    options
  );
}

export async function fetchAdminFinancialPolicies(
  params?: {
    category?: string;
    status?: string;
    search?: string;
  },
  options?: { signal?: AbortSignal }
): Promise<AdminFinancialPoliciesData> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set("category", params.category);
  if (params?.status) qs.set("status", params.status);
  if (params?.search) qs.set("search", params.search);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return fetchFinancialOpsJson<AdminFinancialPoliciesData>(
    `/api/admin/financial-operations/policies${suffix}`,
    options
  );
}

export async function fetchAdminKycWorkflowReadiness(options?: {
  signal?: AbortSignal;
}): Promise<AdminKycWorkflowReadinessData> {
  return fetchFinancialOpsJson<AdminKycWorkflowReadinessData>(
    "/api/admin/financial-operations/kyc-readiness",
    options
  );
}

export async function fetchAdminFinancialAuditHistory(
  params?: {
    category?: "all" | "kyc" | "reconciliation" | "policy" | "payout";
    partnerId?: string;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal }
): Promise<AdminFinancialAuditHistoryData> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set("category", params.category);
  if (params?.partnerId) qs.set("partnerId", params.partnerId);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return fetchFinancialOpsJson<AdminFinancialAuditHistoryData>(
    `/api/admin/financial-operations/audit-history${suffix}`,
    options
  );
}

export async function fetchAdminFinancialPayouts(
  params?: {
    status?: string;
    partnerId?: string;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal }
): Promise<AdminPayoutListData> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.partnerId) qs.set("partnerId", params.partnerId);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return fetchFinancialOpsJson<AdminPayoutListData>(
    `/api/admin/financial-operations/payouts${suffix}`,
    options
  );
}

export async function fetchAdminFinancialBillingIntegrity(
  params?: {
    status?: string;
    integrityStatus?: string;
    findingCode?: string;
    severity?: string;
    search?: string;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal }
): Promise<AdminBillingIntegrityData> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== "all") qs.set("status", params.status);
  if (params?.integrityStatus && params.integrityStatus !== "all") {
    qs.set("integrityStatus", params.integrityStatus);
  }
  if (params?.findingCode && params.findingCode !== "all") qs.set("findingCode", params.findingCode);
  if (params?.severity && params.severity !== "all") qs.set("severity", params.severity);
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return fetchFinancialOpsJson<AdminBillingIntegrityData>(
    `/api/admin/financial-operations/billing-integrity${suffix}`,
    options
  );
}

export async function fetchAdminFinancialSubscriptionOps(
  params?: {
    status?: string;
    severity?: string;
    code?: string;
    from?: string;
    to?: string;
    search?: string;
    page?: number;
    limit?: number;
  },
  options?: { signal?: AbortSignal }
): Promise<AdminSubscriptionOpsData> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== "all") qs.set("status", params.status);
  if (params?.severity && params.severity !== "all") qs.set("severity", params.severity);
  if (params?.code && params.code !== "all") qs.set("code", params.code);
  if (params?.from && params?.to) {
    qs.set("from", params.from);
    qs.set("to", params.to);
  }
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return fetchFinancialOpsJson<AdminSubscriptionOpsData>(
    `/api/admin/financial-operations/subscription-lifecycle${suffix}`,
    options
  );
}
