// lib/email/templates/verification-resend.ts
import { getVerificationOtpTemplate } from "./verification-otp";

export function getVerificationResendTemplate(data: {
  email: string;
  otp: string;
  expiresIn: string;
}): string {
  // Reuses the verification OTP layout with consistent branding
  return getVerificationOtpTemplate(data);
}
