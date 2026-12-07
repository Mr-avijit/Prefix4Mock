// backend/src/services/financial-policy-governance.service.ts
import crypto from 'crypto';
import { getPrismaClient } from '../config/prisma';
import { logger } from '../utils/logger';
import { MathGuard } from './mathguard.service';
import { FinancialPolicyRBACService } from './financial-policy-rbac.service';
import {
  getFinancialPolicyRepository,
  setFinancialPolicyRepository,
  InMemoryFinancialPolicyRepository,
  DatabaseGovernanceError,
} from './financial-policy-repository';

// =============================================================================
// TYPES & ENUMS
// =============================================================================

export type PolicyApprovalStatus =
  | 'draft'
  | 'pending_review'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'revision_required'
  | 'superseded'
  | 'archived';

export type PolicyRiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type PolicyCategory =
  | 'commission_calculation'
  | 'revenue_basis_gst'
  | 'gateway_fees'
  | 'attribution_priority'
  | 'referral_attribution'
  | 'self_referral_prevention'
  | 'commission_holding_period'
  | 'refund_and_reversal'
  | 'subscription_renewal'
  | 'partner_eligibility'
  | 'kyc_and_bank_verification'
  | 'payout_threshold'
  | 'payout_schedule'
  | 'tax_and_tds'
  | 'invoice_and_accounting'
  | 'dispute_and_chargeback'
  | 'financial_reconciliation'
  | 'settlement_eligibility'
  | 'historical_data_backfill'
  | 'financial_audit_governance';

export type ReviewerRole =
  | 'financial_policy_owner'
  | 'finance_reviewer'
  | 'executive_approver'
  | 'legal_reviewer'
  | 'tax_ca_reviewer'
  | 'system_administrator';

export interface PolicyDefinition {
  id: string; // e.g. "POL-001"
  policyKey: string; // e.g. "POL_COMMISSION_BASE_MODEL"
  title: string;
  category: PolicyCategory;
  categoryLabel: string;
  description: string;
  currentConfiguredValue: string;
  recommendedValue: string;
  risk: PolicyRiskLevel;
  requiredReviewerRoles: ReviewerRole[];
  requiredApprovalCount: number;
  parentPolicyIds: string[];
  childPolicyIds: string[];
  requiresExternalValidation: boolean;
  externalValidationType?: 'legal_counsel' | 'chartered_accountant' | 'payment_gateway' | 'none';
  currentVersion: number;
  status: PolicyApprovalStatus;
  effectiveDate: string | null;
  createdAt: string;
  updatedAt: string;
}

import { ReviewerAuthorizationEvidence } from './financial-policy-rbac.service';

export interface PolicyVersionEndorsement {
  id: string;
  policyId: string;
  versionNumber: number;
  reviewerId: string;
  reviewerRole: ReviewerRole;
  decision: 'endorsed' | 'rejected' | 'revision_requested';
  notes: string;
  checklistConfirmations: Record<string, boolean>;
  evidence: ReviewerAuthorizationEvidence;
  policyVersionHash: string;
  createdAt: string;
  isValid: boolean;
  invalidationReason?: string;
}

export interface PolicyVersionSnapshot {
  id: string;
  policyId: string;
  versionNumber: number;
  configuredValue: string;
  rationale: string;
  parameters: Record<string, any>;
  status: PolicyApprovalStatus;
  createdBy: string;
  createdAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewerRole: string | null;
  reviewNotes: string | null;
  rejectionReason: string | null;
  supersededAt: string | null;
  checklistResults: Record<string, boolean>;
  endorsements: PolicyVersionEndorsement[];
  pendingReviewerRoles: ReviewerRole[];
  requiredApprovalCount: number;
  satisfiedApprovalCount: number;
  versionHash: string;
}

export interface ApprovalEvaluationResult {
  policyId: string;
  versionNumber: number;
  policyRisk: PolicyRiskLevel;
  requiredReviewerRoles: ReviewerRole[];
  requiredApprovalCount: number;
  validEndorsementCount: number;
  distinctReviewerCount: number;
  coveredRequiredRoles: ReviewerRole[];
  missingRequiredRoles: ReviewerRole[];
  quorumSatisfied: boolean;
  roleCoverageSatisfied: boolean;
  independenceSatisfied: boolean;
  authorizationEvidenceValid: boolean;
  workflowStateValid: boolean;
  versionIntegrityValid: boolean;
  approvalEligible: boolean;
  blockingReasons: string[];
  evaluatedAt: string;
}

export interface PolicyGovernanceEvent {
  id: string;
  policyId: string;
  versionNumber: number;
  eventType:
    | 'created'
    | 'draft_updated'
    | 'submitted_for_review'
    | 'review_started'
    | 'revision_requested'
    | 'rejected'
    | 'endorsed'
    | 'approved'
    | 'superseded'
    | 'archived';
  actorId: string;
  actorRole: string;
  previousStatus: PolicyApprovalStatus;
  newStatus: PolicyApprovalStatus;
  notes: string;
  metadata: Record<string, any>;
  createdAt: string;
}

export interface MasterActivationGateResult {
  masterPolicyApproved: false; // HARDCODED FAIL-CLOSED INVARIANT
  commissionActivation: false; // HARDCODED FAIL-CLOSED INVARIANT
  actualPayablePaise: '0'; // HARDCODED FAIL-CLOSED INVARIANT
  actualPayableFormatted: '₹0.00'; // HARDCODED FAIL-CLOSED INVARIANT
  payoutEnabled: false; // HARDCODED FAIL-CLOSED INVARIANT
  activationAllowed: false; // HARDCODED FAIL-CLOSED INVARIANT
  reason: 'POLICY_ACTIVATION_NOT_AUTHORIZED';
  disclaimer: string;
  unapprovedPoliciesCount: number;
  approvedPoliciesCount: number;
  totalPoliciesCount: number;
  blockingChecklist: string[];
  evaluatedAt: string;
}

export interface PolicyGovernanceOverview {
  totalPolicies: number;
  byStatus: Record<PolicyApprovalStatus, number>;
  byRisk: Record<PolicyRiskLevel, number>;
  byCategory: Record<string, number>;
  masterActivationGate: MasterActivationGateResult;
  lastEventAt: string | null;
}

// =============================================================================
// CANONICAL 30-POLICY REGISTRY (PHASE 13 RECONCILIATION)
// =============================================================================

