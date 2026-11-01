-- 0004_seed_data.sql

-- 1. SEED DEFAULT PLATFORM ROLES
INSERT INTO public.roles (id, code, name, description) VALUES
    ('a8b3e811-1c5b-4b2a-89a1-5d6c8b9a1a11', 'student', 'Student', 'Academic student taking class/board level practice mock tests'),
    ('b8c3e812-2d6c-5c3b-9a11-6e7d9c0b2b22', 'aspirant', 'Aspirant', 'Competitive exams aspirant aiming for recruitment and entrance exams'),
    ('c8d3e813-3e7d-6d4c-a111-7f8e0d1c3c33', 'expert', 'Expert', 'Subject matter expert responsible for content creation and mock design'),
    ('d8e3e814-4f8e-7e5d-b111-809f1e2d4d44', 'admin', 'Administrator', 'System administrator with full system orchestration access')
ON CONFLICT (code) DO NOTHING;

-- 2. SEED DEFAULT DIFFICULTY LEVELS
INSERT INTO public.difficulties (id, code, name, weight) VALUES
    ('11a3e821-5a6b-4c2d-9a8b-1b2c3d4e5f11', 'easy', 'Easy', 1),
    ('22b3e822-6b7c-5d3e-0b9c-2c3d4e5f6a22', 'medium', 'Medium', 2),
    ('33c3e823-7c8d-6e4f-1c0d-3d4e5f6a7b33', 'hard', 'Hard', 3)
ON CONFLICT (code) DO NOTHING;

-- 3. SEED DEFAULT SUPPORT LANGUAGES
INSERT INTO public.languages (id, code, name, native_name, status) VALUES
    ('44d3e831-8d9e-7f5a-2d1e-4e5f6a7b8c44', 'en', 'English', 'English', 'active'),
    ('55e3e832-9e0f-8a6b-3e2f-5e6f7a8b9c55', 'bn', 'Bengali', 'বাংলা', 'active'),
    ('66f3e833-0f1a-9b7c-4f3a-6e7f8a9b0c66', 'hi', 'Hindi', 'हिन्दी', 'active')
ON CONFLICT (code) DO NOTHING;
