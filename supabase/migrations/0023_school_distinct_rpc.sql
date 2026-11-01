-- Migration 0023: School Distinct RPC Function
-- Location: /supabase/migrations/0023_school_distinct_rpc.sql
-- Run AFTER: 0022_school_management_indexes.sql

-- ============================================================
-- 1. Helper function to fetch distinct column values from schools table
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_distinct_schools_column(col_name text)
RETURNS text[] AS $$
DECLARE
    result text[];
BEGIN
    -- Validate column name to prevent SQL injection
    IF col_name NOT IN ('district', 'management', 'category', 'block') THEN
        RAISE EXCEPTION 'Invalid column name %', col_name;
    END IF;

    EXECUTE format(
        'SELECT COALESCE(array_agg(DISTINCT %I ORDER BY %I), ''{}''::text[]) ' ||
        'FROM public.schools ' ||
        'WHERE %I IS NOT NULL AND %I <> ''''', 
        col_name, col_name, col_name, col_name
    ) INTO result;
    
    RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant access to authenticated users
GRANT EXECUTE ON FUNCTION public.get_distinct_schools_column(text) TO authenticated, anon;
