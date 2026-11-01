import { updateSession } from "./lib/supabase/middleware";
import type { NextRequest } from "next/server";

/**
 * Next.js 16.3+ proxy file (replaces legacy middleware.ts convention).
 * Handles Supabase SSR session refresh on every request and enforces
 * route protection for authenticated routes.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