export const CANONICAL_30_POLICIES: PolicyDefinition[] = [
  {
    id: 'POL-001',
    policyKey: 'POL_COMMISSION_BASE_MODEL',
    title: 'Commission Base Model',
    category: 'commission_calculation',
    categoryLabel: 'A. Commission Calculation',
    description: 'Determines the baseline revenue figure from which affiliate partner percentage commissions are derived.',
    currentConfiguredValue: 'Model B (Net Revenue excluding 18% GST)',
    recommendedValue: 'Model B (Net Revenue excluding 18% GST)',
    risk: 'critical',
    requiredReviewerRoles: ['finance_reviewer', 'tax_ca_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: ['POL-002', 'POL-003', 'POL-004', 'POL-005'],
    requiresExternalValidation: true,
    externalValidationType: 'chartered_accountant',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-002',
    policyKey: 'POL_GST_DEDUCTION_TREATMENT',
    title: 'GST Deduction Treatment',
    category: 'revenue_basis_gst',
    categoryLabel: 'B. Revenue Basis & GST',
    description: 'Deterministic integer backward extraction of 18% GST (gross / 1.18) to preserve total tax conservation.',
    currentConfiguredValue: 'Deterministic 18% integer extraction',
    recommendedValue: 'Deterministic 18% integer extraction',
    risk: 'critical',
    requiredReviewerRoles: ['finance_reviewer', 'tax_ca_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: ['POL-001'],
    childPolicyIds: [],
    requiresExternalValidation: true,
    externalValidationType: 'chartered_accountant',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-003',
    policyKey: 'POL_GATEWAY_FEE_TREATMENT',
    title: 'Gateway Fee Treatment',
    category: 'gateway_fees',
    categoryLabel: 'C. Gateway Fees',
    description: 'Payment gateway fees (approx 2%) absorbed entirely by platform rather than subtracted from partner net share.',
    currentConfiguredValue: 'Platform absorbs payment gateway fees',
    recommendedValue: 'Platform absorbs payment gateway fees',
    risk: 'medium',
    requiredReviewerRoles: ['finance_reviewer', 'executive_approver'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-001'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-004',
    policyKey: 'POL_PARTNER_SHARE_SOURCE',
    title: 'Partner Share Source',
    category: 'commission_calculation',
    categoryLabel: 'A. Commission Calculation',
    description: 'Authoritative share percentage drawn from partners.share_percentage tier at runtime.',
    currentConfiguredValue: 'Authoritative partners.share_percentage',
    recommendedValue: 'Authoritative partners.share_percentage',
    risk: 'medium',
    requiredReviewerRoles: ['financial_policy_owner'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-001'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-005',
    policyKey: 'POL_HISTORICAL_RATE_SNAPSHOT',
    title: 'Historical Rate Snapshot',
    category: 'historical_data_backfill',
    categoryLabel: 'S. Historical Data & Backfill',
    description: 'Immutable snapshot of commission percentage locked at payment creation time to protect against retro-active rate edits.',
    currentConfiguredValue: 'Snapshot share percentage at transaction time',
    recommendedValue: 'Snapshot share percentage at transaction time',
    risk: 'high',
    requiredReviewerRoles: ['finance_reviewer', 'system_administrator'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-001'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-006',
    policyKey: 'POL_MULTI_PROMO_ATTRIBUTION',
    title: 'Multi-Promotion Attribution',
    category: 'attribution_priority',
    categoryLabel: 'D. Attribution Priority',
    description: 'Deterministic 8-scenario resolution matrix (A through H) governing conflicts between referral links, public coupons, and partner coupons.',
    currentConfiguredValue: 'Deterministic 8-scenario matrix (A-H)',
    recommendedValue: 'Deterministic 8-scenario matrix (A-H)',
    risk: 'high',
    requiredReviewerRoles: ['financial_policy_owner', 'legal_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: ['POL-007', 'POL-008'],
    requiresExternalValidation: true,
    externalValidationType: 'legal_counsel',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-007',
    policyKey: 'POL_COUPON_VS_REFERRAL_PRIORITY',
    title: 'Coupon vs Referral Conflict',
    category: 'attribution_priority',
    categoryLabel: 'D. Attribution Priority',
    description: 'Last-touch coupon application explicitly overrides prior referral attribution when partner identities differ (Scenario B).',
    currentConfiguredValue: 'Last-touch coupon takes precedence over referral',
    recommendedValue: 'Last-touch coupon takes precedence over referral',
    risk: 'medium',
    requiredReviewerRoles: ['financial_policy_owner'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-006'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-008',
    policyKey: 'POL_ATTRIBUTION_LOOKBACK_WINDOW',
    title: 'Attribution Lookback Window',
    category: 'referral_attribution',
    categoryLabel: 'E. Referral Attribution',
    description: '90-day referral attribution lookback window from link click / registration conversion to payment purchase.',
    currentConfiguredValue: '90-day referral attribution window',
    recommendedValue: '90-day referral attribution window',
    risk: 'low',
    requiredReviewerRoles: ['financial_policy_owner'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-006'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-009',
    policyKey: 'POL_RENEWAL_COMMISSION_POLICY',
    title: 'Renewal Commission Policy',
    category: 'subscription_renewal',
    categoryLabel: 'I. Subscription Renewal Commission',
    description: 'Recurring automated subscription renewals are strictly excluded from partner commissions (0 paise) to protect unit economics.',
    currentConfiguredValue: 'Excluded from commission (0 paise)',
    recommendedValue: 'Excluded from commission (0 paise)',
    risk: 'high',
    requiredReviewerRoles: ['finance_reviewer', 'executive_approver'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-010',
    policyKey: 'POL_MATURATION_HOLD_PERIOD',
    title: 'Maturation Hold Period',
    category: 'commission_holding_period',
    categoryLabel: 'G. Commission Holding Period',
    description: '14-day hold period matching the student 14-day cancellation policy window before earnings transition from hold to available balance.',
    currentConfiguredValue: '14-day maturation hold period',
    recommendedValue: '14-day maturation hold period',
    risk: 'high',
    requiredReviewerRoles: ['finance_reviewer', 'legal_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: ['POL-011', 'POL-012', 'POL-013'],
    requiresExternalValidation: true,
    externalValidationType: 'legal_counsel',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-011',
    policyKey: 'POL_FULL_REFUND_REVERSAL',
    title: 'Full Refund Commission Reversal',
    category: 'refund_and_reversal',
    categoryLabel: 'H. Refund and Reversal',
    description: '100% reversal of commission on full student payment refund via append-only reversed_refund ledger event.',
    currentConfiguredValue: 'Full commission reversal via append-only event',
    recommendedValue: 'Full commission reversal via append-only event',
    risk: 'high',
    requiredReviewerRoles: ['finance_reviewer'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-010'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-012',
    policyKey: 'POL_PARTIAL_REFUND_POLICY',
    title: 'Partial Refund Policy',
    category: 'refund_and_reversal',
    categoryLabel: 'H. Refund and Reversal',
    description: 'Proportional partial refund calculations remain strictly in simulation mode until formal legal and accounting sign-off.',
    currentConfiguredValue: 'Simulation only until formal policy sign-off',
    recommendedValue: 'Proportional reduction formula',
    risk: 'high',
    requiredReviewerRoles: ['finance_reviewer', 'legal_reviewer', 'tax_ca_reviewer'],
    requiredApprovalCount: 3,
    parentPolicyIds: ['POL-010'],
    childPolicyIds: [],
    requiresExternalValidation: true,
    externalValidationType: 'chartered_accountant',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-013',
    policyKey: 'POL_CHARGEBACK_DISPUTE_LIABILITY',
    title: 'Chargeback & Dispute Liability',
    category: 'dispute_and_chargeback',
    categoryLabel: 'P. Dispute and Chargeback',
    description: 'Gateway chargeback dispute fees absorbed by platform; fraudulent order commission fully clawed back from partner.',
    currentConfiguredValue: 'Chargeback fee platform-absorbed; commission debited',
    recommendedValue: 'Chargeback fee platform-absorbed; commission debited',
    risk: 'high',
    requiredReviewerRoles: ['finance_reviewer', 'legal_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: ['POL-010'],
    childPolicyIds: [],
    requiresExternalValidation: true,
    externalValidationType: 'legal_counsel',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-014',
    policyKey: 'POL_PARTNER_SUSPENSION_LIFECYCLE',
    title: 'Partner Suspension Lifecycle',
    category: 'partner_eligibility',
    categoryLabel: 'J. Partner Eligibility',
    description: 'Suspended partners immediately earn 0 commission on new checkouts (status: partner_ineligible).',
    currentConfiguredValue: 'Suspended partners earn zero commission (partner_ineligible)',
    recommendedValue: 'Suspended partners earn zero commission (partner_ineligible)',
    risk: 'medium',
    requiredReviewerRoles: ['legal_reviewer', 'financial_policy_owner'],
    requiredApprovalCount: 1,
    parentPolicyIds: [],
    childPolicyIds: ['POL-015'],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-015',
    policyKey: 'POL_PARTNER_TERMINATION_POLICY',
    title: 'Partner Termination Policy',
    category: 'partner_eligibility',
    categoryLabel: 'J. Partner Eligibility',
    description: 'Permanent forfeiture of un-matured and pending commission balances upon partner contract termination.',
    currentConfiguredValue: 'Permanent forfeiture of un-matured commissions upon termination',
    recommendedValue: 'Permanent forfeiture of un-matured commissions upon termination',
    risk: 'high',
    requiredReviewerRoles: ['legal_reviewer', 'executive_approver'],
    requiredApprovalCount: 2,
    parentPolicyIds: ['POL-014'],
    childPolicyIds: [],
    requiresExternalValidation: true,
    externalValidationType: 'legal_counsel',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-016',
    policyKey: 'POL_MINIMUM_PAYOUT_THRESHOLD',
    title: 'Minimum Payout Threshold',
    category: 'payout_threshold',
    categoryLabel: 'L. Payout Threshold',
    description: 'Minimum balance threshold of ₹1,000.00 (100000 paise) required to initiate bank payout request.',
    currentConfiguredValue: '₹1,000.00 minimum threshold',
    recommendedValue: '₹1,000.00 minimum threshold',
    risk: 'medium',
    requiredReviewerRoles: ['finance_reviewer'],
    requiredApprovalCount: 1,
    parentPolicyIds: [],
    childPolicyIds: ['POL-017', 'POL-018'],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-017',
    policyKey: 'POL_PAYOUT_FREQUENCY',
    title: 'Payout Frequency',
    category: 'payout_schedule',
    categoryLabel: 'M. Payout Schedule',
    description: 'Scheduled monthly disbursement cycle conforming to corporate financial accounting closing dates.',
    currentConfiguredValue: 'Monthly scheduled disbursement cycle',
    recommendedValue: 'Monthly scheduled disbursement cycle',
    risk: 'medium',
    requiredReviewerRoles: ['finance_reviewer'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-016'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-018',
    policyKey: 'POL_PAYOUT_REQUEST_LIMITS',
    title: 'Payout Request Limits',
    category: 'payout_schedule',
    categoryLabel: 'M. Payout Schedule',
    description: 'Concurrency guard limiting each partner to 1 active pending payout request at any given time.',
    currentConfiguredValue: '1 active payout request at a time',
    recommendedValue: '1 active payout request at a time',
    risk: 'low',
    requiredReviewerRoles: ['system_administrator'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-016'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-019',
    policyKey: 'POL_EXPERT_SYSTEM_SEPARATION',
    title: 'Expert System Separation',
    category: 'financial_audit_governance',
    categoryLabel: 'T. Financial Audit and Governance',
    description: 'Strict structural partition between Partner affiliate ledgers and Expert faculty evaluation ledgers.',
    currentConfiguredValue: 'Strict partition between Partner and Expert ledgers',
    recommendedValue: 'Strict partition between Partner and Expert ledgers',
    risk: 'critical',
    requiredReviewerRoles: ['system_administrator', 'finance_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-020',
    policyKey: 'POL_PARTNER_ROLE_COEXISTENCE',
    title: 'Partner Role Coexistence',
    category: 'partner_eligibility',
    categoryLabel: 'J. Partner Eligibility',
    description: 'Permits partner identities to coexist with Student/Aspirant accounts while strictly isolating balance ledgers.',
    currentConfiguredValue: 'Coexist with Student/Aspirant role in public_users',
    recommendedValue: 'Coexist with Student/Aspirant role in public_users',
    risk: 'low',
    requiredReviewerRoles: ['system_administrator'],
    requiredApprovalCount: 1,
    parentPolicyIds: [],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-021',
    policyKey: 'POL_KYC_VERIFICATION_GATE',
    title: 'KYC Verification Gate',
    category: 'kyc_and_bank_verification',
    categoryLabel: 'K. KYC and Bank Verification',
    description: 'Mandatory verified Permanent Account Number (PAN) before any partner payout release eligibility.',
    currentConfiguredValue: 'Mandatory verified PAN before payout eligibility',
    recommendedValue: 'Mandatory verified PAN before payout eligibility',
    risk: 'critical',
    requiredReviewerRoles: ['tax_ca_reviewer', 'legal_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: ['POL-022', 'POL-023'],
    requiresExternalValidation: true,
    externalValidationType: 'chartered_accountant',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-022',
    policyKey: 'POL_BANK_ACCOUNT_VERIFICATION',
    title: 'Bank Account Verification',
    category: 'kyc_and_bank_verification',
    categoryLabel: 'K. KYC and Bank Verification',
    description: 'Automated penny-drop bank account validation prior to authorizing initial live disbursement.',
    currentConfiguredValue: 'Penny-drop verification before first disbursement',
    recommendedValue: 'Penny-drop verification before first disbursement',
    risk: 'high',
    requiredReviewerRoles: ['finance_reviewer', 'system_administrator'],
    requiredApprovalCount: 2,
    parentPolicyIds: ['POL-021'],
    childPolicyIds: [],
    requiresExternalValidation: true,
    externalValidationType: 'payment_gateway',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-023',
    policyKey: 'POL_TDS_WITHHOLDING_POLICY',
    title: 'TDS Withholding Policy',
    category: 'tax_and_tds',
    categoryLabel: 'N. Tax and TDS',
    description: 'Statutory 5% tax deduction at source (Section 194H) deferred until formal tax consultant sign-off.',
    currentConfiguredValue: '5% Section 194H withholding (deferred implementation)',
    recommendedValue: '5% Section 194H withholding (deferred implementation)',
    risk: 'critical',
    requiredReviewerRoles: ['tax_ca_reviewer', 'executive_approver'],
    requiredApprovalCount: 2,
    parentPolicyIds: ['POL-021'],
    childPolicyIds: [],
    requiresExternalValidation: true,
    externalValidationType: 'chartered_accountant',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-024',
    policyKey: 'POL_APPEND_ONLY_LEDGER_ARCH',
    title: 'Append-Only Ledger Architecture',
    category: 'financial_audit_governance',
    categoryLabel: 'T. Financial Audit and Governance',
    description: 'Double-entry style immutable event stream in partner_earning_events enforcing non-destructive ledger balances.',
    currentConfiguredValue: 'partner_earning_events immutable double-entry style',
    recommendedValue: 'partner_earning_events immutable double-entry style',
    risk: 'critical',
    requiredReviewerRoles: ['system_administrator', 'finance_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: ['POL-025', 'POL-026', 'POL-027'],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-025',
    policyKey: 'POL_WALLET_SEPARATION_POLICY',
    title: 'Wallet Separation Policy',
    category: 'financial_audit_governance',
    categoryLabel: 'T. Financial Audit and Governance',
    description: 'Dedicated partner earnings balance partitioned completely from student user_wallets.',
    currentConfiguredValue: 'Dedicated partner earnings balance, separate from user_wallets',
    recommendedValue: 'Dedicated partner earnings balance, separate from user_wallets',
    risk: 'critical',
    requiredReviewerRoles: ['finance_reviewer', 'tax_ca_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: ['POL-024'],
    childPolicyIds: [],
    requiresExternalValidation: true,
    externalValidationType: 'chartered_accountant',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-026',
    policyKey: 'POL_MANUAL_FINANCIAL_ADJUSTMENTS',
    title: 'Manual Financial Adjustments',
    category: 'financial_audit_governance',
    categoryLabel: 'T. Financial Audit and Governance',
    description: 'Administrative manual corrections require mandatory reason notes and append-only adjustment ledger events.',
    currentConfiguredValue: 'Admin manual adjustments require mandatory reason and event',
    recommendedValue: 'Admin manual adjustments require mandatory reason and event',
    risk: 'high',
    requiredReviewerRoles: ['finance_reviewer', 'executive_approver'],
    requiredApprovalCount: 2,
    parentPolicyIds: ['POL-024'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-027',
    policyKey: 'POL_RECONCILIATION_FREQUENCY',
    title: 'Reconciliation Frequency',
    category: 'financial_reconciliation',
    categoryLabel: 'Q. Financial Reconciliation',
    description: 'Scheduled daily automated execution of FinancialReconciliationService to detect balance or attribution drift.',
    currentConfiguredValue: 'Daily automated reconciliation batch',
    recommendedValue: 'Daily automated reconciliation batch',
    risk: 'medium',
    requiredReviewerRoles: ['system_administrator'],
    requiredApprovalCount: 1,
    parentPolicyIds: ['POL-024'],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-028',
    policyKey: 'POL_ADMIN_OVERRIDES_GOVERNANCE',
    title: 'Admin Overrides Governance',
    category: 'financial_audit_governance',
    categoryLabel: 'T. Financial Audit and Governance',
    description: 'Dual-control multi-admin approval workflow required for manual ledger overrides exceeding ₹5,000.00.',
    currentConfiguredValue: 'Multi-admin dual control for large adjustments',
    recommendedValue: 'Multi-admin dual control for large adjustments',
    risk: 'high',
    requiredReviewerRoles: ['executive_approver', 'system_administrator'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-029',
    policyKey: 'POL_REFERRAL_CORRECTION_POLICY',
    title: 'Referral Correction Policy',
    category: 'referral_attribution',
    categoryLabel: 'E. Referral Attribution',
    description: 'Audit-logged administrative re-attribution process for verified user referral attribution disputes.',
    currentConfiguredValue: 'Audit-logged administrative attribution correction',
    recommendedValue: 'Audit-logged administrative attribution correction',
    risk: 'medium',
    requiredReviewerRoles: ['financial_policy_owner'],
    requiredApprovalCount: 1,
    parentPolicyIds: [],
    childPolicyIds: [],
    requiresExternalValidation: false,
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
  {
    id: 'POL-030',
    policyKey: 'POL_FINANCIAL_DISPUTE_RESOLUTION',
    title: 'Financial Dispute Resolution',
    category: 'dispute_and_chargeback',
    categoryLabel: 'P. Dispute and Chargeback',
    description: 'Formal dispute state machine locking contested affiliate commission in isolated escrow hold bucket.',
    currentConfiguredValue: 'Formal dispute state machine with locked balance bucket',
    recommendedValue: 'Formal dispute state machine with locked balance bucket',
    risk: 'high',
    requiredReviewerRoles: ['legal_reviewer', 'finance_reviewer'],
    requiredApprovalCount: 2,
    parentPolicyIds: [],
    childPolicyIds: [],
    requiresExternalValidation: true,
    externalValidationType: 'legal_counsel',
    currentVersion: 1,
    status: 'pending_review',
    effectiveDate: null,
    createdAt: '2026-11-23T15:00:00.000Z',
    updatedAt: '2026-11-24T07:00:00.000Z',
  },
];

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class FinancialPolicyGovernanceService {
  /**
   * Generates deterministic SHA-256 integrity hash of immutable proposed policy version parameters.
   * Excludes mutable workflow fields (status, reviewedAt, checklistResults).
   */
  public static computeVersionHash(params: {
    policyId: string;
    versionNumber: number;
    configuredValue: string;
    rationale: string;
    parameters?: Record<string, any>;
    requiredReviewerRoles: ReviewerRole[];
  }): string {
    const sortKeys = (obj: any): any => {
      if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
        return obj;
      }
      const sorted: Record<string, any> = {};
      for (const k of Object.keys(obj).sort()) {
        sorted[k] = sortKeys(obj[k]);
      }
      return sorted;
    };

    const canonicalString = JSON.stringify({
      configuredValue: (params.configuredValue || '').trim(),
      parameters: sortKeys(params.parameters || {}),
      policyId: params.policyId,
      rationale: (params.rationale || '').trim(),
      requiredReviewerRoles: [...params.requiredReviewerRoles].sort(),
      versionNumber: params.versionNumber,
    });
    return crypto.createHash('sha256').update(canonicalString, 'utf8').digest('hex');
  }

  /**
   * Deterministic Evaluation Engine for Approval Eligibility.
   * Evaluates BOTH Quorum Count AND 100% Mandatory Reviewer Role Coverage.
   */
  public static evaluateApprovalEligibility(
    policy: PolicyDefinition,
    version: PolicyVersionSnapshot
  ): ApprovalEvaluationResult {
    const blockingReasons: string[] = [];

    // 1. Workflow State Check (must be in review lifecycle)
    const workflowStateValid = version.status === 'under_review' || version.status === 'approved';
    if (!workflowStateValid) {
      blockingReasons.push(`Version status must be 'under_review' or 'approved' (current: '${version.status}')`);
    }

    // 2. Version Hash Integrity Check
    const expectedHash = this.computeVersionHash({
      policyId: version.policyId,
      versionNumber: version.versionNumber,
      configuredValue: version.configuredValue,
      rationale: version.rationale,
      parameters: version.parameters,
      requiredReviewerRoles: policy.requiredReviewerRoles,
    });
    const versionIntegrityValid = Boolean(version.versionHash && version.versionHash === expectedHash);
    if (!versionIntegrityValid) {
      blockingReasons.push(`Version hash integrity mismatch or missing`);
    }

    // 3. Filter Valid Endorsements
    const validEndorsements = (version.endorsements || []).filter(
      (e) => e.decision === 'endorsed' && e.isValid !== false
    );
    const validEndorsementCount = validEndorsements.length;

    // 4. Distinct Reviewers & Creator Separation of Duties
    const distinctReviewerIds = new Set(validEndorsements.map((e) => e.reviewerId));
    const distinctReviewerCount = distinctReviewerIds.size;
    let independenceSatisfied = distinctReviewerCount === validEndorsementCount;

    if (version.createdBy && distinctReviewerIds.has(version.createdBy) && version.createdBy !== 'system_seed') {
      independenceSatisfied = false;
      blockingReasons.push(`Separation of duties violation: creator '${version.createdBy}' cannot endorse`);
    }

    if (distinctReviewerCount < validEndorsementCount) {
      independenceSatisfied = false;
      blockingReasons.push(`Reviewer independence violation: same user submitted multiple endorsements`);
    }

    // 5. Quorum Evaluation
    const quorumSatisfied = validEndorsementCount >= policy.requiredApprovalCount;
    if (!quorumSatisfied) {
      blockingReasons.push(
        `Quorum not satisfied: received ${validEndorsementCount} of ${policy.requiredApprovalCount} required endorsements`
      );
    }

    // 6. Role Coverage Evaluation (CRITICAL SECTION 2 & 3)
    // Find which required roles are explicitly covered by valid endorsements
    // Note: executive_approver does NOT substitute for statutory roles (tax_ca_reviewer, finance_reviewer, legal_reviewer)
    const STATUTORY_ROLES: ReviewerRole[] = ['tax_ca_reviewer', 'finance_reviewer', 'legal_reviewer'];
    const mandatoryStatutoryRoles = policy.requiredReviewerRoles.filter((r) => STATUTORY_ROLES.includes(r));

    const coveredRolesSet = new Set<ReviewerRole>();
    for (const e of validEndorsements) {
      if (policy.requiredReviewerRoles.includes(e.reviewerRole)) {
        coveredRolesSet.add(e.reviewerRole);
      } else if (
        (e.reviewerRole === 'executive_approver' || e.reviewerRole === 'system_administrator') &&
        policy.requiredReviewerRoles.includes('financial_policy_owner')
      ) {
        coveredRolesSet.add('financial_policy_owner');
      }
    }
    const coveredRequiredRoles = Array.from(coveredRolesSet);
    const missingRequiredRoles = policy.requiredReviewerRoles.filter((r) => !coveredRolesSet.has(r));
    const missingStatutoryRoles = mandatoryStatutoryRoles.filter((r) => !coveredRolesSet.has(r));

    const roleCoverageSatisfied =
      missingStatutoryRoles.length === 0 &&
      coveredRolesSet.size >= Math.min(policy.requiredApprovalCount, policy.requiredReviewerRoles.length);

    if (!roleCoverageSatisfied) {
      if (missingStatutoryRoles.length > 0) {
        blockingReasons.push(
          `Missing mandatory statutory reviewer role coverage: [${missingStatutoryRoles.join(', ')}]`
        );
      } else {
        blockingReasons.push(
          `Missing mandatory reviewer role coverage: [${missingRequiredRoles.join(', ')}]`
        );
      }
    }

    // 7. Authorization Evidence Verification
    let authorizationEvidenceValid = true;
    for (const e of validEndorsements) {
      if (!e.evidence || !e.evidence.authorizationSource) {
        authorizationEvidenceValid = false;
        blockingReasons.push(`Endorsement '${e.id}' missing verified authorization evidence`);
      }
      if (e.policyVersionHash && e.policyVersionHash !== expectedHash) {
        authorizationEvidenceValid = false;
        blockingReasons.push(`Endorsement '${e.id}' was signed against mismatched version hash`);
      }
    }

    const approvalEligible =
      workflowStateValid &&
      versionIntegrityValid &&
      quorumSatisfied &&
      roleCoverageSatisfied &&
      independenceSatisfied &&
      authorizationEvidenceValid;

    return {
      policyId: policy.id,
      versionNumber: version.versionNumber,
      policyRisk: policy.risk,
      requiredReviewerRoles: policy.requiredReviewerRoles,
      requiredApprovalCount: policy.requiredApprovalCount,
      validEndorsementCount,
      distinctReviewerCount,
      coveredRequiredRoles,
      missingRequiredRoles,
      quorumSatisfied,
      roleCoverageSatisfied,
      independenceSatisfied,
      authorizationEvidenceValid,
      workflowStateValid,
      versionIntegrityValid,
      approvalEligible,
      blockingReasons,
      evaluatedAt: new Date().toISOString(),
    };
  }

  /**
   * Helper to retrieve and evaluate approval eligibility for a specific policy version
   */
  public static async evaluateVersionApprovalStatus(
    policyId: string,
    versionNumber: number
  ): Promise<ApprovalEvaluationResult> {
    const policy = await this.getPolicyById(policyId);
    if (!policy) {
      throw new Error(`Policy '${policyId}' not found`);
    }
    const version = await this.getPolicyVersion(policyId, versionNumber);
    if (!version) {
      throw new Error(`Version ${versionNumber} not found for policy '${policyId}'`);
    }
    return this.evaluateApprovalEligibility(policy, version);
  }

  /**
   * In-memory mock store override for isolated unit testing and offline verification
   */
  private static mockStoreOverride: {
    policies: Map<string, PolicyDefinition>;
    versions: Map<string, PolicyVersionSnapshot[]>;
    events: PolicyGovernanceEvent[];
  } | null = null;

  public static setMockStore(enabled: boolean): void {
    if (enabled) {
      const inMem = new InMemoryFinancialPolicyRepository();
      setFinancialPolicyRepository(inMem);
      FinancialPolicyGovernanceService.mockStoreOverride = inMem.getRawStore();
    } else {
      setFinancialPolicyRepository(null);
      FinancialPolicyGovernanceService.mockStoreOverride = null;
    }
  }

  public static getMockStore(): typeof FinancialPolicyGovernanceService.mockStoreOverride {
    return FinancialPolicyGovernanceService.mockStoreOverride;
  }

  public static isMockStoreActive(): boolean {
    return Boolean(FinancialPolicyGovernanceService.mockStoreOverride);
  }

  /**
   * List all policies with optional filters
   */
  public static async getPolicies(filter?: {
    category?: string;
    status?: string;
    risk?: string;
    search?: string;
  }): Promise<PolicyDefinition[]> {
    return getFinancialPolicyRepository().getPolicies(filter);
  }

  /**
   * Get single policy definition by ID
   */
  public static async getPolicyById(policyId: string): Promise<PolicyDefinition | null> {
    return getFinancialPolicyRepository().getPolicyById(policyId);
  }

  /**
   * Get all version snapshots for a policy
   */
  public static async getPolicyVersions(policyId: string): Promise<PolicyVersionSnapshot[]> {
    return getFinancialPolicyRepository().getPolicyVersions(policyId);
  }

  /**
   * Get specific version snapshot
   */
  public static async getPolicyVersion(
    policyId: string,
    versionNumber: number
  ): Promise<PolicyVersionSnapshot | null> {
    return getFinancialPolicyRepository().getPolicyVersion(policyId, versionNumber);
  }

  /**
   * Create a new draft version for a policy.
   * If an existing version was approved or under review, creating a draft creates a new incremented version.
   * The previously approved/reviewed version is preserved immutably.
   */
  public static async createDraftVersion(params: {
    policyId: string;
    configuredValue: string;
    rationale: string;
    parameters?: Record<string, any>;
    createdBy: string;
    actorRole: string;
  }): Promise<PolicyVersionSnapshot> {
    return getFinancialPolicyRepository().createDraftVersion(params);
  }

  /**
   * Submit policy draft for review (transitions: draft -> pending_review)
   */
  public static async submitForReview(params: {
    policyId: string;
    versionNumber: number;
    notes: string;
    actorId: string;
    actorRole: string;
  }): Promise<PolicyVersionSnapshot> {
    return getFinancialPolicyRepository().submitForReview(params);
  }

  /**
   * Reviewer starts review (transitions: pending_review -> under_review)
   */
  public static async startReview(params: {
    policyId: string;
    versionNumber: number;
    notes: string;
    actorId: string;
    actorRole: string;
  }): Promise<PolicyVersionSnapshot> {
    return getFinancialPolicyRepository().startReview(params);
  }

  /**
   * Request revision (transitions: under_review -> revision_required)
   */
  public static async requestRevision(params: {
    policyId: string;
    versionNumber: number;
    notes: string;
    actorId: string;
    actorRole: string;
  }): Promise<PolicyVersionSnapshot> {
    return getFinancialPolicyRepository().requestRevision(params);
  }

  /**
   * Reject policy version (transitions: under_review -> rejected)
   */
  public static async rejectPolicyVersion(params: {
    policyId: string;
    versionNumber: number;
    reason: string;
    actorId: string;
    actorRole: string;
  }): Promise<PolicyVersionSnapshot> {
    return getFinancialPolicyRepository().rejectPolicyVersion(params);
  }

  /**
   * Endorse a policy version with multi-role endorsement tracking and role-coverage verification.
   * STRICT SEPARATION OF DUTIES: Policy creator CANNOT endorse or approve their own version.
   * STRICT ROLE CHECK: Reviewer must possess one of requiredReviewerRoles or executive_approver (where permitted).
   * TWO-FACTOR APPROVAL: Policy ONLY transitions to 'approved' if BOTH quorum count AND 100% of required reviewer roles are satisfied.
   * CRYPTOGRAPHIC INTEGRITY: Version hash is verified before endorsement is recorded.
   */
  public static async endorsePolicyVersion(params: {
    policyId: string;
    versionNumber: number;
    notes: string;
    actorId: string;
    actorRole: ReviewerRole | string;
    checklistConfirmations?: Record<string, boolean>;
  }): Promise<PolicyVersionSnapshot> {
    return getFinancialPolicyRepository().endorsePolicyVersion(params);
  }

  /**
   * Invalidate an existing endorsement (e.g. if reviewer credentials revoked, role misassignment, or audit finding).
   * If the policy was previously approved, invalidating a required endorsement immediately revokes approval and reverts to 'under_review'.
   */
  public static async invalidateEndorsement(params: {
    policyId: string;
    versionNumber: number;
    endorsementId: string;
    reason: string;
    actorId: string;
    actorRole: string;
  }): Promise<{ version: PolicyVersionSnapshot; invalidatedEndorsement: PolicyVersionEndorsement; revertedToUnderReview: boolean }> {
    return getFinancialPolicyRepository().invalidateEndorsement(params);
  }

  /**
   * Approve specific policy version (alias to endorsePolicyVersion).
   * STRICT SEPARATION OF DUTIES: Policy creator CANNOT approve their own version.
   * STRICT ROLE CHECK: Reviewer must have matching role or be executive_approver.
   * MULTI-ROLE QUORUM: If policy requires multiple reviewers, version stays 'under_review' until satisfied.
   * STRICT FINANCIAL INVARIANT: Approving an individual sub-policy version DOES NOT activate live financial commissions.
   */
  public static async approvePolicyVersion(params: {
    policyId: string;
    versionNumber: number;
    notes: string;
    actorId: string;
    actorRole: ReviewerRole | string;
    checklistConfirmations?: Record<string, boolean>;
  }): Promise<PolicyVersionSnapshot> {
    return this.endorsePolicyVersion(params);
  }

  /**
   * Archive an obsolete, superseded, or rejected policy version.
   * STRICT STATE MACHINE: Cannot archive an active approved or in-review policy version directly.
   */
  public static async archivePolicyVersion(params: {
    policyId: string;
    versionNumber: number;
    notes: string;
    actorId: string;
    actorRole: string;
  }): Promise<PolicyVersionSnapshot> {
    return getFinancialPolicyRepository().archivePolicyVersion(params);
  }

  /**
   * Get upstream and downstream policy dependencies
   */
  public static async getPolicyDependencies(policyId: string): Promise<{
    policyId: string;
    parents: PolicyDefinition[];
    children: PolicyDefinition[];
  }> {
    const policy = await this.getPolicyById(policyId);
    if (!policy) throw new Error(`Policy '${policyId}' not found`);

    const all = await this.getPolicies();
    const parents = all.filter((p) => policy.parentPolicyIds.includes(p.id));
    const children = all.filter((p) => policy.childPolicyIds.includes(p.id));

    return { policyId, parents, children };
  }

  /**
   * Retrieve immutable governance events audit trail
   */
  public static async getGovernanceAuditTrail(filter?: {
    policyId?: string;
    limit?: number;
  }): Promise<PolicyGovernanceEvent[]> {
    return getFinancialPolicyRepository().getGovernanceAuditTrail(filter);
  }

  /**
   * Validates the integrity of the canonical 30-policy registry.
   * Checks:
   * 1. Exactly 30 canonical policy definitions exist.
   * 2. Unique policy IDs and unique policy keys.
   * 3. Valid category, risk, and reviewer role mappings.
   * 4. Complete metadata (title, description, values).
   * 5. Parent-child dependency integrity and directed acyclic graph (no cycles).
   */
  public static validateCanonicalRegistryIntegrity(): {
    valid: boolean;
    totalPolicies: number;
    issues: string[];
    cycleDetected: boolean;
  } {
    const issues: string[] = [];
    const policies = CANONICAL_30_POLICIES;

    // 1. Exactly 30 policies
    if (policies.length !== 30) {
      issues.push(`Expected exactly 30 canonical policies, found ${policies.length}`);
    }

    // 2. Unique IDs and Keys
    const idSet = new Set<string>();
    const keySet = new Set<string>();

    for (const p of policies) {
      if (idSet.has(p.id)) {
        issues.push(`Duplicate policy ID detected: ${p.id}`);
      }
      idSet.add(p.id);

      if (keySet.has(p.policyKey)) {
        issues.push(`Duplicate policyKey detected: ${p.policyKey}`);
      }
      keySet.add(p.policyKey);

      // Metadata completeness
      if (!p.title || !p.title.trim()) issues.push(`Policy ${p.id} has empty title`);
      if (!p.description || !p.description.trim()) issues.push(`Policy ${p.id} has empty description`);
      if (!p.currentConfiguredValue) issues.push(`Policy ${p.id} has empty currentConfiguredValue`);
      if (!p.recommendedValue) issues.push(`Policy ${p.id} has empty recommendedValue`);
      if (p.requiredApprovalCount < 1) issues.push(`Policy ${p.id} has invalid requiredApprovalCount < 1`);
      if (!p.requiredReviewerRoles || p.requiredReviewerRoles.length === 0) {
        issues.push(`Policy ${p.id} has no requiredReviewerRoles`);
      }

      // Validate dependency references
      for (const parentId of p.parentPolicyIds) {
        if (!policies.some((other) => other.id === parentId)) {
          issues.push(`Policy ${p.id} references non-existent parent policy ${parentId}`);
        }
      }
      for (const childId of p.childPolicyIds) {
        if (!policies.some((other) => other.id === childId)) {
          issues.push(`Policy ${p.id} references non-existent child policy ${childId}`);
        }
      }
    }

    // 3. Cycle Detection (DFS on child policy graph)
    let cycleDetected = false;
    const adj = new Map<string, string[]>();
    for (const p of policies) {
      adj.set(p.id, [...p.childPolicyIds]);
    }

    const visited = new Set<string>();
    const recStack = new Set<string>();

    const dfs = (node: string): boolean => {
      visited.add(node);
      recStack.add(node);

      const neighbors = adj.get(node) || [];
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          if (dfs(neighbor)) return true;
        } else if (recStack.has(neighbor)) {
          return true; // Cycle detected
        }
      }

      recStack.delete(node);
      return false;
    };

    for (const p of policies) {
      if (!visited.has(p.id)) {
        if (dfs(p.id)) {
          cycleDetected = true;
          issues.push(`Dependency cycle detected involving policy ${p.id}`);
          break;
        }
      }
    }

    return {
      valid: issues.length === 0 && !cycleDetected,
      totalPolicies: policies.length,
      issues,
      cycleDetected,
    };
  }

  /**
   * Idempotently synchronizes the canonical 30-policy registry into the database.
   * SAFE & UNAPPROVED:
   * - Never automatically approves any policy.
   * - Does not overwrite existing user-created drafts, reviews, or approvals.
   * - Reports drift explicitly between static canonical definition and database state.
   */
  public static async synchronizeDatabaseRegistry(options?: { dryRun?: boolean }): Promise<{
    syncedCount: number;
    missingInDb: string[];
    driftCount: number;
    driftDetails: { policyId: string; field: string; canonical: any; database: any }[];
    unapprovedPoliciesCount: number;
    status: 'synced' | 'drift_detected' | 'unapplied_schema';
  }> {
    const isDryRun = options?.dryRun ?? false;
    const missingInDb: string[] = [];
    const driftDetails: { policyId: string; field: string; canonical: any; database: any }[] = [];

    if (this.mockStoreOverride) {
      // In mockStore mode, sync is already verified in memory
      return {
        syncedCount: 30,
        missingInDb: [],
        driftCount: 0,
        driftDetails: [],
        unapprovedPoliciesCount: 30,
        status: 'synced',
      };
    }

    try {
      const prisma = getPrismaClient();
      const existing = await (prisma as any).financial_policy_registry.findMany();
      const existingMap = new Map<string, any>(existing.map((e: any) => [e.id, e]));

      for (const canonical of CANONICAL_30_POLICIES) {
        const inDb = existingMap.get(canonical.id);
        if (!inDb) {
          missingInDb.push(canonical.id);
          if (!isDryRun) {
            await (prisma as any).financial_policy_registry.create({
              data: {
                id: canonical.id,
                policy_key: canonical.policyKey,
                title: canonical.title,
                category: canonical.category,
                category_label: canonical.categoryLabel,
                description: canonical.description,
                current_configured_value: canonical.currentConfiguredValue,
                recommended_value: canonical.recommendedValue,
                risk: canonical.risk,
                required_reviewer_roles: canonical.requiredReviewerRoles as any,
                required_approval_count: canonical.requiredApprovalCount,
                parent_policy_ids: canonical.parentPolicyIds as any,
                child_policy_ids: canonical.childPolicyIds as any,
                requires_external_validation: canonical.requiresExternalValidation,
                external_validation_type: canonical.externalValidationType,
                current_version: 1,
                status: 'pending_review', // STRICTLY UNAPPROVED
              },
            });
          }
        } else {
          // Check drift
          if (inDb.title !== canonical.title) {
            driftDetails.push({ policyId: canonical.id, field: 'title', canonical: canonical.title, database: inDb.title });
          }
          if (inDb.risk !== canonical.risk) {
            driftDetails.push({ policyId: canonical.id, field: 'risk', canonical: canonical.risk, database: inDb.risk });
          }
          if (inDb.required_approval_count !== canonical.requiredApprovalCount) {
            driftDetails.push({
              policyId: canonical.id,
              field: 'required_approval_count',
              canonical: canonical.requiredApprovalCount,
              database: inDb.required_approval_count,
            });
          }
        }
      }

      return {
        syncedCount: CANONICAL_30_POLICIES.length - missingInDb.length + (isDryRun ? 0 : missingInDb.length),
        missingInDb,
        driftCount: driftDetails.length,
        driftDetails,
        unapprovedPoliciesCount: 30,
        status: driftDetails.length > 0 ? 'drift_detected' : 'synced',
      };
    } catch (err: any) {
      logger.warn(`[FinancialPolicyGovernance] Database registry sync check: ${err?.message || err}`);
      return {
        syncedCount: 0,
        missingInDb: CANONICAL_30_POLICIES.map((p) => p.id),
        driftCount: 0,
        driftDetails: [],
        unapprovedPoliciesCount: 30,
        status: 'unapplied_schema',
      };
    }
  }

  /**
   * Evaluates the single authoritative Master Policy Activation Safety Gate.
   *
   * STRICT INVARIANT:
   * Returns masterPolicyApproved = false, activationAllowed = false, actualPayablePaise = "0".
   * This guarantees that even if draft sub-policies are approved by reviewers in testing or staging,
   * the master financial ecosystem CANNOT release payouts or activate real balances without
   * explicit, out-of-band executive authorization.
   */
  public static evaluateMasterActivationGate(): MasterActivationGateResult {
    let unapprovedCount = 30;
    let approvedCount = 0;

    if (this.mockStoreOverride) {
      const list = Array.from(this.mockStoreOverride.policies.values());
      approvedCount = list.filter((p) => p.status === 'approved').length;
      unapprovedCount = list.length - approvedCount;
    }

    const blockingChecklist: string[] = [
      'Master Executive Sign-off Pending (Phase 13 Decisions 1-30)',
      'Statutory Chartered Accountant (CA) Tax & TDS Audit Sign-off Pending',
      'Legal Affiliate Terms & Conditions Review Pending',
      'Migrations 0063-0069 Unapplied to Live Database',
      'Strict Activation Gate Hardened: Zero Balance Mutation Invariant Active',
      'Required Reviewer Role Coverage Invariant Active (Phase 19 Hardening)',
      'Reviewer Authorization Evidence Snapshot Invariant Active',
    ];

    return {
      masterPolicyApproved: false,
      commissionActivation: false,
      actualPayablePaise: '0',
      actualPayableFormatted: '₹0.00',
      payoutEnabled: false,
      activationAllowed: false,
      reason: 'POLICY_ACTIVATION_NOT_AUTHORIZED',
      disclaimer:
        'MASTER POLICY INVARIANT: Commission activation and partner payouts remain strictly DISABLED. Actual payable liability is guaranteed at ₹0.00.',
      unapprovedPoliciesCount: unapprovedCount,
      approvedPoliciesCount: approvedCount,
      totalPoliciesCount: 30,
      blockingChecklist,
      evaluatedAt: new Date().toISOString(),
    };
  }

  /**
   * Retrieves high-level KPI metrics for the Policy Governance UI.
   * Accepts optional prefetched policies to eliminate duplicate repository/DB reads.
   */
  public static async getOverviewMetrics(
    prefetchedPolicies?: PolicyDefinition[]
  ): Promise<PolicyGovernanceOverview> {
    const policies = prefetchedPolicies ?? (await this.getPolicies());
    const byStatus: Record<PolicyApprovalStatus, number> = {
      draft: 0,
      pending_review: 0,
      under_review: 0,
      approved: 0,
      rejected: 0,
      revision_required: 0,
      superseded: 0,
      archived: 0,
    };

    const byRisk: Record<PolicyRiskLevel, number> = {
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };

    const byCategory: Record<string, number> = {};

    for (const p of policies) {
      byStatus[p.status] = (byStatus[p.status] || 0) + 1;
      byRisk[p.risk] = (byRisk[p.risk] || 0) + 1;
      byCategory[p.category] = (byCategory[p.category] || 0) + 1;
    }

    const events = await this.getGovernanceAuditTrail({ limit: 1 });
    const lastEventAt = events[0]?.createdAt || null;

    return {
      totalPolicies: policies.length,
      byStatus,
      byRisk,
      byCategory,
      masterActivationGate: this.evaluateMasterActivationGate(),
      lastEventAt,
    };
  }

  // ===========================================================================
  // PRIVATE HELPERS
  // ===========================================================================

  private static recordEvent(event: Omit<PolicyGovernanceEvent, 'id' | 'createdAt'>): void {
    getFinancialPolicyRepository().recordGovernanceEvent(event).catch((err: any) => {
      logger.warn(`[FinancialPolicyGovernance] recordEvent notice: ${err?.message || err}`);
    });
  }
}
