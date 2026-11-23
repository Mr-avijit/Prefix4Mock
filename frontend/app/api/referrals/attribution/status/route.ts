import { NextRequest } from "next/server";
import { forwardToBackend } from "@/lib/backend-proxy";

/**
 * GET /api/referrals/attribution/status
 * Retrieves current user's attribution status.
 */
export async function GET(request: NextRequest) {
  return forwardToBackend(request);
}
