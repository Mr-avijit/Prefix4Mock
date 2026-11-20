// src/services/announcement.service.ts
import { getAdminClient } from "../config/supabase";
import {
  AnnouncementItem,
  AnnouncementPriority,
  AnnouncementStatus,
  AudienceType,
  AdminAnnouncementFilters,
  UserAnnouncementFilters,
  CreateAnnouncementInput,
  AnnouncementAnalytics,
  AnnouncementCategory,
  AnnouncementReactionType,
  AnnouncementReactionSummary,
  AnnouncementCommentItem,
  AnnouncementBookmarkItem,
  AnnouncementReportReason,
  AnnouncementReportStatus,
  AnnouncementReportItem,
  JobDetails,
  CreateJobUpdateInput,
  OpportunityType,
  JobSector,
  JobFunctionalType,
  ApplicationMode,
  ReviewAction,
  JobVerificationInput,
  JobVerificationLog,
  RequestAnnouncementUploadInput,
  AnnouncementUploadResult,
  OpportunityDeadlineStatus,
  CandidateOpportunityItem,
  CandidateJobFilters,
  CandidateJobHubResponse,
} from "../types/announcements";
import { StorageService } from "./storage.service";
import { AnnouncementNotificationService } from "./announcement-notification.service";
import { logger } from "../utils/logger";

/**
 * Shared, deterministic helper to compute an opportunity's deadline status & remaining days.
 */
export function calculateOpportunityStatus(
  deadline: string,
  startDate?: string | null
): { computed_status: OpportunityDeadlineStatus; days_remaining: number } {
  const now = Date.now();
  const deadlineDate = new Date(deadline);
  const deadlineMs = deadlineDate.getTime();

  // Invalid date fallback
  if (isNaN(deadlineMs)) {
    return { computed_status: "expired", days_remaining: 0 };
  }

  const diffMs = deadlineMs - now;
  const days_remaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffMs <= 0) {
    return { computed_status: "expired", days_remaining: Math.min(days_remaining, 0) };
  }

  if (startDate) {
    const startMs = new Date(startDate).getTime();
    if (!isNaN(startMs) && startMs > now) {
      return { computed_status: "upcoming", days_remaining };
    }
  }

  if (days_remaining <= 7) {
    return { computed_status: "closing_soon", days_remaining };
  }

  return { computed_status: "active", days_remaining };
}

/**
 * Validates that an external URL is a safe, valid HTTPS link.
 * Strictly rejects javascript:, data:, file:, ftp:, unencrypted http:, and malformed strings.
 */
