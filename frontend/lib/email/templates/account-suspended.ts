// lib/email/templates/account-suspended.ts
import { wrapInBaseTemplate } from "./base";

export function getAccountSuspendedTemplate(data: {
  email: string;
  reason?: string;
  supportUrl: string;
}): string {
  const heading = "Account Temporarily Suspended";
  const reasonText = data.reason
    ? `<p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155; padding: 12px; background-color: #f8fafc; border-left: 4px solid #cbd5e1;">
        <strong>Reason provided:</strong> ${data.reason}
       </p>`
    : "";

  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      We are writing to inform you that your <strong>PREFIX 4 MOCK</strong> account linked to <strong>${data.email}</strong> has been temporarily suspended by the administrator.
    </p>
    ${reasonText}
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      During suspension, your access to active dashboards, mock tests, and billing options is temporarily deactivated. If you believe this is an error or would like to submit an appeal, please click below to contact support.
    </p>
    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center">
          <a href="${data.supportUrl}" style="display: inline-block; padding: 14px 28px; background-color: #ffffff; color: #0f172a; font-size: 14px; font-weight: 700; text-decoration: none; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid #e2e8f0;">Contact Support / Appeal</a>
        </td>
      </tr>
    </table>
  `;
  const supportNoteHtml = `
    <strong>Support Note:</strong> If you did not receive prior communication regarding this suspension, please refer to the platform policy documentation.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}
