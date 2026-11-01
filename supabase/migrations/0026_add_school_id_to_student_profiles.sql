-- Migration 0026: Add school_id column to student_profiles table
-- Location: /supabase/migrations/0026_add_school_id_to_student_profiles.sql
-- Run AFTER: 0025_fix_handle_new_user_trigger.sql

ALTER TABLE public.student_profiles 
ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL;
