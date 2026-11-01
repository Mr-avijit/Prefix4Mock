// lib/email/templates/base.ts

interface BaseTemplateProps {
  heading: string;
  contentHtml: string;
  supportNoteHtml?: string;
}

export function wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml }: BaseTemplateProps): string {
  const currentYear = new Date().getFullYear();
  const supportSection = supportNoteHtml
    ? `
      <tr>
        <td style="padding: 20px 40px; background-color: #fafafa; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.6;">
          ${supportNoteHtml}
        </td>
      </tr>
    `
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${heading}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">
  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; padding: 40px 20px;">
    <tr>
      <td align="center">
        <!-- Main Card -->
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 560px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.02);">
          
          <!-- Brand Header -->
          <tr>
            <td align="center" style="padding: 32px 40px 24px 40px; border-bottom: 1px solid #e2e8f0;">
              <table border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <span style="font-size: 20px; font-weight: 800; letter-spacing: 0.15em; color: #0f172a; text-transform: uppercase;">PREFIX 4 MOCK</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Email Heading & Body Content -->
          <tr>
            <td style="padding: 40px 40px 32px 40px;">
              <h1 style="margin: 0 0 20px 0; font-size: 22px; font-weight: 700; color: #0f172a; letter-spacing: -0.02em;">${heading}</h1>
              ${contentHtml}
            </td>
          </tr>

          <!-- Support / Security Note -->
          ${supportSection}

          <!-- Footer -->
          <tr>
            <td align="center" style="padding: 32px 40px; background-color: #f1f5f9; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="margin: 0; font-size: 13px; font-weight: 700; color: #334155; text-transform: uppercase; letter-spacing: 0.1em;">PREFIX 4 MOCK</p>
              <p style="margin: 4px 0 0 0; font-size: 11px; color: #64748b;">Education &bull; Mock Tests &bull; Analytics</p>
              <p style="margin: 16px 0 0 0; font-size: 11px; color: #94a3b8;">&copy; ${currentYear} PREFIX 4 MOCK. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
