import type {
  PartnerAnalyticsGroupBy,
  PartnerAnalyticsRange,
  PartnerCouponData,
  PartnerEarningStatus,
  PartnerEarningsLedgerData,
  PartnerPayoutEligibilityData,
  PartnerPayoutHistoryData,
  PartnerPerformanceSummaryData,
  PartnerProfileData,
} from "@/components/partner/dashboard/types";
import type {
  ReferralIdentityResponse,
  ReferralPartnerMetricsResponse,
} from "./referral.service";

export class PartnerWorkspaceApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "PartnerWorkspaceApiError";
    this.status = status;
    this.code = code;
  }
}

export interface PartnerWorkspaceSnapshot {
  profile: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  performanceSummary: PartnerPerformanceSummaryData | null;
  referralIdentity: ReferralIdentityResponse | null;
  partnerReferrals: ReferralPartnerMetricsResponse | null;
  referralsError: string | null;
  schemaSafeMode: boolean;
  schemaMessage: string | null;
  restrictedStatus: "paused" | "suspended" | "terminated" | null;
}

export interface PartnerWorkspaceFetchOptions {
  signal?: AbortSignal;
  fetcher?: typeof fetch;
  referralPage?: number;
  referralLimit?: number;
  range?: PartnerAnalyticsRange;
  from?: string;
  to?: string;
  groupBy?: PartnerAnalyticsGroupBy;
}

export interface PartnerAnalyticsQueryParams {
  range?: PartnerAnalyticsRange;
  from?: string;
  to?: string;
  groupBy?: PartnerAnalyticsGroupBy;
}

function buildAnalyticsQueryString(params: PartnerAnalyticsQueryParams = {}): string {
  const qs = new URLSearchParams();
  if (params.from && params.to) {
    qs.set("from", params.from);
    qs.set("to", params.to);
  } else if (params.range) {
    qs.set("range", params.range);
  }
  if (params.groupBy) {
    qs.set("groupBy", params.groupBy);
  }
  qs.set("timezone", "UTC");
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
}

async function fetchNoStoreJson(
  url: string,
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {}
): Promise<{ status: number; ok: boolean; json: Record<string, unknown> | null }> {
  const doFetch = options.fetcher ?? fetch;
  const res = await doFetch(url, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Cache-Control": "no-store",
    },
    signal: options.signal,
  });

  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: res.status, ok: res.ok, json };
}

function extractRestrictedStatusFromMessage(msg: string): "paused" | "suspended" | "terminated" | null {
  const lower = msg.toLowerCase();
  if (lower.includes("terminated")) return "terminated";
  if (lower.includes("paused")) return "paused";
  if (lower.includes("suspended")) return "suspended";
  return null;
}

