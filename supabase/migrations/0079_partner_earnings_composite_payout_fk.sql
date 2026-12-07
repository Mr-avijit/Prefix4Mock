-- =============================================================================
-- Migration 0079: Partner Earnings Composite Payout Foreign Key Hardening
-- Authoring Phase: P15 (DO NOT EXECUTE WITHOUT EXPLICIT STAGING AUTHORIZATION)
-- Target Prerequisites: Migration 0077 (uq_partner_payouts_id_partner must exist)
-- Execution Mode: Standard single atomic transaction (BEGIN ... COMMIT)
-- =============================================================================

-- 1. Pre-flight data integrity guard: abort cleanly if any earning links to a mismatched partner payout
DO $$
DECLARE
  v_mismatch_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO v_mismatch_count
  FROM public.partner_earnings pe
  LEFT JOIN public.partner_payouts pp
    ON pp.id = pe.payout_id
   AND pp.partner_id = pe.partner_id
  WHERE pe.payout_id IS NOT NULL
    AND pp.id IS NULL;

  IF v_mismatch_count > 0 THEN
    RAISE EXCEPTION 'Migration 0079 aborted: % partner_earnings row(s) reference missing or cross-partner payouts.', v_mismatch_count
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
END $$;

-- 2. Remove legacy single-column payout FK (partner_id was not covered in FK check)
ALTER TABLE public.partner_earnings
  DROP CONSTRAINT IF EXISTS partner_earnings_payout_id_fkey;

-- 3. Add composite FK (payout_id, partner_id) -> partner_payouts(id, partner_id)
--    Uses ON DELETE RESTRICT because partner_earnings.partner_id is NOT NULL (MATCH SIMPLE).
--    Added NOT VALID first to keep ACCESS EXCLUSIVE lock sub-millisecond.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.partner_earnings'::regclass
      AND conname = 'fk_partner_earnings_payout_partner'
  ) THEN
    ALTER TABLE public.partner_earnings
      ADD CONSTRAINT fk_partner_earnings_payout_partner
      FOREIGN KEY (payout_id, partner_id)
      REFERENCES public.partner_payouts (id, partner_id)
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
      NOT VALID;
  END IF;
END $$;

-- 4. Validate constraint under SHARE UPDATE EXCLUSIVE lock (non-blocking for normal reads/writes)
ALTER TABLE public.partner_earnings
  VALIDATE CONSTRAINT fk_partner_earnings_payout_partner;
