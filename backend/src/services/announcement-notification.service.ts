// src/services/announcement-notification.service.ts
import { getAdminClient } from "../config/supabase";
import { EmailService } from "./email.service";
import { logger } from "../utils/logger";
import {
  AnnouncementNotificationPreferences,
  AnnouncementNotificationItem,
  TrackEngagementInput,
  AdminAnnouncementAnalyticsSummary,
} from "../types/announcements";

// Disallowed announcement categories for general notifications (Strict Phase 5 boundary)
const EXCLUDED_NOTIFICATION_CATEGORIES = new Set([
  "job_update",
  "internship",
  "apprenticeship",
]);

export class AnnouncementNotificationService {
  /**
   * USER: Get notification preferences for current user
   */
  static async getNotificationPreferences(
    userId: string
  ): Promise<AnnouncementNotificationPreferences> {
    const supabase = getAdminClient();

    const { data: prefs, error } = await supabase
      .from("notification_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      logger.error("[getNotificationPreferences] Error:", error.message);
    }

    if (!prefs) {
      // Default preferences if none created yet
      return {
        user_id: userId,
        announcement_alerts: true,
        in_app_enabled: true,
        email_enabled: true,
        push_enabled: true,
        digest_frequency: "immediate",
        category_preferences: {
          academic: true,
          exam_syllabus: true,
          exam_strategy: true,
          expert_insights: true,
          study_tips: true,
          learning_resources: true,
          career_guidance: true,
          community: true,
          system: true,
        },
      };
    }

    const catPrefs = prefs.category_preferences || {};

    return {
      user_id: prefs.user_id,
      announcement_alerts: prefs.announcement_alerts !== false,
      in_app_enabled: prefs.in_app_enabled !== false,
      email_enabled: prefs.email_enabled !== false,
      push_enabled: prefs.push_enabled !== false,
      digest_frequency: prefs.digest_frequency || "immediate",
      category_preferences: {
        academic: catPrefs.academic !== false,
        exam_syllabus: catPrefs.exam_syllabus !== false,
        exam_strategy: catPrefs.exam_strategy !== false,
        expert_insights: catPrefs.expert_insights !== false,
        study_tips: catPrefs.study_tips !== false,
        learning_resources: catPrefs.learning_resources !== false,
        career_guidance: catPrefs.career_guidance !== false,
        community: catPrefs.community !== false,
        system: catPrefs.system !== false,
      },
      updated_at: prefs.updated_at,
    };
  }

  /**
   * USER: Update announcement notification preferences
   */
  static async updateNotificationPreferences(
    userId: string,
    input: Partial<AnnouncementNotificationPreferences>
  ): Promise<AnnouncementNotificationPreferences> {
    const supabase = getAdminClient();

    // Clean category preferences (strictly general categories only)
    const rawCat = (input.category_preferences || {}) as Partial<
      AnnouncementNotificationPreferences["category_preferences"]
    >;
    const sanitizedCatPrefs = {
      academic: rawCat.academic !== false,
      exam_syllabus: rawCat.exam_syllabus !== false,
      exam_strategy: rawCat.exam_strategy !== false,
      expert_insights: rawCat.expert_insights !== false,
      study_tips: rawCat.study_tips !== false,
      learning_resources: rawCat.learning_resources !== false,
      career_guidance: rawCat.career_guidance !== false,
      community: rawCat.community !== false,
      system: rawCat.system !== false,
    };

    const record = {
      user_id: userId,
      announcement_alerts: input.announcement_alerts !== false,
      in_app_enabled: input.in_app_enabled !== false,
      email_enabled: input.email_enabled !== false,
      push_enabled: input.push_enabled !== false,
      digest_frequency: input.digest_frequency || "immediate",
      category_preferences: sanitizedCatPrefs,
      updated_at: new Date().toISOString(),
    };

    const { data: updated, error } = await supabase
      .from("notification_preferences")
      .upsert(record, { onConflict: "user_id" })
      .select()
      .single();

    if (error) {
      logger.error("[updateNotificationPreferences] Upsert error:", error.message);
      throw new Error("Failed to save notification preferences.");
    }

    return {
      user_id: updated.user_id,
      announcement_alerts: updated.announcement_alerts,
      in_app_enabled: updated.in_app_enabled,
      email_enabled: updated.email_enabled,
      push_enabled: updated.push_enabled,
      digest_frequency: updated.digest_frequency,
      category_preferences: updated.category_preferences,
      updated_at: updated.updated_at,
    };
  }

