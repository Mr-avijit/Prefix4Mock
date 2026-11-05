-- Migration 0046: Make question_media.question_id nullable to support draft question uploads before question entity creation
ALTER TABLE public.question_media ALTER COLUMN question_id DROP NOT NULL;

