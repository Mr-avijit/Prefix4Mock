-- 0003_rls_policies.sql

-- 1. Helper security functions for RBAC queries (SECURITY DEFINER to bypass client RLS context)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.roles r ON ur.role_id = r.id
        WHERE ur.user_id = auth.uid() AND r.code = 'admin'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_expert()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.roles r ON ur.role_id = r.id
        WHERE ur.user_id = auth.uid() AND r.code = 'expert'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 2. ENABLE RLS ON ALL TABLES
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aspirant_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expert_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.languages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.difficulties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_audiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_performance_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollment_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollment_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_usages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.background_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.migration_id_map ENABLE ROW LEVEL SECURITY;


-- 3. POLICIES CREATION

-- Roles, Permissions & RBAC configurations (SELECT to authenticated, modifications to admins only)
CREATE POLICY policy_roles_select ON public.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_roles_write ON public.roles FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_permissions_select ON public.permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_permissions_write ON public.permissions FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_role_permissions_select ON public.role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_role_permissions_write ON public.role_permissions FOR ALL TO authenticated USING (public.is_admin());

-- User details, Roles & custom individual overrides
CREATE POLICY policy_users_select ON public.users FOR SELECT TO authenticated USING (auth.uid() = id OR public.is_admin());
CREATE POLICY policy_users_write ON public.users FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_user_roles_select ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY policy_user_roles_write ON public.user_roles FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_user_permissions_select ON public.user_permissions FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY policy_user_permissions_write ON public.user_permissions FOR ALL TO authenticated USING (public.is_admin());

-- Profiles (Owner manages their profile, Admin controls all)
CREATE POLICY policy_user_profiles_select ON public.user_profiles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY policy_user_profiles_write ON public.user_profiles FOR ALL TO authenticated USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY policy_student_profiles_select ON public.student_profiles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY policy_student_profiles_write ON public.student_profiles FOR ALL TO authenticated USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY policy_aspirant_profiles_select ON public.aspirant_profiles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY policy_aspirant_profiles_write ON public.aspirant_profiles FOR ALL TO authenticated USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY policy_expert_profiles_select ON public.expert_profiles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin() OR verification_status = 'verified');
CREATE POLICY policy_expert_profiles_write ON public.expert_profiles FOR ALL TO authenticated USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY policy_admin_profiles_all ON public.admin_profiles FOR ALL TO authenticated USING (public.is_admin());

-- Sessions, settings & logs
CREATE POLICY policy_user_sessions_select ON public.user_sessions FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY policy_user_sessions_write ON public.user_sessions FOR ALL TO authenticated USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY policy_security_events_select ON public.security_events FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY policy_security_events_write ON public.security_events FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id OR public.is_admin());

CREATE POLICY policy_audit_logs_select ON public.audit_logs FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_media_assets_select ON public.media_assets FOR SELECT TO authenticated USING (owner_user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_media_assets_write ON public.media_assets FOR ALL TO authenticated USING (owner_user_id = auth.uid() OR public.is_admin());

-- Taxonomy lookup metadata (Globally readable, Admin manageable)
CREATE POLICY policy_boards_select ON public.boards FOR SELECT USING (true);
CREATE POLICY policy_boards_write ON public.boards FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_classes_select ON public.classes FOR SELECT USING (true);
CREATE POLICY policy_classes_write ON public.classes FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_subjects_select ON public.subjects FOR SELECT USING (true);
CREATE POLICY policy_subjects_write ON public.subjects FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_exams_select ON public.exams FOR SELECT USING (true);
CREATE POLICY policy_exams_write ON public.exams FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_exam_categories_select ON public.exam_categories FOR SELECT USING (true);
CREATE POLICY policy_exam_categories_write ON public.exam_categories FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_topics_select ON public.topics FOR SELECT USING (true);
CREATE POLICY policy_topics_write ON public.topics FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_languages_select ON public.languages FOR SELECT USING (true);
CREATE POLICY policy_languages_write ON public.languages FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_difficulties_select ON public.difficulties FOR SELECT USING (true);
CREATE POLICY policy_difficulties_write ON public.difficulties FOR ALL TO authenticated USING (public.is_admin());

-- Questions & review workflow (Admin and experts write, authenticated read approved active content)
CREATE POLICY policy_questions_select ON public.questions FOR SELECT TO authenticated USING (public.is_admin() OR public.is_expert() OR (status = 'approved' AND is_active = true));
CREATE POLICY policy_questions_write ON public.questions FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_question_options_select ON public.question_options FOR SELECT TO authenticated USING (public.is_admin() OR public.is_expert() OR EXISTS (SELECT 1 FROM public.questions q WHERE q.id = question_id AND q.status = 'approved' AND q.is_active = true));
CREATE POLICY policy_question_options_write ON public.question_options FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_question_media_select ON public.question_media FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_question_media_write ON public.question_media FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_question_subjects_select ON public.question_subjects FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_question_subjects_write ON public.question_subjects FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_question_topics_select ON public.question_topics FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_question_topics_write ON public.question_topics FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_question_exams_select ON public.question_exams FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_question_exams_write ON public.question_exams FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_question_reviews_select ON public.question_reviews FOR SELECT TO authenticated USING (public.is_admin() OR public.is_expert());
CREATE POLICY policy_question_reviews_write ON public.question_reviews FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_question_versions_select ON public.question_versions FOR SELECT TO authenticated USING (public.is_admin() OR public.is_expert());
CREATE POLICY policy_question_versions_write ON public.question_versions FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

-- Mocks and schedules (Admin and expert write, users read live/published)
CREATE POLICY policy_mocks_select ON public.mocks FOR SELECT TO authenticated USING (public.is_admin() OR created_by = auth.uid() OR status IN ('scheduled', 'live', 'completed'));
CREATE POLICY policy_mocks_write ON public.mocks FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_mock_media_select ON public.mock_media FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_mock_media_write ON public.mock_media FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_mock_questions_select ON public.mock_questions FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_mock_questions_write ON public.mock_questions FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_mock_reviews_select ON public.mock_reviews FOR SELECT TO authenticated USING (public.is_admin() OR public.is_expert());
CREATE POLICY policy_mock_reviews_write ON public.mock_reviews FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_mock_schedules_select ON public.mock_schedules FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_mock_schedules_write ON public.mock_schedules FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

CREATE POLICY policy_mock_audiences_select ON public.mock_audiences FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_mock_audiences_write ON public.mock_audiences FOR ALL TO authenticated USING (public.is_admin() OR public.is_expert());

-- Test sessions, answers, and results (Owners read and progress their sessions, admins control all)
CREATE POLICY policy_test_sessions_select ON public.test_sessions FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_test_sessions_write ON public.test_sessions FOR ALL TO authenticated USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY policy_test_answers_select ON public.test_answers FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.test_sessions ts WHERE ts.id = session_id AND ts.user_id = auth.uid()) OR public.is_admin());
CREATE POLICY policy_test_answers_write ON public.test_answers FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.test_sessions ts WHERE ts.id = session_id AND ts.user_id = auth.uid()) OR public.is_admin());

