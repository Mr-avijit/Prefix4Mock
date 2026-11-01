// lib/email/templates/subscription-emails.ts
import { wrapInBaseTemplate } from "./base";

/**
 * 1. Subscription Purchase Success Template
 */
export function getSubscriptionSuccessTemplate(data: {
  userName: string;
  role: string;
  planName: string;
  duration: string;
  startDate: string;
  endDate: string;
  amountPaid: string;
  paymentMethod: string;
  paymentId: string;
  invoiceNumber: string;
  autoRenew: boolean;
  couponCode?: string | null;
  supportEmail: string;
}): string {
  const heading = "Subscription Purchase Successful";
  
  const couponRow = data.couponCode 
    ? `<tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Promo Code:</td><td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.couponCode}</td></tr>` 
    : "";

  const contentHtml = `
    <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Dear ${data.userName},
    </p>
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Your subscription purchase has been successfully processed and activated. Below is your detailed receipt and entitlement summary.
    </p>
    
    <!-- Receipt Summary Table -->
    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; font-size: 13px; margin-bottom: 24px;">
      <thead>
        <tr style="border-bottom: 2px solid #e2e8f0; font-weight: 700; color: #0f172a;">
          <th style="padding: 8px 0; text-align: left; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em;">Order Item</th>
          <th style="padding: 8px 0; text-align: right; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em;">Details</th>
        </tr>
      </thead>
      <tbody>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Plan Package:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.planName}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Account Role:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right; capitalize">${data.role}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Billing Duration:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.duration}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Active Period:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.startDate} to ${data.endDate}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Invoice Reference:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right; font-family: monospace;">${data.invoiceNumber}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Transaction Gateway ID:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right; font-family: monospace;">${data.paymentId}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Payment Method:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.paymentMethod}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Auto-Renew Mandate:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.autoRenew ? "Enabled (Scheduled)" : "Disabled (One-Time)"}</td>
        </tr>
        ${couponRow}
        <tr style="border-top: 2px solid #e2e8f0; font-size: 14px; font-weight: 800;">
          <td style="padding: 12px 0; color: #0f172a;">Grand Total:</td>
          <td style="padding: 12px 0; color: #0f172a; text-align: right;">INR ${data.amountPaid}</td>
        </tr>
      </tbody>
    </table>

    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center">
          <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/student/dashboard" style="display: inline-block; padding: 12px 24px; background-color: #0f172a; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em;">Access Dashboard</a>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.6; color: #64748b;">
      Your PDF Tax Invoice is ready and can be downloaded anytime from the billing history tab under settings.
    </p>
  `;

  const supportNoteHtml = `
    <strong>Support Assistance:</strong> For queries regarding charges, refunds, or payment reconciliation, reach out to our billing desk at <strong>${data.supportEmail}</strong>.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}

/**
 * 2. Subscription Payment Failed Template
 */
export function getSubscriptionFailureTemplate(data: {
  userName: string;
  planName: string;
  duration: string;
  amountAttempted: string;
  failureStatus: string;
  orderId?: string | null;
  dateStr: string;
  supportEmail: string;
}): string {
  const heading = "Subscription Payment Failed";
  const orderRow = data.orderId 
    ? `<tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Order Reference ID:</td><td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right; font-family: monospace;">${data.orderId}</td></tr>` 
    : "";

  const contentHtml = `
    <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Dear ${data.userName},
    </p>
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #64748b; font-weight: 600;">
      We were unable to process your subscription payment. No funds have been collected, and your active entitlement remains unchanged.
    </p>

    <!-- Details Table -->
    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; font-size: 13px; margin-bottom: 24px;">
      <thead>
        <tr style="border-bottom: 2px solid #e2e8f0; font-weight: 700; color: #0f172a;">
          <th style="padding: 8px 0; text-align: left; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em;">Payment Parameters</th>
          <th style="padding: 8px 0; text-align: right; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em;">Status</th>
        </tr>
      </thead>
      <tbody>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Plan Package:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.planName} (${data.duration})</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Attempted Amount:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">INR ${data.amountAttempted}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Failure Description:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #b91c1c; text-align: right;">${data.failureStatus || "Payment declined by issuing bank"}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Attempted Timestamp:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.dateStr}</td>
        </tr>
        ${orderRow}
      </tbody>
    </table>

    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center">
          <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/student/billing" style="display: inline-block; padding: 12px 24px; background-color: #0f172a; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid #0f172a;">Retry Checkout</a>
        </td>
      </tr>
    </table>

    <h4 style="margin: 0 0 8px 0; font-size: 13px; color: #0f172a;">Recommended Next Steps:</h4>
    <ul style="margin: 0 0 24px 0; padding-left: 20px; font-size: 13px; color: #334155; line-height: 1.6;">
      <li>Ensure your payment method card or UPI account has sufficient funds.</li>
      <li>Verify that international/online transactions are enabled for your card.</li>
      <li>If using UPI, double check your UPI app requests and authorize before timeout.</li>
    </ul>
  `;

  const supportNoteHtml = `
    <strong>Need Help?</strong> If funds were deducted from your account but the subscription did not activate, please contact support at <strong>${data.supportEmail}</strong> with bank transaction records for manual settlement.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}

/**
 * 3. Subscription Expiry Reminder Template
 */
export function getSubscriptionExpiryTemplate(data: {
  userName: string;
  planName: string;
  remainingDays: number;
  expiryDate: string;
  status: string;
  supportEmail: string;
}): string {
  const daysStr = data.remainingDays === 0 ? "expires TODAY" : `expires in ${data.remainingDays} days`;
  const heading = `Subscription Renewal Reminder`;

  const contentHtml = `
    <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Dear ${data.userName},
    </p>
    <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #334155;">
      Your active plan subscription for <strong>PREFIX 4 MOCK</strong> is scheduled to expire soon. Review your active details below to maintain uninterrupted access.
    </p>

    <!-- Details Table -->
    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="border-collapse: collapse; font-size: 13px; margin-bottom: 24px;">
      <thead>
        <tr style="border-bottom: 2px solid #e2e8f0; font-weight: 700; color: #0f172a;">
          <th style="padding: 8px 0; text-align: left; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em;">Subscription Parameters</th>
          <th style="padding: 8px 0; text-align: right; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em;">Entitlement</th>
        </tr>
      </thead>
      <tbody>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Active Plan Name:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right;">${data.planName}</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Expiration Timing:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #b45309; text-align: right;">${daysStr.toUpperCase()} (${data.expiryDate})</td>
        </tr>
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 0; color: #64748b;">Subscription Status:</td>
          <td style="padding: 10px 0; font-weight: 700; color: #0f172a; text-align: right; text-transform: uppercase;">${data.status}</td>
        </tr>
      </tbody>
    </table>

    <table border="0" cellpadding="0" cellspacing="0" style="margin: 24px auto;">
      <tr>
        <td align="center">
          <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/student/billing" style="display: inline-block; padding: 12px 24px; background-color: #0f172a; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid #0f172a;">Renew Subscription Now</a>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.6; color: #64748b;">
      If you have auto-renewal enabled, our gateway will attempt to charge your registered payment method on the day of expiration. Please ensure your card or account mandates are active.
    </p>
  `;

  const supportNoteHtml = `
    <strong>Need Support?</strong> If you want to change billing settings, proration credits, or cancel automatic renewal, manage your setup in settings or contact <strong>${data.supportEmail}</strong>.
  `;

  return wrapInBaseTemplate({ heading, contentHtml, supportNoteHtml });
}