export async function fetchPartnerWorkspaceSnapshot(
  options: PartnerWorkspaceFetchOptions = {}
): Promise<PartnerWorkspaceSnapshot> {
  const referralPage = Math.max(1, Math.trunc(options.referralPage ?? 1));
  const referralLimit = Math.min(50, Math.max(1, Math.trunc(options.referralLimit ?? 15)));
  const analyticsQuery = buildAnalyticsQueryString({
    range: options.range,
    from: options.from,
    to: options.to,
    groupBy: options.groupBy,
  });

  const [profileRes, couponsRes, perfRes, refMeRes, refPartnerRes] = await Promise.all([
    fetchNoStoreJson("/api/partner/profile", options),
    fetchNoStoreJson("/api/partner/coupons", options),
    fetchNoStoreJson(`/api/partner/performance-summary${analyticsQuery}`, options),
    fetchNoStoreJson("/api/referrals/me", options),
    fetchNoStoreJson(`/api/referrals/partner?page=${referralPage}&limit=${referralLimit}`, options),
  ]);

  if (profileRes.status === 503 || couponsRes.status === 503) {
    return {
      profile: null,
      coupons: [],
      performanceSummary: null,
      referralIdentity: null,
      partnerReferrals: null,
      referralsError: null,
      schemaSafeMode: true,
      schemaMessage:
        "Partner workspace dependencies are temporarily unavailable (503). Operating in schema-safe read mode.",
      restrictedStatus: null,
    };
  }

  if (profileRes.status === 401 || couponsRes.status === 401) {
    throw new PartnerWorkspaceApiError(
      "Authentication required. Your session may have expired; please sign in again.",
      401,
      "AUTH_REQUIRED"
    );
  }

  if (profileRes.status === 403) {
    const errMsg =
      (typeof profileRes.json?.error === "string" && profileRes.json.error) ||
      "Partner authorization denied.";
    const restricted = extractRestrictedStatusFromMessage(errMsg);
    if (restricted) {
      return {
        profile: null,
        coupons: [],
        performanceSummary: null,
        referralIdentity: null,
        partnerReferrals: null,
        referralsError: null,
        schemaSafeMode: false,
        schemaMessage: null,
        restrictedStatus: restricted,
      };
    }
    throw new PartnerWorkspaceApiError(errMsg, 403, "PARTNER_FORBIDDEN");
  }

  if (!profileRes.ok || !profileRes.json || profileRes.json.success === false) {
    const msg =
      (typeof profileRes.json?.error === "string" && profileRes.json.error) ||
      "Failed to load Partner profile.";
    throw new PartnerWorkspaceApiError(msg, profileRes.status || 500);
  }

  const profile = (profileRes.json.data as PartnerProfileData) || null;
  const coupons =
    couponsRes.ok && couponsRes.json?.success !== false && Array.isArray(couponsRes.json?.data)
      ? (couponsRes.json.data as PartnerCouponData[])
      : [];
  const performanceSummary =
    perfRes.ok && perfRes.json?.success !== false && perfRes.json?.data
      ? (perfRes.json.data as PartnerPerformanceSummaryData)
      : null;
  const referralIdentity =
    refMeRes.ok && refMeRes.json?.success !== false && refMeRes.json?.data
      ? (refMeRes.json.data as ReferralIdentityResponse)
      : null;
  const partnerReferrals =
    refPartnerRes.ok && refPartnerRes.json?.success !== false && refPartnerRes.json?.data
      ? (refPartnerRes.json.data as ReferralPartnerMetricsResponse)
      : null;
  const referralsError =
    !refPartnerRes.ok || refPartnerRes.json?.success === false
      ? (typeof refPartnerRes.json?.error === "string" && refPartnerRes.json.error) ||
        "Unable to load attributed referral records."
      : null;

  return {
    profile,
    coupons,
    performanceSummary,
    referralIdentity,
    partnerReferrals,
    referralsError,
    schemaSafeMode: false,
    schemaMessage: null,
    restrictedStatus: null,
  };
}

export interface PartnerOverviewProgressiveHandlers {
  onProfileResolved?: (result: {
    profile: PartnerProfileData | null;
    error: string | null;
    errorStatus: number | null;
    restrictedStatus: "paused" | "suspended" | "terminated" | null;
    schemaSafeMode: boolean;
    schemaMessage: string | null;
  }) => void;
  onCouponsResolved?: (result: {
    coupons: PartnerCouponData[];
    error: string | null;
    schemaSafeMode: boolean;
  }) => void;
  onPerformanceResolved?: (result: {
    performanceSummary: PartnerPerformanceSummaryData | null;
    error: string | null;
  }) => void;
  onReferralIdentityResolved?: (result: {
    referralIdentity: ReferralIdentityResponse | null;
    error: string | null;
  }) => void;
  onReferralMetricsResolved?: (result: {
    partnerReferrals: ReferralPartnerMetricsResponse | null;
    error: string | null;
  }) => void;
}

/**
 * Fires independent Partner Overview API requests concurrently and invokes
 * each section callback as soon as that endpoint settles so sections reveal
 * progressively without blocking behind slower requests.
 */
