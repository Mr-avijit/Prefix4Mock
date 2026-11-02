// lib/services/notification.service.ts
import { createAdminClient } from "@/lib/supabase/server";
import nodemailer from "nodemailer";
import { logger, maskEmail } from "@/lib/logger";

export class NotificationService {
  /**
   * Helper method to send a real email using SMTP if configured,
   * or fall back to simulation logs.
   */
  private static async sendEmailDirect({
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
    const smtpHost = process.env.SMTP_HOST || "smtp.gmail.com";
    const smtpPort = parseInt(process.env.SMTP_PORT || "587", 10);
    const smtpUser = process.env.SMTP_USER || "";
    const smtpPass = process.env.SMTP_PASS || "";
    const smtpFrom = process.env.SMTP_FROM || "noreply@prefix.com";
    const smtpFromName = process.env.SMTP_FROM_NAME || "Prefix4Mock Service";

    if (!smtpUser || !smtpPass) {
      logger.warn(`[NotificationService] Nodemailer SIMULATOR: SMTP credentials not set (SMTP_USER/SMTP_PASS). Simulated sending email to: ${maskEmail(to)} (Subject: ${subject})`);
      return true;
    }

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465, // true for 465, false for other ports
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      const info = await transporter.sendMail({
        from: `"${smtpFromName}" <${smtpFrom}>`,
        to,
        subject,
        text,
        html,
      });

      logger.info(`[NotificationService] Real email sent to ${maskEmail(to)}: MessageID=${info.messageId}`);
      return true;
    } catch (err: any) {
      logger.error(`[NotificationService] Failed to send real email to ${maskEmail(to)}: ${err.message || err}`);
      return false;
    }
  }

  /**
   * Sends an account approval email and records the event in public.notifications.
   * Employs stateful database checks to enforce single-delivery guarantees.
   */
  static async sendApprovalEmail(userId: string, email: string): Promise<{ success: boolean; alreadySent?: boolean }> {
    const adminClient = createAdminClient();

    try {
      // 1. Deduplication check: Check if an approval notification was already recorded
      const { data: existingNotification, error: checkError } = await adminClient
        .from("notifications")
        .select("id")
        .eq("user_id", userId)
        .eq("type", "account_approved")
        .maybeSingle();

      if (checkError) {
        console.error(`[NotificationService.sendApprovalEmail] Deduplication check failed for user ${userId}:`, checkError.message);
      }

      if (existingNotification) {
        logger.info(`[NotificationService.sendApprovalEmail] Approval email already sent previously to ${maskEmail(email)}. Skipping.`);
        return { success: true, alreadySent: true };
      }

      // 2. Insert notification record first to lock the event and prevent race conditions
      const subject = "Your Prefix4Mock account has been approved!";
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      const messageText = `Dear User,\n\nWe are pleased to inform you that your Prefix4Mock account has been approved by the administrator. You can now log in at ${appUrl}.\n\nAfter logging in, you will be guided through our first-time onboarding process to complete your setup.\n\nBest regards,\nPrefix4Mock Team`;
      
      const messageHtml = `
        <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #6366f1;">Your Prefix4Mock account has been approved!</h2>
          <p>Dear User,</p>
          <p>We are pleased to inform you that your Prefix4Mock account has been approved by the administrator.</p>
          <p>You can now log in to your account at:</p>
          <p style="margin: 20px 0;"><a href="${appUrl}" style="background-color: #6366f1; color: white; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Login to Dashboard</a></p>
          <p>After logging in, you will be guided through our first-time onboarding process to complete your profile setup.</p>
          <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 20px 0;" />
          <p style="font-size: 12px; color: #64748b;">This email was automatically sent by Prefix4Mock. If you did not register, please ignore this email.</p>
        </div>
      `;

      const { error: insertError } = await adminClient
        .from("notifications")
        .insert({
          user_id: userId,
          type: "account_approved",
          title: subject,
          message: messageText,
          priority: "high",
          data: {
            recipient: email,
            app_url: appUrl,
          }
        });

      if (insertError) {
        throw new Error(`Failed to record approval notification: ${insertError.message}`);
      }

      // 3. Dispatch real or simulated email
      await this.sendEmailDirect({
        to: email,
        subject,
        text: messageText,
        html: messageHtml,
      });

      return { success: true };
    } catch (err: any) {
      console.error(`[NotificationService.sendApprovalEmail] Error for user ${userId}:`, err.message || err);
      return { success: false };
    }
  }

