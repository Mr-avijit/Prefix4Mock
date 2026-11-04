import { NextRequest } from "next/server";
import { forwardToBackend } from "@/lib/backend-proxy";

export async function PUT(request: NextRequest) {
  return forwardToBackend(request);
}
