export interface RefreshedUserInfo {
  id: string;
  email?: string;
  role?: string;
  accountStatus?: string;
  onboardingCompleted?: boolean;
}

export interface CoalescedRefreshOutcome {
  ok: boolean;
  status: number;
  terminalAuthError: boolean;
  accessToken?: string;
  refreshToken?: string;
  user?: RefreshedUserInfo;
  error?: string;
}

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const inFlightRefreshRequests = new Map<string, Promise<CoalescedRefreshOutcome>>();

/**
 * Coalesces concurrent middleware token refresh calls sharing the same refresh token
 * and backend origin so parallel Server Actions / RSC requests execute a single
 * POST /api/auth/refresh call and share the parsed outcome cleanly without double-reading streams.
 */
export function executeCoalescedMiddlewareRefresh(params: {
  backendOrigin: string;
  refreshToken: string;
  cookieHeader?: string;
  fetchImpl?: FetchLike;
}): Promise<CoalescedRefreshOutcome> {
  const { backendOrigin, refreshToken, cookieHeader = "", fetchImpl = fetch } = params;
  const key = `${backendOrigin}::${refreshToken}`;

  const existing = inFlightRefreshRequests.get(key);
  if (existing) {
    return existing;
  }

  const refreshPromise = (async (): Promise<CoalescedRefreshOutcome> => {
    try {
      const refreshRes = await fetchImpl(`${backendOrigin}/api/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookieHeader,
        },
        body: JSON.stringify({ refreshToken }),
        cache: "no-store",
      });

      const status = refreshRes.status;
      const contentType = refreshRes.headers.get("content-type") || "";
      let parsedBody: any = null;
      if (contentType.includes("application/json")) {
        try {
          parsedBody = await refreshRes.json();
        } catch {
          parsedBody = null;
        }
      }

      if (refreshRes.ok) {
        const data = parsedBody?.data ?? parsedBody;
        if (data?.accessToken && data?.user) {
          return {
            ok: true,
            status,
            terminalAuthError: false,
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            user: {
              id: data.user.id,
              email: data.user.email,
              role: data.user.role,
              accountStatus: data.user.accountStatus,
              onboardingCompleted: data.user.onboardingCompleted,
            },
          };
        }

        return {
          ok: false,
          status,
          terminalAuthError: false,
          error: "Invalid refresh response payload",
        };
      }

      return {
        ok: false,
        status,
        terminalAuthError: status === 401 || status === 403,
        error: parsedBody?.error || parsedBody?.message || `Refresh failed with status ${status}`,
      };
    } catch (err: any) {
      return {
        ok: false,
        status: 0,
        terminalAuthError: false,
        error: err?.message || "Network error during middleware token refresh",
      };
    } finally {
      inFlightRefreshRequests.delete(key);
    }
  })();

  inFlightRefreshRequests.set(key, refreshPromise);
  return refreshPromise;
}

export function getInFlightMiddlewareRefreshCount(): number {
  return inFlightRefreshRequests.size;
}
