// backend/src/email/templates/login-otp.ts
import { wrapInBaseTemplate } from "./base";

export function getLoginOtpTemplate(data: {
  email: string;
  otp: string;
  expiresIn: string;
}): string {
  const heading = "Your Secure Sign-In Code";
  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      A sign-in request was initiated for your <strong>PREFIX 4 MOCK</strong> account.
    </p>
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Use the following single-use verification code to complete your sign-in:
    </p>
    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center" style="background-color: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 18px 40px;">
          <span style="font-size: 32px; font-weight: 800; color: #0f172a; letter-spacing: 0.25em; font-family: 'Courier New', Courier, monospace;">${data.otp}</span>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 24px 0; font-size: 13px; line-height: 1.6; color: #64748b; text-align: center;">
      This code is valid for <strong>${data.expiresIn}</strong> and will expire automatically after one use.
    </p>
  `;
  const supportNoteHtml = `
    <strong>Security Warning:</strong> This login code was requested for <strong>${data.email}</strong>. If you did not attempt to sign in, someone may be trying to access your account. Please ensure your email account is secure.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}

