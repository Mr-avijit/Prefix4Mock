import { NextRequest } from "next/server";
import { forwardToBackend } from "@/lib/backend-proxy";

/**
 * GET /api/referrals/validate/[code]
 * Public endpoint to validate a referral code without revealing sensitive data.
 */
export async function GET(request: NextRequest) {
  return forwardToBackend(request);
}
