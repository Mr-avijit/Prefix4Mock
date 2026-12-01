export type AuthRequestKind =
  | "api"
  | "server_action"
  | "fetch"
  | "document_navigation";

export interface HeaderReader {
  get(name: string): string | null;
  has?(name: string): boolean;
}

export interface RequestClassificationInput {
  method: string;
  pathname: string;
  headers: HeaderReader;
}

function hasHeader(headers: HeaderReader, name: string): boolean {
  if (typeof headers.has === "function") {
    return headers.has(name);
  }
  return headers.get(name) !== null;
}

/**
 * Classifies incoming requests in Next.js middleware so auth enforcement never
 * turns Next.js Server Actions (`Next-Action`) or programmatic `fetch()` calls
 * into HTTP 307 redirects to `/?auth=required` (which causes POST /?auth=required 200 HTML).
 */
export function classifyAuthRequest(input: RequestClassificationInput): AuthRequestKind {
  const pathname = input.pathname || "/";
  const method = (input.method || "GET").toUpperCase();

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return "api";
  }

  // Next.js App Router Server Actions always send Next-Action on POST requests
  if (hasHeader(input.headers, "next-action")) {
    return "server_action";
  }

  const contentType = (input.headers.get("content-type") || "").toLowerCase();
  if (method === "POST" && contentType.includes("text/x-component")) {
    return "server_action";
  }

  const accept = (input.headers.get("accept") || "").toLowerCase();
  const secFetchDest = (input.headers.get("sec-fetch-dest") || "").toLowerCase();
  const secFetchMode = (input.headers.get("sec-fetch-mode") || "").toLowerCase();
  const xRequestedWith = (input.headers.get("x-requested-with") || "").toLowerCase();
  const isRscTransition =
    hasHeader(input.headers, "rsc") || hasHeader(input.headers, "next-router-prefetch");

  // Non-GET/HEAD requests without HTML navigation intent (RPCs, mutations, etc.)
  if (method !== "GET" && method !== "HEAD") {
    return "fetch";
  }

  // Programmatic XHR/fetch requests expecting JSON or explicitly non-document destination
  if (xRequestedWith === "xmlhttprequest") {
    return "fetch";
  }

  if (accept.includes("application/json") && !accept.includes("text/html")) {
    return "fetch";
  }

  // Browser fetch() sends Sec-Fetch-Dest: empty and/or Sec-Fetch-Mode: cors.
  // Next.js client-side <Link> RSC transitions send RSC: 1 on GET and expect page navigation behavior.
  if (
    !isRscTransition &&
    (secFetchDest === "empty" || secFetchMode === "cors") &&
    !accept.includes("text/html")
  ) {
    return "fetch";
  }

  if (!isRscTransition && secFetchDest === "empty" && method === "GET") {
    return "fetch";
  }

  return "document_navigation";
}

export function shouldRedirectOnAuthDecision(kind: AuthRequestKind): boolean {
  return kind === "document_navigation";
}
