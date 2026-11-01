// lib/email/templates/account-blocked.ts
import { wrapInBaseTemplate } from "./base";

export function getAccountBlockedTemplate(data: {
  email: string;
  supportUrl: string;
}): string {
  const heading = "Account Access Blocked";
  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      We regret to inform you that your <strong>PREFIX 4 MOCK</strong> account linked to <strong>${data.email}</strong> has been permanently blocked.
    </p>
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      This decision was made after a review of your account activities or policy non-compliance. Access to all platform features, resources, and billing options has been revoked.
    </p>
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      If you require clarification or want to retrieve account data, please refer to our support guidelines:
    </p>
    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center">
          <a href="${data.supportUrl}" style="display: inline-block; padding: 14px 28px; background-color: #ffffff; color: #dc2626; font-size: 14px; font-weight: 700; text-decoration: none; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid #fca5a5;">View Help Center</a>
        </td>
      </tr>
    </table>
  `;
  const supportNoteHtml = `
    <strong>Support Note:</strong> Do not reply to this automated message. Any correspondence should be opened directly via the Help Center.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}
