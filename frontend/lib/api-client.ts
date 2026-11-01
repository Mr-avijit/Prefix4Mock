import { PUBLIC_ENV } from "./constants/env";
import { createClient as createBrowserClient } from "./supabase/client";

interface RequestOptions extends RequestInit {
  token?: string;
}

class ApiClient {
  private baseUrl: string;

  constructor() {
    this.baseUrl = PUBLIC_ENV.API_BASE_URL.replace(/\/$/, "");
  }

  private async getAuthToken(overrideToken?: string): Promise<string | null> {
    if (overrideToken) return overrideToken;

    if (typeof window !== "undefined") {
      try {
        const storedAppToken = sessionStorage.getItem("app_session_token");
        if (storedAppToken) return storedAppToken;

        const supabase = createBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        return session?.access_token || null;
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

    const res = await fetch(url, {
      credentials: options.credentials || "include",
      ...options,
      headers,
    });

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