  /**
   * Sends an onboarding completion email mapping the user's role-specific completion.
   * Employs stateful database checks to enforce single-delivery guarantees.
   */
  static async sendOnboardingCompletionEmail(
    userId: string,
    email: string,
    schoolName: string
  ): Promise<{ success: boolean; alreadySent?: boolean }> {
    const adminClient = createAdminClient();

    try {
      // 1. Deduplication check: Check if an onboarding completion notification was already recorded
      const { data: existingNotification, error: checkError } = await adminClient
        .from("notifications")
        .select("id")
        .eq("user_id", userId)
        .eq("type", "onboarding_completed")
        .maybeSingle();

      if (checkError) {
        console.error(`[NotificationService.sendOnboardingCompletionEmail] Deduplication check failed for user ${userId}:`, checkError.message);
      }

      if (existingNotification) {
        logger.info(`[NotificationService.sendOnboardingCompletionEmail] Onboarding completion email already sent previously to ${maskEmail(email)}. Skipping.`);
        return { success: true, alreadySent: true };
      }

      // 2. Insert notification record first to lock the event and prevent race conditions
      const subject = "Welcome to Prefix4Mock - Onboarding Completed!";
      const messageText = `Dear Student,\n\nCongratulations! You have successfully completed your onboarding on Prefix4Mock.\n\nYour profile has been mapped to your school: ${schoolName}.\n\nYou can now access your customized competitive exam preparation and dashboard.\n\nBest regards,\nPrefix4Mock Team`;
      
      const messageHtml = `
        <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #6366f1;">Onboarding Completed!</h2>
          <p>Dear Student,</p>
          <p>Congratulations! You have successfully completed your onboarding on Prefix4Mock.</p>
          <p>Your profile is now verified and linked to your school: <strong>${schoolName}</strong>.</p>
          <p>You can now access your customized dashboard, practice resources, and mock tests.</p>
          <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 20px 0;" />
          <p style="font-size: 12px; color: #64748b;">This email was automatically sent by Prefix4Mock. All rights reserved.</p>
        </div>
      `;

      const { error: insertError } = await adminClient
        .from("notifications")
        .insert({
          user_id: userId,
          type: "onboarding_completed",
          title: subject,
          message: messageText,
          priority: "high",
          data: {
            recipient: email,
            school_name: schoolName,
          }
        });

      if (insertError) {
        throw new Error(`Failed to record onboarding notification: ${insertError.message}`);
      }

      // 3. Dispatch real or simulated email
      await this.sendEmailDirect({
        to: email,
        subject,
        text: messageText,
        html: messageHtml,
      });

      return { success: true };
    } catch (err: any) {
      console.error(`[NotificationService.sendOnboardingCompletionEmail] Error for user ${userId}:`, err.message || err);
      return { success: false };
    }
  }

  /**
   * Generic onboarding completion email for non-student roles (Aspirant / Expert).
   */
  static async sendGenericOnboardingCompletionEmail(
    userId: string,
    email: string,
    roleCode: string
  ): Promise<{ success: boolean; alreadySent?: boolean }> {
    const adminClient = createAdminClient();

    try {
      // 1. Deduplication check
      const { data: existingNotification, error: checkError } = await adminClient
        .from("notifications")
        .select("id")
        .eq("user_id", userId)
        .eq("type", "onboarding_completed")
        .maybeSingle();

      if (checkError) {
        console.error(`[NotificationService.sendGenericOnboardingCompletionEmail] Deduplication check failed for user ${userId}:`, checkError.message);
      }

      if (existingNotification) {
        logger.info(`[NotificationService.sendGenericOnboardingCompletionEmail] Onboarding completion email already sent previously to ${maskEmail(email)}. Skipping.`);
        return { success: true, alreadySent: true };
      }

      // 2. Insert notification record
      const subject = "Welcome to Prefix4Mock - Onboarding Completed!";
      const capitalizedRole = roleCode.charAt(0).toUpperCase() + roleCode.slice(1);
      const messageText = `Dear ${capitalizedRole},\n\nCongratulations! You have successfully completed your onboarding on Prefix4Mock in your role as an ${capitalizedRole}.\n\nYou can now access your customized dashboard and platform features.\n\nBest regards,\nPrefix4Mock Team`;
      
      const messageHtml = `
        <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #6366f1;">Onboarding Completed!</h2>
          <p>Dear ${capitalizedRole},</p>
          <p>Congratulations! You have successfully completed your onboarding on Prefix4Mock.</p>
          <p>Your account is now activated as an <strong>${capitalizedRole}</strong>.</p>
          <p>You can now access your personalized dashboard and begin using the platform.</p>
          <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 20px 0;" />
          <p style="font-size: 12px; color: #64748b;">This email was automatically sent by Prefix4Mock. All rights reserved.</p>
        </div>
      `;

      const { error: insertError } = await adminClient
        .from("notifications")
        .insert({
          user_id: userId,
          type: "onboarding_completed",
          title: subject,
          message: messageText,
          priority: "high",
          data: {
            recipient: email,
            role_code: roleCode,
          }
        });

      if (insertError) {
        throw new Error(`Failed to record onboarding notification: ${insertError.message}`);
      }

      // 3. Dispatch
      await this.sendEmailDirect({
        to: email,
        subject,
        text: messageText,
        html: messageHtml,
      });

      return { success: true };
    } catch (err: any) {
      console.error(`[NotificationService.sendGenericOnboardingCompletionEmail] Error for user ${userId}:`, err.message || err);
      return { success: false };
    }
  }
}
