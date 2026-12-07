// backend/src/services/partner-payout-notification.service.ts
import { prisma } from "../config/prisma";
import { EmailService } from "./email.service";
import { logger } from "../utils/logger";
import { redactSensitiveData } from "../utils/redactor";
import { MathGuard } from "./mathguard.service";
import {
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
} from "../validators/partner-payout.schema";

export type PartnerPayoutLifecycleNotificationEvent =
  | "payout_requested"
  | "payout_under_review"
  | "payout_approved"
  | "payout_rejected"
  | "payout_processing"
  | "payout_completed"
  | "payout_failed"
  | "payout_reversed";

export interface PostCommitPayoutNotificationInput {
  userId: string;
  recipientEmail?: string | null;
  partnerId: string;
  payoutId: string;
  payoutNumber: string;
  event: PartnerPayoutLifecycleNotificationEvent;
  amountPaise: bigint;
  maskedDestination: string | null;
  reason?: string | null;
  idempotencyKey: string;
  /** Caller MUST confirm commit succeeded before invoking notification dispatch. */
  committed: boolean;
}

const EVENT_COPY: Record<
  PartnerPayoutLifecycleNotificationEvent,
  { title: string; summary: string }
> = {
  payout_requested: {
    title: "Partner Payout Request Recorded",
    summary: "Your payout request has been recorded and eligible earnings reserved.",
  },
  payout_under_review: {
    title: "Partner Payout Under Financial Review",
    summary: "Your payout request moved to Stage-1 financial review.",
  },
  payout_approved: {
    title: "Partner Payout Approved for Settlement",
    summary: "Your payout request passed dual-control approval and is queued for settlement.",
  },
  payout_rejected: {
    title: "Partner Payout Request Rejected",
    summary: "Your payout request was rejected and reserved earnings were released back to available balance.",
  },
  payout_processing: {
    title: "Partner Payout Settlement Processing",
    summary: "Your approved payout settlement is currently processing.",
  },
  payout_completed: {
    title: "Partner Payout Settled",
    summary: "Your partner payout has been settled.",
  },
  payout_failed: {
    title: "Partner Payout Settlement Failed",
    summary: "Settlement failed; any unrefunded reserved earnings have been released to your available ledger.",
  },
  payout_reversed: {
    title: "Partner Payout Reversed",
    summary: "Your payout was reversed following post-settlement dispute/refund action.",
  },
};

const SENSITIVE_PII_PATTERN =
  /[A-Z]{5}\d{4}[A-Z]|^[0-9]{9,18}$|IFSC\s*:?\s*[A-Z]{4}0[A-Z0-9]{6}/i;

export class PartnerPayoutNotificationService {
  private static mockSentKeys = new Set<string>();
  private static mockDispatched: Array<{
    idempotencyKey: string;
    event: PartnerPayoutLifecycleNotificationEvent;
    title: string;
    message: string;
  }> = [];

  public static resetMockStore(): void {
    this.mockSentKeys.clear();
    this.mockDispatched = [];
  }

  public static getMockDispatched() {
    return [...this.mockDispatched];
  }

  /**
   * Sends safe, PII-redacted Partner payout lifecycle notification ONLY after DB transaction commits.
   * Deduplicates strictly on `idempotencyKey`. Never includes PAN, full bank account, IFSC, or UPI VPA.
   */
  public static async dispatchPostCommitNotification(
    input: PostCommitPayoutNotificationInput,
    options?: { mockOnly?: boolean }
  ): Promise<{ sent: boolean; duplicate: boolean }> {
    if (!input.committed) {
      throw new PartnerPayoutDomainError(
        "Payout notification cannot dispatch prior to transaction commit.",
        409,
        PAYOUT_ERROR_CODES.INVALID_PAYOUT_TRANSITION
      );
    }

    if (this.mockSentKeys.has(input.idempotencyKey)) {
      return { sent: true, duplicate: true };
    }

    const copy = EVENT_COPY[input.event];
    const safeDestination =
      input.maskedDestination && !SENSITIVE_PII_PATTERN.test(input.maskedDestination)
        ? input.maskedDestination
        : "Masked destination on file";
    const formattedInr = `₹${MathGuard.toINR(input.amountPaise)}`;
    const safeReason =
      input.reason && !SENSITIVE_PII_PATTERN.test(input.reason)
        ? redactSensitiveData({ reason: input.reason }).reason
        : null;

    const safeMessage = [
      `${copy.summary}`,
      `Payout Ref: ${input.payoutNumber}`,
      `Amount: ${formattedInr}`,
      `Destination: ${safeDestination}`,
      safeReason ? `Notes: ${safeReason}` : null,
    ]
      .filter(Boolean)
      .join(" | ");

    this.mockSentKeys.add(input.idempotencyKey);

    if (options?.mockOnly) {
      this.mockDispatched.push({
        idempotencyKey: input.idempotencyKey,
        event: input.event,
        title: copy.title,
        message: safeMessage,
      });
      return { sent: true, duplicate: false };
    }

    try {
      await (prisma as any).notifications.create({
        data: {
          user_id: input.userId,
          type: input.event,
          title: copy.title,
          message: safeMessage,
          priority: "normal",
          data: {
            partner_id: input.partnerId,
            payout_id: input.payoutId,
            payout_number: input.payoutNumber,
            amount_paise: input.amountPaise.toString(),
            idempotency_key: input.idempotencyKey,
          },
        },
      });

      if (input.recipientEmail) {
        await EmailService.sendEmail({
          to: input.recipientEmail,
          subject: `${copy.title} (${input.payoutNumber})`,
          text: safeMessage,
          html: `<p>${copy.title}</p><p>${safeMessage}</p>`,
        });
      }
      return { sent: true, duplicate: false };
    } catch (err: any) {
      logger.warn(
        `[PartnerPayoutNotificationService] Post-commit notification error (${input.event}): ${err?.message || err}`
      );
      return { sent: false, duplicate: false };
    }
  }

  /**
   * Remittance advice / GST invoice / TDS certificate generation gate.
   * Remains strictly blocked until BDR-10 + CA/Legal approval is explicitly recorded.
   */
  public static assertRemittanceOrTaxDocumentAuthorized(flags?: {
    bdr10Approved?: boolean;
    caLegalApproved?: boolean;
  }): never {
    if (!flags?.bdr10Approved || !flags?.caLegalApproved) {
      throw new PartnerPayoutDomainError(
        "Remittance advice and statutory GST/TDS documents remain blocked pending BDR-10 and CA/Legal approval.",
        403,
        PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
      );
    }
    throw new PartnerPayoutDomainError(
      "Remittance template generation is not yet enabled.",
      503,
      PAYOUT_ERROR_CODES.FINANCIAL_POLICY_UNAPPROVED
    );
  }
}
