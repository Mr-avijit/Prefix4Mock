/**
 * Canonical API Configuration & Strongly-Typed URL Builder.
 * 
 * Centralizes all frontend-to-backend URL construction.
 * Guarantees:
 * 1. Authoritative backend origin (http://localhost:4000) with zero trailing slashes or /api.
 * 2. Authoritative API prefix (/api).
 * 3. Fail-fast runtime detection of duplicate prefixes (/api/api).
 * 4. Zero ad-hoc string concatenation across UI components.
 */

export interface ApiConfig {
  backendOrigin: string;
  apiPrefix: string;
}

/**
 * Returns the canonical backend origin without any trailing slashes or /api suffixes.
 */
export function getCanonicalBackendOrigin(): string {
  const raw =
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:4000";

  let origin = raw.trim().replace(/\/+$/, "");
  while (origin.endsWith("/api")) {
    origin = origin.slice(0, -4).replace(/\/+$/, "");
  }
  return origin || "http://localhost:4000";
}

export const API_CONFIG: ApiConfig = {
  backendOrigin: getCanonicalBackendOrigin(),
  apiPrefix: "/api",
};

/**
 * Constructs a validated, canonical API URL.
 * Throws a configuration error in development if a duplicate /api prefix is introduced.
 *
 * @param subpath - Endpoint subpath (e.g. "/auth/google" or "/auth/me")
 * @param params - Optional query string parameters
 */
export function buildApiUrl(
  subpath: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  let cleanPath = subpath.trim();
  if (!cleanPath.startsWith("/")) {
    cleanPath = `/${cleanPath}`;
  }

  // Detect and reject duplicate /api/api occurrences immediately
  if (cleanPath.startsWith("/api/api/") || cleanPath === "/api/api") {
    const errorMsg = `[API Architecture Error]: Duplicate /api prefix detected in path: "${subpath}". All endpoint definitions must omit the leading /api prefix.`;
    console.error(errorMsg);
    if (process.env.NODE_ENV !== "production") {
      throw new Error(errorMsg);
    }
    cleanPath = cleanPath.replace(/^\/api\/api\//, "/api/");
  }

  // Ensure canonical /api prefix is present exactly once
  if (!cleanPath.startsWith("/api/")) {
    cleanPath = `/api${cleanPath}`;
  }

  // Double check resulting path has exactly one /api
  if (cleanPath.startsWith("/api/api/")) {
    cleanPath = cleanPath.replace(/^\/api\/api\//, "/api/");
  }

  const url = new URL(`${API_CONFIG.backendOrigin}${cleanPath}`);

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    });
  }

  return url.toString();
}

/**
 * Strongly-typed endpoints catalog for the entire application.
 */
export const API_ENDPOINTS = {
  auth: {
    google: (next?: string) => buildApiUrl("/auth/google", { next }),
    googleCallback: () => buildApiUrl("/auth/google/callback"),
    emailSendOtp: () => buildApiUrl("/auth/email/send-otp"),
    emailVerifyOtp: () => buildApiUrl("/auth/email/verify-otp"),
    me: () => buildApiUrl("/auth/me"),
    session: () => buildApiUrl("/auth/session"),
    refresh: () => buildApiUrl("/auth/refresh"),
    sessionRefresh: () => buildApiUrl("/auth/session/refresh"),
    sessions: () => buildApiUrl("/auth/sessions"),
    sessionById: (id: string) => buildApiUrl(`/auth/sessions/${id}`),
    logout: () => buildApiUrl("/auth/logout"),
    logoutAll: () => buildApiUrl("/auth/logout-all"),
    switchRole: () => buildApiUrl("/auth/switch-role"),
    onboardingState: () => buildApiUrl("/auth/onboarding/state"),
    onboardingComplete: () => buildApiUrl("/auth/onboarding/complete"),
    registrationDraft: () => buildApiUrl("/auth/registration-draft"),
    registrationStatus: () => buildApiUrl("/auth/registration-status"),
    registerComplete: () => buildApiUrl("/auth/register/complete"),
  },
  subscription: {
    details: () => buildApiUrl("/subscription/details"),
    billingAddress: () => buildApiUrl("/subscription/billing-address"),
    validateCoupon: () => buildApiUrl("/subscription/validate-coupon"),
    createOrder: () => buildApiUrl("/subscription/create-order"),
    verifyPayment: () => buildApiUrl("/subscription/verify-payment"),
    autoRenew: () => buildApiUrl("/subscription/auto-renew"),
  },
  student: {
    dashboardSummary: () => buildApiUrl("/student/dashboard/summary"),
    mocksAvailable: () => buildApiUrl("/student/mocks/available"),
    openSession: () => buildApiUrl("/student/mocks/open/session"),
    startMock: () => buildApiUrl("/student/mocks/start"),
    saveAnswer: () => buildApiUrl("/student/mocks/save-answer"),
    submitMock: () => buildApiUrl("/student/mocks/submit"),
  },
  profile: {
    me: () => buildApiUrl("/profile"),
    sessions: () => buildApiUrl("/profile/sessions"),
    upload: () => buildApiUrl("/profile/upload"),
  },
} as const;

