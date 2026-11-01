// lib/razorpay/client.ts
import Razorpay from 'razorpay';

export function getRazorpayClient() {
  // Support both RAZORPAY_KEY_ID and NEXT_PUBLIC_RAZORPAY_KEY_ID (whichever is set)
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error(
      'Razorpay credentials missing. Ensure RAZORPAY_KEY_ID (or NEXT_PUBLIC_RAZORPAY_KEY_ID) '
      + 'and RAZORPAY_KEY_SECRET are set in .env.local'
    );
  }

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}
