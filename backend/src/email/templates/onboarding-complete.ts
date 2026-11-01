// lib/email/templates/onboarding-complete.ts
import { wrapInBaseTemplate } from "./base";

export function getOnboardingCompleteTemplate(data: {
  email: string;
  role: string;
  schoolName?: string | null;
  dashboardUrl: string;
}): string {
  const heading = "Onboarding Process Completed";
  
  const roleLabel = data.role.charAt(0).toUpperCase() + data.role.slice(1);
  const detailText = data.schoolName && data.role === "student"
    ? `<p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
        Your profile is now verified and linked to your school: <strong>${data.schoolName}</strong>.
       </p>`
    : "";

  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Congratulations! Your <strong>PREFIX 4 MOCK</strong> profile setup has been successfully completed for <strong>${data.email}</strong>.
    </p>
    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Your account is ready and configured under the <strong>${roleLabel}</strong> role profile.
    </p>
    ${detailText}
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      You can now log in to access your dashboard, custom mock tests, analytics tracking, and study tools:
    </p>
    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center">
          <a href="${data.dashboardUrl}" style="display: inline-block; padding: 14px 28px; background-color: #0f172a; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid #0f172a;">Go to Dashboard</a>
        </td>
      </tr>
    </table>
  `;
  const supportNoteHtml = `
    <strong>Support Note:</strong> If you need to make changes to your profile details, you can edit them directly in your profile settings inside the dashboard.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}
