import Razorpay from "razorpay";
import { config } from "./env";

let razorpayInstance: Razorpay | null = null;

export function getRazorpayClient(): Razorpay {
  if (razorpayInstance) return razorpayInstance;

  const keyId = config.RAZORPAY_KEY_ID;
  const keySecret = config.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error("[RazorpayConfig] RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured.");
  }

  razorpayInstance = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });

  return razorpayInstance;
}
