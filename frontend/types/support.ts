export type TicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type TicketStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "WAITING_FOR_USER"
  | "ESCALATED"
  | "RESOLVED"
  | "CLOSED";

export type ArticleStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type FAQStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type HelpAudience = "PUBLIC" | "STUDENT" | "ASPIRANT" | "EXPERT" | "ADMIN";

export interface HelpCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  audience: HelpAudience[];
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface HelpArticle {
  id: string;
  title: string;
  slug: string;
  category_id: string | null;
  summary: string | null;
  content: string;
  audience: HelpAudience[];
  status: ArticleStatus;
  author_id: string | null;
  views_count: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  category?: HelpCategory | null;
}

export interface HelpFAQ {
  id: string;
  question: string;
  answer: string;
  category_id: string | null;
  audience: HelpAudience[];
  status: FAQStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
  category?: HelpCategory | null;
}

export interface TicketAttachment {
  name: string;
  url: string;
  size?: number;
  type?: string;
}

export interface TicketMessage {
  id: string;
  ticket_id: string;
  sender_id: string;
  is_internal: boolean;
  message: string;
  attachments: TicketAttachment[];
  created_at: string;
  sender?: {
    id: string;
    email: string;
    profile?: {
      first_name: string | null;
      last_name: string | null;
      display_name: string | null;
      avatar_url: string | null;
    } | null;
  } | null;
}

export interface SupportTicket {
  id: string;
  ticket_number: string;
  user_id: string;
  role: string;
  category_id: string | null;
  category_name: string | null;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
  user?: {
    id: string;
    email: string;
    profile?: {
      first_name: string | null;
      last_name: string | null;
      display_name: string | null;
      avatar_url: string | null;
    } | null;
  } | null;
  assigned_agent?: {
    id: string;
    email: string;
    profile?: {
      display_name: string | null;
    } | null;
  } | null;
  messages_count?: number;
  latest_message_at?: string;
}

export interface SupportKPIs {
  open: number;
  inProgress: number;
  waitingForUser: number;
  escalated: number;
  resolved: number;
  closed: number;
  total: number;
}

export interface AdminTicketFilters {
  tab?: "all" | "students" | "aspirants" | "experts" | "open" | "in_progress" | "waiting_for_user" | "escalated" | "resolved" | "closed";
  search?: string;
  role?: string;
  category_id?: string;
  priority?: TicketPriority;
  status?: TicketStatus;
  assigned_to?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  limit?: number;
}

export interface CreateTicketInput {
  category_id?: string;
  category_name?: string;
  subject: string;
  description: string;
  priority?: TicketPriority;
  attachments?: TicketAttachment[];
}

export interface CreateArticleInput {
  title: string;
  slug?: string;
  category_id?: string;
  summary?: string;
  content: string;
  audience: HelpAudience[];
  status?: ArticleStatus;
}

export interface CreateFAQInput {
  question: string;
  answer: string;
  category_id?: string;
  audience: HelpAudience[];
  status?: FAQStatus;
  display_order?: number;
}