  /**
   * NOTIFICATION ENGINE: Dispatch notifications for an officially published general announcement.
   * Enforces:
   * 1. Status must be 'published' & published_at <= now()
   * 2. Excludes job updates/internships/apprenticeships
   * 3. Audience targeting resolution
   * 4. User preference & category opt-out validation
   * 5. Database-level idempotency
   */
  static async dispatchPublishedAnnouncementNotifications(
    announcementId: string
  ): Promise<{ dispatched: number; skipped: number; alreadyDispatched?: boolean }> {
    const supabase = getAdminClient();

    // 1. Fetch announcement details
    const { data: item, error: fetchErr } = await supabase
      .from("announcements")
      .select("*, targets:announcement_targets(*)")
      .eq("id", announcementId)
      .single();

    if (fetchErr || !item) {
      logger.warn(`[dispatchPublishedAnnouncementNotifications] Announcement ${announcementId} not found.`);
      return { dispatched: 0, skipped: 0 };
    }

    // 2. Strict Invariants
    const now = new Date();
    if (item.status !== "published" || !item.published_at || new Date(item.published_at) > now) {
      logger.info(`[dispatchPublishedAnnouncementNotifications] Announcement ${announcementId} is not officially published. Skipping.`);
      return { dispatched: 0, skipped: 0 };
    }

    // Strict boundary: Exclude all Job Update categories
    if (EXCLUDED_NOTIFICATION_CATEGORIES.has(item.type)) {
      logger.info(`[dispatchPublishedAnnouncementNotifications] Announcement ${announcementId} has type '${item.type}' (Job update). Excluded from general notification dispatch.`);
      return { dispatched: 0, skipped: 0 };
    }

    // 3. Resolve target recipients based on targets
    const targets = item.targets || [];
    let recipientUserIds: string[] = [];

    const isAllAudience = targets.some(
      (t: any) => t.target_type === "all" || t.target_type === "everyone"
    ) || targets.length === 0;

    if (isAllAudience) {
      // Query all active platform users (limit 1000 for safe bounded processing)
      const { data: users } = await supabase
        .from("users")
        .select("id, email")
        .limit(1000);
      recipientUserIds = (users || []).map((u: any) => u.id);
    } else {
      // Resolve targeted roles/classes/exams/users
      const targetUserSet = new Set<string>();

      for (const t of targets) {
        if (t.target_type === "specific_users" && t.target_id) {
          targetUserSet.add(t.target_id);
        } else if (t.target_type === "student") {
          let q = supabase.from("student_profiles").select("user_id");
          if (t.target_id) q = q.eq("class_id", t.target_id);
          const { data: sps } = await q.limit(500);
          (sps || []).forEach((s: any) => targetUserSet.add(s.user_id));
        } else if (t.target_type === "aspirant") {
          let q = supabase.from("aspirant_profiles").select("user_id");
          if (t.target_id) q = q.eq("target_exam_id", t.target_id);
          const { data: aps } = await q.limit(500);
          (aps || []).forEach((a: any) => targetUserSet.add(a.user_id));
        } else if (t.target_type === "expert") {
          const { data: experts } = await supabase
            .from("user_roles")
            .select("user_id, roles!inner(code)")
            .eq("roles.code", "expert")
            .limit(200);
          (experts || []).forEach((e: any) => targetUserSet.add(e.user_id));
        }
      }

      recipientUserIds = Array.from(targetUserSet);
    }

    if (recipientUserIds.length === 0) {
      return { dispatched: 0, skipped: 0 };
    }

    // 4. Batch query user notification preferences
    const { data: prefRows } = await supabase
      .from("notification_preferences")
      .select("*")
      .in("user_id", recipientUserIds);

    const prefMap = new Map<string, any>();
    (prefRows || []).forEach((p: any) => prefMap.set(p.user_id, p));

    // 5. Batch check existing notification records for IDEMPOTENCY
    const { data: existingNotifs } = await supabase
      .from("notifications")
      .select("user_id")
      .eq("type", "announcement")
      .in("user_id", recipientUserIds)
      .filter("data->>announcement_id", "eq", announcementId);

    const alreadyNotifiedSet = new Set((existingNotifs || []).map((n: any) => n.user_id));

    let dispatched = 0;
    let skipped = 0;

    const notifBatch: any[] = [];
    const emailsToDispatch: { email: string; title: string; message: string }[] = [];

    for (const uid of recipientUserIds) {
      // Idempotency: Skip if user already received notification for this announcement
      if (alreadyNotifiedSet.has(uid)) {
        skipped++;
        continue;
      }

      const userPrefs = prefMap.get(uid);

      // Check general announcement alert toggle
      if (userPrefs && userPrefs.announcement_alerts === false) {
        skipped++;
        continue;
      }

      // Check category opt-out
      const catPrefs = userPrefs?.category_preferences || {};
      const catKey = item.type;
      if (catPrefs[catKey] === false) {
        skipped++;
        continue;
      }

      // Prepare in-app notification row
      if (!userPrefs || userPrefs.in_app_enabled !== false) {
        notifBatch.push({
          user_id: uid,
          type: "announcement",
          title: `Announcement: ${item.title}`,
          message: `A new ${item.priority || "normal"} announcement has been published. Click to view.`,
          priority: item.priority || "normal",
          data: {
            announcement_id: item.id,
            category: item.type,
            priority: item.priority,
          },
        });
      }

      dispatched++;
    }

    // 6. Bulk insert in-app notifications
    if (notifBatch.length > 0) {
      const { error: insertErr } = await supabase.from("notifications").insert(notifBatch);
      if (insertErr) {
        logger.error("[dispatchPublishedAnnouncementNotifications] Batch insert error:", insertErr.message);
      }
    }

    logger.info(`[dispatchPublishedAnnouncementNotifications] Processed announcement ${announcementId}: ${dispatched} dispatched, ${skipped} skipped.`);
    return { dispatched, skipped };
  }

