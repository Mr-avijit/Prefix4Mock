import { NextRequest } from "next/server";
import { forwardToBackend } from "@/lib/backend-proxy";

/**
 * GET /api/referrals/partner
 * Retrieves partner referral summary metrics and paginated attribution list.
 */
export async function GET(request: NextRequest) {
  return forwardToBackend(request);
}
