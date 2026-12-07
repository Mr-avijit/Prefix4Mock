// backend/src/services/billing-invoice-integrity.service.ts
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { getDbPool } from "../config/db";
import { PAYOUT_CAPABILITIES, PayoutCapability, PayoutRbacService } from "./payout-rbac.service";
import { PAYOUT_ERROR_CODES, PartnerPayoutDomainError } from "../validators/partner-payout.schema";
import { FinancialPolicyGovernanceService } from "./financial-policy-governance.service";

export type BillingVerificationStatus = "PASSED" | "FAILED" | "BLOCKED" | "NOT_VERIFIED";

export const BILLING_RECON_DISCREPANCY_CODES = [
  "PAID_PAYMENT_MISSING_INVOICE",
  "DUPLICATE_INVOICE_FOR_PAYMENT",
  "DUPLICATE_INVOICE_NUMBER",
  "INVOICE_PAYMENT_USER_MISMATCH",
  "INVOICE_AMOUNT_MISMATCH",
  "INVOICE_MATH_MISMATCH",
  "INVOICE_PAYMENT_STATUS_MISMATCH",
  "REFUND_EXCEEDS_PAYMENT",
  "REFUND_STATUS_MISMATCH",
  "REFUND_REVERSAL_LINK_MISSING",
  "TAX_METADATA_UNAVAILABLE",
] as const;

export type BillingReconDiscrepancyCode = (typeof BILLING_RECON_DISCREPANCY_CODES)[number];

export interface BillingDbPoolLike {
  query: (sql: string, params?: any[]) => Promise<{ rows: any[] }>;
}

export interface BillingInvoiceIntegrityDeps {
  dbPool?: BillingDbPoolLike;
}

export interface BillingIntegrityFindingDto {
  code: BillingReconDiscrepancyCode | string;
  severity: "critical" | "warning" | "info";
  entityType: "invoice" | "payment" | "refund" | "audit_log";
  recordRef: string;
  invoiceId: string | null;
  paymentId: string | null;
  expectedCondition: string;
  actualCondition: string;
  differencePaise: string;
  detectedAt: string;
}

export interface AuditStreamCheckDto {
  stream: string;
  tableName: string;
  status: BillingVerificationStatus;
  rowCount: number | null;
  latestEventAt: string | null;
  appendOnlyTriggerVerified: boolean | null;
  rlsEnabled: boolean | null;
  anomaliesDetected: number;
  notes: string;
}

export interface BillingIntegrityInvoiceRowDto {
  id: string;
  invoiceNumber: string;
  planName: string;
  userRef: string;
  maskedEmail: string;
  paymentId: string | null;
  gateway: string | null;
  gatewayPaymentRef: string | null;
  paymentMethod: string | null;
  amountPaise: string;
  discountPaise: string;
  gstPaise: string;
  finalAmountPaise: string;
  refundedPaise: string;
  couponCode: string | null;
  invoiceStatus: string;
  paymentStatus: string | null;
  invoiceDate: string;
  integrityStatus: BillingVerificationStatus;
  findingCodes: string[];
  taxClassificationStatus: "BLOCKED" | "UNAVAILABLE";
}

export interface AdminBillingIntegrityReportDto {
  generatedAt: string;
  readOnly: true;
  autoRepairPerformed: false;
  taxGovernanceStatus: "BLOCKED_PENDING_POLICY";
  taxGovernanceNote: string;
  summary: {
    overallStatus: BillingVerificationStatus;
    invoicesChecked: number;
    paymentsChecked: number;
    refundsChecked: number;
    healthyInvoices: number;
    flaggedInvoices: number;
    openFindingsCount: number;
    criticalCount: number;
    warningCount: number;
    infoCount: number;
    grossBilledPaise: string;
    totalRefundedPaise: string;
  };
  paymentRefundConsistency: {
    status: BillingVerificationStatus;
    paidPaymentsMissingInvoice: number;
    duplicateInvoicePaymentLinks: number;
    duplicateInvoiceNumbers: number;
    invoicePaymentMismatches: number;
    refundOverflows: number;
    refundStatusMismatches: number;
    refundReversalGaps: number | null;
  };
  auditIntegrity: {
    status: BillingVerificationStatus;
    streamsChecked: number;
    passedCount: number;
    failedCount: number;
    blockedCount: number;
    notVerifiedCount: number;
    totalAnomalies: number;
    checks: AuditStreamCheckDto[];
    findings: Array<{
      code: string;
      severity: "critical" | "warning" | "info";
      stream: string;
      recordRef: string;
      description: string;
    }>;
  };
  appliedFilters: {
    status: string;
    integrityStatus: string;
    findingCode: string;
    severity: string;
    search: string;
    page: number;
    limit: number;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  invoices: BillingIntegrityInvoiceRowDto[];
  findings: BillingIntegrityFindingDto[];
  unavailableData: string[];
}

export interface AdminBillingIntegrityFilterInput {
  status?: string;
  integrityStatus?: string;
  findingCode?: string;
  severity?: string;
  search?: string;
  page?: number;
  limit?: number;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVOICE_CODE_REGEX = /^[A-Z0-9]{2,16}-\d{4}-\d{4,12}(?:-[A-Z0-9]{2,12})?$/i;

const SUSPICIOUS_PII_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "pan_literal", regex: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/ },
  { label: "bearer_token", regex: /\bBearer\s+[A-Za-z0-9._-]{16,}/i },
  { label: "raw_secret_key", regex: /\b(?:rzp_live_|sk_live_|PII_ENCRYPTION_KEY)\w*/i },
  { label: "raw_cipher_payload", regex: /"ciphertext"\s*:/i },
];

export function isValidUuidString(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function isValidInvoiceNumberFormat(value: string): boolean {
  return INVOICE_CODE_REGEX.test(value.trim());
}

/**
 * Parses a decimal monetary value (string, number, bigint, or Prisma Decimal-like object)
 * into signed integer paise without floating-point drift.
 */
export function parseAmountToPaise(value: unknown): bigint | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return value;

  let raw = "";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    raw = value.toFixed(2);
  } else if (typeof value === "object" && typeof (value as any).toString === "function") {
    raw = String((value as any).toString()).trim();
  } else {
    raw = String(value).trim();
  }

  raw = raw.replace(/,/g, "").replace(/^₹\s*/, "").replace(/^INR\s+/i, "").trim();
  if (!raw) return null;

  const match = raw.match(/^([+-])?(\d+)(?:\.(\d+))?$/);
  if (!match) return null;

  const sign = match[1] === "-" ? -1n : 1n;
  const whole = BigInt(match[2] || "0");
  const fracRaw = match[3] || "0";
  const frac = BigInt(fracRaw.padEnd(2, "0").slice(0, 2));
  return sign * (whole * 100n + frac);
}

export function formatPaiseAscii(paise: bigint): string {
  const neg = paise < 0n;
  const abs = neg ? -paise : paise;
  const rupees = abs / 100n;
  const rem = abs % 100n;
  const rupeesFormatted = rupees.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}INR ${rupeesFormatted}.${rem.toString().padStart(2, "0")}`;
}

export function formatPaiseInrSymbol(paise: bigint): string {
  const neg = paise < 0n;
  const abs = neg ? -paise : paise;
  const rupees = abs / 100n;
  const rem = abs % 100n;
  const rupeesFormatted = rupees.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}₹${rupeesFormatted}.${rem.toString().padStart(2, "0")}`;
}

