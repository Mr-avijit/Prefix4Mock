import { NextRequest, NextResponse } from "next/server";
import { getCanonicalBackendOrigin } from "@/lib/api-config";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    const eventId = req.headers.get("x-razorpay-event-id") || "";

    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": signature,
        "x-razorpay-event-id": eventId,
      },
      body: rawBody,
    });

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Webhook proxy failed" }, { status: 500 });
  }
}
