export type AnnouncementPriority = "normal" | "important" | "urgent";

export type AnnouncementCategory =
  | "system"
  | "feature"
  | "update"
  | "maintenance"
  | "important"
  | "academic"
  | "exam_syllabus"
  | "exam_strategy"
  | "expert_insights"
  | "study_tips"
  | "learning_resources"
  | "career_guidance"
  | "job_update"
  | "internship"
  | "apprenticeship"
  | "community"
  | "urgent"
  | "general"
  | "exam"
  | "expert";

export type OpportunityType = "job" | "internship" | "apprenticeship" | "career_guidance";
export type JobSector = "government" | "private";
export type JobFunctionalType = "teaching" | "non_teaching";
export type ApplicationMode = "online" | "offline" | "walk_in" | "email";

export interface JobDetails {
  id?: string;
  announcement_id?: string;
  job_title: string;
  organization_name: string;
  opportunity_type: OpportunityType;
  job_sector: JobSector;
  job_type?: JobFunctionalType | null;
  location: string;
  total_vacancies?: number | null;
  qualification_summary: string;
  age_limit?: string | null;
  salary_pay_scale?: string | null;
  application_start_date?: string | null;
  application_deadline: string;
  application_mode: ApplicationMode;
  official_notification_url?: string | null;
  official_application_url?: string | null;
  source_reference_url: string;
  job_description: string;
  is_verified?: boolean;
  verified_by?: string | null;
  verified_at?: string | null;
  verification_note?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateJobUpdateInput {
  title?: string;
  content?: string;
  priority?: AnnouncementPriority;
  audience_type: AudienceType;
  target_id?: string | null;
  specific_user_ids?: string[];
  publish_mode: "now" | "schedule";
  scheduled_for?: string | null;
  comments_enabled?: boolean;
  reactions_enabled?: boolean;
  attachments?: { file_name: string; file_path: string; file_type: string; file_size: number }[];

  job_title: string;
  organization_name: string;
  opportunity_type: OpportunityType;
  job_sector: JobSector;
  job_type?: JobFunctionalType | null;
  location: string;
  total_vacancies?: number | null;
  qualification_summary: string;
  age_limit?: string | null;
  salary_pay_scale?: string | null;
  application_start_date?: string | null;
  application_deadline: string;
  application_mode: ApplicationMode;
  official_notification_url?: string | null;
  official_application_url?: string | null;
  source_reference_url: string;
  job_description: string;
}

export type AnnouncementStatus =
  | "draft"
  | "pending_review"
  | "scheduled"
  | "published"
  | "expired"
  | "archived"
  | "rejected"
  | "changes_requested";

export type AudienceType =
  | "all"
  | "student"
  | "aspirant"
  | "expert"
  | "specific_users"
  | "class"
  | "exam";

export type AnnouncementReactionType = "like" | "helpful" | "celebrate" | "important";

export interface AnnouncementReactionSummary {
  like: number;
  helpful: number;
  celebrate: number;
  important: number;
  total: number;
  user_reaction?: AnnouncementReactionType | null;
}

export interface AnnouncementAttachment {
  id?: string;
  announcement_id?: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  created_at?: string;
}

export interface AnnouncementTarget {
  id?: string;
  announcement_id?: string;
  target_type: AudienceType;
  target_id?: string | null;
  target_name?: string | null;
  created_at?: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  type: AnnouncementCategory | string;
  status: AnnouncementStatus;
  priority: AnnouncementPriority;
  is_pinned: boolean;
  requires_acknowledgement: boolean;
  comments_enabled?: boolean;
  reactions_enabled?: boolean;
  replies_enabled?: boolean;
  author_role?: string;
  created_by: string | null;
  creator_name?: string | null;
  creator_email?: string | null;
  published_at: string | null;
  scheduled_for: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  metadata?: Record<string, any>;
  targets: AnnouncementTarget[];
  attachments: AnnouncementAttachment[];
  job_details?: JobDetails | null;
  
  // Stats
  recipient_count?: number;
  read_count?: number;
  read_percentage?: number;
  acknowledged_count?: number;
  acknowledgement_percentage?: number;
  reactions_count?: number;
  comments_count?: number;
  reaction_summary?: AnnouncementReactionSummary;
  
