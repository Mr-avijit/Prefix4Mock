-- Migration: 0042_taxonomy_states_districts_streams.sql
-- Description: Normalized database taxonomy for states, districts, academic streams, and preparation metadata.

BEGIN;

-- ============================================================
-- 1. States Table
-- ============================================================
CREATE TABLE IF NOT EXISTS public.states (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) NOT NULL UNIQUE,
    country VARCHAR(50) NOT NULL DEFAULT 'India',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_states_sort_name ON public.states(sort_order ASC, name ASC);
CREATE INDEX IF NOT EXISTS idx_states_is_active ON public.states(is_active);

-- ============================================================
-- 2. Districts Table
-- ============================================================
CREATE TABLE IF NOT EXISTS public.districts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50),
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_state_district_name UNIQUE(state_id, name)
);

CREATE INDEX IF NOT EXISTS idx_districts_state_id ON public.districts(state_id);
CREATE INDEX IF NOT EXISTS idx_districts_state_active ON public.districts(state_id, is_active, name ASC);

-- ============================================================
-- 3. Academic Streams Table
-- ============================================================
CREATE TABLE IF NOT EXISTS public.academic_streams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    min_class_sort_order INTEGER NOT NULL DEFAULT 5,
    max_class_sort_order INTEGER NOT NULL DEFAULT 12,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_academic_streams_sort ON public.academic_streams(sort_order ASC, name ASC);
CREATE INDEX IF NOT EXISTS idx_academic_streams_class_range ON public.academic_streams(min_class_sort_order, max_class_sort_order);

