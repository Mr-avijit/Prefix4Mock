-- Migration 0024: School Blocks RPC Function
-- Location: /supabase/migrations/0024_school_blocks_rpc.sql
-- Run AFTER: 0023_school_distinct_rpc.sql

-- ============================================================
-- 1. Helper function to fetch distinct blocks for a district
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_distinct_blocks(district_name text)
RETURNS text[] AS $$
DECLARE
    result text[];
BEGIN
    SELECT COALESCE(array_agg(DISTINCT block ORDER BY block), '{}'::text[])
    INTO result
    FROM public.schools
    WHERE district = district_name AND block IS NOT NULL AND block <> '';
    
    RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant access to authenticated users
GRANT EXECUTE ON FUNCTION public.get_distinct_blocks(text) TO authenticated, anon;