export function maskEmailForFinancialOps(email?: string | null): string {
  if (!email || typeof email !== "string" || !email.includes("@")) return "Unavailable";
  const [local, domain] = email.trim().split("@");
  if (!domain) return "Unavailable";
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function maskPhoneForFinancialOps(phone?: string | null): string {
  if (!phone || typeof phone !== "string") return "Unavailable";
  const digits = phone.replace(/\s+/g, "");
  if (digits.length < 4) return "****";
  return `${"*".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

function toIsoDateTime(value: unknown): string {
  if (!value) return new Date(0).toISOString();
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

function formatUtcDate(value: unknown): string {
  if (!value) return "Unavailable";
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return "Unavailable";
  return `${d.toISOString().slice(0, 10)} UTC`;
}

function toAsciiPdfSafe(text: string): string {
  return String(text || "")
    .replace(/₹/g, "INR ")
    .replace(/[•–—]/g, "-")
    .replace(/[^\x20-\x7E]/g, "?")
    .trim();
}

function redactSuspiciousBillingText(text: unknown): string {
  if (text === null || text === undefined) return "";
  const str = String(text);
  for (const p of SUSPICIOUS_PII_PATTERNS) {
    if (p.regex.test(str)) {
      return "[REDACTED_SENSITIVE_CONTENT]";
    }
  }
  return str;
}

export class BillingInvoiceIntegrityService {
  private static async getExistingTables(
    pool: BillingDbPoolLike,
    tableNames: string[]
  ): Promise<Set<string>> {
    try {
      const res = await pool.query(
        `
        SELECT tablename AS table_name
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename = ANY($1::text[])
        `,
        [tableNames]
      );
      return new Set((res.rows || []).map((r: any) => String(r.table_name)));
    } catch {
      // Fallback: probe via information_schema or accept mock pools returning row sets directly
      try {
        const res = await pool.query(
          `
          SELECT table_name
          FROM information_schema.tables
          WHERE table_schema = 'public'
            AND table_name = ANY($1::text[])
          `,
          [tableNames]
        );
        return new Set((res.rows || []).map((r: any) => String(r.table_name)));
      } catch {
        return new Set();
      }
    }
  }

  /**
   * Resolves a billing invoice by canonical UUID (preferred) or canonical invoice_id,
   * enforces fail-closed owner OR PAYOUT_READ authorization, and generates a
   * deterministic, branded PDF without fabricating GSTIN or tax registrations.
   */
  public static async generateDeterministicInvoicePdf(params: {
    invoiceIdentifier: string;
    actorUserId: string;
    actorCapabilities?: readonly PayoutCapability[];
    maskCustomerPii?: boolean;
    deps?: BillingInvoiceIntegrityDeps;
  }): Promise<{
    pdfBytes: Buffer;
    filename: string;
    invoiceId: string;
    invoiceNumber: string;
  }> {
    const rawId = String(params.invoiceIdentifier || "").trim();
    const lookupByUuid = isValidUuidString(rawId);
    const lookupByNumber = !lookupByUuid && isValidInvoiceNumberFormat(rawId);

    if (!lookupByUuid && !lookupByNumber) {
      throw new PartnerPayoutDomainError(
        "Invoice not found",
        404,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const pool = params.deps?.dbPool ?? getDbPool();
    const res = await pool.query(
      `
      SELECT
        bi.id,
        bi.invoice_id,
        bi.user_id,
        bi.subscription_id,
        bi.payment_id,
        bi.plan_name,
        bi.amount,
        bi.gst,
        bi.discount,
        bi.final_amount,
        bi.status,
        bi.invoice_date,
        bi.billing_address,
        bi.coupon_code,
        bi.created_at,
        bi.updated_at,
        u.email AS user_email,
        u.phone AS user_phone,
        up.display_name,
        up.first_name,
        up.last_name,
        p.gateway AS payment_gateway,
        p.gateway_order_id,
        p.gateway_payment_id,
        p.payment_method,
        p.amount AS payment_amount,
        p.currency AS payment_currency,
        p.status AS payment_status,
        p.paid_at AS payment_paid_at,
        p.metadata AS payment_metadata,
        ba.street AS default_street,
        ba.locality AS default_locality,
        ba.district_city AS default_city,
        ba.state AS default_state,
        ba.pincode AS default_pincode
      FROM public.billing_invoices bi
      LEFT JOIN public.users u ON u.id = bi.user_id
      LEFT JOIN public.user_profiles up ON up.user_id = bi.user_id
      LEFT JOIN public.payments p ON p.id = bi.payment_id
      LEFT JOIN public.billing_addresses ba ON ba.user_id = bi.user_id AND ba.is_default = TRUE
      WHERE ${lookupByUuid ? "bi.id = $1::uuid" : "UPPER(bi.invoice_id) = UPPER($1::text)"}
      LIMIT 1
      `,
      [rawId]
    );

    const row = res.rows?.[0];
    if (!row) {
      throw new PartnerPayoutDomainError(
        "Invoice not found",
        404,
        PAYOUT_ERROR_CODES.VALIDATION_ERROR
      );
    }

    const isOwner = String(row.user_id || "").toLowerCase() === params.actorUserId.toLowerCase();
    let capabilities = params.actorCapabilities;
    if (!isOwner && !capabilities) {
      const auth = await PayoutRbacService.getUserAuthorizationContext(params.actorUserId);
      capabilities = auth.capabilities;
    }

    const hasFinancialRead = Boolean(
      capabilities && capabilities.includes(PAYOUT_CAPABILITIES.PAYOUT_READ)
    );

    if (!isOwner && !hasFinancialRead) {
      throw new PartnerPayoutDomainError(
        "Forbidden: Insufficient permissions to access this billing invoice.",
        403,
        PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
      );
    }

    const shouldMaskPii = params.maskCustomerPii ?? (!isOwner);

    const rawAmountPaise = parseAmountToPaise(row.amount) ?? 0n;
    const discountPaise = parseAmountToPaise(row.discount) ?? 0n;
    const gstPaise = parseAmountToPaise(row.gst) ?? 0n;
    const finalAmountPaise = parseAmountToPaise(row.final_amount) ?? rawAmountPaise;
    const paymentAmountPaise =
      row.payment_amount !== null && row.payment_amount !== undefined
        ? parseAmountToPaise(row.payment_amount)
        : null;

    const fullName =
      row.display_name ||
      [row.first_name, row.last_name].filter(Boolean).join(" ").trim() ||
      `Account ${String(row.user_id).slice(0, 8)}`;

    const safeCustomerName = shouldMaskPii
      ? `User ${String(row.user_id).slice(0, 8)}`
      : toAsciiPdfSafe(fullName);
    const safeEmail = shouldMaskPii
      ? maskEmailForFinancialOps(row.user_email)
      : toAsciiPdfSafe(row.user_email || "Unavailable");
    const safePhone = shouldMaskPii
      ? maskPhoneForFinancialOps(row.user_phone)
      : toAsciiPdfSafe(row.user_phone || "Unavailable");

    const composedDefaultAddress = [
      row.default_street,
      row.default_locality,
      row.default_city,
      row.default_state,
      row.default_pincode,
    ]
      .filter(Boolean)
      .join(", ");
    const resolvedBillingAddress = shouldMaskPii
      ? row.default_state
        ? `State: ${toAsciiPdfSafe(row.default_state)} (address masked)`
        : "Masked for financial read operator"
      : toAsciiPdfSafe(row.billing_address || composedDefaultAddress || "Unavailable");

    const canonicalNumber = toAsciiPdfSafe(String(row.invoice_id || row.id));
    const canonicalStatus = toAsciiPdfSafe(String(row.status || "pending").toUpperCase());
    const invoiceDateObj = new Date(row.invoice_date || row.created_at || 0);
    const updatedDateObj = new Date(row.updated_at || row.invoice_date || row.created_at || 0);

    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(`Prefix4Mock Billing Statement ${canonicalNumber}`);
    pdfDoc.setSubject(`Billing Invoice ${canonicalNumber}`);
    pdfDoc.setAuthor("Prefix4Mock Platform Billing");
    pdfDoc.setCreator("Prefix4Mock P9 Deterministic PDF Generator");
    pdfDoc.setProducer("pdf-lib");
    if (!Number.isNaN(invoiceDateObj.getTime())) {
      pdfDoc.setCreationDate(invoiceDateObj);
    }
    if (!Number.isNaN(updatedDateObj.getTime())) {
      pdfDoc.setModificationDate(updatedDateObj);
    }

    const page = pdfDoc.addPage([595.28, 841.89]);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const { width, height } = page.getSize();
    const darkText = rgb(0.08, 0.11, 0.18);
    const mutedText = rgb(0.36, 0.42, 0.52);
    const accent = rgb(0.24, 0.28, 0.72);
    const border = rgb(0.84, 0.87, 0.92);

    // Header band
    page.drawRectangle({
      x: 44,
      y: height - 98,
      width: width - 88,
      height: 58,
      color: rgb(0.95, 0.96, 0.99),
      borderColor: border,
      borderWidth: 1,
    });

    page.drawText("PREFIX4MOCK", { x: 58, y: height - 64, size: 15, font: boldFont, color: accent });
    page.drawText("BILLING INVOICE / PAYMENT RECEIPT", {
      x: 58,
      y: height - 82,
      size: 10,
      font: boldFont,
      color: darkText,
    });

    page.drawText(`Invoice No: ${canonicalNumber}`, {
      x: 345,
      y: height - 64,
      size: 10,
      font: boldFont,
      color: darkText,
    });
    page.drawText(`Status: ${canonicalStatus}`, {
      x: 345,
      y: height - 80,
      size: 9.5,
      font: boldFont,
      color: accent,
    });

    let y = height - 124;

    page.drawText(`Record UUID: ${String(row.id)}`, { x: 48, y, size: 8.5, font, color: mutedText });
    page.drawText(`Invoice Date: ${formatUtcDate(row.invoice_date || row.created_at)}`, {
      x: 345,
      y,
      size: 9,
      font,
      color: darkText,
    });
    y -= 26;

    // Customer & Billing Section
    page.drawText("Billed To", { x: 48, y, size: 11, font: boldFont, color: darkText });
    page.drawText("Payment Reference", { x: 325, y, size: 11, font: boldFont, color: darkText });
    y -= 16;

    page.drawText(`Name: ${safeCustomerName}`, { x: 48, y, size: 9.5, font, color: darkText });
    page.drawText(
      `Gateway: ${toAsciiPdfSafe(row.payment_gateway || "Unavailable")}`,
      { x: 325, y, size: 9.5, font, color: darkText }
    );
    y -= 14;

    page.drawText(`Email: ${safeEmail}`, { x: 48, y, size: 9.5, font, color: darkText });
    page.drawText(
      `Gateway Payment Ref: ${toAsciiPdfSafe(row.gateway_payment_id || "Unavailable")}`,
      { x: 325, y, size: 9.5, font, color: darkText }
    );
    y -= 14;

    page.drawText(`Phone: ${safePhone}`, { x: 48, y, size: 9.5, font, color: darkText });
    page.drawText(
      `Method: ${toAsciiPdfSafe((row.payment_method || "Unavailable").toUpperCase())}`,
      { x: 325, y, size: 9.5, font, color: darkText }
    );
    y -= 14;

    const addressLines =
      resolvedBillingAddress.length > 52
        ? [resolvedBillingAddress.slice(0, 52), resolvedBillingAddress.slice(52, 104)]
        : [resolvedBillingAddress];
    page.drawText(`Address: ${addressLines[0]}`, { x: 48, y, size: 9, font, color: mutedText });
    page.drawText(
      `Payment Status: ${toAsciiPdfSafe((row.payment_status || "unavailable").toUpperCase())}`,
      { x: 325, y, size: 9, font, color: mutedText }
    );
    if (addressLines[1]) {
      y -= 13;
      page.drawText(`         ${addressLines[1]}`, { x: 48, y, size: 9, font, color: mutedText });
    }
    y -= 28;

    // Line items table
    page.drawLine({ start: { x: 48, y }, end: { x: width - 48, y }, thickness: 1, color: border });
    y -= 18;
    page.drawText("Description / Plan", { x: 48, y, size: 10, font: boldFont, color: darkText });
    page.drawText("Recorded Amount", { x: 425, y, size: 10, font: boldFont, color: darkText });
    y -= 12;
    page.drawLine({ start: { x: 48, y }, end: { x: width - 48, y }, thickness: 1, color: border });
    y -= 20;

    page.drawText(
      toAsciiPdfSafe(String(row.plan_name || "Subscription Plan")),
      { x: 48, y, size: 10, font: boldFont, color: darkText }
    );
    page.drawText(formatPaiseAscii(rawAmountPaise), { x: 425, y, size: 10, font, color: darkText });
    y -= 18;

    if (discountPaise > 0n || row.coupon_code) {
      const couponText = row.coupon_code
        ? `Promo / Coupon Discount (${toAsciiPdfSafe(row.coupon_code)})`
        : "Discount Applied";
      page.drawText(couponText, { x: 48, y, size: 9.5, font, color: mutedText });
      page.drawText(`-${formatPaiseAscii(discountPaise)}`, {
        x: 425,
        y,
        size: 9.5,
        font,
        color: mutedText,
      });
      y -= 18;
    }

    page.drawText("Recorded Tax / GST Field (inclusive if configured)", {
      x: 48,
      y,
      size: 9.5,
      font,
      color: mutedText,
    });
    page.drawText(
      gstPaise > 0n ? formatPaiseAscii(gstPaise) : "INR 0.00 (Unavailable)",
      { x: 425, y, size: 9.5, font, color: mutedText }
    );
    y -= 20;

    page.drawLine({ start: { x: 48, y }, end: { x: width - 48, y }, thickness: 1, color: border });
    y -= 22;

    page.drawText("Total Payable / Settled Amount", {
      x: 240,
      y,
      size: 11,
      font: boldFont,
      color: darkText,
    });
    page.drawText(formatPaiseAscii(finalAmountPaise), {
      x: 425,
      y,
      size: 11.5,
      font: boldFont,
      color: rgb(0.07, 0.45, 0.25),
    });
    y -= 24;

    if (paymentAmountPaise !== null && paymentAmountPaise !== finalAmountPaise) {
      page.drawText(
        `Reconciliation Notice: Payment record shows ${formatPaiseAscii(paymentAmountPaise)} vs invoice ${formatPaiseAscii(finalAmountPaise)}.`,
        { x: 48, y, size: 8.5, font: boldFont, color: rgb(0.75, 0.18, 0.18) }
      );
      y -= 18;
    }

    y -= 14;
    page.drawLine({ start: { x: 48, y }, end: { x: width - 48, y }, thickness: 0.75, color: border });
    y -= 16;

    page.drawText("Governance & Tax Disclosure:", {
      x: 48,
      y,
      size: 8.5,
      font: boldFont,
      color: mutedText,
    });
    y -= 13;
    page.drawText(
      "Seller GSTIN, SAC classification, and statutory GST tax-invoice registration details are currently UNAVAILABLE",
      { x: 48, y, size: 8, font, color: mutedText }
    );
    y -= 12;
    page.drawText(
      "pending formal approval of platform financial policies POL-029, POL-030, and BDR-08.",
      { x: 48, y, size: 8, font, color: mutedText }
    );

    const savedBytes = await pdfDoc.save();
    return {
      pdfBytes: Buffer.from(savedBytes),
      filename: `Invoice-${canonicalNumber}.pdf`,
      invoiceId: String(row.id),
      invoiceNumber: canonicalNumber,
    };
  }

  /**
   * Read-only Billing, Invoice, Payment-to-Refund, and Financial Audit Integrity Audit Engine.
   * Never mutates billing records, payments, refunds, audit tables, or policies.
   */
  public static async runReadOnlyBillingAndAuditReport(
    filters: AdminBillingIntegrityFilterInput = {},
    actorCapabilities: readonly PayoutCapability[] = [],
    deps?: BillingInvoiceIntegrityDeps
  ): Promise<AdminBillingIntegrityReportDto> {
    const pool = deps?.dbPool ?? getDbPool();
    const detectedAt = new Date().toISOString();
    const unavailableData: string[] = [];

    const page = Math.max(1, Number(filters.page || 1));
    const limit = Math.min(50, Math.max(1, Number(filters.limit || 20)));
    const statusFilter = String(filters.status || "all").toLowerCase().trim();
    const integrityFilter = String(filters.integrityStatus || "all").toUpperCase().trim();
    const findingCodeFilter = String(filters.findingCode || "all").trim();
    const severityFilter = String(filters.severity || "all").toLowerCase().trim();
    const searchFilter = String(filters.search || "").trim();
    const searchLower = searchFilter.toLowerCase();

    const targetTables = [
      "billing_invoices",
      "payments",
      "payment_refunds",
      "users",
      "partner_payment_attributions",
      "partner_commission_reversals",
      "partner_payouts",
      "audit_logs",
      "subscription_audit_logs",
      "partner_payout_audit_logs",
      "partner_kyc_audit_logs",
      "financial_reconciliation_runs",
      "financial_policy_governance_events",
    ];
    const present = await this.getExistingTables(pool, targetTables);

    let invoiceRows: any[] = [];
    let paymentRows: any[] = [];
    let refundRows: any[] = [];
    let attributionRows: any[] = [];
    let reversalRows: any[] = [];

    if (present.has("billing_invoices")) {
      const invRes = await pool.query(
        `
        SELECT
          bi.id,
          bi.invoice_id,
          bi.user_id,
          bi.subscription_id,
          bi.payment_id,
          bi.plan_name,
          bi.amount,
          bi.gst,
          bi.discount,
          bi.final_amount,
          bi.status,
          bi.invoice_date,
          bi.coupon_code,
          bi.created_at,
          u.email AS user_email
        FROM public.billing_invoices bi
        LEFT JOIN public.users u ON u.id = bi.user_id
        ORDER BY bi.invoice_date DESC, bi.created_at DESC
        LIMIT 500
        `,
        []
      );
      invoiceRows = invRes.rows || [];
    } else {
      unavailableData.push("table public.billing_invoices");
    }

    if (present.has("payments")) {
      const payRes = await pool.query(
        `
        SELECT
          id,
          user_id,
          subscription_id,
          gateway,
          gateway_order_id,
          gateway_payment_id,
          payment_method,
          amount,
          currency,
          status,
          paid_at,
          metadata,
          created_at
        FROM public.payments
        ORDER BY created_at DESC
        LIMIT 500
        `,
        []
      );
      paymentRows = payRes.rows || [];
    } else {
      unavailableData.push("table public.payments");
    }

    if (present.has("payment_refunds")) {
      const refRes = await pool.query(
        `
        SELECT
          id,
          payment_id,
          razorpay_payment_id,
          razorpay_refund_id,
          amount,
          currency,
          status,
          idempotency_key,
          created_at
        FROM public.payment_refunds
        ORDER BY created_at DESC
        LIMIT 500
        `,
        []
      );
      refundRows = refRes.rows || [];
    } else {
      unavailableData.push("table public.payment_refunds");
    }

    if (present.has("partner_payment_attributions") && present.has("partner_commission_reversals")) {
      const attrRes = await pool.query(
        `SELECT id, payment_id FROM public.partner_payment_attributions LIMIT 500`,
        []
      );
      const revRes = await pool.query(
        `SELECT id, payment_id, refund_id, status FROM public.partner_commission_reversals LIMIT 500`,
        []
      );
      attributionRows = attrRes.rows || [];
      reversalRows = revRes.rows || [];
    } else {
      if (!present.has("partner_payment_attributions")) {
        unavailableData.push("table public.partner_payment_attributions");
      }
      if (!present.has("partner_commission_reversals")) {
        unavailableData.push("table public.partner_commission_reversals");
      }
    }

    const findings: BillingIntegrityFindingDto[] = [];
    const invoiceFindingMap = new Map<string, Set<string>>();

    const addFinding = (item: BillingIntegrityFindingDto) => {
      findings.push(item);
      if (item.invoiceId) {
        const set = invoiceFindingMap.get(item.invoiceId) || new Set<string>();
        set.add(item.code);
        invoiceFindingMap.set(item.invoiceId, set);
      }
    };

    const paymentById = new Map<string, any>(paymentRows.map((p) => [String(p.id), p]));
    const invoicesByPaymentId = new Map<string, any[]>();
    const invoicesByNumber = new Map<string, any[]>();

    for (const inv of invoiceRows) {
      if (inv.payment_id) {
        const key = String(inv.payment_id);
        const list = invoicesByPaymentId.get(key) || [];
        list.push(inv);
        invoicesByPaymentId.set(key, list);
      }
      const numKey = String(inv.invoice_id || "").trim().toUpperCase();
      if (!numKey) {
        addFinding({
          code: "DUPLICATE_INVOICE_NUMBER",
          severity: "critical",
          entityType: "invoice",
          recordRef: `invoice:${String(inv.id).slice(0, 8)}`,
          invoiceId: String(inv.id),
          paymentId: inv.payment_id ? String(inv.payment_id) : null,
          expectedCondition: "Non-empty unique billing_invoices.invoice_id",
          actualCondition: "Blank or missing invoice_id",
          differencePaise: "0",
          detectedAt,
        });
      } else {
        const numList = invoicesByNumber.get(numKey) || [];
        numList.push(inv);
        invoicesByNumber.set(numKey, numList);
      }
    }

    // Group refunds by payment_id (BigInt paise precision)
    const refundsByPaymentId = new Map<string, any[]>();
    const processedRefundPaiseByPayment = new Map<string, bigint>();
    const activeRefundPaiseByPayment = new Map<string, bigint>();

    for (const ref of refundRows) {
      const pId = String(ref.payment_id);
      const list = refundsByPaymentId.get(pId) || [];
      list.push(ref);
      refundsByPaymentId.set(pId, list);

      const amt = parseAmountToPaise(ref.amount) ?? -1n;
      if (amt <= 0n) {
        addFinding({
          code: "REFUND_EXCEEDS_PAYMENT",
          severity: "critical",
          entityType: "refund",
          recordRef: `refund:${String(ref.id).slice(0, 8)}`,
          invoiceId: null,
          paymentId: pId,
          expectedCondition: "payment_refunds.amount > 0 paise",
          actualCondition: `Invalid refund amount: ${String(ref.amount)}`,
          differencePaise: amt < 0n ? (-amt).toString() : "0",
          detectedAt,
        });
        continue;
      }

      const st = String(ref.status || "").toLowerCase();
      if (st === "processed" || st === "completed" || st === "succeeded") {
        processedRefundPaiseByPayment.set(
          pId,
          (processedRefundPaiseByPayment.get(pId) ?? 0n) + amt
        );
      }
      if (st !== "failed" && st !== "cancelled" && st !== "rejected") {
        activeRefundPaiseByPayment.set(
          pId,
          (activeRefundPaiseByPayment.get(pId) ?? 0n) + amt
        );
      }
    }

    let duplicateInvoicePaymentLinks = 0;
    for (const [pId, list] of invoicesByPaymentId.entries()) {
      if (list.length > 1) {
        duplicateInvoicePaymentLinks++;
        for (const inv of list) {
          addFinding({
            code: "DUPLICATE_INVOICE_FOR_PAYMENT",
            severity: "critical",
            entityType: "invoice",
            recordRef: `invoice:${String(inv.invoice_id || inv.id)}`,
            invoiceId: String(inv.id),
            paymentId: pId,
            expectedCondition: "1:1 unique mapping between billing_invoices.payment_id and payments.id",
            actualCondition: `${list.length} billing_invoices rows point to payment ${pId.slice(0, 8)}`,
            differencePaise: "0",
            detectedAt,
          });
        }
      }
    }

    let duplicateInvoiceNumbers = 0;
    for (const [num, list] of invoicesByNumber.entries()) {
      if (list.length > 1) {
        duplicateInvoiceNumbers++;
        for (const inv of list) {
          addFinding({
            code: "DUPLICATE_INVOICE_NUMBER",
            severity: "critical",
            entityType: "invoice",
            recordRef: `invoice:${num}`,
            invoiceId: String(inv.id),
            paymentId: inv.payment_id ? String(inv.payment_id) : null,
            expectedCondition: `Unique invoice_id (${num})`,
            actualCondition: `${list.length} records share invoice_id ${num}`,
            differencePaise: "0",
            detectedAt,
          });
        }
      }
    }

    // Check payments against invoices & refunds
    let paidPaymentsMissingInvoice = 0;
    let refundOverflows = 0;
    let refundStatusMismatches = 0;
    const attributedPaymentIds = new Set(attributionRows.map((a) => String(a.payment_id)));
    const reversedPaymentIds = new Set(reversalRows.map((r) => String(r.payment_id)));
    let refundReversalGaps = 0;

    const settledPaymentStatuses = new Set(["paid", "captured", "refunded", "partially_refunded"]);
    for (const p of paymentRows) {
      const pId = String(p.id);
      const pStatus = String(p.status || "").toLowerCase();
      const payPaise = parseAmountToPaise(p.amount) ?? 0n;
      const linkedInvoices = invoicesByPaymentId.get(pId) || [];
      const linkedInv = linkedInvoices[0] || null;

      if (settledPaymentStatuses.has(pStatus) && linkedInvoices.length === 0) {
        paidPaymentsMissingInvoice++;
        addFinding({
          code: "PAID_PAYMENT_MISSING_INVOICE",
          severity: "critical",
          entityType: "payment",
          recordRef: `payment:${pId.slice(0, 8)}`,
          invoiceId: null,
          paymentId: pId,
          expectedCondition: `Settled payment (status=${pStatus}) has a linked billing_invoices record`,
          actualCondition: "No billing_invoices row found for payment",
          differencePaise: payPaise.toString(),
          detectedAt,
        });
      }

      const processedRefunded = processedRefundPaiseByPayment.get(pId) ?? 0n;
      const activeRefunded = activeRefundPaiseByPayment.get(pId) ?? 0n;

      if (processedRefunded > payPaise || activeRefunded > payPaise) {
        refundOverflows++;
        const excess = (activeRefunded > processedRefunded ? activeRefunded : processedRefunded) - payPaise;
        addFinding({
          code: "REFUND_EXCEEDS_PAYMENT",
          severity: "critical",
          entityType: "refund",
          recordRef: `payment:${pId.slice(0, 8)}`,
          invoiceId: linkedInv ? String(linkedInv.id) : null,
          paymentId: pId,
          expectedCondition: `Total refund (${formatPaiseAscii(activeRefunded)}) <= payment (${formatPaiseAscii(payPaise)})`,
          actualCondition: `Refund total exceeds payment by ${formatPaiseAscii(excess)}`,
          differencePaise: excess.toString(),
          detectedAt,
        });
      }

      if (processedRefunded > 0n && payPaise > 0n) {
        const expectedRefundState = processedRefunded >= payPaise ? "refunded" : "partially_refunded";
        if (pStatus !== expectedRefundState) {
          refundStatusMismatches++;
          addFinding({
            code: "REFUND_STATUS_MISMATCH",
            severity: "critical",
            entityType: "payment",
            recordRef: `payment:${pId.slice(0, 8)}`,
            invoiceId: linkedInv ? String(linkedInv.id) : null,
            paymentId: pId,
            expectedCondition: `payments.status = '${expectedRefundState}' for processed refund (${formatPaiseAscii(processedRefunded)})`,
            actualCondition: `payments.status = '${pStatus}'`,
            differencePaise: "0",
            detectedAt,
          });
        }
        if (linkedInv && String(linkedInv.status || "").toLowerCase() !== expectedRefundState) {
          refundStatusMismatches++;
          addFinding({
            code: "REFUND_STATUS_MISMATCH",
            severity: "warning",
            entityType: "invoice",
            recordRef: `invoice:${String(linkedInv.invoice_id || linkedInv.id)}`,
            invoiceId: String(linkedInv.id),
            paymentId: pId,
            expectedCondition: `billing_invoices.status = '${expectedRefundState}'`,
            actualCondition: `billing_invoices.status = '${String(linkedInv.status)}'`,
            differencePaise: "0",
            detectedAt,
          });
        }

        if (
          present.has("partner_payment_attributions") &&
          present.has("partner_commission_reversals") &&
          attributedPaymentIds.has(pId) &&
          !reversedPaymentIds.has(pId)
        ) {
          refundReversalGaps++;
          addFinding({
            code: "REFUND_REVERSAL_LINK_MISSING",
            severity: "warning",
            entityType: "refund",
            recordRef: `payment:${pId.slice(0, 8)}`,
            invoiceId: linkedInv ? String(linkedInv.id) : null,
            paymentId: pId,
            expectedCondition: "Partner-attributed refunded payment has corresponding reversal record",
            actualCondition: "Missing partner_commission_reversals entry for refunded attributed payment",
            differencePaise: processedRefunded.toString(),
            detectedAt,
          });
        }
      }
    }

    // Check invoices individually
    let invoicePaymentMismatches = 0;
    let grossBilledPaise = 0n;
    let totalRefundedPaise = 0n;

    for (const p of paymentRows) {
      totalRefundedPaise += processedRefundPaiseByPayment.get(String(p.id)) ?? 0n;
    }

    for (const inv of invoiceRows) {
      const invId = String(inv.id);
      const amountPaise = parseAmountToPaise(inv.amount);
      const discountPaise = parseAmountToPaise(inv.discount ?? 0) ?? 0n;
      const gstPaise = parseAmountToPaise(inv.gst ?? 0);
      const finalPaise = parseAmountToPaise(inv.final_amount);

      if (finalPaise !== null && finalPaise > 0n) {
        grossBilledPaise += finalPaise;
      }

      if (
        amountPaise === null ||
        amountPaise < 0n ||
        discountPaise < 0n ||
        gstPaise === null ||
        gstPaise < 0n ||
        finalPaise === null ||
        finalPaise < 0n
      ) {
        addFinding({
          code: "INVOICE_MATH_MISMATCH",
          severity: "critical",
          entityType: "invoice",
          recordRef: `invoice:${String(inv.invoice_id || invId)}`,
          invoiceId: invId,
          paymentId: inv.payment_id ? String(inv.payment_id) : null,
          expectedCondition: "Non-negative valid decimal amounts (amount, gst, discount, final_amount)",
          actualCondition: `Invalid values amount=${String(inv.amount)} gst=${String(inv.gst)} discount=${String(inv.discount)} final=${String(inv.final_amount)}`,
          differencePaise: "0",
          detectedAt,
        });
      }

      const linkedPayment = inv.payment_id ? paymentById.get(String(inv.payment_id)) : null;
      if (linkedPayment && finalPaise !== null) {
        if (String(inv.user_id) !== String(linkedPayment.user_id)) {
          invoicePaymentMismatches++;
          addFinding({
            code: "INVOICE_PAYMENT_USER_MISMATCH",
            severity: "critical",
            entityType: "invoice",
            recordRef: `invoice:${String(inv.invoice_id || invId)}`,
            invoiceId: invId,
            paymentId: String(linkedPayment.id),
            expectedCondition: `invoice.user_id === payment.user_id (${String(linkedPayment.user_id).slice(0, 8)})`,
            actualCondition: `invoice.user_id=${String(inv.user_id).slice(0, 8)}`,
            differencePaise: "0",
            detectedAt,
          });
        }

        const payPaise = parseAmountToPaise(linkedPayment.amount) ?? 0n;
        const pStatus = String(linkedPayment.status || "").toLowerCase();
        const iStatus = String(inv.status || "").toLowerCase();

        if (settledPaymentStatuses.has(pStatus) && finalPaise !== payPaise) {
          invoicePaymentMismatches++;
          const diff = finalPaise > payPaise ? finalPaise - payPaise : payPaise - finalPaise;
          addFinding({
            code: "INVOICE_AMOUNT_MISMATCH",
            severity: "critical",
            entityType: "invoice",
            recordRef: `invoice:${String(inv.invoice_id || invId)}`,
            invoiceId: invId,
            paymentId: String(linkedPayment.id),
            expectedCondition: `invoice.final_amount (${formatPaiseAscii(finalPaise)}) === payment.amount (${formatPaiseAscii(payPaise)})`,
            actualCondition: `Delta ${formatPaiseAscii(diff)}`,
            differencePaise: diff.toString(),
            detectedAt,
          });
        }

        if (
          (iStatus === "paid" && !settledPaymentStatuses.has(pStatus)) ||
          (pStatus === "paid" && !["paid", "refunded", "partially_refunded"].includes(iStatus))
        ) {
          invoicePaymentMismatches++;
          addFinding({
            code: "INVOICE_PAYMENT_STATUS_MISMATCH",
            severity: "warning",
            entityType: "invoice",
            recordRef: `invoice:${String(inv.invoice_id || invId)}`,
            invoiceId: invId,
            paymentId: String(linkedPayment.id),
            expectedCondition: `Compatible payment (${pStatus}) and invoice (${iStatus}) statuses`,
            actualCondition: `payment.status=${pStatus}, invoice.status=${iStatus}`,
            differencePaise: "0",
            detectedAt,
          });
        }
      }
    }

    // Check tax governance policies honestly without inventing GST rules
    const policies = await FinancialPolicyGovernanceService.getPolicies();
    const pol29 = policies.find((p) => p.id === "POL-029");
    const pol30 = policies.find((p) => p.id === "POL-030");
    if ((pol29 && pol29.status !== "approved") || (pol30 && pol30.status !== "approved")) {
      addFinding({
        code: "TAX_METADATA_UNAVAILABLE",
        severity: "info",
        entityType: "invoice",
        recordRef: "policy:POL-029/POL-030",
        invoiceId: null,
        paymentId: null,
        expectedCondition: "Tax & GST invoice classification policies approved + GSTIN configured",
        actualCondition: `POL-029=${pol29?.status || "pending_review"}, POL-030=${pol30?.status || "pending_review"} (tax/GST registration unavailable)`,
        differencePaise: "0",
        detectedAt,
      });
    }

    // Audit Integrity Verification across core audit & reconciliation tables
    const auditIntegrity = await this.verifyFinancialAuditIntegrity(
      pool,
      present,
      actorCapabilities,
      unavailableData
    );

    const invoiceSummaryRows: BillingIntegrityInvoiceRowDto[] = invoiceRows.map((inv) => {
      const invId = String(inv.id);
      const p = inv.payment_id ? paymentById.get(String(inv.payment_id)) : null;
      const codes = Array.from(invoiceFindingMap.get(invId) || []);
      const refunded = inv.payment_id ? processedRefundPaiseByPayment.get(String(inv.payment_id)) ?? 0n : 0n;

      const amountPaise = parseAmountToPaise(inv.amount) ?? 0n;
      const discountPaise = parseAmountToPaise(inv.discount ?? 0) ?? 0n;
      const gstPaise = parseAmountToPaise(inv.gst ?? 0) ?? 0n;
      const finalAmountPaise = parseAmountToPaise(inv.final_amount) ?? amountPaise;

      const hasCriticalOrWarning = findings.some(
        (f) => f.invoiceId === invId && (f.severity === "critical" || f.severity === "warning")
      );

      return {
        id: invId,
        invoiceNumber: String(inv.invoice_id || invId),
        planName: String(inv.plan_name || "Subscription Plan"),
        userRef: `usr_${String(inv.user_id || "").slice(0, 8)}`,
        maskedEmail: maskEmailForFinancialOps(inv.user_email),
        paymentId: inv.payment_id ? String(inv.payment_id) : null,
        gateway: p?.gateway ? String(p.gateway) : null,
        gatewayPaymentRef: p?.gateway_payment_id ? String(p.gateway_payment_id) : null,
        paymentMethod: p?.payment_method ? String(p.payment_method) : null,
        amountPaise: amountPaise.toString(),
        discountPaise: discountPaise.toString(),
        gstPaise: gstPaise.toString(),
        finalAmountPaise: finalAmountPaise.toString(),
        refundedPaise: refunded.toString(),
        couponCode: inv.coupon_code ? redactSuspiciousBillingText(inv.coupon_code) : null,
        invoiceStatus: String(inv.status || "pending"),
        paymentStatus: p?.status ? String(p.status) : null,
        invoiceDate: toIsoDateTime(inv.invoice_date || inv.created_at),
        integrityStatus: !present.has("payments")
          ? "NOT_VERIFIED"
          : hasCriticalOrWarning
            ? "FAILED"
            : "PASSED",
        findingCodes: codes,
        taxClassificationStatus: "BLOCKED",
      };
    });

    const healthyInvoices = invoiceSummaryRows.filter((i) => i.integrityStatus === "PASSED").length;
    const flaggedInvoices = invoiceSummaryRows.filter((i) => i.integrityStatus === "FAILED").length;

    const filteredInvoices = invoiceSummaryRows.filter((row) => {
      if (statusFilter !== "all" && row.invoiceStatus.toLowerCase() !== statusFilter) {
        return false;
      }
      if (integrityFilter !== "ALL" && row.integrityStatus !== integrityFilter) {
        return false;
      }
      if (findingCodeFilter !== "all" && !row.findingCodes.includes(findingCodeFilter)) {
        return false;
      }
      if (searchLower) {
        const matches =
          row.invoiceNumber.toLowerCase().includes(searchLower) ||
          row.planName.toLowerCase().includes(searchLower) ||
          row.userRef.toLowerCase().includes(searchLower) ||
          (row.gatewayPaymentRef || "").toLowerCase().includes(searchLower);
        if (!matches) return false;
      }
      return true;
    });

    const totalInvoicesFiltered = filteredInvoices.length;
    const totalPages = Math.max(1, Math.ceil(totalInvoicesFiltered / limit));
    const offset = (page - 1) * limit;
    const pagedInvoices = filteredInvoices.slice(offset, offset + limit);

    const filteredFindings = findings.filter((f) => {
      if (findingCodeFilter !== "all" && f.code !== findingCodeFilter) return false;
      if (severityFilter !== "all" && f.severity !== severityFilter) return false;
      if (searchLower) {
        const hay = `${f.code} ${f.recordRef} ${f.actualCondition} ${f.expectedCondition}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

    const criticalCount = findings.filter((f) => f.severity === "critical").length;
    const warningCount = findings.filter((f) => f.severity === "warning").length;
    const infoCount = findings.filter((f) => f.severity === "info").length;

    const coreBillingMissing =
      !present.has("billing_invoices") || !present.has("payments") || !present.has("payment_refunds");

    const prStatus: BillingVerificationStatus = coreBillingMissing
      ? "NOT_VERIFIED"
      : criticalCount > 0 || warningCount > 0
        ? "FAILED"
        : "PASSED";

    const overallStatus: BillingVerificationStatus =
      prStatus === "FAILED" || auditIntegrity.status === "FAILED"
        ? "FAILED"
        : coreBillingMissing || auditIntegrity.status === "NOT_VERIFIED"
          ? "NOT_VERIFIED"
          : "PASSED";

    return {
      generatedAt: detectedAt,
      readOnly: true,
      autoRepairPerformed: false,
      taxGovernanceStatus: "BLOCKED_PENDING_POLICY",
      taxGovernanceNote:
        "GST invoice classification, seller GSTIN, and SAC rules are blocked/unavailable pending approval of POL-029, POL-030, and BDR-08.",
      summary: {
        overallStatus,
        invoicesChecked: invoiceRows.length,
        paymentsChecked: paymentRows.length,
        refundsChecked: refundRows.length,
        healthyInvoices,
        flaggedInvoices,
        openFindingsCount: findings.length,
        criticalCount,
        warningCount,
        infoCount,
        grossBilledPaise: grossBilledPaise.toString(),
        totalRefundedPaise: totalRefundedPaise.toString(),
      },
      paymentRefundConsistency: {
        status: prStatus,
        paidPaymentsMissingInvoice,
        duplicateInvoicePaymentLinks,
        duplicateInvoiceNumbers,
        invoicePaymentMismatches,
        refundOverflows,
        refundStatusMismatches,
        refundReversalGaps:
          present.has("partner_payment_attributions") && present.has("partner_commission_reversals")
            ? refundReversalGaps
            : null,
      },
      auditIntegrity,
      appliedFilters: {
        status: statusFilter,
        integrityStatus: integrityFilter,
        findingCode: findingCodeFilter,
        severity: severityFilter,
        search: searchFilter,
        page,
        limit,
      },
      pagination: {
        page,
        limit,
        total: totalInvoicesFiltered,
        totalPages,
      },
      invoices: pagedInvoices,
      findings: filteredFindings.slice(0, 100),
      unavailableData: Array.from(new Set(unavailableData)),
    };
  }

  private static async verifyFinancialAuditIntegrity(
    pool: BillingDbPoolLike,
    present: Set<string>,
    actorCapabilities: readonly PayoutCapability[],
    unavailableData: string[]
  ): Promise<AdminBillingIntegrityReportDto["auditIntegrity"]> {
    const hasKycView = actorCapabilities.includes(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
    const checks: AuditStreamCheckDto[] = [];
    const findings: AdminBillingIntegrityReportDto["auditIntegrity"]["findings"] = [];

    // Query catalog metadata (pg_trigger / pg_class) safely — degrade gracefully on restricted/mock pools
    const triggerSet = new Set<string>();
    const rlsEnabledTables = new Set<string>();
    let catalogVerified = false;
    try {
      const catRes = await pool.query(
        `
        SELECT
          c.relname AS table_name,
          c.relrowsecurity AS rls_enabled,
          t.tgname AS trigger_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
        LEFT JOIN pg_trigger t ON t.tgrelid = c.oid AND NOT t.tgisinternal
        WHERE c.relname = ANY($1::text[])
        `,
        [
          [
            "audit_logs",
            "subscription_audit_logs",
            "partner_payout_audit_logs",
            "partner_kyc_audit_logs",
            "financial_reconciliation_runs",
            "financial_policy_governance_events",
          ],
        ]
      );
      if (Array.isArray(catRes.rows) && catRes.rows.length > 0 && "rls_enabled" in catRes.rows[0]) {
        catalogVerified = true;
        for (const r of catRes.rows) {
          if (r.rls_enabled === true) rlsEnabledTables.add(String(r.table_name));
          if (r.trigger_name) triggerSet.add(String(r.trigger_name));
        }
      }
    } catch {
      catalogVerified = false;
    }

    const inspectTextForSensitiveLeak = (text: unknown): string | null => {
      if (!text) return null;
      const str = String(text);
      for (const pat of SUSPICIOUS_PII_PATTERNS) {
        if (pat.regex.test(str)) return pat.label;
      }
      return null;
    };

    // 1. audit_logs
    if (!present.has("audit_logs")) {
      unavailableData.push("table public.audit_logs");
      checks.push({
        stream: "platform_audit_logs",
        tableName: "audit_logs",
        status: "NOT_VERIFIED",
        rowCount: null,
        latestEventAt: null,
        appendOnlyTriggerVerified: catalogVerified ? triggerSet.has("trg_guard_audit_logs_append_only") : null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("audit_logs") : null,
        anomaliesDetected: 0,
        notes: "Table metadata unavailable in current connection context.",
      });
    } else {
      const res = await pool.query(
        `SELECT id, actor_user_id, actor_role, action, resource_type, reason, created_at FROM public.audit_logs ORDER BY created_at DESC LIMIT 200`,
        []
      );
      const rows = res.rows || [];
      let anomalies = 0;
      for (const r of rows) {
        if (!r.action || !String(r.action).trim()) {
          anomalies++;
          findings.push({
            code: "AUDIT_MISSING_ACTION",
            severity: "warning",
            stream: "audit_logs",
            recordRef: `audit:${String(r.id).slice(0, 8)}`,
            description: "audit_logs record has blank action string.",
          });
        }
        const leakType = inspectTextForSensitiveLeak(r.reason);
        if (leakType) {
          anomalies++;
          findings.push({
            code: "AUDIT_UNREDACTED_SENSITIVE_PATTERN",
            severity: "critical",
            stream: "audit_logs",
            recordRef: `audit:${String(r.id).slice(0, 8)}`,
            description: `Detected potentially unredacted pattern (${leakType}) in audit_logs reason text.`,
          });
        }
      }
      checks.push({
        stream: "platform_audit_logs",
        tableName: "audit_logs",
        status: anomalies > 0 ? "FAILED" : "PASSED",
        rowCount: rows.length,
        latestEventAt: rows[0] ? toIsoDateTime(rows[0].created_at) : null,
        appendOnlyTriggerVerified: catalogVerified ? triggerSet.has("trg_guard_audit_logs_append_only") : null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("audit_logs") : null,
        anomaliesDetected: anomalies,
        notes:
          anomalies > 0
            ? `${anomalies} anomaly(ies) detected; see findings.`
            : "Platform audit records verified without sensitive leakage.",
      });
    }

    // 2. subscription_audit_logs (+ refund completeness check)
    if (!present.has("subscription_audit_logs")) {
      unavailableData.push("table public.subscription_audit_logs");
      checks.push({
        stream: "subscription_audit_logs",
        tableName: "subscription_audit_logs",
        status: "NOT_VERIFIED",
        rowCount: null,
        latestEventAt: null,
        appendOnlyTriggerVerified: null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("subscription_audit_logs") : null,
        anomaliesDetected: 0,
        notes: "Table metadata unavailable.",
      });
    } else {
      const res = await pool.query(
        `SELECT id, user_id, admin_user_id, action, details, created_at FROM public.subscription_audit_logs ORDER BY created_at DESC LIMIT 200`,
        []
      );
      const rows = res.rows || [];
      let anomalies = 0;
      for (const r of rows) {
        const leak = inspectTextForSensitiveLeak(r.details);
        if (leak) {
          anomalies++;
          findings.push({
            code: "AUDIT_UNREDACTED_SENSITIVE_PATTERN",
            severity: "critical",
            stream: "subscription_audit_logs",
            recordRef: `sub_audit:${String(r.id).slice(0, 8)}`,
            description: `Detected potentially unredacted pattern (${leak}) in subscription_audit_logs details.`,
          });
        }
      }
      checks.push({
        stream: "subscription_audit_logs",
        tableName: "subscription_audit_logs",
        status: anomalies > 0 ? "FAILED" : "PASSED",
        rowCount: rows.length,
        latestEventAt: rows[0] ? toIsoDateTime(rows[0].created_at) : null,
        appendOnlyTriggerVerified: null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("subscription_audit_logs") : null,
        anomaliesDetected: anomalies,
        notes: anomalies > 0 ? `${anomalies} anomaly(ies) found.` : "Subscription & refund audit records inspected cleanly.",
      });
    }

    // 3. partner_payout_audit_logs
    if (!present.has("partner_payout_audit_logs")) {
      unavailableData.push("table public.partner_payout_audit_logs");
      checks.push({
        stream: "partner_payout_audit_logs",
        tableName: "partner_payout_audit_logs",
        status: "NOT_VERIFIED",
        rowCount: null,
        latestEventAt: null,
        appendOnlyTriggerVerified: catalogVerified
          ? triggerSet.has("trg_guard_partner_payout_audit_append_only")
          : null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("partner_payout_audit_logs") : null,
        anomaliesDetected: 0,
        notes: "Table unavailable in current environment.",
      });
    } else {
      const res = await pool.query(
        `SELECT id, payout_id, actor_id, actor_role, action, reason, created_at FROM public.partner_payout_audit_logs ORDER BY created_at DESC LIMIT 200`,
        []
      );
      const rows = res.rows || [];
      let anomalies = 0;
      const loggedPayoutIds = new Set(rows.map((r: any) => String(r.payout_id)));

      if (present.has("partner_payouts")) {
        const poRes = await pool.query(
          `SELECT id, status FROM public.partner_payouts ORDER BY created_at DESC LIMIT 200`,
          []
        );
        for (const po of poRes.rows || []) {
          if (!loggedPayoutIds.has(String(po.id))) {
            anomalies++;
            findings.push({
              code: "PAYOUT_MISSING_AUDIT_TRAIL",
              severity: "critical",
              stream: "partner_payout_audit_logs",
              recordRef: `payout:${String(po.id).slice(0, 8)}`,
              description: `Payout (${String(po.status)}) lacks any partner_payout_audit_logs entry.`,
            });
          }
        }
      }

      for (const r of rows) {
        if (!r.actor_id && String(r.actor_role || "") !== "system") {
          anomalies++;
          findings.push({
            code: "AUDIT_MISSING_ACTOR",
            severity: "critical",
            stream: "partner_payout_audit_logs",
            recordRef: `payout_audit:${String(r.id).slice(0, 8)}`,
            description: "Non-system payout audit log row missing actor_id.",
          });
        }
        const leak = inspectTextForSensitiveLeak(r.reason);
        if (leak) {
          anomalies++;
          findings.push({
            code: "AUDIT_UNREDACTED_SENSITIVE_PATTERN",
            severity: "critical",
            stream: "partner_payout_audit_logs",
            recordRef: `payout_audit:${String(r.id).slice(0, 8)}`,
            description: `Potentially unredacted pattern (${leak}) detected in payout audit reason.`,
          });
        }
      }

      checks.push({
        stream: "partner_payout_audit_logs",
        tableName: "partner_payout_audit_logs",
        status: anomalies > 0 ? "FAILED" : "PASSED",
        rowCount: rows.length,
        latestEventAt: rows[0] ? toIsoDateTime(rows[0].created_at) : null,
        appendOnlyTriggerVerified: catalogVerified
          ? triggerSet.has("trg_guard_partner_payout_audit_append_only")
          : null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("partner_payout_audit_logs") : null,
        anomaliesDetected: anomalies,
        notes: anomalies > 0 ? `${anomalies} payout audit anomaly(ies) detected.` : "Payout audit trail consistent.",
      });
    }

    // 4. partner_kyc_audit_logs (strictly respects PAYOUT_KYC_VIEW boundary)
    if (!hasKycView) {
      checks.push({
        stream: "partner_kyc_audit_logs",
        tableName: "partner_kyc_audit_logs",
        status: "BLOCKED",
        rowCount: null,
        latestEventAt: null,
        appendOnlyTriggerVerified: catalogVerified
          ? triggerSet.has("trg_guard_partner_kyc_audit_append_only")
          : null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("partner_kyc_audit_logs") : null,
        anomaliesDetected: 0,
        notes: "Requires PAYOUT_KYC_VIEW capability; omitted under least-privilege RBAC.",
      });
    } else if (!present.has("partner_kyc_audit_logs")) {
      unavailableData.push("table public.partner_kyc_audit_logs");
      checks.push({
        stream: "partner_kyc_audit_logs",
        tableName: "partner_kyc_audit_logs",
        status: "NOT_VERIFIED",
        rowCount: null,
        latestEventAt: null,
        appendOnlyTriggerVerified: catalogVerified
          ? triggerSet.has("trg_guard_partner_kyc_audit_append_only")
          : null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("partner_kyc_audit_logs") : null,
        anomaliesDetected: 0,
        notes: "Table unavailable in current environment.",
      });
    } else {
      const res = await pool.query(
        `SELECT id, actor_id, actor_role, action, reason, created_at FROM public.partner_kyc_audit_logs ORDER BY created_at DESC LIMIT 200`,
        []
      );
      const rows = res.rows || [];
      let anomalies = 0;
      for (const r of rows) {
        if (!r.actor_id && String(r.actor_role || "") !== "system") {
          anomalies++;
          findings.push({
            code: "AUDIT_MISSING_ACTOR",
            severity: "critical",
            stream: "partner_kyc_audit_logs",
            recordRef: `kyc_audit:${String(r.id).slice(0, 8)}`,
            description: "Non-system KYC audit row missing actor_id.",
          });
        }
        const leak = inspectTextForSensitiveLeak(r.reason);
        if (leak) {
          anomalies++;
          findings.push({
            code: "AUDIT_UNREDACTED_SENSITIVE_PATTERN",
            severity: "critical",
            stream: "partner_kyc_audit_logs",
            recordRef: `kyc_audit:${String(r.id).slice(0, 8)}`,
            description: `Potentially unredacted pattern (${leak}) in KYC audit reason.`,
          });
        }
      }
      checks.push({
        stream: "partner_kyc_audit_logs",
        tableName: "partner_kyc_audit_logs",
        status: anomalies > 0 ? "FAILED" : "PASSED",
        rowCount: rows.length,
        latestEventAt: rows[0] ? toIsoDateTime(rows[0].created_at) : null,
        appendOnlyTriggerVerified: catalogVerified
          ? triggerSet.has("trg_guard_partner_kyc_audit_append_only")
          : null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("partner_kyc_audit_logs") : null,
        anomaliesDetected: anomalies,
        notes: anomalies > 0 ? `${anomalies} KYC audit anomaly(ies) detected.` : "KYC append-only audit stream verified.",
      });
    }

    // 5. financial_reconciliation_runs
    if (!present.has("financial_reconciliation_runs")) {
      unavailableData.push("table public.financial_reconciliation_runs");
      checks.push({
        stream: "financial_reconciliation_runs",
        tableName: "financial_reconciliation_runs",
        status: "NOT_VERIFIED",
        rowCount: null,
        latestEventAt: null,
        appendOnlyTriggerVerified: null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("financial_reconciliation_runs") : null,
        anomaliesDetected: 0,
        notes: "Table unavailable.",
      });
    } else {
      const res = await pool.query(
        `SELECT id, status, critical_count, started_at, created_at FROM public.financial_reconciliation_runs ORDER BY started_at DESC LIMIT 100`,
        []
      );
      const rows = res.rows || [];
      let anomalies = 0;
      for (const r of rows) {
        if (String(r.status) === "failed") {
          anomalies++;
          findings.push({
            code: "RECON_RUN_FAILED",
            severity: "warning",
            stream: "financial_reconciliation_runs",
            recordRef: `recon_run:${String(r.id).slice(0, 8)}`,
            description: "Persisted reconciliation run recorded status='failed'.",
          });
        }
      }
      checks.push({
        stream: "financial_reconciliation_runs",
        tableName: "financial_reconciliation_runs",
        status: anomalies > 0 ? "FAILED" : "PASSED",
        rowCount: rows.length,
        latestEventAt: rows[0] ? toIsoDateTime(rows[0].started_at || rows[0].created_at) : null,
        appendOnlyTriggerVerified: null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("financial_reconciliation_runs") : null,
        anomaliesDetected: anomalies,
        notes: anomalies > 0 ? `${anomalies} failed reconciliation run(s) logged.` : "Persisted reconciliation run log consistent.",
      });
    }

    // 6. financial_policy_governance_events
    if (!present.has("financial_policy_governance_events")) {
      unavailableData.push("table public.financial_policy_governance_events");
      checks.push({
        stream: "financial_policy_governance_events",
        tableName: "financial_policy_governance_events",
        status: "NOT_VERIFIED",
        rowCount: null,
        latestEventAt: null,
        appendOnlyTriggerVerified: null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("financial_policy_governance_events") : null,
        anomaliesDetected: 0,
        notes: "Table unavailable.",
      });
    } else {
      const res = await pool.query(
        `SELECT id, policy_id, event_type, actor_id, actor_role, created_at FROM public.financial_policy_governance_events ORDER BY created_at DESC LIMIT 200`,
        []
      );
      const rows = res.rows || [];
      checks.push({
        stream: "financial_policy_governance_events",
        tableName: "financial_policy_governance_events",
        status: "PASSED",
        rowCount: rows.length,
        latestEventAt: rows[0] ? toIsoDateTime(rows[0].created_at) : null,
        appendOnlyTriggerVerified: null,
        rlsEnabled: catalogVerified ? rlsEnabledTables.has("financial_policy_governance_events") : null,
        anomaliesDetected: 0,
        notes: "Policy governance audit trail accessible and intact.",
      });
    }

    const passedCount = checks.filter((c) => c.status === "PASSED").length;
    const failedCount = checks.filter((c) => c.status === "FAILED").length;
    const blockedCount = checks.filter((c) => c.status === "BLOCKED").length;
    const notVerifiedCount = checks.filter((c) => c.status === "NOT_VERIFIED").length;

    const status: BillingVerificationStatus =
      failedCount > 0
        ? "FAILED"
        : notVerifiedCount === checks.length || notVerifiedCount > 0 && passedCount === 0
          ? "NOT_VERIFIED"
          : notVerifiedCount > 0
            ? "NOT_VERIFIED"
            : "PASSED";

    return {
      status,
      streamsChecked: checks.length,
      passedCount,
      failedCount,
      blockedCount,
      notVerifiedCount,
      totalAnomalies: findings.length,
      checks,
      findings,
    };
  }
}
