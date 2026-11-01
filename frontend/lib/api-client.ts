import { PUBLIC_ENV } from "./constants/env";

interface RequestOptions extends RequestInit {
  token?: string;
}

class ApiClient {
  private baseUrl: string;

  constructor() {
    this.baseUrl = (PUBLIC_ENV.BACKEND_URL || PUBLIC_ENV.API_BASE_URL).replace(/\/+$/, "").replace(/\/api\/?$/, "");
  }

  private async getAuthToken(overrideToken?: string): Promise<string | null> {
    if (overrideToken) return overrideToken;

    if (typeof window !== "undefined") {
      try {
        const storedAppToken = sessionStorage.getItem("app_session_token");
        if (storedAppToken) return storedAppToken;
      } catch {
        return null;
      }
    }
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
    const url = `${this.baseUrl}${cleanEndpoint}`;

    let res = await fetch(url, {
      credentials: options.credentials || "include",
      ...options,
      headers,
    });

    // Transparent refresh retry on 401 Unauthorized
    if (res.status === 401 && !endpoint.includes("/auth/refresh") && !endpoint.includes("/auth/logout")) {
      try {
        const refreshRes = await fetch(`${this.baseUrl}/api/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        });

        if (refreshRes.ok) {
          const refreshJson = await refreshRes.json();
          const newToken = refreshJson.data?.accessToken || refreshJson.data?.token;
          if (newToken) {
            try {
              sessionStorage.setItem("app_session_token", newToken);
            } catch (_) {}
            headers["Authorization"] = `Bearer ${newToken}`;
            res = await fetch(url, {
              credentials: "include",
              ...options,
              headers,
            });
          }
        }
      } catch (_) {
        // Refresh retry failed, propagate original response
      }
    }

    const contentType = res.headers.get("content-type") || "";
    let data: any;

    if (contentType.includes("application/json")) {
      data = await res.json();
    } else {
      data = await res.text();
    }

    if (!res.ok) {
      const errorMessage = data?.error || data?.message || `Request failed with status ${res.status}`;
      throw new Error(errorMessage);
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

  delete<T = any>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: "DELETE" });
  }
}

export const apiClient = new ApiClient();
