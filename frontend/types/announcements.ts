export type AnnouncementPriority = "normal" | "important" | "urgent";

export type AnnouncementStatus = "draft" | "scheduled" | "published" | "expired" | "archived";

export type AudienceType = "all" | "student" | "aspirant" | "expert" | "specific_users" | "class" | "exam";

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
  type: string; // e.g. general, alert, update
  status: AnnouncementStatus;
  priority: AnnouncementPriority;
  is_pinned: boolean;
  requires_acknowledgement: boolean;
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
  
  // Stats
  recipient_count?: number;
  read_count?: number;
  read_percentage?: number;
  acknowledged_count?: number;
  acknowledgement_percentage?: number;
  
  // User state
  is_read?: boolean;
  is_acknowledged?: boolean;
}

export interface AnnouncementAnalytics {
  announcement_id: string;
  title: string;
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
}

export interface CreateAnnouncementInput {
  title: string;
  content: string;
  type?: string;
  priority: AnnouncementPriority;
  is_pinned?: boolean;
  requires_acknowledgement?: boolean;
  audience_type: AudienceType;
  target_id?: string | null;
  specific_user_ids?: string[];
  publish_mode: "now" | "schedule";
  scheduled_for?: string | null;
  has_expiry?: boolean;
  expires_at?: string | null;
  attachments?: { file_name: string; file_path: string; file_type: string; file_size: number }[];
}

export interface AdminAnnouncementFilters {
  search?: string;
  tab?: "all" | "published" | "scheduled" | "drafts" | "expired" | "archived";
  audience?: string;
  priority?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface UserAnnouncementFilters {
  search?: string;
  tab?: "all" | "unread" | "important" | "pinned";
  page?: number;
  limit?: number;
}
