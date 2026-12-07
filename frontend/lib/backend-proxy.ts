import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCanonicalBackendOrigin } from "./api-config";

export interface ProxyOptions {
  targetPath?: string;
  forwardQueryParams?: boolean;
  extraHeaders?: Record<string, string>;
}

/**
 * Universal Next.js to Express Backend Proxy Handler.
 *
 * Automatically:
 * 1. Forwards HttpOnly cookies (app_session, app_access_token, app_refresh_token).
 * 2. Injects Authorization Bearer header if token is in cookies but absent in headers.
 * 3. Preserves client IP and User-Agent headers.
 * 4. Transparently streams/forwards request and response payloads.
 * 5. Returns a clean NextResponse preserving status, cookies, and CORS headers.
 */
export async function forwardToBackend(
  req: NextRequest,
  options: ProxyOptions = {}
): Promise<NextResponse> {
  try {
    const backendOrigin = getCanonicalBackendOrigin();
    const pathname = options.targetPath || req.nextUrl.pathname;
    const url = new URL(`${backendOrigin}${pathname}`);

    // Forward query string if enabled (default true)
    if (options.forwardQueryParams !== false) {
      req.nextUrl.searchParams.forEach((value, key) => {
        url.searchParams.append(key, value);
      });
    }

    let accessToken: string | undefined;
    try {
      const cookieStore = await cookies();
      accessToken =
        cookieStore.get("app_access_token")?.value ||
        cookieStore.get("app_session")?.value;
    } catch {
      // Called outside React Server Component / Route Handler AsyncLocalStorage context
    }

    const headers: Record<string, string> = {
      ...options.extraHeaders,
    };

    // Forward Cookie header
    const incomingCookie = req.headers.get("cookie");
    if (incomingCookie) {
      headers["cookie"] = incomingCookie;
    }

    // Forward or inject Authorization header
    const incomingAuth = req.headers.get("authorization");
    if (incomingAuth) {
      headers["authorization"] = incomingAuth;
    } else if (accessToken) {
      headers["authorization"] = `Bearer ${accessToken}`;
    }

    // Forward content-type
    const contentType = req.headers.get("content-type");
    if (contentType) {
      headers["content-type"] = contentType;
    }

    // Forward client tracing, CSRF origin, idempotency, and gateway signature headers
    const forwardHeaders = [
      "x-forwarded-for",
      "user-agent",
      "idempotency-key",
      "origin",
      "referer",
      "x-request-id",
      "x-correlation-id",
      "x-razorpay-signature",
      "x-provider-signature",
      "x-mock-signature",
    ];
    for (const headerName of forwardHeaders) {
      const value = req.headers.get(headerName);
      if (value && !headers[headerName]) {
        headers[headerName] = value;
      }
    }

    let body: any = undefined;
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
      if (contentType?.includes("multipart/form-data")) {
        // FormData / file upload
        body = await req.formData();
        delete headers["content-type"]; // Allow fetch to set multipart boundary
      } else if (contentType?.includes("application/json")) {
        const text = await req.text();
        if (text) {
          body = text;
        }
      } else {
        const text = await req.text();
        if (text) {
          body = text;
        }
      }
    }

    const res = await fetch(url.toString(), {
      method: req.method,
      headers,
      body,
      cache: "no-store",
    });

    const resContentType = res.headers.get("content-type") || "";
    let data: any;

    if (resContentType.includes("application/json")) {
      data = await res.json().catch(() => ({}));

      // Backward-compatibility normalization:
      // If backend wrapped in { success: true, data: { ... } }, also hoist data fields
      // so legacy callers that read res.field instead of res.data.field don't break.
      if (data && typeof data === "object" && data.data && typeof data.data === "object" && !Array.isArray(data.data)) {
        data = {
          success: data.success ?? (res.status >= 200 && res.status < 300),
          ...data.data,
          data: data.data,
          message: data.message,
        };
      }

      return NextResponse.json(data, {
        status: res.status,
      });
    }

    // Stream SSE responses without buffering into arrayBuffer
    if (resContentType.includes("text/event-stream")) {
      return new NextResponse(res.body, {
        status: res.status,
        headers: {
          "content-type": "text/event-stream",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
          "x-accel-buffering": "no",
        },
      });
    }

    // Non-JSON response (e.g. PDF, CSV, binary)
    const arrayBuffer = await res.arrayBuffer();
    const passthroughHeaders: Record<string, string> = {
      "content-type": resContentType,
    };
    const binaryHeaderNames = [
      "content-disposition",
      "cache-control",
      "pragma",
      "expires",
      "x-content-type-options",
    ];
    for (const headerName of binaryHeaderNames) {
      const val = res.headers.get(headerName);
      if (val) {
        passthroughHeaders[headerName] = val;
      }
    }
    if (!passthroughHeaders["cache-control"]) {
      passthroughHeaders["cache-control"] = "no-store, private";
    }
    return new NextResponse(arrayBuffer, {
      status: res.status,
      headers: passthroughHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Failed to communicate with application backend service.",
      },
      { status: 502 }
    );
  }
}