export async function fetchPartnerOverviewIncremental(
  options: PartnerWorkspaceFetchOptions = {},
  handlers: PartnerOverviewProgressiveHandlers = {}
): Promise<void> {
  const referralPage = Math.max(1, Math.trunc(options.referralPage ?? 1));
  const referralLimit = Math.min(50, Math.max(1, Math.trunc(options.referralLimit ?? 15)));
  const analyticsQuery = buildAnalyticsQueryString({
    range: options.range,
    from: options.from,
    to: options.to,
    groupBy: options.groupBy,
  });

  const profileTask = fetchNoStoreJson("/api/partner/profile", options)
    .then((profileRes) => {
      if (options.signal?.aborted) return;
      if (profileRes.status === 503) {
        handlers.onProfileResolved?.({
          profile: null,
          error: null,
          errorStatus: 503,
          restrictedStatus: null,
          schemaSafeMode: true,
          schemaMessage:
            "Partner workspace dependencies are temporarily unavailable (503). Operating in schema-safe read mode.",
        });
        return;
      }
      if (profileRes.status === 401) {
        handlers.onProfileResolved?.({
          profile: null,
          error: "Authentication required. Your session may have expired; please sign in again.",
          errorStatus: 401,
          restrictedStatus: null,
          schemaSafeMode: false,
          schemaMessage: null,
        });
        return;
      }
      if (profileRes.status === 403) {
        const errMsg =
          (typeof profileRes.json?.error === "string" && profileRes.json.error) ||
          "Partner authorization denied.";
        const restricted = extractRestrictedStatusFromMessage(errMsg);
        handlers.onProfileResolved?.({
          profile: null,
          error: restricted ? null : errMsg,
          errorStatus: 403,
          restrictedStatus: restricted,
          schemaSafeMode: false,
          schemaMessage: null,
        });
        return;
      }
      if (!profileRes.ok || !profileRes.json || profileRes.json.success === false) {
        const msg =
          (typeof profileRes.json?.error === "string" && profileRes.json.error) ||
          "Failed to load Partner profile.";
        handlers.onProfileResolved?.({
          profile: null,
          error: msg,
          errorStatus: profileRes.status || 500,
          restrictedStatus: null,
          schemaSafeMode: false,
          schemaMessage: null,
        });
        return;
      }
      handlers.onProfileResolved?.({
        profile: (profileRes.json.data as PartnerProfileData) || null,
        error: null,
        errorStatus: null,
        restrictedStatus: null,
        schemaSafeMode: false,
        schemaMessage: null,
      });
    })
    .catch((err: any) => {
      if (err?.name === "AbortError" || options.signal?.aborted) return;
      handlers.onProfileResolved?.({
        profile: null,
        error: err?.message || "Failed to load Partner profile.",
        errorStatus: null,
        restrictedStatus: null,
        schemaSafeMode: false,
        schemaMessage: null,
      });
    });

  const couponsTask = fetchNoStoreJson("/api/partner/coupons", options)
    .then((couponsRes) => {
      if (options.signal?.aborted) return;
      if (couponsRes.status === 503) {
        handlers.onCouponsResolved?.({
          coupons: [],
          error: null,
          schemaSafeMode: true,
        });
        return;
      }
      if (!couponsRes.ok || couponsRes.json?.success === false) {
        const msg =
          (typeof couponsRes.json?.error === "string" && couponsRes.json.error) ||
          "Unable to load assigned coupons.";
        handlers.onCouponsResolved?.({
          coupons: [],
          error: msg,
          schemaSafeMode: false,
        });
        return;
      }
      handlers.onCouponsResolved?.({
        coupons: Array.isArray(couponsRes.json?.data)
          ? (couponsRes.json.data as PartnerCouponData[])
          : [],
        error: null,
        schemaSafeMode: false,
      });
    })
    .catch((err: any) => {
      if (err?.name === "AbortError" || options.signal?.aborted) return;
      handlers.onCouponsResolved?.({
        coupons: [],
        error: err?.message || "Unable to load assigned coupons.",
        schemaSafeMode: false,
      });
    });

  const perfTask = fetchNoStoreJson(`/api/partner/performance-summary${analyticsQuery}`, options)
    .then((perfRes) => {
      if (options.signal?.aborted) return;
      if (!perfRes.ok || perfRes.json?.success === false || !perfRes.json?.data) {
        const msg =
          (typeof perfRes.json?.error === "string" && perfRes.json.error) ||
          "Unable to load performance analytics.";
        handlers.onPerformanceResolved?.({
          performanceSummary: null,
          error: msg,
        });
        return;
      }
      handlers.onPerformanceResolved?.({
        performanceSummary: perfRes.json.data as PartnerPerformanceSummaryData,
        error: null,
      });
    })
    .catch((err: any) => {
      if (err?.name === "AbortError" || options.signal?.aborted) return;
      handlers.onPerformanceResolved?.({
        performanceSummary: null,
        error: err?.message || "Unable to load performance analytics.",
      });
    });

  const refMeTask = fetchNoStoreJson("/api/referrals/me", options)
    .then((refMeRes) => {
      if (options.signal?.aborted) return;
      if (!refMeRes.ok || refMeRes.json?.success === false) {
        const msg =
          (typeof refMeRes.json?.error === "string" && refMeRes.json.error) ||
          "Unable to load official referral link.";
        handlers.onReferralIdentityResolved?.({
          referralIdentity: null,
          error: msg,
        });
        return;
      }
      handlers.onReferralIdentityResolved?.({
        referralIdentity: (refMeRes.json?.data as ReferralIdentityResponse) || null,
        error: null,
      });
    })
    .catch((err: any) => {
      if (err?.name === "AbortError" || options.signal?.aborted) return;
      handlers.onReferralIdentityResolved?.({
        referralIdentity: null,
        error: err?.message || "Unable to load official referral link.",
      });
    });

  const refPartnerTask = fetchNoStoreJson(
    `/api/referrals/partner?page=${referralPage}&limit=${referralLimit}`,
    options
  )
    .then((refPartnerRes) => {
      if (options.signal?.aborted) return;
      if (!refPartnerRes.ok || refPartnerRes.json?.success === false || !refPartnerRes.json?.data) {
        const msg =
          (typeof refPartnerRes.json?.error === "string" && refPartnerRes.json.error) ||
          "Unable to load attributed referral records.";
        handlers.onReferralMetricsResolved?.({
          partnerReferrals: null,
          error: msg,
        });
        return;
      }
      handlers.onReferralMetricsResolved?.({
        partnerReferrals: refPartnerRes.json.data as ReferralPartnerMetricsResponse,
        error: null,
      });
    })
    .catch((err: any) => {
      if (err?.name === "AbortError" || options.signal?.aborted) return;
      handlers.onReferralMetricsResolved?.({
        partnerReferrals: null,
        error: err?.message || "Unable to load attributed referral records.",
      });
    });

  await Promise.allSettled([profileTask, couponsTask, perfTask, refMeTask, refPartnerTask]);
}

