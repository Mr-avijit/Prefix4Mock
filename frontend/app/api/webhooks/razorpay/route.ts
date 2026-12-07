import { NextRequest, NextResponse } from "next/server";
import { getCanonicalBackendOrigin } from "@/lib/api-config";

export async function POST(req: NextRequest) {
  try {
    const rawBytes = new Uint8Array(await req.arrayBuffer());
    const signature = req.headers.get("x-razorpay-signature") || "";
    const eventId = req.headers.get("x-razorpay-event-id") || "";
    const contentType = req.headers.get("content-type") || "application/json";

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "x-razorpay-signature": signature,
      "x-razorpay-event-id": eventId,
    };

    const requestId = req.headers.get("x-request-id");
    if (requestId) headers["x-request-id"] = requestId;
    const correlationId = req.headers.get("x-correlation-id");
    if (correlationId) headers["x-correlation-id"] = correlationId;

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/webhooks/razorpay`, {
      method: "POST",
      headers,
      body: rawBytes,
      cache: "no-store",
    });

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Webhook proxy failed" }, { status: 502 });
  }
}
