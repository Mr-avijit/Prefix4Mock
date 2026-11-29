// types/mock.ts
// Enterprise Live Mock Ecosystem TypeScript Interfaces

export type MockStatus =
  | 'draft'
  | 'pending_review'
  | 'ready_for_review'
  | 'resubmitted'
  | 'approved'
  | 'scheduled'
  | 'live'
  | 'completed'
  | 'rejected'
  | 'archived';

export type MockType = 'speed' | 'full_length' | 'subjective' | 'previous_year';

export type TargetRole = 'student' | 'aspirant' | 'expert' | 'all';

export type Visibility = 'public' | 'private' | 'invite_only';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard' | 'Mixed';

export type ExamType = 'scheduled' | 'instant' | 'recurring';

export type LateEntryPolicy = 'allow' | 'block' | 'allow_with_penalty';

export type QuestionNavigation = 'one_way' | 'free';

export interface MockSchedule {
  id?: string;
  mock_id?: string;
  exam_type: ExamType;
  exam_date: string | null;
  start_time: string | null;
  end_time: string | null;
  duration_mins: number;
  grace_time_mins: number;
  countdown_enabled: boolean;
  late_entry_policy: LateEntryPolicy;
  auto_start: boolean;
  auto_end: boolean;
  timezone: string;
  recurring_config?: Record<string, any> | null;
}

export interface MockRulesAndSecurity {
  id?: string;
  mock_id?: string;
  question_navigation: QuestionNavigation;
  random_question_order: boolean;
  random_option_order: boolean;
  negative_marking_enabled: boolean;
  calculator_allowed: boolean;
  fullscreen_required: boolean;
  auto_submit: boolean;
  resume_allowed: boolean;
  retake_allowed: boolean;
  question_review_allowed: boolean;
  tab_switch_detection: boolean;
  fullscreen_exit_detection: boolean;
  copy_paste_block: boolean;
  right_click_block: boolean;
  devtools_detection_warning: boolean;
  multiple_login_prevention: boolean;
  single_device_session: boolean;
  ip_logging: boolean;
}

export interface MockRegistration {
  id?: string;
  mock_id?: string;
  registration_required: boolean;
  reg_open_date: string | null;
  reg_close_date: string | null;
  registration_start?: string | null;
  registration_end?: string | null;
  max_participants: number | null;
  unlimited_participants: boolean;
  invitation_only: boolean;
  open_for_everyone: boolean;
  batch_wise_access?: string[] | null;
  institution_wise_access?: string[] | null;
  role_wise_access?: string[] | null;
}

export interface MockQuestionItem {
  id?: string;
  mock_id?: string;
  question_id: string;
  question_order: number;
  marks_override?: number | null;
  negative_marks_override?: number | null;
  is_hidden?: boolean;
  is_locked?: boolean;
  question?: {
    id: string;
    question_code: string;
    statement: string;
    statement_html?: string | null;
    question_type: string;
    marks: number;
    negative_marks: number;
    status?: string;
    explanation?: string | null;
    difficulty?: { name: string };
    language?: { name: string };
    options?: Array<{
      id: string;
      option_text: string;
      is_correct: boolean;
      option_order: number;
      option_image_url?: string | null;
    }>;
  };
}

export interface LiveMock {
  id: string;
  mock_code: string;
  title: string;
  description: string | null;
  created_by: string | null;
  creator_name?: string;
  owner_role: string;
  session_type?: 'mock' | 'quiz' | string;
  status: MockStatus;
  mock_type: MockType;
  duration_seconds: number;
  total_marks: number;
  negative_marks: number;
  instructions: string | null;
  language: string;
  target_role: TargetRole;
  visibility: Visibility;
  tags: string | null;
  est_duration_mins: number;
  passing_percentage: number;
  difficulty_level: DifficultyLevel;
  scheduled_at: string | null;
  starts_at: string | null;
  ends_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  class_id?: string | null;
  subject_id?: string | null;
  exam_id?: string | null;
  exam_category_id?: string | null;
  venue?: string | null;
  profile_image_url?: string | null;
  banner_image_url?: string | null;
  class_info?: { id: string; name: string; code: string } | null;
  subject_info?: { id: string; name: string; code: string } | null;
  exam_info?: { id: string; name: string; code: string } | null;
  category_info?: { id: string; name: string; code: string } | null;
  questionsCount?: number;
  registeredCount?: number;
  joinedCount?: number;
  completedCount?: number;
  rejection_reason?: string | null;
  rejection_instruction?: string | null;
  rejection_priority?: string | null;
  rejection_category?: string | null;
  rejection_notes?: string | null;
  creator?: {
    id: string;
    email: string;
    display_name?: string;
    name?: string;
  } | null;
  schedule?: MockSchedule;
  rules_and_security?: MockRulesAndSecurity;
  registration?: MockRegistration;
  questions?: MockQuestionItem[];
}

export interface MockWorkflow {
  id: string;
  mock_id: string;
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  user_role: string;
  ip_address: string | null;
  notes: string | null;
  created_at: string;
  changed_by_user?: {
    display_name?: string;
    email?: string;
  };
}

export interface ControlRoomSession {
  id: string;
  mock_id: string;
  user_id: string;
  session_token: string;
  status: 'online' | 'attempting' | 'completed' | 'disconnected' | 'inactive' | 'suspicious';
  current_question_id: string | null;
  score: number;
  accuracy: number;
  completion_pct: number;
  time_spent_secs: number;
  device_info: string | null;
  browser_info: string | null;
  ip_address: string | null;
  is_paused: boolean;
  is_reentry_allowed: boolean;
  login_time: string;
  last_activity: string;
  user?: {
    display_name?: string;
    email?: string;
  };
}

export interface ControlRoomAdminAction {
  id: string;
  mock_id: string;
  admin_id: string;
  action: string;
  target_user_id: string | null;
  details: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface ControlRoomBroadcast {
  id: string;
  mock_id: string;
  type: 'text' | 'warning' | 'reminder' | 'update' | 'time_extension' | 'technical';
  target_type: 'all' | 'candidate' | 'batch' | 'selected';
  target_value: string | null;
  message: string;
  sent_by: string;
  sent_at: string;
}

export interface ControlRoomLiveLog {
  id: string;
  mock_id: string;
  user_id: string | null;
  event_type: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  created_at: string;
}

export interface MockQuestionAnalytics {
  id: string;
  mock_id: string;
  question_id: string;
  version: number;
  attempt_count: number;
  correct_pct: number;
  wrong_pct: number;
  skipped_pct: number;
  avg_time_secs: number;
  difficulty_score: number;
  discrimination_index: number;
  quality_score: number;
  flags: string | null;
  created_at: string;
  question?: {
    question_code: string;
    statement: string;
  };
}