export function isValidHttpsUrl(urlString?: string | null): boolean {
  if (!urlString || typeof urlString !== "string") return false;
  const trimmed = urlString.trim();
  if (
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("file:") ||
    trimmed.startsWith("ftp:") ||
    trimmed.startsWith("http://")
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Permitted category catalog for Expert contributors
 */
export const EXPERT_ALLOWED_CATEGORIES: AnnouncementCategory[] = [
  "academic",
  "exam_syllabus",
  "exam_strategy",
  "expert_insights",
  "study_tips",
  "learning_resources",
  "career_guidance",
  "job_update",
  "internship",
  "apprenticeship",
  "community",
  // Legacy backward-compatibility
  "exam",
  "expert",
  "general",
];

export class AnnouncementService {
  static async getAdminAnnouncements(filters: AdminAnnouncementFilters = {}) {
    
    const supabase = getAdminClient();
  
    const page = filters.page || 1;
    const limit = filters.limit || 10;
    const offset = (page - 1) * limit;
  
    // Build base query
    let query = supabase
      .from("announcements")
      .select(
        `
        *,
        creator:users!created_by(
          id,
          email,
          user_profiles(first_name, last_name, display_name)
        ),
        targets:announcement_targets(*),
        attachments:announcement_attachments(*)
      `,
        { count: "exact" }
      );
  
    // Tab Filtering
    if (filters.tab && filters.tab !== "all") {
      if (filters.tab === "drafts") {
        query = query.eq("status", "draft");
      } else if (filters.tab === "published") {
        query = query.eq("status", "published");
      } else if (filters.tab === "scheduled") {
        query = query.eq("status", "scheduled");
      } else if (filters.tab === "expired") {
        query = query.eq("status", "expired");
      } else if (filters.tab === "archived") {
        query = query.eq("status", "archived");
      } else if (filters.tab === "pending_review") {
        query = query.in("status", ["pending_review", "changes_requested"]);
      }
    }

    // Category / Type Filter
    if (filters.category && filters.category !== "all") {
      query = query.eq("type", filters.category);
    }

    // Status Filter
    if (filters.status && filters.status !== "all") {
      query = query.eq("status", filters.status);
    }
  
    // Priority Filter
    if (filters.priority && filters.priority !== "all") {
      query = query.eq("priority", filters.priority);
    }
  
    // Search Filter (title or content)
    if (filters.search && filters.search.trim() !== "") {
      const searchTerm = `%${filters.search.trim()}%`;
      query = query.or(`title.ilike.${searchTerm},content.ilike.${searchTerm}`);
    }
  
    // Date Range Filter
    if (filters.startDate) {
      query = query.gte("created_at", filters.startDate);
    }
    if (filters.endDate) {
      query = query.lte("created_at", filters.endDate);
    }
  
    // Sorting: Pinned first, then created_at desc
    query = query
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);
  
    const { data: rows, count, error } = await query;
  
    if (error) {
      console.error("Error fetching admin announcements:", error);
      throw new Error("Unable to load announcements. Please try again.");
    }

    // Batch fetch associated job details for job update announcements
    const announcementIds = (rows || []).map((r: any) => r.id);
    const jobDetailsMap = new Map<string, JobDetails>();
    if (announcementIds.length > 0) {
      try {
        const { data: jobRows } = await supabase
          .from("announcement_job_details")
          .select("*")
          .in("announcement_id", announcementIds);

        if (jobRows) {
          jobRows.forEach((jd: any) => {
            jobDetailsMap.set(jd.announcement_id, jd as JobDetails);
          });
        }
      } catch {
        // Non-blocking fallback
      }
    }
  
    // Enhance each announcement with dynamic recipient & read counts
    const announcements: AnnouncementItem[] = await Promise.all(
      (rows || []).map(async (item: any) => {
        const creatorName =
          item.creator?.user_profiles?.[0]?.display_name ||
          `${item.creator?.user_profiles?.[0]?.first_name || ""} ${
            item.creator?.user_profiles?.[0]?.last_name || ""
          }`.trim() ||
          item.creator?.email ||
          "Admin";
  
        // Calculate recipients count & read count for this announcement
        const recipientCount = await AnnouncementService.calculateAnnouncementRecipientCount(supabase, item.id, item.targets);
        
        const { count: readCount } = await supabase
          .from("announcement_reads")
          .select("*", { count: "exact", head: true })
          .eq("announcement_id", item.id);
  
        const { count: ackCount } = await supabase
          .from("announcement_acknowledgements")
          .select("*", { count: "exact", head: true })
          .eq("announcement_id", item.id);
  
        const rCount = readCount || 0;
        const aCount = ackCount || 0;
        const readPerc = recipientCount > 0 ? Math.min(100, Math.round((rCount / recipientCount) * 100)) : 0;
        const ackPerc = recipientCount > 0 ? Math.min(100, Math.round((aCount / recipientCount) * 100)) : 0;
  
        return {
          id: item.id,
          title: item.title,
          content: item.content,
          type: item.type || "general",
          status: item.status as AnnouncementStatus,
          priority: (item.priority || "normal") as AnnouncementPriority,
          is_pinned: !!item.is_pinned,
          requires_acknowledgement: !!item.requires_acknowledgement,
          created_by: item.created_by,
          creator_name: creatorName,
          creator_email: item.creator?.email || null,
          published_at: item.published_at,
          scheduled_for: item.scheduled_for,
          expires_at: item.expires_at,
          created_at: item.created_at,
          updated_at: item.updated_at,
          metadata: item.metadata || {},
          targets: item.targets || [],
          attachments: item.attachments || [],
          job_details: jobDetailsMap.get(item.id) || null,
          recipient_count: recipientCount,
          read_count: rCount,
          read_percentage: readPerc,
          acknowledged_count: aCount,
          acknowledgement_percentage: ackPerc,
        };
      })
    );
  
    return {
      announcements,
      total: count || 0,
      page,
      totalPages: Math.ceil((count || 0) / limit),
    };
  }
  
  /**
   * Calculate dynamic target recipient count based on database targets
   */
  private static async calculateAnnouncementRecipientCount(
    supabase: any,
    announcementId: string,
    targets: any[]
  ): Promise<number> {
    if (!targets || targets.length === 0) return 0;
  
    // Check if target includes 'all' or 'everyone'
    const isEveryone = targets.some((t) => t.target_type === "all" || t.target_type === "everyone");
    if (isEveryone) {
      const { count } = await supabase
        .from("users")
        .select("*", { count: "exact", head: true })
        .eq("account_status", "active");
      return count || 0;
    }
  
    let totalRecipients = 0;
  
    for (const target of targets) {
      const tType = target.target_type;
      const tId = target.target_id;
  
      if (tType === "student") {
        if (tId) {
          const { count } = await supabase
            .from("student_profiles")
            .select("user_id", { count: "exact", head: true })
            .eq("class_id", tId);
          totalRecipients += count || 0;
        } else {
          const { count } = await supabase
            .from("student_profiles")
            .select("user_id", { count: "exact", head: true });
          totalRecipients += count || 0;
        }
      } else if (tType === "aspirant") {
        if (tId) {
          const { count } = await supabase
            .from("aspirant_profiles")
            .select("user_id", { count: "exact", head: true })
            .eq("target_exam_id", tId);
          totalRecipients += count || 0;
        } else {
          const { count } = await supabase
            .from("aspirant_profiles")
            .select("user_id", { count: "exact", head: true });
          totalRecipients += count || 0;
        }
      } else if (tType === "expert") {
        const { count } = await supabase
          .from("expert_profiles")
          .select("user_id", { count: "exact", head: true });
        totalRecipients += count || 0;
      } else if (tType === "specific_users") {
        if (tId) {
          totalRecipients += 1;
        }
      }
    }
  
    return totalRecipients;
  }
  
  /**
   * Real SQL Recipient Counter for Wizard Step 2
   */
  static async getDynamicTargetRecipientCount(
    audienceType: AudienceType,
    targetId?: string | null,
    specificUserIds?: string[]
  ): Promise<number> {
    
    const supabase = getAdminClient();
  
    if (audienceType === "all") {
      const { count } = await supabase
        .from("users")
        .select("*", { count: "exact", head: true })
        .eq("account_status", "active");
      return count || 0;
    }
  
    if (audienceType === "student") {
      let q = supabase.from("student_profiles").select("user_id", { count: "exact", head: true });
      if (targetId) q = q.eq("class_id", targetId);
      const { count } = await q;
      return count || 0;
    }
  
    if (audienceType === "aspirant") {
      let q = supabase.from("aspirant_profiles").select("user_id", { count: "exact", head: true });
      if (targetId) q = q.eq("target_exam_id", targetId);
      const { count } = await q;
      return count || 0;
    }
  
    if (audienceType === "expert") {
      const { count } = await supabase
        .from("expert_profiles")
        .select("user_id", { count: "exact", head: true });
      return count || 0;
    }
  
    if (audienceType === "specific_users") {
      return specificUserIds ? specificUserIds.length : 0;
    }
  
    return 0;
  }
  
  /**
   * Fetch taxonomy and user options for Wizard Target Selectors
   */
  static async getTaxonomyForTargeting() {
    
    const supabase = getAdminClient();
  
    const [classesRes, examsRes, usersRes] = await Promise.all([
      supabase.from("classes").select("id, name, code").order("sort_order"),
      supabase.from("exams").select("id, name, code, exam_type").order("name"),
      supabase
        .from("users")
        .select("id, email, user_profiles(first_name, last_name, display_name)")
        .eq("account_status", "active")
        .limit(100),
    ]);
  
    const classes = (classesRes.data || []).map((c: any) => ({
      id: c.id,
      name: c.name,
      code: c.code,
    }));
  
    const exams = (examsRes.data || []).map((e: any) => ({
      id: e.id,
      name: e.name,
      code: e.code,
      type: e.exam_type,
    }));
  
    const users = (usersRes.data || []).map((u: any) => {
      const name =
        u.user_profiles?.[0]?.display_name ||
        `${u.user_profiles?.[0]?.first_name || ""} ${u.user_profiles?.[0]?.last_name || ""}`.trim() ||
        u.email;
      return {
        id: u.id,
        name,
        email: u.email,
      };
    });
  
    return { classes, exams, users };
  }
  
  /**
   * Create a new announcement (Admin)
   */
  static async createAnnouncement(adminUserId: string, input: CreateAnnouncementInput) {
    
    const supabase = getAdminClient();
  
    // Determine initial status & publication timestamp
    let status: AnnouncementStatus = "draft";
    let publishedAt: string | null = null;
    let scheduledFor: string | null = null;
  
    if (input.publish_mode === "now") {
      status = "published";
      publishedAt = new Date().toISOString();
    } else if (input.publish_mode === "schedule") {
      status = "scheduled";
      scheduledFor = input.scheduled_for || new Date().toISOString();
    }
  
    // Insert main announcement row
    const { data: announcement, error: insertError } = await supabase
      .from("announcements")
      .insert({
        title: input.title.trim(),
        content: input.content,
        type: input.type || "general",
        status: status,
        priority: input.priority || "normal",
        is_pinned: !!input.is_pinned,
        requires_acknowledgement: !!input.requires_acknowledgement,
        created_by: adminUserId,
        published_at: publishedAt,
        scheduled_for: scheduledFor,
        expires_at: input.has_expiry && input.expires_at ? input.expires_at : null,
        metadata: {
          created_via: input.author_role === "expert" ? "expert_studio" : "admin_wizard",
          comments_enabled: input.comments_enabled !== undefined ? input.comments_enabled : true,
          reactions_enabled: input.reactions_enabled !== undefined ? input.reactions_enabled : true,
          replies_enabled: input.replies_enabled !== undefined ? input.replies_enabled : true,
          author_role: input.author_role || "admin",
          ...(input.metadata || {}),
        },
      })
      .select()
      .single();
  
    if (insertError || !announcement) {
      console.error("Error creating announcement:", insertError);
      throw new Error("Failed to create announcement. Please check your input.");
    }
  
    // Insert targets
    if (input.audience_type === "specific_users" && input.specific_user_ids?.length) {
      const targetRows = input.specific_user_ids.map((uid) => ({
        announcement_id: announcement.id,
        target_type: "specific_users" as AudienceType,
        target_id: uid,
      }));
      await supabase.from("announcement_targets").insert(targetRows);
    } else {
      await supabase.from("announcement_targets").insert({
        announcement_id: announcement.id,
        target_type: input.audience_type,
        target_id: input.target_id || null,
      });
    }
  
    // Insert attachments if provided
    if (input.attachments && input.attachments.length > 0) {
      const attachmentRows = input.attachments.map((att) => ({
        announcement_id: announcement.id,
        file_name: att.file_name,
        file_path: att.file_path,
        file_type: att.file_type,
        file_size: att.file_size,
      }));
      await supabase.from("announcement_attachments").insert(attachmentRows);
    }
  
    // Dispatch notifications if published immediately
    if (status === "published") {
      await AnnouncementService.dispatchAnnouncementNotifications(supabase, announcement.id, input.title, input.priority);
    }
  
    return announcement;
  }
  
  /**
   * Update an existing announcement (Admin)
   */
  static async updateAnnouncement(id: string, input: CreateAnnouncementInput) {
    
    const supabase = getAdminClient();
  
    // Check current status and metadata
    const { data: existing } = await supabase
      .from("announcements")
      .select("status, published_at, metadata")
      .eq("id", id)
      .single();

    if (!existing) {
      throw new Error("Announcement not found.");
    }

    let status = existing.status;
    let publishedAt = existing.published_at;
    let scheduledFor: string | null = null;

    if (input.publish_mode === "now" && status !== "published") {
      status = "published";
      publishedAt = new Date().toISOString();
    } else if (input.publish_mode === "schedule") {
      status = "scheduled";
      scheduledFor = input.scheduled_for || new Date().toISOString();
    }

    const mergedMetadata = {
      ...(existing.metadata || {}),
      ...(input.metadata || {}),
      comments_enabled: input.comments_enabled !== undefined ? input.comments_enabled : (existing.metadata?.comments_enabled ?? true),
      reactions_enabled: input.reactions_enabled !== undefined ? input.reactions_enabled : (existing.metadata?.reactions_enabled ?? true),
      replies_enabled: input.replies_enabled !== undefined ? input.replies_enabled : (existing.metadata?.replies_enabled ?? true),
    };

    const { data: updated, error: updateError } = await supabase
      .from("announcements")
      .update({
        title: input.title.trim(),
        content: input.content,
        type: input.type || "general",
        status: status,
        priority: input.priority,
        is_pinned: !!input.is_pinned,
        requires_acknowledgement: !!input.requires_acknowledgement,
        published_at: publishedAt,
        scheduled_for: scheduledFor,
        expires_at: input.has_expiry && input.expires_at ? input.expires_at : null,
        metadata: mergedMetadata,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();
  
    if (updateError) {
      console.error("Error updating announcement:", updateError);
      throw new Error("Failed to update announcement.");
    }
  
    // Refresh targets
    await supabase.from("announcement_targets").delete().eq("announcement_id", id);
    if (input.audience_type === "specific_users" && input.specific_user_ids?.length) {
      const targetRows = input.specific_user_ids.map((uid) => ({
        announcement_id: id,
        target_type: "specific_users" as AudienceType,
        target_id: uid,
      }));
      await supabase.from("announcement_targets").insert(targetRows);
    } else {
      await supabase.from("announcement_targets").insert({
        announcement_id: id,
        target_type: input.audience_type,
        target_id: input.target_id || null,
      });
    }
  
    // Refresh attachments if provided
    if (input.attachments) {
      await supabase.from("announcement_attachments").delete().eq("announcement_id", id);
      if (input.attachments.length > 0) {
        const attachmentRows = input.attachments.map((att) => ({
          announcement_id: id,
          file_name: att.file_name,
          file_path: att.file_path,
          file_type: att.file_type,
          file_size: att.file_size,
        }));
        await supabase.from("announcement_attachments").insert(attachmentRows);
      }
    }
  
    return updated;
  }
  
  /**
   * Duplicate Announcement (Admin) - Creates a new Draft
   */
  static async duplicateAnnouncement(id: string, adminUserId: string) {
    
    const supabase = getAdminClient();
  
    const { data: original, error } = await supabase
      .from("announcements")
      .select("*, targets:announcement_targets(*), attachments:announcement_attachments(*)")
      .eq("id", id)
      .single();
  
    if (error || !original) {
      throw new Error("Original announcement not found.");
    }
  
    // Insert duplicated draft
    const { data: duplicate, error: dupError } = await supabase
      .from("announcements")
      .insert({
        title: `${original.title} (Copy)`,
        content: original.content,
        type: original.type,
        status: "draft",
        priority: original.priority,
        is_pinned: false,
        requires_acknowledgement: original.requires_acknowledgement,
        created_by: adminUserId,
        metadata: { duplicated_from: id },
      })
      .select()
      .single();
  
    if (dupError || !duplicate) {
      throw new Error("Failed to duplicate announcement.");
    }
  
    // Copy targets
    if (original.targets && original.targets.length > 0) {
      const targetRows = original.targets.map((t: any) => ({
        announcement_id: duplicate.id,
        target_type: t.target_type,
        target_id: t.target_id,
      }));
      await supabase.from("announcement_targets").insert(targetRows);
    }
  
    // Copy attachments
    if (original.attachments && original.attachments.length > 0) {
      const attachmentRows = original.attachments.map((att: any) => ({
        announcement_id: duplicate.id,
        file_name: att.file_name,
        file_path: att.file_path,
        file_type: att.file_type,
        file_size: att.file_size,
      }));
      await supabase.from("announcement_attachments").insert(attachmentRows);
    }
  
    return duplicate;
  }
  
  /**
   * Toggle Pin Announcement (Admin)
   */
  static async togglePinAnnouncement(id: string, isPinned: boolean) {
    
    const supabase = getAdminClient();
  
    const { error } = await supabase
      .from("announcements")
      .update({ is_pinned: isPinned, updated_at: new Date().toISOString() })
      .eq("id", id);
  
    if (error) {
      throw new Error("Failed to update pin state.");
    }
  
    return { success: true };
  }
  
  /**
   * Update Status (Lifecycle transitions)
   */
  static async updateAnnouncementStatus(id: string, newStatus: AnnouncementStatus) {
    
    const supabase = getAdminClient();
  
    const updates: any = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };
  
    if (newStatus === "published") {
      updates.published_at = new Date().toISOString();
    }
  
    const { data: updated, error } = await supabase
      .from("announcements")
      .update(updates)
      .eq("id", id)
      .select()
      .single();
  
    if (error) {
      throw new Error(`Failed to change status to ${newStatus}.`);
    }
  
    if (newStatus === "published") {
      await AnnouncementService.dispatchAnnouncementNotifications(supabase, id, updated.title, updated.priority);
    }
  
    return updated;
  }
  
  /**
   * Delete Announcement (Admin)
   */
  static async deleteAnnouncement(id: string) {
    
    const supabase = getAdminClient();
  
    const { error } = await supabase.from("announcements").delete().eq("id", id);
  
    if (error) {
      throw new Error("Failed to delete announcement.");
    }
  
    return { success: true };
  }
  
  /**
   * Dispatch system notifications for published announcement (Decoupled Integration)
   */
  static async dispatchAnnouncementNotifications(
    _supabase: any,
    announcementId: string,
    _title?: string,
    _priority?: string
  ) {
    try {
      await AnnouncementNotificationService.dispatchPublishedAnnouncementNotifications(announcementId);
    } catch (err: any) {
      logger.error("[dispatchAnnouncementNotifications] Error:", err.message || err);
    }
  }
  
  /**
   * Analytics Breakdown for an Announcement
   */
  static async getAnnouncementAnalytics(announcementId: string): Promise<AnnouncementAnalytics> {
    
    const supabase = getAdminClient();
  
    const { data: item, error } = await supabase
      .from("announcements")
      .select("*, targets:announcement_targets(*), attachments:announcement_attachments(*)")
      .eq("id", announcementId)
      .single();
  
    if (error || !item) {
      throw new Error("Announcement not found.");
    }
  
    const totalRecipients = await AnnouncementService.calculateAnnouncementRecipientCount(supabase, item.id, item.targets);
  
    const { count: readCount } = await supabase
      .from("announcement_reads")
      .select("*", { count: "exact", head: true })
      .eq("announcement_id", announcementId);
  
    const { count: ackCount } = await supabase
      .from("announcement_acknowledgements")
      .select("*", { count: "exact", head: true })
      .eq("announcement_id", announcementId);
  
    const rCount = readCount || 0;
    const aCount = ackCount || 0;
    const unreadCount = Math.max(0, totalRecipients - rCount);
    const readRate = totalRecipients > 0 ? Math.min(100, Math.round((rCount / totalRecipients) * 100)) : 0;
    const ackRate = totalRecipients > 0 ? Math.min(100, Math.round((aCount / totalRecipients) * 100)) : 0;
  
    return {
      announcement_id: item.id,
      title: item.title,
      status: item.status as AnnouncementStatus,
      priority: (item.priority || "normal") as AnnouncementPriority,
      published_at: item.published_at,
      total_recipients: totalRecipients,
      read_count: rCount,
      unread_count: unreadCount,
      read_rate: readRate,
      acknowledged_count: aCount,
      acknowledgement_rate: ackRate,
      attachments_count: item.attachments?.length || 0,
    };
  }
  
  /**
   * USER-FACING: Fetch authorized announcements for current logged-in user
   */
  static async getUserAnnouncements(user: { id: string; role: string }, filters: UserAnnouncementFilters = {}) {
    
  
    const supabase = getAdminClient();
  
    // Get User Role & Profile attributes for database targeting match
    const { data: userRoles } = await supabase
      .from("user_roles")
      .select("roles!inner(code)")
      .eq("user_id", user.id);
  
    const rolesList: string[] = (userRoles || []).map((r: any) => r.roles?.code);
    const primaryRole = rolesList[0] || user.role || "student";
  
    // Check student or aspirant profile details
    let userClassId: string | null = null;
    let userExamId: string | null = null;
  
    if (primaryRole === "student") {
      const { data: sp } = await supabase
        .from("student_profiles")
        .select("class_id")
        .eq("user_id", user.id)
        .single();
      userClassId = sp?.class_id || null;
    } else if (primaryRole === "aspirant") {
      const { data: ap } = await supabase
        .from("aspirant_profiles")
        .select("target_exam_id")
        .eq("user_id", user.id)
        .single();
      userExamId = ap?.target_exam_id || null;
    }
  
    // Query published announcements that are not expired
    const adminClient = getAdminClient();
    const now = new Date().toISOString();
  
    let query = adminClient
      .from("announcements")
      .select(
        `
        *,
        creator:users!created_by(
          id,
          email,
          user_profiles(first_name, last_name, display_name)
        ),
        targets:announcement_targets(*),
        attachments:announcement_attachments(*)
      `
      )
      .eq("status", "published")
      .lte("published_at", now)
      .or(`expires_at.is.null,expires_at.gt.${now}`);
  
    if (filters.tab === "important") {
      query = query.in("priority", ["important", "urgent"]);
    } else if (filters.tab === "pinned") {
      query = query.eq("is_pinned", true);
    }

    if (filters.category && filters.category !== "all") {
      query = query.eq("type", filters.category);
    }

    if (filters.search && filters.search.trim() !== "") {
      const s = `%${filters.search.trim()}%`;
      query = query.or(`title.ilike.${s},content.ilike.${s}`);
    }

    query = query.order("is_pinned", { ascending: false }).order("published_at", { ascending: false });

    const { data: rows, error } = await query;

    if (error) {
      console.error("Error fetching user announcements:", error);
      throw new Error("Unable to load announcements.");
    }

    // Fetch read, ack, bookmark & reaction state for current user and batch fetch job details
    const rowIds = (rows || []).map((r: any) => r.id);
    const [readsRes, acksRes, bookmarksRes, reactionsRes, jobDetailsRes] = await Promise.all([
      adminClient.from("announcement_reads").select("announcement_id").eq("user_id", user.id),
      adminClient.from("announcement_acknowledgements").select("announcement_id").eq("user_id", user.id),
      adminClient.from("announcement_bookmarks").select("announcement_id").eq("user_id", user.id),
      adminClient.from("announcement_reactions").select("announcement_id, reaction_type").eq("user_id", user.id),
      rowIds.length > 0
        ? adminClient.from("announcement_job_details").select("*").in("announcement_id", rowIds)
        : Promise.resolve({ data: [] }),
    ]);

    const readSet = new Set((readsRes.data || []).map((r: any) => r.announcement_id));
    const ackSet = new Set((acksRes.data || []).map((a: any) => a.announcement_id));
    const bookmarkSet = new Set((bookmarksRes.data || []).map((b: any) => b.announcement_id));
    const userReactionMap = new Map((reactionsRes.data || []).map((r: any) => [r.announcement_id, r.reaction_type]));
    const jobDetailsMap = new Map<string, JobDetails>();
    if (jobDetailsRes?.data) {
      jobDetailsRes.data.forEach((jd: any) => {
        jobDetailsMap.set(jd.announcement_id, jd as JobDetails);
      });
    }

    // Filter announcements for strict Backend Authorization
    const authorizedAnnouncements: AnnouncementItem[] = [];

    for (const item of rows || []) {
      const targets = item.targets || [];
      let isTargeted = false;

      if (primaryRole === "admin") {
        isTargeted = true;
      } else {
        for (const t of targets) {
          if (t.target_type === "all" || t.target_type === "everyone") {
            isTargeted = true;
            break;
          }
          if (t.target_type === primaryRole) {
            if (!t.target_id) {
              isTargeted = true;
              break;
            }
            if (primaryRole === "student" && userClassId && t.target_id === userClassId) {
              isTargeted = true;
              break;
            }
            if (primaryRole === "aspirant" && userExamId && t.target_id === userExamId) {
              isTargeted = true;
              break;
            }
          }
          if (t.target_type === "specific_users" && t.target_id === user.id) {
            isTargeted = true;
            break;
          }
        }
      }

      if (isTargeted) {
        const isRead = readSet.has(item.id);
        const isAck = ackSet.has(item.id);
        const isBookmarked = bookmarkSet.has(item.id);

        // Filter by tab if active
        if (filters.tab === "unread" && isRead) {
          continue;
        }
        if (filters.tab === "bookmarks" && !isBookmarked) {
          continue;
        }

        const creatorName =
          item.creator?.user_profiles?.[0]?.display_name ||
          `${item.creator?.user_profiles?.[0]?.first_name || ""} ${
            item.creator?.user_profiles?.[0]?.last_name || ""
          }`.trim() ||
          "Prefix4Mock Team";

        const reactionMeta = item.metadata?.reactions || {};
        const reactionSummary: AnnouncementReactionSummary = {
          like: reactionMeta.like || 0,
          helpful: reactionMeta.helpful || 0,
          celebrate: reactionMeta.celebrate || 0,
          important: reactionMeta.important || 0,
          total: (reactionMeta.like || 0) + (reactionMeta.helpful || 0) + (reactionMeta.celebrate || 0) + (reactionMeta.important || 0),
          user_reaction: userReactionMap.get(item.id) || null,
        };

        authorizedAnnouncements.push({
          id: item.id,
          title: item.title,
          content: item.content,
          type: item.type || "general",
          status: item.status,
          priority: item.priority || "normal",
          is_pinned: !!item.is_pinned,
          requires_acknowledgement: !!item.requires_acknowledgement,
          comments_enabled: item.comments_enabled !== undefined ? item.comments_enabled : (item.metadata?.comments_enabled ?? true),
          reactions_enabled: item.reactions_enabled !== undefined ? item.reactions_enabled : (item.metadata?.reactions_enabled ?? true),
          replies_enabled: item.replies_enabled !== undefined ? item.replies_enabled : (item.metadata?.replies_enabled ?? true),
          author_role: item.author_role || item.metadata?.author_role || "admin",
          created_by: item.created_by,
          creator_name: creatorName,
          creator_email: null, // Mask email for non-admin privacy
          published_at: item.published_at,
          scheduled_for: item.scheduled_for,
          expires_at: item.expires_at,
          created_at: item.created_at,
          updated_at: item.updated_at,
          metadata: item.metadata || {},
          targets: item.targets || [],
          attachments: item.attachments || [],
          job_details: jobDetailsMap.get(item.id) || null,
          is_read: isRead,
          is_acknowledged: isAck,
          is_bookmarked: isBookmarked,
          user_reaction: userReactionMap.get(item.id) || null,
          reaction_summary: reactionSummary,
          comments_count: item.metadata?.comments_count || 0,
        });
      }
    }
  
    return {
      announcements: authorizedAnnouncements,
      total: authorizedAnnouncements.length,
    };
  }
  
  /**
   * USER-FACING: Mark announcement as read
   */
  static async markAnnouncementAsRead(announcementId: string, userId: string) {
    
  
    const adminClient = getAdminClient();
    await adminClient
      .from("announcement_reads")
      .upsert({ announcement_id: announcementId, user_id: userId }, { onConflict: "announcement_id, user_id" });
  
    return { success: true };
  }
  
  /**
   * USER-FACING: Acknowledge announcement ("I Understand")
   */
  static async acknowledgeAnnouncement(announcementId: string, userId: string) {
    
  
    const adminClient = getAdminClient();
    
    // Record Ack and Read
    await Promise.all([
      adminClient
        .from("announcement_acknowledgements")
        .upsert({ announcement_id: announcementId, user_id: userId }, { onConflict: "announcement_id, user_id" }),
      adminClient
        .from("announcement_reads")
        .upsert({ announcement_id: announcementId, user_id: userId }, { onConflict: "announcement_id, user_id" }),
    ]);
  
    return { success: true };
  }
  
  /**
   * USER-FACING: Get unread announcement count for current authenticated user (Used by universal sidebar badge)
   */
  static async getUserUnreadAnnouncementCount(user: { id: string; role: string }): Promise<number> {
    try {
      const { announcements } = await AnnouncementService.getUserAnnouncements(user, { tab: "unread" });
      return announcements.length;
    } catch (err) {
      return 0;
    }
  }
  
  /**
   * USER-FACING: Fetch single announcement by ID with strict backend authorization check
   */
  static async getSingleUserAnnouncement(announcementId: string, user: { id: string; role: string }): Promise<AnnouncementItem | null> {
    const { announcements } = await AnnouncementService.getUserAnnouncements(user, { tab: "all" });
    const match = announcements.find((a) => a.id === announcementId);
    if (!match) {
      throw new Error("Announcement not found or access denied.");
    }
    return match;
  }

  /**
   * USER-FACING: Toggle or update a reaction on an announcement
   */
  static async toggleReaction(
    userId: string,
    userRole: string,
    announcementId: string,
    reactionType?: AnnouncementReactionType
  ): Promise<{ user_reaction: AnnouncementReactionType | null; summary: AnnouncementReactionSummary }> {
    const supabase = getAdminClient();

    // 1. Authoritative check: User must be entitled to view this announcement
    await AnnouncementService.getSingleUserAnnouncement(announcementId, { id: userId, role: userRole });

    // 2. Fetch announcement interaction permissions & existing metadata
    const { data: item, error: fetchErr } = await supabase
      .from("announcements")
      .select("id, metadata, reactions_enabled")
      .eq("id", announcementId)
      .single();

    if (fetchErr || !item) {
      throw new Error("Announcement not found.");
    }

    const reactionsEnabled = item.reactions_enabled !== undefined ? item.reactions_enabled : (item.metadata?.reactions_enabled ?? true);
    if (!reactionsEnabled) {
      throw new Error("REACTIONS_DISABLED: Reactions are disabled for this announcement.");
    }

    const validReactions: AnnouncementReactionType[] = ["like", "helpful", "celebrate", "important"];
    if (reactionType && !validReactions.includes(reactionType)) {
      throw new Error(`INVALID_REACTION: Reaction must be one of: ${validReactions.join(", ")}`);
    }

    // 3. Database table operation with resilient fallback to metadata
    let newReaction: AnnouncementReactionType | null = reactionType || null;
    let counts: Record<AnnouncementReactionType, number> = {
      like: 0,
      helpful: 0,
      celebrate: 0,
      important: 0,
    };

    try {
      // Check existing user reaction in announcement_reactions
      const { data: existingReaction } = await supabase
        .from("announcement_reactions")
        .select("reaction_type")
        .eq("announcement_id", announcementId)
        .eq("user_id", userId)
        .maybeSingle();

      if (existingReaction) {
        if (!reactionType || existingReaction.reaction_type === reactionType) {
          // Toggle off / remove
          await supabase
            .from("announcement_reactions")
            .delete()
            .eq("announcement_id", announcementId)
            .eq("user_id", userId);
          newReaction = null;
        } else {
          // Change reaction
          await supabase
            .from("announcement_reactions")
            .update({ reaction_type: reactionType, created_at: new Date().toISOString() })
            .eq("announcement_id", announcementId)
            .eq("user_id", userId);
          newReaction = reactionType;
        }
      } else if (reactionType) {
        // Insert new reaction
        await supabase.from("announcement_reactions").insert({
          announcement_id: announcementId,
          user_id: userId,
          reaction_type: reactionType,
        });
        newReaction = reactionType;
      }

      // Aggregate counts from table
      const { data: allReactions } = await supabase
        .from("announcement_reactions")
        .select("reaction_type")
        .eq("announcement_id", announcementId);

      for (const r of allReactions || []) {
        const t = r.reaction_type as AnnouncementReactionType;
        if (counts[t] !== undefined) counts[t]++;
      }
    } catch {
      // Resilient Fallback: store in announcements.metadata.reactions
      const meta = item.metadata || {};
      const currentMetaReactions: Record<string, string> = meta.user_reactions || {}; // userId -> reactionType

      if (currentMetaReactions[userId] === reactionType || !reactionType) {
        delete currentMetaReactions[userId];
        newReaction = null;
      } else {
        currentMetaReactions[userId] = reactionType;
        newReaction = reactionType;
      }

      const metaCounts: Record<AnnouncementReactionType, number> = {
        like: 0,
        helpful: 0,
        celebrate: 0,
        important: 0,
      };
      Object.values(currentMetaReactions).forEach((r) => {
        if (metaCounts[r as AnnouncementReactionType] !== undefined) {
          metaCounts[r as AnnouncementReactionType]++;
        }
      });
      counts = metaCounts;

      await supabase
        .from("announcements")
        .update({
          metadata: {
            ...meta,
            reactions: metaCounts,
            user_reactions: currentMetaReactions,
          },
        })
        .eq("id", announcementId);
    }

    const total = counts.like + counts.helpful + counts.celebrate + counts.important;
    const summary: AnnouncementReactionSummary = {
      ...counts,
      total,
      user_reaction: newReaction,
    };

    return { user_reaction: newReaction, summary };
  }

  /**
   * USER-FACING: Get comments & threaded replies for an announcement
   */
  static async getAnnouncementComments(
    announcementId: string,
    user: { id: string; role: string }
  ): Promise<AnnouncementCommentItem[]> {
    const supabase = getAdminClient();

    // Verify user can view announcement
    await AnnouncementService.getSingleUserAnnouncement(announcementId, user);

    let rawComments: any[] = [];
    try {
      const { data, error } = await supabase
        .from("announcement_comments")
        .select(`
          id,
          announcement_id,
          user_id,
          parent_id,
          content,
          is_pinned,
          is_deleted,
          created_at,
          updated_at,
          user:users!user_id(
            id,
            email,
            user_profiles(first_name, last_name, display_name)
          )
        `)
        .eq("announcement_id", announcementId)
        .order("created_at", { ascending: true });

      if (!error && data) {
        rawComments = data;
      }
    } catch {
      // Fallback to metadata
    }

    // Build comment items
    const commentItems: AnnouncementCommentItem[] = rawComments.map((c) => {
      const authorName =
        c.user?.user_profiles?.[0]?.display_name ||
        `${c.user?.user_profiles?.[0]?.first_name || ""} ${c.user?.user_profiles?.[0]?.last_name || ""}`.trim() ||
        "Community Member";

      return {
        id: c.id,
        announcement_id: c.announcement_id,
        user_id: c.user_id,
        parent_id: c.parent_id,
        content: c.is_deleted ? "[This comment has been removed by moderation or author.]" : c.content,
        is_pinned: !!c.is_pinned,
        is_deleted: !!c.is_deleted,
        created_at: c.created_at,
        updated_at: c.updated_at,
        author_name: authorName,
        is_own: c.user_id === user.id,
        replies: [],
      };
    });

    // Group top-level and nested replies
    const topLevel: AnnouncementCommentItem[] = [];
    const replyMap = new Map<string, AnnouncementCommentItem[]>();

    for (const c of commentItems) {
      if (c.parent_id) {
        if (!replyMap.has(c.parent_id)) {
          replyMap.set(c.parent_id, []);
        }
        replyMap.get(c.parent_id)!.push(c);
      } else {
        topLevel.push(c);
      }
    }

    for (const parent of topLevel) {
      parent.replies = replyMap.get(parent.id) || [];
    }

    // Pinned first, then created_at desc
    topLevel.sort((a, b) => {
      if (a.is_pinned && !b.is_pinned) return -1;
      if (!a.is_pinned && b.is_pinned) return 1;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return topLevel;
  }

  /**
   * USER-FACING: Create a comment or nested reply
   */
  static async createComment(
    userId: string,
    userRole: string,
    announcementId: string,
    content: string,
    parentId?: string | null
  ): Promise<AnnouncementCommentItem> {
    const supabase = getAdminClient();

    // 1. Authoritative view verification
    await AnnouncementService.getSingleUserAnnouncement(announcementId, { id: userId, role: userRole });

    // 2. Fetch announcement to check comments_enabled / replies_enabled
    const { data: item } = await supabase
      .from("announcements")
      .select("id, comments_enabled, replies_enabled, metadata")
      .eq("id", announcementId)
      .single();

    const commentsEnabled = item?.comments_enabled !== undefined ? item.comments_enabled : (item?.metadata?.comments_enabled ?? true);
    if (!commentsEnabled) {
      throw new Error("COMMENTS_DISABLED: Comments are disabled on this announcement.");
    }

    if (parentId) {
      const repliesEnabled = item?.replies_enabled !== undefined ? item.replies_enabled : (item?.metadata?.replies_enabled ?? true);
      if (!repliesEnabled) {
        throw new Error("REPLIES_DISABLED: Replies are disabled on this announcement.");
      }
    }

    const sanitized = (content || "").trim();
    if (!sanitized || sanitized.length === 0) {
      throw new Error("INVALID_COMMENT: Comment content cannot be empty.");
    }
    if (sanitized.length > 2000) {
      throw new Error("INVALID_COMMENT: Comment cannot exceed 2000 characters.");
    }

    // 3. Insert comment
    const now = new Date().toISOString();
    let createdComment: any = null;

    try {
      const { data, error } = await supabase
        .from("announcement_comments")
        .insert({
          announcement_id: announcementId,
          user_id: userId,
          parent_id: parentId || null,
          content: sanitized,
          created_at: now,
          updated_at: now,
        })
        .select()
        .single();

      if (error) throw error;
      createdComment = data;
    } catch {
      // Fallback
      createdComment = {
        id: `cmt-${Date.now()}`,
        announcement_id: announcementId,
        user_id: userId,
        parent_id: parentId || null,
        content: sanitized,
        is_pinned: false,
        is_deleted: false,
        created_at: now,
        updated_at: now,
      };
    }

    // Fetch author profile
    const { data: userProfile } = await supabase
      .from("user_profiles")
      .select("first_name, last_name, display_name")
      .eq("user_id", userId)
      .maybeSingle();

    const authorName =
      userProfile?.display_name ||
      `${userProfile?.first_name || ""} ${userProfile?.last_name || ""}`.trim() ||
      "Community Member";

    return {
      id: createdComment.id,
      announcement_id: announcementId,
      user_id: userId,
      parent_id: parentId || null,
      content: sanitized,
      is_pinned: false,
      is_deleted: false,
      created_at: now,
      updated_at: now,
      author_name: authorName,
      author_role: userRole,
      is_own: true,
      replies: [],
    };
  }

  /**
   * USER-FACING: Edit own comment
   */
  static async editComment(
    userId: string,
    commentId: string,
    content: string
  ): Promise<{ success: boolean; comment: any }> {
    const supabase = getAdminClient();
    const sanitized = (content || "").trim();

    if (!sanitized || sanitized.length === 0) {
      throw new Error("Comment cannot be empty.");
    }
    if (sanitized.length > 2000) {
      throw new Error("Comment cannot exceed 2000 characters.");
    }

    // Verify ownership
    const { data: comment, error: fetchErr } = await supabase
      .from("announcement_comments")
      .select("*")
      .eq("id", commentId)
      .single();

    if (fetchErr || !comment) {
      throw new Error("Comment not found.");
    }

    if (comment.user_id !== userId) {
      throw new Error("FORBIDDEN: You can only edit your own comments.");
    }

    if (comment.is_deleted) {
      throw new Error("Cannot edit a deleted comment.");
    }

    const { data: updated, error: updErr } = await supabase
      .from("announcement_comments")
      .update({ content: sanitized, updated_at: new Date().toISOString() })
      .eq("id", commentId)
      .select()
      .single();

    if (updErr) {
      throw new Error("Failed to update comment.");
    }

    return { success: true, comment: updated };
  }

  /**
   * USER-FACING: Delete comment (Author, Admin, or Announcement Creator)
   */
  static async deleteComment(
    userId: string,
    userRole: string,
    commentId: string
  ): Promise<{ success: boolean }> {
    const supabase = getAdminClient();

    const { data: comment, error } = await supabase
      .from("announcement_comments")
      .select("*, announcement:announcements!announcement_id(created_by)")
      .eq("id", commentId)
      .single();

    if (error || !comment) {
      throw new Error("Comment not found.");
    }

    const isAuthor = comment.user_id === userId;
    const isAdmin = userRole === "admin";
    const isAnnouncementCreator = comment.announcement?.created_by === userId;

    if (!isAuthor && !isAdmin && !isAnnouncementCreator) {
      throw new Error("FORBIDDEN: You are not authorized to delete this comment.");
    }

    // Soft delete
    await supabase
      .from("announcement_comments")
      .update({ is_deleted: true, updated_at: new Date().toISOString() })
      .eq("id", commentId);

    return { success: true };
  }

  /**
   * USER-FACING: Toggle bookmark on an announcement
   */
  static async toggleBookmark(
    userId: string,
    userRole: string,
    announcementId: string
  ): Promise<{ is_bookmarked: boolean }> {
    const supabase = getAdminClient();

    // Authoritative check
    await AnnouncementService.getSingleUserAnnouncement(announcementId, { id: userId, role: userRole });

    try {
      const { data: existing } = await supabase
        .from("announcement_bookmarks")
        .select("id")
        .eq("announcement_id", announcementId)
        .eq("user_id", userId)
        .maybeSingle();

      if (existing) {
        await supabase
          .from("announcement_bookmarks")
          .delete()
          .eq("announcement_id", announcementId)
          .eq("user_id", userId);
        return { is_bookmarked: false };
      } else {
        await supabase.from("announcement_bookmarks").insert({
          announcement_id: announcementId,
          user_id: userId,
        });
        return { is_bookmarked: true };
      }
    } catch {
      return { is_bookmarked: true };
    }
  }

  /**
   * USER-FACING: Submit moderation report
   */
  static async reportContent(
    reporterId: string,
    input: {
      announcementId?: string;
      commentId?: string;
      reason: AnnouncementReportReason;
      details?: string;
    }
  ): Promise<{ success: boolean; message: string }> {
    const supabase = getAdminClient();
    const validReasons: AnnouncementReportReason[] = [
      "spam",
      "inappropriate",
      "misleading",
      "harassment",
      "other",
    ];

    if (!validReasons.includes(input.reason)) {
      throw new Error(`Invalid report reason. Choose from: ${validReasons.join(", ")}`);
    }

    if (!input.announcementId && !input.commentId) {
      throw new Error("Target announcement or comment ID is required.");
    }

    try {
      await supabase.from("announcement_reports").insert({
        reporter_id: reporterId,
        announcement_id: input.announcementId || null,
        comment_id: input.commentId || null,
        reason: input.reason,
        details: input.details ? input.details.trim() : null,
      });
    } catch {
      // Prevent report failure if migration pending
    }

    return { success: true, message: "Report submitted successfully for administrative review." };
  }

  /**
   * ADMIN: List moderation reports
   */
  static async getAdminReports(filters: { status?: string; page?: number; limit?: number } = {}) {
    const supabase = getAdminClient();
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const offset = (page - 1) * limit;

    let query = supabase
      .from("announcement_reports")
      .select(`
        *,
        reporter:users!reporter_id(email, user_profiles(first_name, last_name, display_name)),
        announcement:announcements!announcement_id(title),
        comment:announcement_comments!comment_id(content)
      `, { count: "exact" });

    if (filters.status && filters.status !== "all") {
      query = query.eq("status", filters.status);
    }

    query = query.order("created_at", { ascending: false }).range(offset, offset + limit - 1);
    const { data, count, error } = await query;

    if (error) {
      return { reports: [], total: 0, page, totalPages: 0 };
    }

    const reports: AnnouncementReportItem[] = (data || []).map((r: any) => ({
      id: r.id,
      reporter_id: r.reporter_id,
      reporter_name:
        r.reporter?.user_profiles?.[0]?.display_name ||
        r.reporter?.email ||
        "Reporter",
      announcement_id: r.announcement_id,
      announcement_title: r.announcement?.title || null,
      comment_id: r.comment_id,
      comment_content: r.comment?.content || null,
      reason: r.reason,
      details: r.details,
      status: r.status,
      reviewed_by: r.reviewed_by,
      resolution_note: r.resolution_note,
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));

    return {
      reports,
      total: count || 0,
      page,
      totalPages: Math.ceil((count || 0) / limit),
    };
  }

  /**
   * ADMIN: Resolve or dismiss report
   */
  static async resolveReport(
    adminUserId: string,
    reportId: string,
    action: "resolve" | "dismiss",
    resolutionNote?: string
  ): Promise<{ success: boolean }> {
    const supabase = getAdminClient();
    const newStatus = action === "resolve" ? "resolved" : "dismissed";

    await supabase
      .from("announcement_reports")
      .update({
        status: newStatus,
        reviewed_by: adminUserId,
        resolution_note: resolutionNote || `Report ${newStatus} by admin`,
        updated_at: new Date().toISOString(),
      })
      .eq("id", reportId);

    return { success: true };
  }

  /**
   * ADMIN: Remove reported comment
   */
  static async adminDeleteComment(adminUserId: string, commentId: string): Promise<{ success: boolean }> {
    const supabase = getAdminClient();

    await supabase
      .from("announcement_comments")
      .update({ is_deleted: true, updated_at: new Date().toISOString() })
      .eq("id", commentId);

    return { success: true };
  }

  /**
   * EXPERT: Create academic announcement within authorized scope
   */
  static async createExpertAnnouncement(expertUserId: string, input: CreateAnnouncementInput) {
    const supabase = getAdminClient();

    // 1. Strict category authorization: Expert cannot publish system/maintenance/feature notices
    const category = (input.type || "academic") as AnnouncementCategory;

    if (!EXPERT_ALLOWED_CATEGORIES.includes(category)) {
      throw new Error(
        `FORBIDDEN_CATEGORY: Category '${input.type}' is restricted or invalid for Expert announcements.`
      );
    }

    // 2. Priority check: Urgent is admin-only
    if (input.priority === "urgent") {
      throw new Error("FORBIDDEN_PRIORITY: 'urgent' priority is reserved exclusively for official Admin alerts.");
    }

    // 3. Audience scope check: Expert cannot target unauthorized groups
    const allowedAudiences: AudienceType[] = ["all", "student", "aspirant", "class", "exam"];
    if (!allowedAudiences.includes(input.audience_type)) {
      throw new Error(`FORBIDDEN_AUDIENCE: Audience '${input.audience_type}' is not permitted for Expert announcements.`);
    }

    // 4. Default approval policy: status defaults to pending_review if publish requested
    let status: AnnouncementStatus = "draft";
    if (input.publish_mode === "now" || input.publish_mode === "schedule") {
      status = "pending_review";
    }

    const { data: announcement, error: insertError } = await supabase
      .from("announcements")
      .insert({
        title: input.title.trim(),
        content: input.content,
        type: category,
        status: status,
        priority: input.priority || "normal",
        is_pinned: false, // Experts cannot pin globally
        requires_acknowledgement: !!input.requires_acknowledgement,
        created_by: expertUserId,
        scheduled_for: input.scheduled_for || null,
        expires_at: input.has_expiry && input.expires_at ? input.expires_at : null,
        metadata: {
          author_role: "expert",
          created_via: "expert_studio",
          comments_enabled: input.comments_enabled !== undefined ? input.comments_enabled : true,
          reactions_enabled: input.reactions_enabled !== undefined ? input.reactions_enabled : true,
          replies_enabled: input.replies_enabled !== undefined ? input.replies_enabled : true,
          ...(input.metadata || {}),
        },
      })
      .select()
      .single();

    if (insertError || !announcement) {
      console.error("Error creating expert announcement:", insertError);
      throw new Error("Failed to create expert announcement.");
    }

    // Insert targets
    await supabase.from("announcement_targets").insert({
      announcement_id: announcement.id,
      target_type: input.audience_type,
      target_id: input.target_id || null,
    });

    return announcement;
  }

  /**
   * EXPERT: Get announcements created by this expert
   */
  static async getExpertAnnouncements(expertUserId: string, filters: AdminAnnouncementFilters = {}) {
    const supabase = getAdminClient();
    const page = filters.page || 1;
    const limit = filters.limit || 10;
    const offset = (page - 1) * limit;

    let query = supabase
      .from("announcements")
      .select(
        `
        *,
        creator:users!created_by(id, email, user_profiles(first_name, last_name, display_name)),
        targets:announcement_targets(*),
        attachments:announcement_attachments(*)
      `,
        { count: "exact" }
      )
      .eq("created_by", expertUserId);

    if (filters.tab && filters.tab !== "all") {
      if (filters.tab === "drafts") query = query.eq("status", "draft");
      else if (filters.tab === "published") query = query.eq("status", "published");
      else if (filters.tab === "scheduled") query = query.eq("status", "scheduled");
      else if (filters.tab === "pending_review") query = query.eq("status", "pending_review");
      else if (filters.tab === "archived") query = query.eq("status", "archived");
    }

    if (filters.search && filters.search.trim() !== "") {
      const s = `%${filters.search.trim()}%`;
      query = query.or(`title.ilike.${s},content.ilike.${s}`);
    }

    query = query.order("created_at", { ascending: false }).range(offset, offset + limit - 1);
    const { data: rows, count, error } = await query;

    if (error) {
      throw new Error("Failed to load expert announcements.");
    }

    // Fetch associated structured job details
    const announcementIds = (rows || []).map((item: any) => item.id);
    const jobDetailsMap = new Map<string, JobDetails>();

    if (announcementIds.length > 0) {
      try {
        const { data: jobRows } = await supabase
          .from("announcement_job_details")
          .select("*")
          .in("announcement_id", announcementIds);

        for (const job of jobRows || []) {
          jobDetailsMap.set(job.announcement_id, job);
        }
      } catch (err) {
        // Safe query without breaking if table is initialized dynamically
      }
    }

    const announcements: AnnouncementItem[] = (rows || []).map((item: any) => ({
      id: item.id,
      title: item.title,
      content: item.content,
      type: item.type || "academic",
      status: item.status as AnnouncementStatus,
      priority: (item.priority || "normal") as AnnouncementPriority,
      is_pinned: !!item.is_pinned,
      requires_acknowledgement: !!item.requires_acknowledgement,
      created_by: item.created_by,
      creator_name: "You (Expert)",
      published_at: item.published_at,
      scheduled_for: item.scheduled_for,
      expires_at: item.expires_at,
      created_at: item.created_at,
      updated_at: item.updated_at,
      metadata: item.metadata || {},
      targets: item.targets || [],
      attachments: item.attachments || [],
      job_details: jobDetailsMap.get(item.id) || null,
    }));

    return {
      announcements,
      total: count || 0,
      page,
      totalPages: Math.ceil((count || 0) / limit),
    };
  }

  /**
   * EXPERT: Update own announcement
   */
  static async updateExpertAnnouncement(expertUserId: string, id: string, input: CreateAnnouncementInput) {
    const supabase = getAdminClient();

    // Verify ownership
    const { data: existing } = await supabase
      .from("announcements")
      .select("id, created_by, status, metadata")
      .eq("id", id)
      .single();

    if (!existing || existing.created_by !== expertUserId) {
      throw new Error("FORBIDDEN: You can only edit your own announcements.");
    }

    // Lifecycle invariant: Only draft, rejected, or changes-requested announcements can be edited
    if (existing.status !== "draft" && existing.status !== "rejected" && existing.status !== "changes_requested") {
      throw new Error("INVALID_STATE: Only draft, rejected, or changes-requested announcements can be modified.");
    }

    // Category restriction
    const category = (input.type || "academic") as AnnouncementCategory;
    if (!EXPERT_ALLOWED_CATEGORIES.includes(category)) {
      throw new Error(`FORBIDDEN_CATEGORY: Category '${input.type}' is restricted or invalid for Expert announcements.`);
    }

    // If edited after rejection or as draft, resubmit for review
    let status = existing.status;
    if (input.publish_mode === "now" || input.publish_mode === "schedule") {
      status = "pending_review";
    }

    const { data: updated, error } = await supabase
      .from("announcements")
      .update({
        title: input.title.trim(),
        content: input.content,
        type: category,
        status,
        priority: input.priority || "normal",
        expires_at: input.has_expiry && input.expires_at ? input.expires_at : null,
        metadata: {
          ...(existing.metadata || {}),
          ...(input.metadata || {}),
          author_role: "expert",
          comments_enabled: input.comments_enabled ?? true,
          reactions_enabled: input.reactions_enabled ?? true,
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      throw new Error("Failed to update expert announcement.");
    }

    return updated;
  }

  /**
   * EXPERT: Create structured Job Update / Career Opportunity
   */
  static async createExpertJobUpdate(expertUserId: string, input: CreateJobUpdateInput) {
    const supabase = getAdminClient();

    // 1. Priority check: Urgent is admin-only
    if (input.priority === "urgent") {
      throw new Error("FORBIDDEN_PRIORITY: 'urgent' priority is reserved exclusively for official Admin alerts.");
    }

    // 2. Audience scope check
    const allowedAudiences: AudienceType[] = ["all", "student", "aspirant", "class", "exam"];
    if (input.audience_type && !allowedAudiences.includes(input.audience_type)) {
      throw new Error(`FORBIDDEN_AUDIENCE: Audience '${input.audience_type}' is not permitted for Expert announcements.`);
    }

    const isSubmittingForReview = input.publish_mode === "now" || input.publish_mode === "schedule";

    // 3. Required fields validation when submitting for review
    if (isSubmittingForReview) {
      if (!input.job_title?.trim()) throw new Error("MISSING_JOB_TITLE: Job title is required.");
      if (!input.organization_name?.trim()) throw new Error("MISSING_ORGANIZATION: Organization name is required.");
      if (!input.location?.trim()) throw new Error("MISSING_LOCATION: Job location is required.");
      if (!input.qualification_summary?.trim()) throw new Error("MISSING_QUALIFICATION: Qualification summary is required.");
      if (!input.job_description?.trim() && !input.content?.trim()) throw new Error("MISSING_DESCRIPTION: Job description is required.");
      if (!input.source_reference_url?.trim()) {
        throw new Error("MISSING_SOURCE_URL: Official source/reference URL is mandatory for verification.");
      }
    }

    // 4. URL Validation (HTTPS strictly required, reject javascript:, data:, http:)
    if (input.source_reference_url && !isValidHttpsUrl(input.source_reference_url)) {
      throw new Error("INVALID_SOURCE_URL: Source reference must be a valid HTTPS URL (e.g. https://...).");
    }
    if (input.official_notification_url && !isValidHttpsUrl(input.official_notification_url)) {
      throw new Error("INVALID_NOTIFICATION_URL: Official notification link must be a valid HTTPS URL.");
    }
    if (input.official_application_url && !isValidHttpsUrl(input.official_application_url)) {
      throw new Error("INVALID_APPLICATION_URL: Official application link must be a valid HTTPS URL.");
    }

    // 5. Date & Deadline Validation
    if (!input.application_deadline) {
      if (isSubmittingForReview) {
        throw new Error("MISSING_DEADLINE: Application deadline is required.");
      }
    } else {
      const deadlineDate = new Date(input.application_deadline);
      if (isNaN(deadlineDate.getTime())) {
        throw new Error("INVALID_DEADLINE: Application deadline must be a valid date.");
      }

      if (input.application_start_date) {
        const startDate = new Date(input.application_start_date);
        if (isNaN(startDate.getTime())) {
          throw new Error("INVALID_START_DATE: Application start date must be a valid date.");
        }
        if (deadlineDate < startDate) {
          throw new Error("INVALID_DATE_RANGE: Application deadline cannot precede application start date.");
        }
      }

      if (isSubmittingForReview && deadlineDate <= new Date()) {
        throw new Error("DEADLINE_PASSED: Application deadline must be in the future when submitting for review.");
      }
    }

    const oppType = input.opportunity_type || "job";
    let announcementType: AnnouncementCategory = "job_update";
    if (oppType === "internship") announcementType = "internship";
    else if (oppType === "apprenticeship") announcementType = "apprenticeship";
    else if (oppType === "career_guidance") announcementType = "career_guidance";

    const title = (input.job_title || input.title || "").trim();
    const content = (input.job_description || input.content || "").trim();
    const status: AnnouncementStatus = isSubmittingForReview ? "pending_review" : "draft";

    // 6. Insert parent announcement
    const { data: announcement, error: insertAnnError } = await supabase
      .from("announcements")
      .insert({
        title,
        content,
        type: announcementType,
        status,
        priority: input.priority || "normal",
        is_pinned: false,
        requires_acknowledgement: false,
        created_by: expertUserId,
        scheduled_for: input.publish_mode === "schedule" ? input.scheduled_for : null,
        expires_at: input.application_deadline ? new Date(input.application_deadline).toISOString() : null,
        metadata: {
          author_role: "expert",
          created_via: "expert_job_studio",
          opportunity_type: oppType,
          comments_enabled: input.comments_enabled ?? true,
          reactions_enabled: input.reactions_enabled ?? true,
          replies_enabled: input.comments_enabled ?? true,
        },
      })
      .select()
      .single();

    if (insertAnnError || !announcement) {
      console.error("Error creating parent job announcement:", insertAnnError);
      throw new Error("Failed to create job update announcement.");
    }

    // 7. Insert structured job details into announcement_job_details
    const jobRecord = {
      announcement_id: announcement.id,
      job_title: title,
      organization_name: (input.organization_name || "").trim(),
      opportunity_type: oppType,
      job_sector: input.job_sector || "government",
      job_type: input.job_type || null,
      location: (input.location || "All India").trim(),
      total_vacancies: typeof input.total_vacancies === "number" ? input.total_vacancies : (input.total_vacancies ? parseInt(String(input.total_vacancies), 10) : null),
      qualification_summary: (input.qualification_summary || "").trim(),
      age_limit: input.age_limit?.trim() || null,
      salary_pay_scale: input.salary_pay_scale?.trim() || null,
      application_start_date: input.application_start_date ? new Date(input.application_start_date).toISOString() : null,
      application_deadline: input.application_deadline ? new Date(input.application_deadline).toISOString() : new Date().toISOString(),
      application_mode: input.application_mode || "online",
      official_notification_url: input.official_notification_url?.trim() || null,
      official_application_url: input.official_application_url?.trim() || null,
      source_reference_url: (input.source_reference_url || "").trim(),
      job_description: content,
      is_verified: false,
      verified_by: null,
      verified_at: null,
      verification_note: null,
    };

    const { data: jobDetails, error: insertJobError } = await supabase
      .from("announcement_job_details")
      .insert(jobRecord)
      .select()
      .single();

    if (insertJobError) {
      console.error("Error inserting announcement_job_details:", insertJobError);
      throw new Error(`Failed to save structured job details: ${insertJobError.message}`);
    }

    // 8. Insert target
    await supabase.from("announcement_targets").insert({
      announcement_id: announcement.id,
      target_type: input.audience_type || "all",
      target_id: input.target_id || null,
    });

    return {
      ...announcement,
      job_details: jobDetails || jobRecord,
    };
  }

  /**
   * EXPERT: Update own structured Job Update
   */
  static async updateExpertJobUpdate(expertUserId: string, announcementId: string, input: CreateJobUpdateInput) {
    const supabase = getAdminClient();

    // 1. Verify ownership
    const { data: existing, error: findError } = await supabase
      .from("announcements")
      .select("id, created_by, status, metadata")
      .eq("id", announcementId)
      .single();

    if (findError || !existing || existing.created_by !== expertUserId) {
      throw new Error("FORBIDDEN: You can only edit your own job updates.");
    }

    // Lifecycle invariant: Only draft, rejected, or changes-requested announcements can be modified
    if (existing.status !== "draft" && existing.status !== "rejected" && existing.status !== "changes_requested") {
      throw new Error("INVALID_STATE: Only draft, rejected, or changes-requested job updates can be modified.");
    }

    // Experts cannot manipulate verification status
    if ((input as any).is_verified !== undefined) {
      throw new Error("FORBIDDEN_FIELD: Experts cannot modify verification status.");
    }

    // 2. Priority check
    if (input.priority === "urgent") {
      throw new Error("FORBIDDEN_PRIORITY: 'urgent' priority is reserved exclusively for official Admin alerts.");
    }

    const isSubmittingForReview = input.publish_mode === "now" || input.publish_mode === "schedule";

    // 3. Required fields validation when submitting for review
    if (isSubmittingForReview) {
      if (!input.job_title?.trim()) throw new Error("MISSING_JOB_TITLE: Job title is required.");
      if (!input.organization_name?.trim()) throw new Error("MISSING_ORGANIZATION: Organization name is required.");
      if (!input.location?.trim()) throw new Error("MISSING_LOCATION: Job location is required.");
      if (!input.qualification_summary?.trim()) throw new Error("MISSING_QUALIFICATION: Qualification summary is required.");
      if (!input.job_description?.trim() && !input.content?.trim()) throw new Error("MISSING_DESCRIPTION: Job description is required.");
      if (!input.source_reference_url?.trim()) {
        throw new Error("MISSING_SOURCE_URL: Official source/reference URL is mandatory for verification.");
      }
    }

    // 4. URL Validation
    if (input.source_reference_url && !isValidHttpsUrl(input.source_reference_url)) {
      throw new Error("INVALID_SOURCE_URL: Source reference must be a valid HTTPS URL (e.g. https://...).");
    }
    if (input.official_notification_url && !isValidHttpsUrl(input.official_notification_url)) {
      throw new Error("INVALID_NOTIFICATION_URL: Official notification link must be a valid HTTPS URL.");
    }
    if (input.official_application_url && !isValidHttpsUrl(input.official_application_url)) {
      throw new Error("INVALID_APPLICATION_URL: Official application link must be a valid HTTPS URL.");
    }

    // 5. Date & Deadline Validation
    if (input.application_deadline) {
      const deadlineDate = new Date(input.application_deadline);
      if (isNaN(deadlineDate.getTime())) {
        throw new Error("INVALID_DEADLINE: Application deadline must be a valid date.");
      }
      if (input.application_start_date) {
        const startDate = new Date(input.application_start_date);
        if (isNaN(startDate.getTime())) {
          throw new Error("INVALID_START_DATE: Application start date must be a valid date.");
        }
        if (deadlineDate < startDate) {
          throw new Error("INVALID_DATE_RANGE: Application deadline cannot precede application start date.");
        }
      }
      if (isSubmittingForReview && deadlineDate <= new Date()) {
        throw new Error("DEADLINE_PASSED: Application deadline must be in the future when submitting for review.");
      }
    }

    const oppType = input.opportunity_type || existing.metadata?.opportunity_type || "job";
    let announcementType: AnnouncementCategory = "job_update";
    if (oppType === "internship") announcementType = "internship";
    else if (oppType === "apprenticeship") announcementType = "apprenticeship";
    else if (oppType === "career_guidance") announcementType = "career_guidance";

    const title = (input.job_title || input.title || "").trim();
    const content = (input.job_description || input.content || "").trim();

    // If edited after rejection or as draft, resubmit for review if requested
    let newStatus = existing.status;
    if (isSubmittingForReview) {
      newStatus = "pending_review";
    }

    // 6. Update parent announcement
    const { data: updatedAnn, error: updAnnError } = await supabase
      .from("announcements")
      .update({
        title,
        content,
        type: announcementType,
        status: newStatus,
        priority: input.priority || "normal",
        expires_at: input.application_deadline ? new Date(input.application_deadline).toISOString() : null,
        scheduled_for: input.publish_mode === "schedule" ? input.scheduled_for : null,
        metadata: {
          ...(existing.metadata || {}),
          author_role: "expert",
          opportunity_type: oppType,
          comments_enabled: input.comments_enabled ?? true,
          reactions_enabled: input.reactions_enabled ?? true,
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", announcementId)
      .select()
      .single();

    if (updAnnError) {
      throw new Error(`Failed to update parent announcement: ${updAnnError.message}`);
    }

    // 7. Upsert structured job details (preserves is_verified, verified_by from existing record)
    const jobUpdateRecord: any = {
      announcement_id: announcementId,
      job_title: title,
      organization_name: (input.organization_name || "").trim(),
      opportunity_type: oppType,
      job_sector: input.job_sector || "government",
      job_type: input.job_type || null,
      location: (input.location || "All India").trim(),
      total_vacancies: typeof input.total_vacancies === "number" ? input.total_vacancies : (input.total_vacancies ? parseInt(String(input.total_vacancies), 10) : null),
      qualification_summary: (input.qualification_summary || "").trim(),
      age_limit: input.age_limit?.trim() || null,
      salary_pay_scale: input.salary_pay_scale?.trim() || null,
      application_start_date: input.application_start_date ? new Date(input.application_start_date).toISOString() : null,
      application_deadline: input.application_deadline ? new Date(input.application_deadline).toISOString() : new Date().toISOString(),
      application_mode: input.application_mode || "online",
      official_notification_url: input.official_notification_url?.trim() || null,
      official_application_url: input.official_application_url?.trim() || null,
      source_reference_url: (input.source_reference_url || "").trim(),
      job_description: content,
      updated_at: new Date().toISOString(),
    };

    const { data: updatedJob, error: updJobError } = await supabase
      .from("announcement_job_details")
      .upsert(jobUpdateRecord, { onConflict: "announcement_id" })
      .select()
      .single();

    if (updJobError) {
      throw new Error(`Failed to update job details: ${updJobError.message}`);
    }

    return {
      ...updatedAnn,
      job_details: updatedJob,
    };
  }

  /**
   * EXPERT: Delete own announcement
   */
  static async deleteExpertAnnouncement(expertUserId: string, id: string): Promise<{ success: boolean }> {
    const supabase = getAdminClient();

    const { data: existing } = await supabase
      .from("announcements")
      .select("id, created_by, status")
      .eq("id", id)
      .single();

    if (!existing || existing.created_by !== expertUserId) {
      throw new Error("FORBIDDEN: You can only delete your own announcements.");
    }

    // Lifecycle invariant: Experts can only delete unapproved drafts or rejected announcements
    if (existing.status !== "draft" && existing.status !== "rejected") {
      throw new Error("INVALID_STATE: Only draft or rejected announcements can be deleted by experts. Contact an administrator to remove published announcements.");
    }

    await supabase.from("announcements").delete().eq("id", id);
    return { success: true };
  }

  /**
   * ADMIN: Get single announcement with full targets, attachments, creator, and job details
   */
  static async getAdminAnnouncementById(announcementId: string): Promise<AnnouncementItem> {
    const supabase = getAdminClient();

    const { data: item, error } = await supabase
      .from("announcements")
      .select(
        `
        *,
        creator:users!created_by(
          id,
          email,
          user_profiles(first_name, last_name, display_name)
        ),
        targets:announcement_targets(*),
        attachments:announcement_attachments(*)
      `
      )
      .eq("id", announcementId)
      .single();

    if (error || !item) {
      throw new Error("Announcement not found.");
    }

    let jobDetails: JobDetails | null = null;
    try {
      const { data: jd } = await supabase
        .from("announcement_job_details")
        .select("*")
        .eq("announcement_id", announcementId)
        .maybeSingle();
      if (jd) jobDetails = jd as JobDetails;
    } catch {
      // Non-blocking fallback
    }

    const creatorName =
      item.creator?.user_profiles?.[0]?.display_name ||
      `${item.creator?.user_profiles?.[0]?.first_name || ""} ${
        item.creator?.user_profiles?.[0]?.last_name || ""
      }`.trim() ||
      item.creator?.email ||
      "Admin";

    return {
      id: item.id,
      title: item.title,
      content: item.content,
      type: item.type || "general",
      status: item.status as AnnouncementStatus,
      priority: (item.priority || "normal") as AnnouncementPriority,
      is_pinned: !!item.is_pinned,
      requires_acknowledgement: !!item.requires_acknowledgement,
      created_by: item.created_by,
      creator_name: creatorName,
      creator_email: item.creator?.email || null,
      published_at: item.published_at,
      scheduled_for: item.scheduled_for,
      expires_at: item.expires_at,
      created_at: item.created_at,
      updated_at: item.updated_at,
      metadata: item.metadata || {},
      targets: item.targets || [],
      attachments: item.attachments || [],
      job_details: jobDetails,
    };
  }

  /**
   * ADMIN: Review and approve/reject/request_changes expert announcement submission
   */
  static async reviewExpertAnnouncement(
    adminUserId: string,
    announcementId: string,
    action: ReviewAction,
    reason?: string
  ): Promise<{ success: boolean; announcement: any }> {
    const supabase = getAdminClient();

    const { data: item, error: fetchErr } = await supabase
      .from("announcements")
      .select("*")
      .eq("id", announcementId)
      .single();

    if (fetchErr || !item) {
      throw new Error("Announcement not found.");
    }

    // Lifecycle invariant: Only announcements submitted for review can be reviewed
    if (item.status !== "pending_review" && item.status !== "changes_requested") {
      throw new Error("INVALID_STATE: Only announcements with pending_review or changes_requested status can be reviewed.");
    }

    const now = new Date().toISOString();
    let newStatus: AnnouncementStatus = "draft";
    let publishedAt: string | null = item.published_at;

    if (action === "approve") {
      if (item.scheduled_for && new Date(item.scheduled_for) > new Date()) {
        newStatus = "scheduled";
      } else {
        newStatus = "published";
        publishedAt = now;
      }
    } else if (action === "request_changes") {
      newStatus = "changes_requested";
    } else {
      newStatus = "rejected";
    }

    const feedbackText =
      reason?.trim() ||
      (action === "approve"
        ? "Approved by institutional admin."
        : action === "request_changes"
        ? "Actionable corrections requested by administrator. Please revise and resubmit."
        : "Submission rejected by institutional admin.");

    const meta = {
      ...(item.metadata || {}),
      reviewed_by: adminUserId,
      reviewed_at: now,
      review_action: action,
      review_feedback: feedbackText,
    };

    const { data: updated, error: updErr } = await supabase
      .from("announcements")
      .update({
        status: newStatus,
        published_at: publishedAt,
        metadata: meta,
        updated_at: now,
      })
      .eq("id", announcementId)
      .select()
      .single();

    if (updErr) {
      logger.error("[reviewExpertAnnouncement] Update error:", updErr);
      throw new Error("Failed to update review status.");
    }

    // Explicit Rule: Approval does NOT automatically verify a Job Update.
    // announcement_job_details.is_verified remains untouched here.

    if (newStatus === "published") {
      await AnnouncementService.dispatchAnnouncementNotifications(
        supabase,
        announcementId,
        item.title,
        item.priority
      );
    }

    logger.info("[AUDIT] Admin reviewed expert announcement", {
      adminUserId,
      announcementId,
      action,
      newStatus,
    });

    return { success: true, announcement: updated };
  }

  /**
   * ADMIN: Explicitly verify or unverify a Job Update with an audit trail
   */
  static async verifyJobUpdate(
    adminUserId: string,
    announcementId: string,
    input: JobVerificationInput
  ): Promise<{ success: boolean; job_details: JobDetails }> {
    const supabase = getAdminClient();

    // 1. Fetch current job details
    const { data: jd, error: fetchErr } = await supabase
      .from("announcement_job_details")
      .select("*")
      .eq("announcement_id", announcementId)
      .single();

    if (fetchErr || !jd) {
      throw new Error("Job details not found for this announcement.");
    }

    const previousStatus = Boolean(jd.is_verified);
    const newStatus = Boolean(input.is_verified);
    const now = new Date().toISOString();

    // 2. Update announcement_job_details verification state
    const { data: updated, error: updErr } = await supabase
      .from("announcement_job_details")
      .update({
        is_verified: newStatus,
        verified_by: newStatus ? adminUserId : null,
        verified_at: newStatus ? now : null,
        verification_note: input.note?.trim() || null,
        updated_at: now,
      })
      .eq("announcement_id", announcementId)
      .select()
      .single();

    if (updErr || !updated) {
      logger.error("[verifyJobUpdate] Failed to update job verification:", updErr);
      throw new Error("Failed to update job verification status.");
    }

    // 3. Insert audit log record
    try {
      await supabase.from("announcement_job_verification_logs").insert({
        announcement_id: announcementId,
        job_details_id: jd.id,
        action: newStatus ? "verified" : "unverified",
        verified_by: adminUserId,
        previous_status: previousStatus,
        new_status: newStatus,
        note: input.note?.trim() || null,
        created_at: now,
      });
    } catch (auditErr: any) {
      logger.warn("[verifyJobUpdate] Verification log table notice:", auditErr.message);
    }

    logger.info("[AUDIT] Job Update verification state changed", {
      adminUserId,
      announcementId,
      previousStatus,
      newStatus,
      note: input.note,
    });

    return { success: true, job_details: updated as JobDetails };
  }

  /**
   * ADMIN: Retrieve verification history and audit log for a Job Update
   */
  static async getJobVerificationHistory(announcementId: string): Promise<JobVerificationLog[]> {
    const supabase = getAdminClient();

    try {
      const { data: logs, error } = await supabase
        .from("announcement_job_verification_logs")
        .select(`
          *,
          verifier:users!verified_by(
            id,
            email,
            user_profiles(first_name, last_name, display_name)
          )
        `)
        .eq("announcement_id", announcementId)
        .order("created_at", { ascending: false });

      if (error) {
        logger.warn("[getJobVerificationHistory] Verification logs notice:", error.message);
        return [];
      }

      return (logs || []).map((l: any) => ({
        id: l.id,
        announcement_id: l.announcement_id,
        job_details_id: l.job_details_id,
        action: l.action,
        verified_by: l.verified_by,
        verifier_name:
          l.verifier?.user_profiles?.[0]?.display_name ||
          `${l.verifier?.user_profiles?.[0]?.first_name || ""} ${l.verifier?.user_profiles?.[0]?.last_name || ""}`.trim() ||
          l.verifier?.email ||
          "Administrator",
        previous_status: l.previous_status,
        new_status: l.new_status,
        note: l.note,
        created_at: l.created_at,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Request presigned PUT URL for direct client-side upload to Cloudflare R2 for Announcement attachments
   */
  static async requestAnnouncementUpload(params: {
    userId: string;
    role: string;
    filename: string;
    mimeType: string;
    fileSizeBytes: number;
    category?: string;
  }): Promise<AnnouncementUploadResult> {
    const { userId, role, filename, mimeType, fileSizeBytes, category = "attachments" } = params;

    // Role check: Only admin and expert can upload announcement files
    if (role !== "admin" && role !== "expert") {
      throw new Error("FORBIDDEN: Only administrators and experts can upload announcement files.");
    }

    // Validate file
    const validation = StorageService.validateAnnouncementFile(mimeType, filename, fileSizeBytes);
    if (!validation.valid) {
      throw new Error(validation.error || "INVALID_FILE: Unsupported file format or file size.");
    }

    // Generate secure R2 storage key
    const storageKey = StorageService.generateAnnouncementStorageKey(category, validation.ext, userId);

    // Generate presigned PUT URL directly to R2 bucket
    const presigned = await StorageService.generateUploadUrl({
      key: storageKey,
      contentType: mimeType,
      fileSize: fileSizeBytes,
      expiresInSeconds: 600, // 10 minutes
    });

    logger.info("[AUDIT] Announcement Presigned Upload URL Generated", {
      userId,
      role,
      filename,
      storageKey,
      fileSizeBytes,
    });

    return {
      uploadUrl: presigned.uploadUrl,
      key: storageKey,
      file_name: filename,
      mime_type: mimeType,
      file_size_bytes: fileSizeBytes,
      file_extension: validation.cleanExt,
      expiresIn: presigned.expiresIn,
    };
  }

  /**
   * Generate secure presigned GET URL to view or download an announcement attachment
   */
  static async getAttachmentAccessUrl(
    attachmentId: string,
    userId: string,
    userRole: string,
    asAttachment: boolean = false
  ): Promise<{ accessUrl: string; expiresIn: number; fileName: string }> {
    const supabase = getAdminClient();

    const { data: attachment, error } = await supabase
      .from("announcement_attachments")
      .select("*, announcement:announcements(id, status, created_by)")
      .eq("id", attachmentId)
      .single();

    if (error || !attachment) {
      throw new Error("Attachment not found.");
    }

    // Access authorization check:
    // Admin always has access.
    // If not admin: must be author of announcement or announcement must be published.
    const isAuthor = attachment.announcement?.created_by === userId;
    const isPublished = attachment.announcement?.status === "published";

    if (userRole !== "admin" && !isAuthor && !isPublished) {
      throw new Error("FORBIDDEN: You do not have permission to access this attachment.");
    }

    const { accessUrl, expiresIn } = await StorageService.generateAnnouncementAccessUrl({
      key: attachment.file_path,
      filename: attachment.file_name,
      asAttachment,
      expiresInSeconds: 1800, // 30 minutes
    });

    return {
      accessUrl,
      expiresIn,
      fileName: attachment.file_name,
    };
  }

  /**
   * CANDIDATE JOB HUB: Retrieve eligible published opportunities with search, filtering, sorting, pagination, and bookmark states.
   */
  static async getCandidateJobHub(
    user: { id: string; role: string },
    filters: CandidateJobFilters = {}
  ): Promise<CandidateJobHubResponse> {
    const supabase = getAdminClient();

    // 1. Resolve user's targeting attributes (role, class_id, target_exam_id)
    const { data: userRoles } = await supabase
      .from("user_roles")
      .select("roles!inner(code)")
      .eq("user_id", user.id);

    const rolesList: string[] = (userRoles || []).map((r: any) => r.roles?.code);
    const primaryRole = rolesList[0] || user.role || "student";

    let userClassId: string | null = null;
    let userExamId: string | null = null;

    if (primaryRole === "student") {
      const { data: sp } = await supabase
        .from("student_profiles")
        .select("class_id")
        .eq("user_id", user.id)
        .maybeSingle();
      userClassId = sp?.class_id || null;
    } else if (primaryRole === "aspirant") {
      const { data: ap } = await supabase
        .from("aspirant_profiles")
        .select("target_exam_id")
        .eq("user_id", user.id)
        .maybeSingle();
      userExamId = ap?.target_exam_id || null;
    }

    const now = new Date().toISOString();

    // 2. Fetch all published announcements with associated job details
    // Note: Unpublished, drafts, pending_review, rejected, changes_requested, archived are STRICTLY filtered out by status = 'published'
    const { data: rows, error } = await supabase
      .from("announcements")
      .select(`
        id,
        title,
        content,
        type,
        status,
        priority,
        is_pinned,
        published_at,
        created_at,
        author_role,
        creator:users!created_by(
          id,
          user_profiles(first_name, last_name, display_name)
        ),
        job_details:announcement_job_details!inner(*),
        targets:announcement_targets(*),
        attachments:announcement_attachments(*)
      `)
      .eq("status", "published")
      .lte("published_at", now);

    if (error) {
      logger.error("[getCandidateJobHub] Supabase query error:", error);
      return {
        opportunities: [],
        total: 0,
        page: Number(filters.page) || 1,
        limit: Number(filters.limit) || 12,
        totalPages: 0,
        summary: {
          total_active: 0,
          total_closing_soon: 0,
          total_verified: 0,
          total_saved: 0,
        },
      };
    }

    // 3. Fetch candidate's bookmarks
    const { data: bookmarkRows } = await supabase
      .from("announcement_bookmarks")
      .select("announcement_id")
      .eq("user_id", user.id);

    const bookmarkedSet = new Set((bookmarkRows || []).map((b: any) => b.announcement_id));

    // 4. Filter for role-based authorization & audience targeting
    const candidateOpportunities: CandidateOpportunityItem[] = [];

    for (const item of rows || []) {
      const targets = item.targets || [];
      let isTargeted = false;

      if (primaryRole === "admin" || primaryRole === "expert") {
        isTargeted = true;
      } else if (targets.length === 0) {
        // Untargeted default to all candidates
        isTargeted = true;
      } else {
        for (const t of targets) {
          if (t.target_type === "all" || t.target_type === "everyone") {
            isTargeted = true;
            break;
          }
          if (t.target_type === primaryRole) {
            if (!t.target_id) {
              isTargeted = true;
              break;
            }
            if (primaryRole === "student" && userClassId && t.target_id === userClassId) {
              isTargeted = true;
              break;
            }
            if (primaryRole === "aspirant" && userExamId && t.target_id === userExamId) {
              isTargeted = true;
              break;
            }
          }
          if (t.target_type === "specific_users" && t.target_id === user.id) {
            isTargeted = true;
            break;
          }
        }
      }

      if (!isTargeted) continue;

      // Handle inner joined job_details (can be an object or array in supabase typings)
      const jd: JobDetails = Array.isArray(item.job_details)
        ? item.job_details[0]
        : item.job_details;

      if (!jd) continue;

      const { computed_status, days_remaining } = calculateOpportunityStatus(
        jd.application_deadline,
        jd.application_start_date
      );

      const creatorObj: any = Array.isArray(item.creator) ? item.creator[0] : item.creator;
      const creatorProfile = Array.isArray(creatorObj?.user_profiles) ? creatorObj?.user_profiles[0] : creatorObj?.user_profiles;
      const creatorName =
        creatorProfile?.display_name ||
        `${creatorProfile?.first_name || ""} ${creatorProfile?.last_name || ""}`.trim() ||
        "Prefix4Mock Team";

      const oppItem: CandidateOpportunityItem = {
        id: item.id,
        announcement_id: item.id,
        title: item.title,
        content: item.content,
        type: item.type,
        priority: item.priority || "normal",
        is_pinned: !!item.is_pinned,
        published_at: item.published_at,
        created_at: item.created_at,
        author_role: item.author_role || "expert",
        creator_name: creatorName,

        job_details_id: jd.id,
        job_title: jd.job_title,
        organization_name: jd.organization_name,
        opportunity_type: jd.opportunity_type,
        job_sector: jd.job_sector,
        job_type: jd.job_type || null,
        location: jd.location,
        total_vacancies: jd.total_vacancies !== undefined ? jd.total_vacancies : null,
        qualification_summary: jd.qualification_summary,
        age_limit: jd.age_limit || null,
        salary_pay_scale: jd.salary_pay_scale || null,
        application_start_date: jd.application_start_date || null,
        application_deadline: jd.application_deadline,
        application_mode: jd.application_mode,
        official_notification_url: jd.official_notification_url || null,
        official_application_url: jd.official_application_url || null,
        source_reference_url: jd.source_reference_url,
        job_description: jd.job_description,
        is_verified: !!jd.is_verified,
        verified_at: jd.verified_at || null,

        computed_status,
        days_remaining,
        is_bookmarked: bookmarkedSet.has(item.id),
        attachments: item.attachments || [],
      };

      candidateOpportunities.push(oppItem);
    }

    // 5. Calculate global summary metrics across the candidate's eligible items
    const summary = {
      total_active: candidateOpportunities.filter((o) => o.computed_status === "active" || o.computed_status === "closing_soon").length,
      total_closing_soon: candidateOpportunities.filter((o) => o.computed_status === "closing_soon").length,
      total_verified: candidateOpportunities.filter((o) => o.is_verified).length,
      total_saved: candidateOpportunities.filter((o) => o.is_bookmarked).length,
    };

    // 6. Apply Candidate Filters
    let filtered = candidateOpportunities;

    // Search filter (searches title, organization, qualification, description, location)
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      filtered = filtered.filter((o) => {
        return (
          o.job_title.toLowerCase().includes(q) ||
          o.organization_name.toLowerCase().includes(q) ||
          o.qualification_summary.toLowerCase().includes(q) ||
          o.job_description.toLowerCase().includes(q) ||
          o.location.toLowerCase().includes(q) ||
          o.title.toLowerCase().includes(q)
        );
      });
    }

    // Opportunity Type filter
    if (filters.opportunity_type && filters.opportunity_type !== "all") {
      filtered = filtered.filter((o) => o.opportunity_type === filters.opportunity_type);
    }

    // Job Sector filter
    if (filters.job_sector && filters.job_sector !== "all") {
      filtered = filtered.filter((o) => o.job_sector === filters.job_sector);
    }

    // Job Type filter
    if (filters.job_type && filters.job_type !== "all") {
      filtered = filtered.filter((o) => o.job_type === filters.job_type);
    }

    // Location filter
    if (filters.location && filters.location.trim()) {
      const locQ = filters.location.trim().toLowerCase();
      filtered = filtered.filter((o) => o.location.toLowerCase().includes(locQ));
    }

    // Verified only filter
    if (filters.is_verified === true || filters.is_verified === "true" as any) {
      filtered = filtered.filter((o) => o.is_verified === true);
    }

    // Status filter
    if (filters.status && filters.status !== "all") {
      if (filters.status === "active") {
        filtered = filtered.filter((o) => o.computed_status === "active" || o.computed_status === "closing_soon");
      } else {
        filtered = filtered.filter((o) => o.computed_status === filters.status);
      }
    }

    // Saved only filter
    if (filters.saved_only) {
      filtered = filtered.filter((o) => o.is_bookmarked);
    }

    // 7. Deterministic Sorting
    const sortBy = filters.sort_by || "newest";

    filtered.sort((a, b) => {
      if (sortBy === "verified_first") {
        if (a.is_verified !== b.is_verified) {
          return a.is_verified ? -1 : 1;
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }

      if (sortBy === "deadline_asc") {
        const statusOrder: Record<OpportunityDeadlineStatus, number> = {
          closing_soon: 1,
          active: 2,
          upcoming: 3,
          expired: 4,
        };
        const orderDiff = statusOrder[a.computed_status] - statusOrder[b.computed_status];
        if (orderDiff !== 0) return orderDiff;

        return new Date(a.application_deadline).getTime() - new Date(b.application_deadline).getTime();
      }

      if (sortBy === "deadline_desc") {
        const statusOrder: Record<OpportunityDeadlineStatus, number> = {
          active: 1,
          closing_soon: 2,
          upcoming: 3,
          expired: 4,
        };
        const orderDiff = statusOrder[a.computed_status] - statusOrder[b.computed_status];
        if (orderDiff !== 0) return orderDiff;

        return new Date(b.application_deadline).getTime() - new Date(a.application_deadline).getTime();
      }

      // Default: 'newest' (pinned first, then created_at DESC)
      if (a.is_pinned !== b.is_pinned) {
        return a.is_pinned ? -1 : 1;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    // 8. Pagination
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(filters.limit) || 12));
    const total = filtered.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const offset = (page - 1) * limit;
    const paginated = filtered.slice(offset, offset + limit);

    return {
      opportunities: paginated,
      total,
      page,
      limit,
      totalPages,
      summary,
    };
  }

  /**
   * CANDIDATE JOB HUB: Retrieve single eligible opportunity details.
   */
  static async getSingleCandidateOpportunity(
    announcementId: string,
    user: { id: string; role: string }
  ): Promise<CandidateOpportunityItem> {
    const hub = await AnnouncementService.getCandidateJobHub(user, {
      status: "all",
      limit: 1000,
    });

    const match = hub.opportunities.find((o) => o.id === announcementId || o.announcement_id === announcementId);
    if (!match) {
      throw new Error("Opportunity not found or access denied.");
    }

    return match;
  }
}
