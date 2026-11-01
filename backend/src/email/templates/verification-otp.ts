// lib/email/templates/verification-otp.ts
import { wrapInBaseTemplate } from "./base";

export function getVerificationOtpTemplate(data: {
  email: string;
  otp: string;
  expiresIn: string;
}): string {
  const heading = "Verify Your Email Address";
  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      You requested an email verification code for your <strong>PREFIX 4 MOCK</strong> registration.
    </p>
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Use the following 6-digit verification code to complete your signup process:
    </p>
    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center" style="background-color: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 18px 40px;">
          <span style="font-size: 32px; font-weight: 800; color: #0f172a; letter-spacing: 0.25em; font-family: 'Courier New', Courier, monospace;">${data.otp}</span>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 24px 0; font-size: 13px; line-height: 1.6; color: #64748b; text-align: center;">
      This verification code is valid for <strong>${data.expiresIn}</strong> and can only be used once.
    </p>
  `;
  const supportNoteHtml = `
    <strong>Security Warning:</strong> This verification code was requested for <strong>${data.email}</strong>. If you did not initiate this request, you can safely ignore this email.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}