  // User state
  is_read?: boolean;
  is_acknowledged?: boolean;
  is_bookmarked?: boolean;
  user_reaction?: AnnouncementReactionType | null;
}

export interface AnnouncementCommentItem {
  id: string;
  announcement_id: string;
  user_id: string;
  parent_id?: string | null;
  content: string;
  is_pinned: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  author_name: string;
  author_role?: string;
  is_own?: boolean;
  replies?: AnnouncementCommentItem[];
}

export interface AnnouncementBookmarkItem {
  id: string;
  announcement_id: string;
  user_id: string;
  created_at: string;
}

export type AnnouncementReportReason =
  | "spam"
  | "inappropriate"
  | "misleading"
  | "harassment"
  | "fraudulent_listing"
  | "fake_organization"
  | "incorrect_eligibility"
  | "incorrect_deadline"
  | "broken_application_url"
  | "expired_listing"
  | "misleading_salary"
  | "other";

export type ReviewAction = "approve" | "reject" | "request_changes";

export interface ReviewAnnouncementInput {
  action: ReviewAction;
  reason?: string;
}

export interface JobVerificationInput {
  is_verified: boolean;
  note?: string;
}

export interface JobVerificationLog {
  id: string;
  announcement_id: string;
  job_details_id: string;
  action: "verified" | "unverified" | "note_added";
  verified_by: string;
  verifier_name?: string;
  previous_status: boolean;
  new_status: boolean;
  note?: string | null;
  created_at: string;
}

export interface RequestAnnouncementUploadInput {
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  category?: string;
}

export interface AnnouncementUploadResult {
  uploadUrl: string;
  key: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  file_extension: string;
  expiresIn: number;
}

export type AnnouncementReportStatus = "pending" | "resolved" | "dismissed";

export interface AnnouncementReportItem {
  id: string;
  reporter_id: string;
  reporter_name?: string;
  announcement_id?: string | null;
  announcement_title?: string | null;
  comment_id?: string | null;
  comment_content?: string | null;
  reason: AnnouncementReportReason;
  details?: string | null;
  status: AnnouncementReportStatus;
  reviewed_by?: string | null;
  resolution_note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AnnouncementAnalytics {
  announcement_id: string;
  title: string;
  type?: string;
  status: AnnouncementStatus;
  priority: AnnouncementPriority;
  published_at: string | null;
  total_recipients: number;
  read_count: number;
  unread_count: number;
  read_rate: number;
  acknowledged_count: number;
  acknowledgement_rate: number;
  attachments_count: number;
  reactions_count?: number;
  reaction_breakdown?: Record<string, number>;
  comments_count?: number;
  reports_count?: number;
}

export interface MaintenanceTemplateMetadata {
  template: "maintenance";
  maintenance_start?: string;
  maintenance_end?: string;
  expected_downtime_minutes?: number;
  affected_services?: string[];
  maintenance_status?: "scheduled" | "in_progress" | "completed" | "cancelled";
  service_restored_note?: string;
}

export interface FeatureTemplateMetadata {
  template: "feature";
  feature_summary?: string;
  what_is_new?: string[];
  why_it_matters?: string;
  how_to_use?: string;
  release_version?: string;
  cta_label?: string;
  cta_url?: string;
}

export interface PlatformUpdateTemplateMetadata {
  template: "update";
  update_version?: string;
  summary?: string;
  improvements?: string[];
  bug_fixes?: string[];
  changes?: string[];
}

export interface CreateAnnouncementInput {
  title: string;
  content: string;
  type?: AnnouncementCategory | string;
  priority: AnnouncementPriority;
  is_pinned?: boolean;
  requires_acknowledgement?: boolean;
  comments_enabled?: boolean;
  reactions_enabled?: boolean;
  replies_enabled?: boolean;
  author_role?: string;
  audience_type: AudienceType;
  target_id?: string | null;
  specific_user_ids?: string[];
  publish_mode: "now" | "schedule";
  scheduled_for?: string | null;
  has_expiry?: boolean;
  expires_at?: string | null;
  attachments?: { file_name: string; file_path: string; file_type: string; file_size: number }[];
  metadata?: Record<string, any>;
}

export interface AdminAnnouncementFilters {
  search?: string;
  tab?: "all" | "published" | "scheduled" | "drafts" | "pending_review" | "expired" | "archived";
  audience?: string;
  category?: string;
  priority?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface AnnouncementNotificationPreferences {
  user_id?: string;
  announcement_alerts: boolean;
  in_app_enabled: boolean;
  email_enabled: boolean;
  push_enabled: boolean;
  digest_frequency: "immediate" | "daily_digest" | "weekly";
  category_preferences: {
    academic: boolean;
    exam_syllabus: boolean;
    exam_strategy: boolean;
    expert_insights: boolean;
    study_tips: boolean;
    learning_resources: boolean;
    career_guidance: boolean;
    community: boolean;
    system: boolean;
  };
  updated_at?: string;
}

export interface AnnouncementNotificationItem {
  id: string;
  user_id?: string;
  type: string;
  title: string;
  message: string;
  priority: string;
  announcement_id: string;
  category?: string;
  url?: string;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export type EngagementEventType =
  | "view"
  | "open"
  | "reaction"
  | "comment"
  | "bookmark"
  | "notification_open"
  | "notification_click";

export interface TrackEngagementInput {
  announcement_id: string;
  event_type: EngagementEventType;
  metadata?: Record<string, any>;
}

export interface AdminAnnouncementAnalyticsSummary {
  overview: {
    total_announcements: number;
    published_count: number;
    draft_count: number;
    pending_review_count: number;
    archived_count: number;
  };
  by_category: Record<string, number>;
  by_audience: Record<string, number>;
  engagement: {
    total_views: number;
    unique_viewers: number;
    total_reactions: number;
    total_comments: number;
    total_bookmarks: number;
    notifications_sent: number;
    notifications_read: number;
    notification_read_rate: number;
  };
  activity_trends: {
    date: string;
    views: number;
    reactions: number;
    comments: number;
  }[];
  top_announcements: {
    id: string;
    title: string;
    category: string;
    published_at: string | null;
    views: number;
    reactions: number;
    comments: number;
  }[];
}

export interface UserAnnouncementFilters {
  search?: string;
  tab?: "all" | "unread" | "important" | "pinned" | "bookmarks";
  category?: string;
  page?: number;
  limit?: number;
}

export type OpportunityDeadlineStatus = "active" | "closing_soon" | "upcoming" | "expired";

export interface CandidateOpportunityItem {
  id: string;
  announcement_id: string;
  title: string;
  content: string;
  type: string;
  priority: AnnouncementPriority;
  is_pinned: boolean;
  published_at: string | null;
  created_at: string;
  author_role: string;
  creator_name?: string | null;

