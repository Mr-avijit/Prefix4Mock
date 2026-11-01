-- 0002_indexes_and_constraints.sql

-- Indexing users table
CREATE INDEX IF NOT EXISTS idx_users_account_status ON public.users(account_status);

-- Indexing user roles & permissions
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON public.role_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_permission ON public.role_permissions(permission_id);
CREATE INDEX IF NOT EXISTS idx_user_permissions_user ON public.user_permissions(user_id);

-- Indexing profiles
CREATE INDEX IF NOT EXISTS idx_student_profiles_user ON public.student_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_aspirant_profiles_user ON public.aspirant_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_expert_profiles_user ON public.expert_profiles(user_id);

-- Indexing sessions and security
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON public.user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_security_events_user_created ON public.security_events(user_id, created_at);

-- Indexing taxonomy
CREATE INDEX IF NOT EXISTS idx_exam_categories_exam ON public.exam_categories(exam_id);
CREATE INDEX IF NOT EXISTS idx_topics_subject ON public.topics(subject_id);
CREATE INDEX IF NOT EXISTS idx_topics_parent ON public.topics(parent_id);

-- Indexing questions core
CREATE INDEX IF NOT EXISTS idx_questions_creator ON public.questions(created_by);
CREATE INDEX IF NOT EXISTS idx_questions_status ON public.questions(status);
CREATE INDEX IF NOT EXISTS idx_questions_difficulty ON public.questions(difficulty_id);
CREATE INDEX IF NOT EXISTS idx_questions_language ON public.questions(language_id);
CREATE INDEX IF NOT EXISTS idx_questions_active ON public.questions(is_active);

-- Indexing question options, media & reviews
CREATE INDEX IF NOT EXISTS idx_question_options_question ON public.question_options(question_id);
CREATE INDEX IF NOT EXISTS idx_question_media_question ON public.question_media(question_id);
CREATE INDEX IF NOT EXISTS idx_question_reviews_question ON public.question_reviews(question_id);
CREATE INDEX IF NOT EXISTS idx_question_reviews_reviewer ON public.question_reviews(reviewer_id);
CREATE INDEX IF NOT EXISTS idx_question_versions_question ON public.question_versions(question_id);

-- Indexing question mappings (Join tables)
CREATE INDEX IF NOT EXISTS idx_question_subjects_subject ON public.question_subjects(subject_id);
CREATE INDEX IF NOT EXISTS idx_question_topics_topic ON public.question_topics(topic_id);
CREATE INDEX IF NOT EXISTS idx_question_exams_exam ON public.question_exams(exam_id);

-- Indexing mocks core
CREATE INDEX IF NOT EXISTS idx_mocks_creator ON public.mocks(created_by);
CREATE INDEX IF NOT EXISTS idx_mocks_status ON public.mocks(status);
CREATE INDEX IF NOT EXISTS idx_mocks_scheduled_at ON public.mocks(scheduled_at);

-- Indexing mock components
CREATE INDEX IF NOT EXISTS idx_mock_media_mock ON public.mock_media(mock_id);
CREATE INDEX IF NOT EXISTS idx_mock_questions_mock_order ON public.mock_questions(mock_id, question_order);
CREATE INDEX IF NOT EXISTS idx_mock_questions_question ON public.mock_questions(question_id);
CREATE INDEX IF NOT EXISTS idx_mock_reviews_mock ON public.mock_reviews(mock_id);
CREATE INDEX IF NOT EXISTS idx_mock_schedules_mock ON public.mock_schedules(mock_id);

-- Indexing test sessions
CREATE INDEX IF NOT EXISTS idx_test_sessions_user ON public.test_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_test_sessions_mock ON public.test_sessions(mock_id);
CREATE INDEX IF NOT EXISTS idx_test_sessions_status ON public.test_sessions(status);

-- Indexing test answers & results
CREATE INDEX IF NOT EXISTS idx_test_answers_session_question ON public.test_answers(session_id, question_id);
CREATE INDEX IF NOT EXISTS idx_test_results_session ON public.test_results(session_id);

-- Indexing analytics, snapshots & leaderboards
CREATE INDEX IF NOT EXISTS idx_performance_snapshots_user ON public.user_performance_snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_key_rank ON public.leaderboard_entries(leaderboard_key, rank);
CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_dates ON public.leaderboard_entries(period_start, period_end);

-- Indexing bookmarks
CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON public.bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_question ON public.bookmarks(question_id);

-- Indexing notifications & announcement targets
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notification_reads_user ON public.notification_reads(user_id);
CREATE INDEX IF NOT EXISTS idx_announcement_targets_announcement ON public.announcement_targets(announcement_id);

-- Indexing enrollment
CREATE INDEX IF NOT EXISTS idx_enrollment_batches_school ON public.enrollment_batches(school_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_members_batch ON public.enrollment_members(batch_id);

-- Indexing plans & entitlements
CREATE INDEX IF NOT EXISTS idx_plan_entitlements_plan ON public.plan_entitlements(plan_id);

-- Indexing user subscriptions & events
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_status ON public.user_subscriptions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_subscription_events_subscription ON public.subscription_events(subscription_id);

-- Indexing payments & events
CREATE INDEX IF NOT EXISTS idx_payments_user ON public.payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_gateway_id ON public.payments(gateway_payment_id);

-- Indexing coupons & usages
CREATE INDEX IF NOT EXISTS idx_coupon_usages_coupon ON public.coupon_usages(coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_user ON public.coupon_usages(user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_payment ON public.coupon_usages(payment_id);

-- Indexing system operations & audit
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created ON public.audit_logs(actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON public.audit_logs(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_background_jobs_status_scheduled ON public.background_jobs(status, scheduled_at);
