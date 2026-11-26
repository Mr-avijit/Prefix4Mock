import { NextRequest } from "next/server";
import { forwardToBackend } from "@/lib/backend-proxy";

export async function GET(request: NextRequest) {
  return forwardToBackend(request);
}

export async function POST(request: NextRequest) {
  return forwardToBackend(request);
}

export async function PUT(request: NextRequest) {
  return forwardToBackend(request);
}

export async function PATCH(request: NextRequest) {
  return forwardToBackend(request);
}

export async function DELETE(request: NextRequest) {
  return forwardToBackend(request);
}