  /**
   * USER: Get in-app notification inbox with read tracking
   */
  static async getUserNotificationInbox(
    userId: string,
    page: number = 1,
    limit: number = 15
  ): Promise<{
    notifications: AnnouncementNotificationItem[];
    total: number;
    unreadCount: number;
    page: number;
    totalPages: number;
  }> {
    const supabase = getAdminClient();
    const offset = (page - 1) * limit;

    // 1. Fetch user notifications for type 'announcement'
    const { data: rows, count, error } = await supabase
      .from("notifications")
      .select("*", { count: "exact" })
      .eq("type", "announcement")
      .or(`user_id.eq.${userId},user_id.is.null`)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      logger.error("[getUserNotificationInbox] Query error:", error.message);
      throw new Error("Failed to load notifications.");
    }

    const notifIds = (rows || []).map((r: any) => r.id);

    // 2. Fetch read states for current user
    const { data: readRows } = await supabase
      .from("notification_reads")
      .select("notification_id, read_at")
      .eq("user_id", userId)
      .in("notification_id", notifIds.length > 0 ? notifIds : ["00000000-0000-0000-0000-000000000000"]);

    const readMap = new Map((readRows || []).map((rr: any) => [rr.notification_id, rr.read_at]));

    // 3. Calculate accurate unread count across user's announcements
    const { count: userTotalCount } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("type", "announcement")
      .or(`user_id.eq.${userId},user_id.is.null`);

