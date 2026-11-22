-- =============================================================================
-- Migration: 0064_coupon_visibility_and_campaign_foundation.sql
-- Description: Additive schema foundation for public/private coupon discovery
--              and campaign display metadata in Prefix4Mock.
-- Tables Modified: public.coupons
-- Additive Columns:
--   - is_public: BOOLEAN NOT NULL DEFAULT FALSE (ensures existing coupons remain private)
--   - campaign_name: VARCHAR(100) NULL (optional campaign association tag)
--   - display_title: VARCHAR(150) NULL (user-facing promotional headline for discovery)
--   - display_description: TEXT NULL (user-facing terms/offer summary)
-- Indexes:
--   - idx_coupons_public_active: High-performance partial index for public checkout offers
--   - idx_coupons_campaign_name: Filtered index for campaign-based coupon lookups
-- Safety Invariants:
--   - 100% additive; zero modification or deletion of existing columns or types.
--   - DEFAULT FALSE guarantees zero accidental leakage of existing private coupons.
--   - Safe transaction wrapper (BEGIN ... COMMIT).
--   - UNAPPLIED to live production database during Phase 7.
-- =============================================================================

BEGIN;

-- 1. Add visibility and campaign display metadata columns
ALTER TABLE public.coupons 
ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS campaign_name VARCHAR(100) NULL,
ADD COLUMN IF NOT EXISTS display_title VARCHAR(150) NULL,
ADD COLUMN IF NOT EXISTS display_description TEXT NULL;

-- 2. Filtered index for public checkout discovery queries
CREATE INDEX IF NOT EXISTS idx_coupons_public_active 
ON public.coupons (is_public, status, starts_at, ends_at) 
WHERE is_public = TRUE AND is_deleted = FALSE;

-- 3. Filtered index for campaign-based lookups
CREATE INDEX IF NOT EXISTS idx_coupons_campaign_name 
ON public.coupons (campaign_name) 
WHERE campaign_name IS NOT NULL;

COMMIT;
