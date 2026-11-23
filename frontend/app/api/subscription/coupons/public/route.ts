import { NextRequest } from "next/server";
import { forwardToBackend } from "@/lib/backend-proxy";

/**
 * GET /api/subscription/coupons/public
 * Discovers active, public, non-exhausted coupons applicable to a given plan or role.
 * Forwards to Express backend with optional auth / cookies and query parameters.
 */
export async function GET(request: NextRequest) {
  return forwardToBackend(request);
}
