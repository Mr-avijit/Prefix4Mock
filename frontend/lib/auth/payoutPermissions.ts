export const PAYOUT_KYC_VIEW_CAPABILITY = "PAYOUT_KYC_VIEW" as const;
export const PAYOUT_READ_CAPABILITY = "PAYOUT_READ" as const;
export const PAYOUT_RECONCILE_CAPABILITY = "PAYOUT_RECONCILE" as const;
export const PAYOUT_KYC_VERIFY_CAPABILITY = "PAYOUT_KYC_VERIFY" as const;
export const PAYOUT_KYC_REVEAL_CAPABILITY = "PAYOUT_KYC_REVEAL" as const;

export interface PayoutCapabilitySource {
  payoutCapabilities?: readonly string[] | null;
}

/**
 * Generic fail-closed capability checker for Admin Financial Operations & KYC UI hygiene.
 * Backend RBAC remains authoritative.
 */
export function hasPayoutCapability(
  auth: PayoutCapabilitySource | null | undefined,
  capability: string
): boolean {
  if (!auth || !Array.isArray(auth.payoutCapabilities)) {
    return false;
  }
  const normalizedTarget = capability.trim().toUpperCase();
  return auth.payoutCapabilities.some(
    (cap) => typeof cap === "string" && cap.trim().toUpperCase() === normalizedTarget
  );
}

/**
 * Fail-closed frontend visibility helper for Admin Partner KYC routes & navigation.
 *
 * Security Invariants:
 *  - NEVER infers PAYOUT_KYC_VIEW from generic `admin` role or `isAdmin`.
 *  - Returns `false` when `payoutCapabilities` is absent, empty, or omits `PAYOUT_KYC_VIEW`.
 *  - Frontend visibility is UI hygiene only; backend RBAC remains authoritative.
 */
export function hasPayoutKycViewPermission(auth?: PayoutCapabilitySource | null): boolean {
  return hasPayoutCapability(auth, PAYOUT_KYC_VIEW_CAPABILITY);
}

export function hasPayoutReadPermission(auth?: PayoutCapabilitySource | null): boolean {
  return hasPayoutCapability(auth, PAYOUT_READ_CAPABILITY);
}

export function hasPayoutReconcilePermission(auth?: PayoutCapabilitySource | null): boolean {
  return hasPayoutCapability(auth, PAYOUT_RECONCILE_CAPABILITY);
}

export function hasAnyFinancialOpsPermission(auth?: PayoutCapabilitySource | null): boolean {
  return (
    hasPayoutReadPermission(auth) ||
    hasPayoutReconcilePermission(auth) ||
    hasPayoutKycViewPermission(auth)
  );
}

/**
 * Returns whether the frontend already possesses an authoritative capability list
 * that explicitly denies the target capability (avoiding wasted API calls).
 */
export function isExplicitlyDeniedPayoutCapability(
  auth: PayoutCapabilitySource | null | undefined,
  capability: string
): boolean {
  if (!auth || !Array.isArray(auth.payoutCapabilities)) {
    return false;
  }
  return !hasPayoutCapability(auth, capability);
}

/**
 * Preserved P2C.4B.3 helper checking explicit client-side denial of PAYOUT_KYC_VIEW.
 */
export function isExplicitlyDeniedPayoutKycView(auth?: PayoutCapabilitySource | null): boolean {
  return isExplicitlyDeniedPayoutCapability(auth, PAYOUT_KYC_VIEW_CAPABILITY);
}
