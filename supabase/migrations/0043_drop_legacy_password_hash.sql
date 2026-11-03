-- Migration 0043: Drop legacy unused password_hash column from public.users
-- Prefix4Mock utilizes 100% passwordless authentication (Google OAuth with PKCE, cryptographic Email OTP, and Phone OTP).
-- Forensic dependency audit confirmed zero database views, triggers, functions, indexes, or constraints depend on password_hash.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'users' 
          AND column_name = 'password_hash'
    ) THEN
        ALTER TABLE public.users DROP COLUMN password_hash;
    END IF;
END $$;