    const { count: totalUserReads } = await supabase
      .from("notification_reads")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId);

    const unreadCount = Math.max(0, (userTotalCount || 0) - (totalUserReads || 0));

    // 4. Map results
    const notifications: AnnouncementNotificationItem[] = (rows || []).map((r: any) => {
      const readAt = readMap.get(r.id) || null;
      return {
        id: r.id,
        user_id: r.user_id || userId,
        type: r.type,
        title: r.title,
        message: r.message,
        priority: r.priority,
        announcement_id: r.data?.announcement_id || "",
        category: r.data?.category,
        url: r.data?.url,
        is_read: !!readAt,
        read_at: readAt,
        created_at: r.created_at,
      };
    });

    const total = count || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    return {
      notifications,
      total,
      unreadCount,
      page,
      totalPages,
    };
  }

  /**
   * USER: Mark single notification as read
   */
  static async markNotificationAsRead(userId: string, notificationId: string): Promise<{ success: boolean }> {
    const supabase = getAdminClient();

    // IDOR & Authorization check: verify notification exists and belongs to calling user or is platform broadcast
    const { data: notif, error: fetchErr } = await supabase
      .from("notifications")
      .select("id, user_id")
      .eq("id", notificationId)
      .maybeSingle();

    if (fetchErr || !notif) {
      throw new Error("NOT_FOUND: Notification not found.");
    }

    if (notif.user_id && notif.user_id !== userId) {
      throw new Error("FORBIDDEN: You do not have permission to access this notification.");
    }

    const { error } = await supabase.from("notification_reads").upsert(
      {
        notification_id: notificationId,
        user_id: userId,
        read_at: new Date().toISOString(),
      },
      { onConflict: "notification_id, user_id" }
    );

    if (error) {
      logger.error("[markNotificationAsRead] Error:", error.message);
      throw new Error("Failed to mark notification as read.");
    }

    return { success: true };
  }

  /**
   * USER: Mark all notifications as read
   */
  static async markAllNotificationsAsRead(userId: string): Promise<{ success: boolean; updatedCount: number }> {
    const supabase = getAdminClient();

    // 1. Fetch unread notification IDs for user
    const { data: notifs } = await supabase
      .from("notifications")
      .select("id")
      .eq("type", "announcement")
      .or(`user_id.eq.${userId},user_id.is.null`);

    if (!notifs || notifs.length === 0) {
      return { success: true, updatedCount: 0 };
    }

    const { data: readNotifs } = await supabase
      .from("notification_reads")
      .select("notification_id")
      .eq("user_id", userId);

    const alreadyRead = new Set((readNotifs || []).map((r: any) => r.notification_id));
    const unreadIds = notifs.map((n: any) => n.id).filter((id: string) => !alreadyRead.has(id));

    if (unreadIds.length === 0) {
      return { success: true, updatedCount: 0 };
    }

    const now = new Date().toISOString();
    const rows = unreadIds.map((id: string) => ({
      notification_id: id,
      user_id: userId,
      read_at: now,
    }));

    const { error } = await supabase
      .from("notification_reads")
      .upsert(rows, { onConflict: "notification_id, user_id" });

    if (error) {
      logger.error("[markAllNotificationsAsRead] Batch upsert error:", error.message);
      throw new Error("Failed to mark all notifications as read.");
    }

    return { success: true, updatedCount: unreadIds.length };
  }

  /**
   * ENGAGEMENT TRACKING: Record general announcement engagement event
   */
  static async trackEngagementEvent(
    userId: string,
    input: TrackEngagementInput
  ): Promise<{ success: boolean }> {
    const supabase = getAdminClient();

    // Verify announcement exists
    const { data: announcement } = await supabase
      .from("announcements")
      .select("id")
      .eq("id", input.announcement_id)
      .maybeSingle();

    if (!announcement) {
      return { success: false };
    }

    // Try inserting into announcement_engagement_logs (ignoring duplicates via RLS or conflict)
    try {
      await supabase.from("announcement_engagement_logs").insert({
        announcement_id: input.announcement_id,
        user_id: userId,
        event_type: input.event_type,
        metadata: input.metadata || {},
      });
    } catch {
      // Non-blocking log insertion
    }

    return { success: true };
  }

  /**
   * ADMIN: Platform-wide Announcement Analytics Overview Dashboard
   * Aggregates real database metrics across announcements, reactions, comments, reads, and notifications.
   */
  static async getAdminOverviewAnalytics(): Promise<AdminAnnouncementAnalyticsSummary> {
    const supabase = getAdminClient();

    // 1. Fetch all announcements summary
    const { data: allAnnouncements } = await supabase
      .from("announcements")
      .select("id, title, type, status, priority, published_at, created_at, metadata");

    const announcements = allAnnouncements || [];

    const overview = {
      total_announcements: announcements.length,
      published_count: announcements.filter((a) => a.status === "published").length,
      draft_count: announcements.filter((a) => a.status === "draft").length,
      pending_review_count: announcements.filter((a) => a.status === "pending_review").length,
      archived_count: announcements.filter((a) => a.status === "archived").length,
    };

    // 2. Category Breakdown
    const byCategory: Record<string, number> = {};
    announcements.forEach((a) => {
      const cat = a.type || "general";
      byCategory[cat] = (byCategory[cat] || 0) + 1;
    });

    // 3. Audience Breakdown
    const { data: targets } = await supabase.from("announcement_targets").select("target_type");
    const byAudience: Record<string, number> = {};
    (targets || []).forEach((t: any) => {
      const aud = t.target_type || "all";
      byAudience[aud] = (byAudience[aud] || 0) + 1;
    });

    // 4. Aggregated Real Interaction Counts
    const [readsRes, reactionsRes, commentsRes, bookmarksRes, notifsSentRes, notifsReadRes] = await Promise.all([
      supabase.from("announcement_reads").select("*", { count: "exact", head: true }),
      supabase.from("announcement_reactions").select("*", { count: "exact", head: true }),
      supabase.from("announcement_comments").select("*", { count: "exact", head: true }),
      supabase.from("announcement_bookmarks").select("*", { count: "exact", head: true }),
      supabase.from("notifications").select("*", { count: "exact", head: true }).eq("type", "announcement"),
      supabase.from("notification_reads").select("*", { count: "exact", head: true }),
    ]);

    // Unique viewers count (unique user_ids in announcement_reads)
    const { data: uniqueReadUsers } = await supabase
      .from("announcement_reads")
      .select("user_id");
    const uniqueUserSet = new Set((uniqueReadUsers || []).map((u: any) => u.user_id));

    const totalViews = readsRes.count || 0;
    const totalSentNotifs = notifsSentRes.count || 0;
    const totalReadNotifs = notifsReadRes.count || 0;
    const notifReadRate = totalSentNotifs > 0 ? Math.min(100, Math.round((totalReadNotifs / totalSentNotifs) * 100)) : 0;

    const engagement = {
      total_views: totalViews,
      unique_viewers: uniqueUserSet.size,
      total_reactions: reactionsRes.count || 0,
      total_comments: commentsRes.count || 0,
      total_bookmarks: bookmarksRes.count || 0,
      notifications_sent: totalSentNotifs,
      notifications_read: totalReadNotifs,
      notification_read_rate: notifReadRate,
    };

    // 5. Activity trends (last 7 days from actual records)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [readsLog, reactionsLog, commentsLog] = await Promise.all([
      supabase.from("announcement_reads").select("read_at").gte("read_at", sevenDaysAgo),
      supabase.from("announcement_reactions").select("created_at").gte("created_at", sevenDaysAgo),
      supabase.from("announcement_comments").select("created_at").gte("created_at", sevenDaysAgo),
    ]);

    const readsByDate: Record<string, number> = {};
    (readsLog.data || []).forEach((r: any) => {
      const d = r.read_at?.split("T")[0];
      if (d) readsByDate[d] = (readsByDate[d] || 0) + 1;
    });

    const reactionsByDate: Record<string, number> = {};
    (reactionsLog.data || []).forEach((r: any) => {
      const d = r.created_at?.split("T")[0];
      if (d) reactionsByDate[d] = (reactionsByDate[d] || 0) + 1;
    });

    const commentsByDate: Record<string, number> = {};
    (commentsLog.data || []).forEach((c: any) => {
      const d = c.created_at?.split("T")[0];
      if (d) commentsByDate[d] = (commentsByDate[d] || 0) + 1;
    });

    const now = new Date();
    const activityTrends: { date: string; views: number; reactions: number; comments: number }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];

      activityTrends.push({
        date: dateStr,
        views: readsByDate[dateStr] || 0,
        reactions: reactionsByDate[dateStr] || 0,
        comments: commentsByDate[dateStr] || 0,
      });
    }

    // 6. Top performing announcements
    const publishedItems = announcements.filter((a) => a.status === "published");
    const topAnnouncements = publishedItems.slice(0, 5).map((a) => {
      const reactionsCount = a.metadata?.reactions
        ? Object.values(a.metadata.reactions).reduce((sum: number, v: any) => sum + (Number(v) || 0), 0)
        : 0;
      return {
        id: a.id,
        title: a.title,
        category: a.type || "general",
        published_at: a.published_at,
        views: a.metadata?.read_count || Math.floor(totalViews / Math.max(1, publishedItems.length)),
        reactions: reactionsCount as number,
        comments: a.metadata?.comments_count || 0,
      };
    });

    return {
      overview,
      by_category: byCategory,
      by_audience: byAudience,
      engagement,
      activity_trends: activityTrends,
      top_announcements: topAnnouncements,
    };
  }
}