  // Structured Job Details
  job_details_id?: string;
  job_title: string;
  organization_name: string;
  opportunity_type: OpportunityType;
  job_sector: JobSector;
  job_type: JobFunctionalType | null;
  location: string;
  total_vacancies: number | null;
  qualification_summary: string;
  age_limit: string | null;
  salary_pay_scale: string | null;
  application_start_date: string | null;
  application_deadline: string;
  application_mode: ApplicationMode;
  official_notification_url: string | null;
  official_application_url: string | null;
  source_reference_url: string;
  job_description: string;
  is_verified: boolean;
  verified_at: string | null;

  // Computed state
  computed_status: OpportunityDeadlineStatus;
  days_remaining: number;
  is_bookmarked: boolean;

  // Attachments
  attachments: AnnouncementAttachment[];
}

export interface CandidateJobFilters {
  search?: string;
  opportunity_type?: OpportunityType | "all";
  job_sector?: JobSector | "all";
  job_type?: JobFunctionalType | "all";
  location?: string;
  is_verified?: boolean | "all";
  status?: OpportunityDeadlineStatus | "all";
  saved_only?: boolean;
  sort_by?: "newest" | "deadline_asc" | "deadline_desc" | "verified_first";
  page?: number;
  limit?: number;
}

export interface CandidateJobHubResponse {
  opportunities: CandidateOpportunityItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: {
    total_active: number;
    total_closing_soon: number;
    total_verified: number;
    total_saved: number;
  };
}
