import nodemailer, { Transporter } from "nodemailer";
import { query } from "../config/db";
import { getSignupSuccessTemplate } from "../email/templates/signup-success";
import { getVerificationOtpTemplate } from "../email/templates/verification-otp";
import { getAccountApprovedTemplate } from "../email/templates/account-approved";
import { getAccountSuspendedTemplate } from "../email/templates/account-suspended";
import { getAccountBlockedTemplate } from "../email/templates/account-blocked";
import { getOnboardingCompleteTemplate } from "../email/templates/onboarding-complete";
import { getLoginOtpTemplate } from "../email/templates/login-otp";
import { getSuspiciousLoginTemplate } from "../email/templates/suspicious-login";

// Centralized SMTP transporter instance
let transporterInstance: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporterInstance) {
    return transporterInstance;
  }

  const host = process.env.GMAIL_SMTP_HOST || process.env.SMTP_HOST || "smtp.gmail.com";
  const port = parseInt(process.env.GMAIL_SMTP_PORT || process.env.SMTP_PORT || "587", 10);
  const user = process.env.GMAIL_SMTP_USER || process.env.SMTP_USER || "";
  const pass = process.env.GMAIL_SMTP_APP_PASSWORD || process.env.SMTP_PASS || "";

  transporterInstance = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return transporterInstance;
}

export class EmailService {
  /**
   * Verify SMTP connection status.
   */
  static async verifyConnection(): Promise<boolean> {
    try {
      const transporter = getTransporter();
      await transporter.verify();
      console.log("[EmailService] SMTP connection verified successfully");
      return true;
    } catch (err: any) {
      console.error("[EmailService] SMTP connection failed:", err.message || "Unknown error");
      return false;
    }
  }

