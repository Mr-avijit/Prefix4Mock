import { NextRequest } from "next/server";
import { forwardToBackend } from "@/lib/backend-proxy";

/**
 * GET /api/referrals/me
 * Retrieves current user's / partner's referral identity and sharable link.
 */
export async function GET(request: NextRequest) {
  return forwardToBackend(request);
}
