export type QuestionType =
  | "single_choice"
  | "multiple_choice"
  | "true_false"
  | "image_based"
  | "passage"
  | "mixed";

export type QuestionStatus =
  | "draft"
  | "pending_review"
  | "approved"
  | "rejected"
  | "revision_requested"
  | "archived"
  | "suspended";

export interface QuestionOption {
  id?: string;
  question_id?: string;
  option_key: string; // 'A', 'B', 'C', 'D'
  option_text: string | null;
  option_html?: string | null;
  media_id?: string | null;
  sort_order: number;
  is_correct: boolean;
  option_image_url?: string | null; // public URL to option image
}

export interface QuestionReview {
  id: string;
  question_id: string;
  reviewer_id: string;
  reviewer_name?: string;
  action: "submitted" | "approved" | "rejected" | "revision_requested" | "edited";
  comment: string | null;
  created_at: string;
}

export interface QuestionAuthor {
  id: string | null;
  name: string;
  avatarUrl: string | null;
  role: string | null;
}

export interface Question {
  id: string;
  question_code: string; // e.g. "EN-STU-10-PHY-12345"
  created_by: string;
  question_type: QuestionType;
  statement: string | null;
  statement_html?: string | null;
  explanation: string | null;
  language_id: string;
  difficulty_id: string;
  marks: number;
  negative_marks: number;
  status: QuestionStatus;
  version?: number;
  is_active?: boolean;
  created_at: string;
  updated_at?: string;

  // Joined relations
  options?: QuestionOption[];
  reviews?: QuestionReview[];

  // Joined Metadata Strings & Structured Creator Identity
  author?: QuestionAuthor;
  author_name?: string;
  author_avatar?: string | null;
  author_role?: string;
  language_name?: string;
  difficulty_name?: string; // "Easy", "Medium", "Hard"
  
  // Taxonomy relationships
  subject_id?: string;
  subject_name?: string;
  topic_id?: string;
  topic_name?: string;
  exam_id?: string;
  exam_name?: string;

  // Extended taxonomy & session properties
  session_type?: "quiz" | "mock" | string;
  question_target?: "student" | "aspirant" | string;
  class_id?: string | null;
  class_name?: string | null;
  exam_category_id?: string | null;
  exam_category_name?: string | null;
  media?: any[];
  statement_image_url?: string | null;
  statement_image_media_id?: string | null;
  explanation_image_url?: string | null;
  explanation_image_media_id?: string | null;

  // Statistics
  times_used?: number;
  times_correct?: number;
  times_wrong?: number;

  // Rejection feedback
  rejection_reason?: string | null;

  // Submission bucket relations
  bucket_id?: string | null;
  bucket_status?: string | null;
  bucket_code?: string | null;

  // Concurrency-safe Session Question Reservation State
  is_reserved?: boolean;
  reserved_by_session_id?: string | null;
  reserved_by_session_code?: string | null;
  reserved_by_session_title?: string | null;
  reserved_lock_reason?: string | null;

  // --- LEGACY BACKWARD COMPATIBILITY FIELDS ---
  unique_id?: string;        // maps to question_code
  question_text?: string;    // maps to statement
  subject?: string;          // maps to subject_name
  category?: string;         // maps to exam_name / level
  difficulty?: string;       // maps to difficulty_name
  availability_status?: string; // mapped from status & usage (available, live, scheduled, draft, archived)
}

export interface QuestionFilter {
  search?: string;
  availability?: string; // 'all' | 'available' | 'in_review' | 'scheduled' | 'archived'
  status?: string;
  subject_id?: string;
  topic_id?: string;
  class_id?: string;
  board_id?: string;
  exam_id?: string;
  exam_category_id?: string;
  difficulty_id?: string;
  language_id?: string;
  question_type?: string;
  session_type?: string;
  audience?: string;
  expert_only?: boolean;
  mine?: boolean | string;
  exclude_reserved?: boolean | string;
  session_builder_id?: string;
  sort_by?: string;
}