export async function fetchPartnerReferralsPage(
  page: number,
  limit = 15,
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {}
): Promise<ReferralPartnerMetricsResponse> {
  const safePage = Math.max(1, Math.trunc(page));
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
  const res = await fetchNoStoreJson(
    `/api/referrals/partner?page=${safePage}&limit=${safeLimit}`,
    options
  );
  if (!res.ok || !res.json || res.json.success === false || !res.json.data) {
    const errMsg =
      (typeof res.json?.error === "string" && res.json.error) ||
      "Failed to load referral activity records.";
    throw new PartnerWorkspaceApiError(errMsg, res.status || 500);
  }
  return res.json.data as ReferralPartnerMetricsResponse;
}

export async function fetchPartnerAnalytics(
  params: PartnerAnalyticsQueryParams = {},
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {}
): Promise<PartnerPerformanceSummaryData> {
  const queryString = buildAnalyticsQueryString(params);
  const res = await fetchNoStoreJson(
    `/api/partner/performance-summary${queryString}`,
    options
  );
  if (res.status === 401) {
    throw new PartnerWorkspaceApiError(
      "Authentication required. Your session may have expired; please sign in again.",
      401,
      "AUTH_REQUIRED"
    );
  }
  if (!res.ok || !res.json || res.json.success === false || !res.json.data) {
    const errMsg =
      (typeof res.json?.error === "string" && res.json.error) ||
      "Failed to load partner performance analytics.";
    throw new PartnerWorkspaceApiError(errMsg, res.status || 500);
  }
  return res.json.data as PartnerPerformanceSummaryData;
}

