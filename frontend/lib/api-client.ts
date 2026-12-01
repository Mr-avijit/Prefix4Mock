import { PUBLIC_ENV } from "./constants/env";

interface RequestOptions extends RequestInit {
  token?: string;
}

class ApiClient {
  private baseUrl: string;
  private static refreshPromise: Promise<boolean> | null = null;

  constructor() {
    this.baseUrl = (PUBLIC_ENV.BACKEND_URL || PUBLIC_ENV.API_BASE_URL).replace(/\/+$/, "").replace(/\/api\/?$/, "");
  }

  /**
   * Thread-safe / concurrency-safe refresh mutex.
   * Competing 401 requests share a single in-flight refresh call.
   */
  private static async executeRefresh(baseUrl: string): Promise<boolean> {
    if (!ApiClient.refreshPromise) {
      ApiClient.refreshPromise = (async () => {
        try {
          const refreshUrl = typeof window !== "undefined" ? "/api/auth/refresh" : `${baseUrl}/api/auth/refresh`;
          const refreshRes = await fetch(refreshUrl, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
          });
          if (refreshRes.ok) {
            try {
              if (typeof window !== "undefined" && "BroadcastChannel" in window) {
                const bc = new BroadcastChannel("prefix4mock_auth_channel");
                bc.postMessage({ type: "TOKEN_REFRESHED", payload: { timestamp: Date.now() } });
                bc.close();
              }
            } catch (_) {}
            return true;
          }
          return false;
        } catch (_) {
          return false;
        } finally {
          ApiClient.refreshPromise = null;
        }
      })();
    }
    return ApiClient.refreshPromise;
  }

  private async getAuthToken(overrideToken?: string): Promise<string | null> {
    if (overrideToken) return overrideToken;
    return null;
  }

  async request<T = any>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const token = await this.getAuthToken(options.token);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const url =
      typeof window !== "undefined" && cleanEndpoint.startsWith("/api/")
        ? cleanEndpoint
        : `${this.baseUrl}${cleanEndpoint}`;

    let res = await fetch(url, {
      credentials: options.credentials || "include",
      ...options,
      headers,
    });

    // Transparent refresh retry on 401 Unauthorized via HttpOnly refresh cookie (safely deduplicated)
    if (res.status === 401 && !endpoint.includes("/auth/refresh") && !endpoint.includes("/auth/logout")) {
      try {
        const refreshed = await ApiClient.executeRefresh(this.baseUrl);
        if (refreshed) {
          // Cookies are automatically updated by the browser via Set-Cookie headers
          res = await fetch(url, {
            credentials: "include",
            ...options,
            headers,
          });
        }
      } catch (_) {
        // Refresh retry failed, propagate original response
      }
    }

    if (res.status === 204 || res.headers.get("content-length") === "0") {
      return null as T;
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    let data: any;

    if (contentType.includes("application/json")) {
      try {
        data = await res.json();
      } catch {
        throw new Error("Invalid JSON response received from API.");
      }
    } else {
      data = await res.text();
    }

    const looksLikeHtml =
      contentType.includes("text/html") ||
      (typeof data === "string" && /^\s*</.test(data));

    if (looksLikeHtml || res.redirected) {
      throw new Error(
        `Unexpected HTML/redirect response received from API (status ${res.status}).`
      );
    }

    if (!res.ok) {
      const errorMessage =
        (data && typeof data === "object" && (data.error || data.message)) ||
        `Request failed with status ${res.status}`;
      throw new Error(errorMessage);
    }

    if (data && typeof data === "object" && data.success === false) {
      throw new Error(data.error || data.message || "API request reported failure.");
    }

    return (data?.data !== undefined ? data.data : data) as T;
  }

  get<T = any>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: "GET" });
  }

  post<T = any>(endpoint: string, body?: any, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  put<T = any>(endpoint: string, body?: any, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  patch<T = any>(endpoint: string, body?: any, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  delete<T = any>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: "DELETE" });
  }
}

export const apiClient = new ApiClient();

export async function apiFetch<T = any>(endpoint: string, options?: RequestOptions): Promise<T> {
  return apiClient.request<T>(endpoint, options);
}

export async function refreshAuthSession(): Promise<boolean> {
  const baseUrl = (PUBLIC_ENV.BACKEND_URL || PUBLIC_ENV.API_BASE_URL)
    .replace(/\/+$/, "")
    .replace(/\/api\/?$/, "");
  return (ApiClient as any).executeRefresh(baseUrl);
}
