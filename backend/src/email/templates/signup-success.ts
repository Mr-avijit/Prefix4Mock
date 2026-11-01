// lib/email/templates/signup-success.ts
import { wrapInBaseTemplate } from "./base";

export function getSignupSuccessTemplate(data: {
  userName: string;
  email: string;
  accountStatus: string;
}): string {
  const heading = "Registration Successfully Received";
  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Hello ${data.userName},
    </p>
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Welcome to <strong>PREFIX 4 MOCK</strong>! We are pleased to confirm that your registration has been successfully received for the email address <strong>${data.email}</strong>.
    </p>
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Your account status is currently <strong>PENDING</strong> administrator approval. Our team will review your application details shortly.
    </p>
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      You will receive another email notification as soon as your account is approved and activated.
    </p>
  `;
  const supportNoteHtml = `
    <strong>Security &bull; Support Note:</strong> If you did not register for this account, please ignore this email or contact support.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}
