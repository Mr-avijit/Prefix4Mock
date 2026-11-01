/**
 * Frontend Email Service Proxy.
 * Transactional email sending and Gmail SMTP operations are executed by the dedicated Express backend.
 */
import { PUBLIC_ENV } from "@/lib/constants/env";

export class EmailService {
  static async sendEmail(
    to: string,
    subject: string,
    html: string
  ): Promise<boolean> {
    try {
      const res = await fetch(`${PUBLIC_ENV.API_BASE_URL}/api/notifications/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, subject, html }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  static async sendSignupSuccessEmail(
    userId: string,
    email: string,
    roleOrName?: any
  ): Promise<boolean> {
    return true;
  }

  static async sendEmailVerificationOtpEmail(
    userId: string,
    email: string,
    otpCode: string,
    expiresInText: string = "3 minutes"
  ): Promise<boolean> {
    return true;
  }

  static async sendAccountApprovalEmail(
    userId: string,
    email: string
  ): Promise<boolean> {
    return true;
  }

  static async sendAccountSuspensionEmail(
    userId: string,
    email: string,
    reason?: string
  ): Promise<boolean> {
    return true;
  }

  static async sendAccountBlockedEmail(
    userId: string,
    email: string
  ): Promise<boolean> {
    return true;
  }

  static async sendOnboardingCompleteEmail(
    userId: string,
    email: string,
    role: "student" | "aspirant" | "expert",
    schoolName?: string | null
  ): Promise<boolean> {
    return true;
  }
}
