// backend/src/email/templates/suspicious-login.ts
import { wrapInBaseTemplate } from "./base";

export function getSuspiciousLoginTemplate(data: {
  email: string;
  ipAddress?: string;
  userAgent?: string;
  time: string;
}): string {
  const heading = "New Sign-In to Your Account";
  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      We detected a successful sign-in to your <strong>PREFIX 4 MOCK</strong> account from a new device or browser session.
    </p>
    <table border="0" cellpadding="8" cellspacing="0" style="margin: 20px 0; width: 100%; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 13px;">
      <tr style="background-color: #f8fafc;">
        <td style="font-weight: 600; color: #475569; width: 30%;">Time:</td>
        <td style="color: #0f172a;">${data.time}</td>
      </tr>
      <tr>
        <td style="font-weight: 600; color: #475569;">IP Address:</td>
        <td style="color: #0f172a;">${data.ipAddress || "Unknown"}</td>
      </tr>
      <tr style="background-color: #f8fafc;">
        <td style="font-weight: 600; color: #475569;">Device / Client:</td>
        <td style="color: #0f172a;">${data.userAgent || "Unknown Browser"}</td>
      </tr>
    </table>
    <p style="margin: 0 0 24px 0; font-size: 13px; line-height: 1.6; color: #64748b;">
      If this was you, you can safely disregard this email. If you did not sign in, please immediately use the <strong>Logout from all devices</strong> option in your account settings.
    </p>
  `;
  const supportNoteHtml = `
    <strong>Security Alert:</strong> If you suspect unauthorized access, contact PREFIX 4 MOCK Security Support immediately.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}

