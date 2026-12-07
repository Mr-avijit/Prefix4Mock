-- @migration-mode: concurrent_index_split
-- =============================================================================
-- Migration 0080: Billing Invoices & Payment Refunds Integrity Hardening
-- Authoring Phase: P15 (DO NOT EXECUTE WITHOUT EXPLICIT STAGING AUTHORIZATION)
-- Execution Mode:
--   Phase A (Transactional Constraints) executes atomically inside BEGIN ... COMMIT.
--   Phase B (CREATE UNIQUE INDEX CONCURRENTLY) executes statement-by-statement outside tx.
-- =============================================================================

-- 1. Enforce non-negative monetary bounds on public.billing_invoices
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.billing_invoices'::regclass
      AND conname = 'chk_billing_invoices_non_negative'
  ) THEN
    ALTER TABLE public.billing_invoices
      ADD CONSTRAINT chk_billing_invoices_non_negative
      CHECK (
        amount >= 0
        AND gst >= 0
        AND final_amount >= 0
        AND COALESCE(discount, 0) >= 0
      ) NOT VALID;
  END IF;
END $$;

ALTER TABLE public.billing_invoices
  VALIDATE CONSTRAINT chk_billing_invoices_non_negative;

-- 2. Enforce non-empty trimmed invoice identifier
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.billing_invoices'::regclass
      AND conname = 'chk_billing_invoices_id_not_empty'
  ) THEN
    ALTER TABLE public.billing_invoices
      ADD CONSTRAINT chk_billing_invoices_id_not_empty
      CHECK (length(trim(invoice_id)) > 0) NOT VALID;
  END IF;
END $$;

ALTER TABLE public.billing_invoices
  VALIDATE CONSTRAINT chk_billing_invoices_id_not_empty;

-- 3. Enforce strictly positive refund amounts on public.payment_refunds
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.payment_refunds'::regclass
      AND conname = 'chk_payment_refunds_positive_amount'
  ) THEN
    ALTER TABLE public.payment_refunds
      ADD CONSTRAINT chk_payment_refunds_positive_amount
      CHECK (amount > 0) NOT VALID;
  END IF;
END $$;

ALTER TABLE public.payment_refunds
  VALIDATE CONSTRAINT chk_payment_refunds_positive_amount;

-- 4. Enforce case-insensitive / trimmed uniqueness on billing_invoices.invoice_id without write locks
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS uq_billing_invoices_invoice_id_norm
  ON public.billing_invoices (UPPER(TRIM(invoice_id)));