CREATE POLICY policy_test_results_select ON public.test_results FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.test_sessions ts WHERE ts.id = session_id AND ts.user_id = auth.uid()) OR public.is_admin());
CREATE POLICY policy_test_results_write ON public.test_results FOR ALL TO authenticated USING (public.is_admin());

-- Snaps, leaderboards, bookmarks
CREATE POLICY policy_performance_snapshots_select ON public.user_performance_snapshots FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_leaderboard_entries_select ON public.leaderboard_entries FOR SELECT USING (true);
CREATE POLICY policy_leaderboard_entries_write ON public.leaderboard_entries FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_bookmarks_select ON public.bookmarks FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_bookmarks_write ON public.bookmarks FOR ALL TO authenticated USING (user_id = auth.uid() OR public.is_admin());

-- Notifications & Announcements
CREATE POLICY policy_notifications_select ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid() OR user_id IS NULL OR public.is_admin());
CREATE POLICY policy_notification_reads_select ON public.notification_reads FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_notification_reads_write ON public.notification_reads FOR ALL TO authenticated USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY policy_notification_preferences_select ON public.notification_preferences FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_notification_preferences_write ON public.notification_preferences FOR ALL TO authenticated USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY policy_announcements_select ON public.announcements FOR SELECT USING (status = 'published' OR public.is_admin());
CREATE POLICY policy_announcements_write ON public.announcements FOR ALL TO authenticated USING (public.is_admin());
CREATE POLICY policy_announcement_targets_select ON public.announcement_targets FOR SELECT USING (true);
CREATE POLICY policy_announcement_targets_write ON public.announcement_targets FOR ALL TO authenticated USING (public.is_admin());

-- Schools, Batches & enrollment (Read publicly, write via creator/expert/admin)
CREATE POLICY policy_schools_select ON public.schools FOR SELECT USING (true);
CREATE POLICY policy_schools_write ON public.schools FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_enrollment_batches_select ON public.enrollment_batches FOR SELECT TO authenticated USING (created_by = auth.uid() OR public.is_admin());
CREATE POLICY policy_enrollment_batches_write ON public.enrollment_batches FOR ALL TO authenticated USING (created_by = auth.uid() OR public.is_admin());

CREATE POLICY policy_enrollment_members_select ON public.enrollment_members FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.enrollment_batches eb WHERE eb.id = batch_id AND (eb.created_by = auth.uid() OR public.is_admin())));
CREATE POLICY policy_enrollment_members_write ON public.enrollment_members FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.enrollment_batches eb WHERE eb.id = batch_id AND (eb.created_by = auth.uid() OR public.is_admin())));

-- Subscriptions, plans & payments (Plans readable publicly, subscriptions & payments restricted to owner/admin)
CREATE POLICY policy_subscription_plans_select ON public.subscription_plans FOR SELECT USING (true);
CREATE POLICY policy_subscription_plans_write ON public.subscription_plans FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_plan_entitlements_select ON public.plan_entitlements FOR SELECT USING (true);
CREATE POLICY policy_plan_entitlements_write ON public.plan_entitlements FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_user_subscriptions_select ON public.user_subscriptions FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_user_subscriptions_write ON public.user_subscriptions FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_subscription_events_select ON public.subscription_events FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY policy_payments_select ON public.payments FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_payments_write ON public.payments FOR ALL TO authenticated USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY policy_payment_events_select ON public.payment_events FOR SELECT TO authenticated USING (public.is_admin());

-- Coupons (Lookup read enabled, management admin only)
CREATE POLICY policy_coupons_select ON public.coupons FOR SELECT TO authenticated USING (true);
CREATE POLICY policy_coupons_write ON public.coupons FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_coupon_usages_select ON public.coupon_usages FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY policy_coupon_usages_write ON public.coupon_usages FOR ALL TO authenticated USING (user_id = auth.uid() OR public.is_admin());

-- System & internal tables (ReadOnly to admin/system only)
CREATE POLICY policy_system_settings_select ON public.system_settings FOR SELECT USING (is_public = true OR public.is_admin());
CREATE POLICY policy_system_settings_write ON public.system_settings FOR ALL TO authenticated USING (public.is_admin());

CREATE POLICY policy_background_jobs_select ON public.background_jobs FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY policy_migration_id_map_select ON public.migration_id_map FOR SELECT TO authenticated USING (public.is_admin());
