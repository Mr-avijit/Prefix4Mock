import { NextRequest } from "next/server";
import { forwardToBackend } from "@/lib/backend-proxy";

/**
 * POST /api/referrals/capture
 * Records a visitor referral click, sets referral cookie, increments metrics.
 */
export async function POST(request: NextRequest) {
  return forwardToBackend(request);
}
