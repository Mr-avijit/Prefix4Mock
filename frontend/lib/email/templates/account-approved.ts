// lib/email/templates/account-approved.ts
import { wrapInBaseTemplate } from "./base";

export function getAccountApprovedTemplate(data: {
  email: string;
  loginUrl: string;
}): string {
  const heading = "Account Approved Successfully";
  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      We are pleased to inform you that your <strong>PREFIX 4 MOCK</strong> account application has been reviewed and approved by the administrator.
    </p>
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Your account for <strong>${data.email}</strong> is now active. You can log in and begin using the platform immediately.
    </p>
    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center">
          <a href="${data.loginUrl}" style="display: inline-block; padding: 14px 28px; background-color: #0f172a; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid #0f172a;">Login to Your Account</a>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      <strong>Note on First-Time Access:</strong> Upon logging in for the first time, you will be guided through a required onboarding setup to select your study track, exam target, or professional profile configuration.
    </p>
  `;
  const supportNoteHtml = `
    <strong>Security Alert:</strong> This email was dispatched to <strong>${data.email}</strong>. If you did not register for this platform, please secure your credentials immediately and contact support.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}