  /**
   * Core sendEmail function.
   */
  static async sendEmail({
    to,
    subject,
    text,
    html,
  }: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<boolean> {
    const from = process.env.SMTP_FROM || "noreply@prefix.com";
    const fromName = process.env.SMTP_FROM_NAME || "PREFIX 4 MOCK";

    try {
      const transporter = getTransporter();
      const info = await transporter.sendMail({
        from: `"${fromName}" <${from}>`,
        to,
        subject,
        text,
        html,
      });
      const maskedTo = to.includes("@") ? `${to.split("@")[0].slice(0, 2)}***@${to.split("@")[1]}` : "***";
      console.log(`[EmailService] Email sent to ${maskedTo}: messageId=${info.messageId}`);
      return true;
    } catch (err: any) {
      const maskedTo = to.includes("@") ? `${to.split("@")[0].slice(0, 2)}***@${to.split("@")[1]}` : "***";
      console.error(`[EmailService] Failed to send email to ${maskedTo}:`, err.message || err);
      return false;
    }
  }

  /**
   * Deduplication check to prevent duplicate emails.
   */
  private static async isDuplicate(userId: string, eventType: string): Promise<boolean> {
    try {
      const { rows } = await query(
        `SELECT id FROM public.notifications WHERE user_id = $1 AND type = $2 LIMIT 1`,
        [userId, eventType]
      );
      return rows.length > 0;
    } catch (error: any) {
      console.error(`[EmailService.isDuplicate] Check failed for user ${userId}:`, error.message);
      return false;
    }
  }

  /**
   * Log the sent email as a notification record to satisfy deduplication/history constraints.
   */
  private static async recordNotification(
    userId: string,
    eventType: string,
    title: string,
    message: string,
    payload: any
  ): Promise<void> {
    try {
      await query(
        `INSERT INTO public.notifications (user_id, type, title, message, priority, data, created_at)
         VALUES ($1, $2, $3, $4, 'normal', $5, NOW())`,
        [userId, eventType, title, message, JSON.stringify(payload || {})]
      );
    } catch (error: any) {
      console.error(`[EmailService.recordNotification] Insert failed for user ${userId}:`, error.message);
    }
  }

  static async sendSignupSuccessEmail(userId: string, email: string, userName: string): Promise<boolean> {
    const eventType = "signup_success";
    if (await this.isDuplicate(userId, eventType)) {
      return true;
    }

    const html = getSignupSuccessTemplate({ userName, email, accountStatus: "pending" });
    const text = `Hello ${userName},\n\nWelcome to PREFIX 4 MOCK! Your registration is received and is currently PENDING review.`;
    const subject = "Welcome to PREFIX 4 MOCK - Registration Received";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, eventType, subject, text, { email });
    }
    return sent;
  }

  static async sendEmailVerificationOtpEmail(userId: string, email: string, otp: string, expiresIn: string): Promise<boolean> {
    const html = getVerificationOtpTemplate({ email, otp, expiresIn });
    const text = `Your PREFIX 4 MOCK email verification code is: ${otp}. Valid for ${expiresIn}.`;
    const subject = "PREFIX 4 MOCK Email Verification";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, "email_otp", subject, text, { email, expiresIn });
    }
    return sent;
  }

  static async sendResendVerificationEmail(userId: string, email: string, otp: string, expiresIn: string): Promise<boolean> {
    const html = getVerificationOtpTemplate({ email, otp, expiresIn });
    const text = `Your new PREFIX 4 MOCK verification code is: ${otp}. Valid for ${expiresIn}.`;
    const subject = "PREFIX 4 MOCK Verification Code (Resent)";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent && userId) {
      await this.recordNotification(userId, "email_otp_resend", subject, text, { email, expiresIn });
    }
    return sent;
  }

  static async sendLoginOtpEmail({
    email,
    otp,
    expiresIn = "5 minutes",
    userId,
  }: {
    email: string;
    otp: string;
    expiresIn?: string;
    userId?: string | null;
  }): Promise<boolean> {
    const html = getLoginOtpTemplate({ email, otp, expiresIn });
    const text = `Your PREFIX 4 MOCK sign-in verification code is: ${otp}. Valid for ${expiresIn}.`;
    const subject = "Your PREFIX 4 MOCK Sign-In Code";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent && userId) {
      await this.recordNotification(userId, "login_otp", subject, text, { email, expiresIn });
    }
    return sent;
  }

  static async sendSignupOtpEmail({
    email,
    otp,
    expiresIn = "5 minutes",
    userId,
  }: {
    email: string;
    otp: string;
    expiresIn?: string;
    userId?: string | null;
  }): Promise<boolean> {
    const html = getVerificationOtpTemplate({ email, otp, expiresIn });
    const text = `Your PREFIX 4 MOCK signup verification code is: ${otp}. Valid for ${expiresIn}.`;
    const subject = "Verify Your Email - PREFIX 4 MOCK Registration";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent && userId) {
      await this.recordNotification(userId, "signup_otp", subject, text, { email, expiresIn });
    }
    return sent;
  }

  static async sendSuspiciousLoginAlert({
    email,
    ipAddress,
    userAgent,
    userId,
  }: {
    email: string;
    ipAddress?: string;
    userAgent?: string;
    userId?: string | null;
  }): Promise<boolean> {
    const time = new Date().toUTCString();
    const html = getSuspiciousLoginTemplate({ email, ipAddress, userAgent, time });
    const text = `Security Alert: New sign-in detected on your PREFIX 4 MOCK account from IP ${ipAddress || "Unknown"} at ${time}.`;
    const subject = "Security Alert: New Sign-In to PREFIX 4 MOCK";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent && userId) {
      await this.recordNotification(userId, "suspicious_login_alert", subject, text, { ipAddress, userAgent, time });
    }
    return sent;
  }

  static async sendAccountApprovalEmail(userId: string, email: string): Promise<boolean> {
    const eventType = "account_approved";
    if (await this.isDuplicate(userId, eventType)) {
      return true;
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const loginUrl = `${appUrl}/?auth=signin`;
    const html = getAccountApprovedTemplate({ email, loginUrl });
    const text = `Your PREFIX 4 MOCK account has been approved. Log in at ${loginUrl} and complete onboarding.`;
    const subject = "Your PREFIX 4 MOCK account has been approved";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, eventType, subject, text, { email, loginUrl });
    }
    return sent;
  }

  static async sendAccountSuspensionEmail(userId: string, email: string, reason?: string): Promise<boolean> {
    const eventType = "account_suspended";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const supportUrl = `${appUrl}/support`;
    const html = getAccountSuspendedTemplate({ email, reason, supportUrl });
    const text = `Your PREFIX 4 MOCK account has been suspended. Reason: ${reason || "N/A"}. Contact support at ${supportUrl}`;
    const subject = "Your PREFIX 4 MOCK account has been suspended";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, eventType, subject, text, { email, reason, supportUrl });
    }
    return sent;
  }

  static async sendAccountBlockedEmail(userId: string, email: string): Promise<boolean> {
    const eventType = "account_blocked";
    if (await this.isDuplicate(userId, eventType)) {
      return true;
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const supportUrl = `${appUrl}/support`;
    const html = getAccountBlockedTemplate({ email, supportUrl });
    const text = `Your PREFIX 4 MOCK account has been blocked. Visit ${supportUrl} for help.`;
    const subject = "Your PREFIX 4 MOCK account has been blocked";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, eventType, subject, text, { email, supportUrl });
    }
    return sent;
  }

  static async sendOnboardingCompleteEmail(
    userId: string,
    email: string,
    role: string,
    schoolName?: string | null
  ): Promise<boolean> {
    const eventType = "onboarding_completed";
    if (await this.isDuplicate(userId, eventType)) {
      return true;
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const dashboardUrl = `${appUrl}/${role}/dashboard`;
    const html = getOnboardingCompleteTemplate({ email, role, schoolName, dashboardUrl });
    const text = `Your PREFIX 4 MOCK onboarding is complete. Access your dashboard at ${dashboardUrl}`;
    const subject = "Your PREFIX 4 MOCK onboarding is complete";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, eventType, subject, text, { email, role, schoolName, dashboardUrl });
    }
    return sent;
  }

  static async sendSubscriptionSuccessEmail(
    userId: string,
    email: string,
    userName: string,
    data: {
      role: string;
      planName: string;
      duration: string;
      startDate: string;
      endDate: string;
      amountPaid: string;
      paymentMethod: string;
      paymentId: string;
      invoiceNumber: string;
      autoRenew: boolean;
      couponCode?: string | null;
      supportEmail: string;
    }
  ): Promise<boolean> {
    const eventType = `purchase-success:${data.paymentId}`;
    if (await this.isDuplicate(userId, eventType)) {
      console.log(`[EmailService] Success email already sent for payment ${data.paymentId}. Skipping.`);
      return true;
    }

    const { getSubscriptionSuccessTemplate } = require("../email/templates/subscription-emails");
    const html = getSubscriptionSuccessTemplate({ userName, ...data });
    const text = `Hello ${userName},\n\nYour subscription purchase for ${data.planName} was successful. Amount paid: INR ${data.amountPaid}.`;
    const subject = "Subscription Purchase Successful — PREFIX 4 MOCK";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, eventType, subject, text, data);
    }
    return sent;
  }

  static async sendSubscriptionFailureEmail(
    userId: string,
    email: string,
    userName: string,
    data: {
      planName: string;
      duration: string;
      amountAttempted: string;
      failureStatus: string;
      orderId?: string | null;
      dateStr: string;
      supportEmail: string;
    }
  ): Promise<boolean> {
    const refId = data.orderId || `fail_${Date.now()}`;
    const eventType = `purchase-failed:${refId}`;
    if (await this.isDuplicate(userId, eventType)) {
      console.log(`[EmailService] Failure email already sent for reference ${refId}. Skipping.`);
      return true;
    }

    const { getSubscriptionFailureTemplate } = require("../email/templates/subscription-emails");
    const html = getSubscriptionFailureTemplate({ userName, ...data });
    const text = `Hello ${userName},\n\nYour subscription payment for ${data.planName} failed. Reason: ${data.failureStatus}.`;
    const subject = "Subscription Payment Failed — PREFIX 4 MOCK";

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, eventType, subject, text, data);
    }
    return sent;
  }

  static async sendSubscriptionExpiryReminderEmail(
    userId: string,
    email: string,
    userName: string,
    subscriptionId: string,
    data: {
      planName: string;
      remainingDays: number;
      expiryDate: string;
      status: string;
      supportEmail: string;
    }
  ): Promise<boolean> {
    const eventType = `expiry-reminder:${subscriptionId}:${data.expiryDate}:${data.remainingDays}`;
    if (await this.isDuplicate(userId, eventType)) {
      console.log(`[EmailService] Expiry reminder already sent for sub ${subscriptionId} day ${data.remainingDays}. Skipping.`);
      return true;
    }

    const { getSubscriptionExpiryTemplate } = require("../email/templates/subscription-emails");
    const html = getSubscriptionExpiryTemplate({ userName, ...data });
    const dayWord = data.remainingDays === 0 ? "today" : `in ${data.remainingDays} days`;
    const text = `Hello ${userName},\n\nYour PREFIX 4 MOCK subscription for "${data.planName}" expires ${dayWord} (${data.expiryDate}).`;
    const subject = `Your PREFIX 4 MOCK subscription expires ${dayWord}`;

    const sent = await this.sendEmail({ to: email, subject, text, html });
    if (sent) {
      await this.recordNotification(userId, eventType, subject, text, data);
    }
    return sent;
  }
}
