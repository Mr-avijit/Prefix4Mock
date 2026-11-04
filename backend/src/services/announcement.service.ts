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
} from "../types/announcements";
import { logger } from "../utils/logger";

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
      }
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
        metadata: { created_via: "admin_wizard" },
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
  
    // Check current status
    const { data: existing } = await supabase
      .from("announcements")
      .select("status, published_at")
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
  private static async dispatchAnnouncementNotifications(
    supabase: any,
    announcementId: string,
    title: string,
    priority: string
  ) {
    try {
      // Create broad notification record
      await supabase.from("notifications").insert({
        type: "announcement",
        title: `Announcement: ${title}`,
        message: `A new ${priority} announcement has been published. Click to read details.`,
        priority: priority || "normal",
        data: { announcement_id: announcementId },
      });
    } catch (err) {
      console.error("Failed to dispatch announcement notification:", err);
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
  
    // Fetch read & ack state for current user
    const [readsRes, acksRes] = await Promise.all([
      adminClient.from("announcement_reads").select("announcement_id").eq("user_id", user.id),
      adminClient.from("announcement_acknowledgements").select("announcement_id").eq("user_id", user.id),
    ]);
  
    const readSet = new Set((readsRes.data || []).map((r: any) => r.announcement_id));
    const ackSet = new Set((acksRes.data || []).map((a: any) => a.announcement_id));
  
    // Filter announcements for strict Backend Authorization
    const authorizedAnnouncements: AnnouncementItem[] = [];
  
    for (const item of rows || []) {
      const targets = item.targets || [];
      let isTargeted = false;
  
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
  
      if (isTargeted) {
        const isRead = readSet.has(item.id);
        const isAck = ackSet.has(item.id);
  
        // Filter by unread tab if active
        if (filters.tab === "unread" && isRead) {
          continue;
        }
  
        const creatorName =
          item.creator?.user_profiles?.[0]?.display_name ||
          `${item.creator?.user_profiles?.[0]?.first_name || ""} ${
            item.creator?.user_profiles?.[0]?.last_name || ""
          }`.trim() ||
          "Prefix4Mock Team";
  
        authorizedAnnouncements.push({
          id: item.id,
          title: item.title,
          content: item.content,
          type: item.type || "general",
          status: item.status,
          priority: item.priority || "normal",
          is_pinned: !!item.is_pinned,
          requires_acknowledgement: !!item.requires_acknowledgement,
          created_by: item.created_by,
          creator_name: creatorName,
          creator_email: null, // Mask email for non-admin privacy
          published_at: item.published_at,
          scheduled_for: item.scheduled_for,
          expires_at: item.expires_at,
          created_at: item.created_at,
          updated_at: item.updated_at,
          targets: item.targets || [],
          attachments: item.attachments || [],
          is_read: isRead,
          is_acknowledged: isAck,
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
  
  
}