-- ============================================================
-- 4. Preparation Levels Table (for Aspirant Onboarding)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.preparation_levels (
    id VARCHAR(50) PRIMARY KEY,
    label VARCHAR(100) NOT NULL,
    description TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 5. Preparation Modes Table (for Aspirant Onboarding)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.preparation_modes (
    id VARCHAR(50) PRIMARY KEY,
    label VARCHAR(100) NOT NULL,
    description TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 6. Seed States (Prioritize West Bengal and major Indian states)
-- ============================================================
INSERT INTO public.states (name, code, country, sort_order, is_active)
VALUES
    ('West Bengal', 'WB', 'India', 1, true),
    ('Delhi NCR', 'DL', 'India', 2, true),
    ('Maharashtra', 'MH', 'India', 3, true),
    ('Karnataka', 'KA', 'India', 4, true),
    ('Tamil Nadu', 'TN', 'India', 5, true),
    ('Uttar Pradesh', 'UP', 'India', 6, true),
    ('Bihar', 'BR', 'India', 7, true),
    ('Assam', 'AS', 'India', 8, true),
    ('Gujarat', 'GJ', 'India', 9, true),
    ('Haryana', 'HR', 'India', 10, true),
    ('Jharkhand', 'JH', 'India', 11, true),
    ('Kerala', 'KL', 'India', 12, true),
    ('Madhya Pradesh', 'MP', 'India', 13, true),
    ('Odisha', 'OD', 'India', 14, true),
    ('Punjab', 'PB', 'India', 15, true),
    ('Rajasthan', 'RJ', 'India', 16, true),
    ('Telangana', 'TS', 'India', 17, true),
    ('Andhra Pradesh', 'AP', 'India', 18, true),
    ('Chhattisgarh', 'CG', 'India', 19, true),
    ('Other / Outside India', 'OTHER', 'Other', 99, true)
ON CONFLICT (name) DO UPDATE 
SET sort_order = EXCLUDED.sort_order, is_active = EXCLUDED.is_active;

-- ============================================================
-- 7. Seed Official West Bengal Districts (Derived from public.schools directory)
-- ============================================================
INSERT INTO public.districts (state_id, name, code, sort_order, is_active)
SELECT 
    s.id,
    d.name,
    LOWER(REPLACE(REPLACE(d.name, ' ', '_'), '.', '')),
    d.sort_order,
    true
FROM public.states s
CROSS JOIN (
    VALUES
        ('ALIPURDUAR', 1),
        ('BANKURA', 2),
        ('BIRBHUM', 3),
        ('COOCH BIHAR', 4),
        ('DAKSHIN DINAJPUR', 5),
        ('HOOGHLY', 6),
        ('HOWRAH', 7),
        ('JALPAIGURI', 8),
        ('JHARGRAM', 9),
        ('KALIMPONG', 10),
        ('KOLKATA', 11),
        ('MALDAH', 12),
        ('MURSHIDABAD', 13),
        ('NADIA', 14),
        ('NORTH 24 PARGANAS', 15),
        ('PASCHIM BARDHAMAN', 16),
        ('PASCHIM MEDINIPUR', 17),
        ('PURBA BARDHAMAN', 18),
        ('PURBA MEDINIPUR', 19),
        ('PURULIA', 20),
        ('SOUTH 24 PARGANAS', 21),
        ('UTTAR DINAJPUR', 22)
) AS d(name, sort_order)
WHERE s.code = 'WB'
ON CONFLICT (state_id, name) DO NOTHING;

-- Seed major districts for key neighboring states
INSERT INTO public.districts (state_id, name, code, sort_order, is_active)
SELECT s.id, d.name, LOWER(REPLACE(d.name, ' ', '_')), d.sort_order, true
FROM public.states s
CROSS JOIN (
    VALUES
        ('Central Delhi', 1),
        ('East Delhi', 2),
        ('New Delhi', 3),
        ('North Delhi', 4),
        ('South Delhi', 5),
        ('West Delhi', 6),
        ('Noida / Gautam Buddha Nagar', 7),
        ('Gurugram', 8),
        ('Faridabad', 9),
        ('Ghaziabad', 10)
) AS d(name, sort_order)
WHERE s.code = 'DL'
ON CONFLICT (state_id, name) DO NOTHING;

INSERT INTO public.districts (state_id, name, code, sort_order, is_active)
SELECT s.id, d.name, LOWER(REPLACE(d.name, ' ', '_')), d.sort_order, true
FROM public.states s
CROSS JOIN (
    VALUES
        ('Mumbai City', 1),
        ('Mumbai Suburban', 2),
        ('Pune', 3),
        ('Thane', 4),
        ('Nagpur', 5),
        ('Nashik', 6)
) AS d(name, sort_order)
WHERE s.code = 'MH'
ON CONFLICT (state_id, name) DO NOTHING;

INSERT INTO public.districts (state_id, name, code, sort_order, is_active)
SELECT s.id, d.name, LOWER(REPLACE(d.name, ' ', '_')), d.sort_order, true
FROM public.states s
CROSS JOIN (
    VALUES
        ('Bengaluru Urban', 1),
        ('Bengaluru Rural', 2),
        ('Mysuru', 3),
        ('Mangaluru', 4),
        ('Hubballi-Dharwad', 5)
) AS d(name, sort_order)
WHERE s.code = 'KA'
ON CONFLICT (state_id, name) DO NOTHING;

INSERT INTO public.districts (state_id, name, code, sort_order, is_active)
SELECT s.id, d.name, LOWER(REPLACE(d.name, ' ', '_')), d.sort_order, true
FROM public.states s
CROSS JOIN (
    VALUES
        ('Patna', 1),
        ('Gaya', 2),
        ('Muzaffarpur', 3),
        ('Bhagalpur', 4),
        ('Darbhanga', 5)
) AS d(name, sort_order)
WHERE s.code = 'BR'
ON CONFLICT (state_id, name) DO NOTHING;

-- Default district for Other
INSERT INTO public.districts (state_id, name, code, sort_order, is_active)
SELECT s.id, 'Other / Unlisted District', 'other', 1, true
FROM public.states s
WHERE s.code = 'OTHER'
ON CONFLICT (state_id, name) DO NOTHING;

-- ============================================================
-- 8. Seed Academic Streams
-- ============================================================
INSERT INTO public.academic_streams (name, code, description, min_class_sort_order, max_class_sort_order, sort_order, is_active)
VALUES
    ('General / Foundation (Classes 5-10)', 'general_foundation', 'Integrated general curriculum for lower and secondary grades', 5, 10, 1, true),
    ('Science (PCM - Physics, Chemistry, Math)', 'science_pcm', 'Engineering & physical sciences specialization track', 11, 12, 2, true),
    ('Science (PCB - Physics, Chemistry, Biology)', 'science_pcb', 'Medical & biological sciences specialization track', 11, 12, 3, true),
    ('Science (PCMB - Math & Biology)', 'science_pcmb', 'Dual sciences & mathematics track', 11, 12, 4, true),
    ('Commerce', 'commerce', 'Commerce, business studies, economics & accountancy track', 11, 12, 5, true),
    ('Arts / Humanities', 'arts_humanities', 'Humanities, literature, history, political science & social sciences track', 11, 12, 6, true)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    min_class_sort_order = EXCLUDED.min_class_sort_order,
    max_class_sort_order = EXCLUDED.max_class_sort_order,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active;

-- ============================================================
-- 9. Seed Preparation Levels (Aspirant)
-- ============================================================
INSERT INTO public.preparation_levels (id, label, description, sort_order, is_active)
VALUES
    ('beginner', 'Beginner', 'Just starting preparation / syllabus understanding', 1, true),
    ('intermediate', 'Intermediate', 'Covered 50%+ syllabus / solving mock tests', 2, true),
    ('advanced', 'Advanced', 'Revision stage / focus on speed & accuracy', 3, true)
ON CONFLICT (id) DO UPDATE
SET label = EXCLUDED.label,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active;

-- ============================================================
-- 10. Seed Preparation Modes (Aspirant)
-- ============================================================
INSERT INTO public.preparation_modes (id, label, description, sort_order, is_active)
VALUES
    ('self_study', 'Self-Study', 'Independent revision and standard self-study preparation', 1, true),
    ('online_coaching', 'Online Live / Recorded Classes', 'Digital courses, video lectures and live classes', 2, true),
    ('offline_coaching', 'Offline Coaching Institute', 'Classroom batches at coaching institutes', 3, true)
ON CONFLICT (id) DO UPDATE
SET label = EXCLUDED.label,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order,
    is_active = EXCLUDED.is_active;

COMMIT;