export interface PartnerEarningsQueryParams {
  range?: PartnerAnalyticsRange;
  from?: string;
  to?: string;
  status?: PartnerEarningStatus | "all";
  page?: number;
  limit?: number;
}

export async function fetchPartnerEarningsLedger(
  params: PartnerEarningsQueryParams = {},
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {}
): Promise<PartnerEarningsLedgerData> {
  const qs = new URLSearchParams();
  if (params.from && params.to) {
    qs.set("from", params.from);
    qs.set("to", params.to);
  } else if (params.range) {
    qs.set("range", params.range);
  } else {
    qs.set("range", "all");
  }
  if (params.status && params.status !== "all") {
    qs.set("status", params.status);
  }
  if (params.page) {
    qs.set("page", String(Math.max(1, Math.trunc(params.page))));
  }
  if (params.limit) {
    qs.set("limit", String(Math.min(50, Math.max(1, Math.trunc(params.limit)))));
  }
  qs.set("timezone", "UTC");

  const res = await fetchNoStoreJson(`/api/partner/earnings?${qs.toString()}`, options);
  if (res.status === 401) {
    throw new PartnerWorkspaceApiError(
      "Authentication required. Your session may have expired; please sign in again.",
      401,
      "AUTH_REQUIRED"
    );
  }
  if (!res.ok || !res.json || res.json.success === false || !res.json.data) {
    const errMsg =
      (typeof res.json?.error === "string" && res.json.error) ||
      "Failed to load partner earnings ledger.";
    throw new PartnerWorkspaceApiError(errMsg, res.status || 500);
  }
  return res.json.data as PartnerEarningsLedgerData;
}

export async function fetchPartnerPayoutEligibility(
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {}
): Promise<PartnerPayoutEligibilityData> {
  const res = await fetchNoStoreJson("/api/partner/payouts/eligibility", options);
  if (res.status === 401) {
    throw new PartnerWorkspaceApiError(
      "Authentication required. Your session may have expired; please sign in again.",
      401,
      "AUTH_REQUIRED"
    );
  }
  if (!res.ok || !res.json || res.json.success === false || !res.json.data) {
    const errMsg =
      (typeof res.json?.error === "string" && res.json.error) ||
      "Failed to evaluate payout eligibility.";
    throw new PartnerWorkspaceApiError(errMsg, res.status || 500);
  }
  return res.json.data as PartnerPayoutEligibilityData;
}

export async function fetchPartnerPayoutHistory(
  params: { page?: number; limit?: number } = {},
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {}
): Promise<PartnerPayoutHistoryData> {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(Math.max(1, Math.trunc(params.page))));
  if (params.limit) qs.set("limit", String(Math.min(50, Math.max(1, Math.trunc(params.limit)))));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await fetchNoStoreJson(`/api/partner/payouts${suffix}`, options);
  if (res.status === 401) {
    throw new PartnerWorkspaceApiError(
      "Authentication required. Your session may have expired; please sign in again.",
      401,
      "AUTH_REQUIRED"
    );
  }
  if (!res.ok || !res.json || res.json.success === false || !res.json.data) {
    const errMsg =
      (typeof res.json?.error === "string" && res.json.error) ||
      "Failed to load partner payout history.";
    throw new PartnerWorkspaceApiError(errMsg, res.status || 500);
  }
  return res.json.data as PartnerPayoutHistoryData;
}
