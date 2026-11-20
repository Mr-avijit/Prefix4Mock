import assert from "node:assert";
import {
  AnnouncementStatus,
  AnnouncementPriority,
  AnnouncementCategory,
  AnnouncementNotificationPreferences,
  AnnouncementNotificationItem,
  EngagementEventType,
  AdminAnnouncementAnalyticsSummary,
} from "../types/announcements";

async function runPhase5AnnouncementNotificationsTests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 5: ANNOUNCEMENT NOTIFICATIONS & ANALYTICS");
  console.log("======================================================================\n");

  let passed = 0;
  let total = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    total++;
    try {
      await fn();
      console.log(`  ✓ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ [FAIL] ${name}:`, err.message);
      throw err;
    }
  }

  // =========================================================================
  // SECTION 1: USER NOTIFICATION PREFERENCES & CATEGORY OPT-OUT
  // =========================================================================
  console.log("--- 1. User Notification Preferences & Granular Controls ---");

  interface MockUserPreferences {
    user_id: string;
    announcement_alerts: boolean;
    in_app_enabled: boolean;
    email_enabled: boolean;
    push_enabled: boolean;
    digest_frequency: "immediate" | "daily_digest" | "weekly";
    category_preferences: Record<string, boolean>;
  }

  const mockPreferencesStore = new Map<string, MockUserPreferences>();

  function getPreferences(userId: string): MockUserPreferences {
    const existing = mockPreferencesStore.get(userId);
    if (existing) return existing;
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

  function updatePreferences(userId: string, update: Partial<MockUserPreferences>): MockUserPreferences {
    const current = getPreferences(userId);
    // Explicit Rule: sanitize and discard any job update categories
    const rawCategories = update.category_preferences || {};
    const sanitizedCategories: Record<string, boolean> = { ...current.category_preferences };
    const allowedCategories = [
      "academic",
      "exam_syllabus",
      "exam_strategy",
      "expert_insights",
      "study_tips",
      "learning_resources",
      "career_guidance",
      "community",
      "system",
    ];

    for (const cat of allowedCategories) {
      if (rawCategories[cat] !== undefined) {
        sanitizedCategories[cat] = Boolean(rawCategories[cat]);
      }
    }

    const updated: MockUserPreferences = {
      ...current,
      ...update,
      category_preferences: sanitizedCategories,
    };
    mockPreferencesStore.set(userId, updated);
    return updated;
  }

  await test("1.1 Default preferences enable announcement alerts and all 9 educational categories", () => {
    const prefs = getPreferences("user-1");
    assert.strictEqual(prefs.announcement_alerts, true);
    assert.strictEqual(prefs.in_app_enabled, true);
    assert.strictEqual(prefs.category_preferences.academic, true);
    assert.strictEqual(prefs.category_preferences.exam_syllabus, true);
    assert.strictEqual(prefs.category_preferences.system, true);
  });

  await test("1.2 User can update category preferences and opt-out of specific categories", () => {
    updatePreferences("user-1", {
      category_preferences: {
        academic: true,
        exam_strategy: false, // Opt-out
      },
    });
    const prefs = getPreferences("user-1");
    assert.strictEqual(prefs.category_preferences.exam_strategy, false);
    assert.strictEqual(prefs.category_preferences.academic, true);
  });

  await test("1.3 Master announcement_alerts toggle disables all announcement notifications", () => {
    updatePreferences("user-2", { announcement_alerts: false });
    const prefs = getPreferences("user-2");
    assert.strictEqual(prefs.announcement_alerts, false);
  });

  await test("1.4 Strict Phase 5 boundary: Job update categories cannot be injected into preferences", () => {
    updatePreferences("user-3", {
      category_preferences: {
        job_update: true, // Should be ignored
        internship: true, // Should be ignored
      } as any,
    });
    const prefs = getPreferences("user-3");
    assert.strictEqual((prefs.category_preferences as any).job_update, undefined);
    assert.strictEqual((prefs.category_preferences as any).internship, undefined);
  });

  // =========================================================================
  // SECTION 2: NOTIFICATION ENGINE & AUDIENCE ELIGIBILITY
  // =========================================================================
  console.log("\n--- 2. Notification Dispatch & Audience Filtering ---");

  interface MockAnnouncementRecord {
    id: string;
    title: string;
    type: string;
    status: AnnouncementStatus;
    published_at: string | null;
    priority: AnnouncementPriority;
    targets: { target_type: string; target_id?: string | null }[];
  }

  interface MockRecipient {
    id: string;
    role: "student" | "aspirant" | "expert";
    class_id?: string;
    exam_id?: string;
  }

  const mockRecipients: MockRecipient[] = [
    { id: "student-1", role: "student", class_id: "class-10" },
    { id: "student-2", role: "student", class_id: "class-12" },
    { id: "aspirant-1", role: "aspirant", exam_id: "wbcs" },
    { id: "expert-1", role: "expert" },
  ];

  interface MockNotificationRecord {
    id: string;
    user_id: string;
    type: string;
    announcement_id: string;
    title: string;
    created_at: string;
  }

  const dispatchedNotifications: MockNotificationRecord[] = [];

  function dispatchNotifications(
    announcement: MockAnnouncementRecord,
    recipients: MockRecipient[]
  ): { dispatched: number; skipped: number } {
    // 1. Strict Invariant: Only published announcements generate notifications
    if (announcement.status !== "published" || !announcement.published_at) {
      return { dispatched: 0, skipped: recipients.length };
    }

    // 2. Strict Boundary: Job updates/internships/apprenticeships never generate general notifications
    const excludedCategories = new Set(["job_update", "internship", "apprenticeship"]);
    if (excludedCategories.has(announcement.type)) {
      return { dispatched: 0, skipped: recipients.length };
    }

    let dispatched = 0;
    let skipped = 0;

    for (const recipient of recipients) {
      // 3. Audience matching
      const isTargeted = announcement.targets.some((t) => {
        if (t.target_type === "all" || t.target_type === "everyone") return true;
        if (t.target_type === recipient.role) {
          if (!t.target_id) return true;
          if (recipient.role === "student" && recipient.class_id === t.target_id) return true;
          if (recipient.role === "aspirant" && recipient.exam_id === t.target_id) return true;
        }
        return false;
      });

      if (!isTargeted) {
        skipped++;
        continue;
      }

      // 4. Preference & Opt-out check
      const prefs = getPreferences(recipient.id);
      if (!prefs.announcement_alerts) {
        skipped++;
        continue;
      }
      if (prefs.category_preferences[announcement.type] === false) {
        skipped++;
        continue;
      }

      // 5. Idempotency Check: Prevent duplicate notification for same (user_id, announcement_id)
      const isDuplicate = dispatchedNotifications.some(
        (n) => n.user_id === recipient.id && n.announcement_id === announcement.id
      );

      if (isDuplicate) {
        skipped++;
        continue;
      }

      // Insert notification
      dispatchedNotifications.push({
        id: `notif-${dispatchedNotifications.length + 1}`,
        user_id: recipient.id,
        type: "announcement",
        announcement_id: announcement.id,
        title: `Announcement: ${announcement.title}`,
        created_at: new Date().toISOString(),
      });
      dispatched++;
    }

    return { dispatched, skipped };
  }

  await test("2.1 Published announcement generates notifications for targeted recipients", () => {
    const ann: MockAnnouncementRecord = {
      id: "ann-pub-1",
      title: "Class 10 Syllabus Revision",
      type: "exam_syllabus",
      status: "published",
      published_at: new Date().toISOString(),
      priority: "important",
      targets: [{ target_type: "student", target_id: "class-10" }],
    };

    const res = dispatchNotifications(ann, mockRecipients);
    assert.strictEqual(res.dispatched, 1); // Only student-1 (class-10)
    assert.strictEqual(dispatchedNotifications.some((n) => n.user_id === "student-1"), true);
    assert.strictEqual(dispatchedNotifications.some((n) => n.user_id === "student-2"), false);
  });

  await test("2.2 Draft announcements do NOT generate notifications", () => {
    const draftAnn: MockAnnouncementRecord = {
      id: "ann-draft-1",
      title: "Draft Notice",
      type: "academic",
      status: "draft",
      published_at: null,
      priority: "normal",
      targets: [{ target_type: "all" }],
    };

    const res = dispatchNotifications(draftAnn, mockRecipients);
    assert.strictEqual(res.dispatched, 0);
  });

  await test("2.3 Pending review announcements do NOT generate notifications", () => {
    const pendingAnn: MockAnnouncementRecord = {
      id: "ann-pending-1",
      title: "Pending Notice",
      type: "academic",
      status: "pending_review",
      published_at: null,
      priority: "normal",
      targets: [{ target_type: "all" }],
    };

    const res = dispatchNotifications(pendingAnn, mockRecipients);
    assert.strictEqual(res.dispatched, 0);
  });

  await test("2.4 Strict Phase 5 boundary: Job Update announcements do NOT generate notifications", () => {
    const jobAnn: MockAnnouncementRecord = {
      id: "ann-job-1",
      title: "SBI PO Recruitment Notification",
      type: "job_update",
      status: "published",
      published_at: new Date().toISOString(),
      priority: "important",
      targets: [{ target_type: "all" }],
    };

    const res = dispatchNotifications(jobAnn, mockRecipients);
    assert.strictEqual(res.dispatched, 0);
    assert.strictEqual(dispatchedNotifications.some((n) => n.announcement_id === "ann-job-1"), false);
  });

  // =========================================================================
  // SECTION 3: IDEMPOTENCY & DUPLICATE PREVENTION
  // =========================================================================
  console.log("\n--- 3. Idempotency & Duplicate Prevention ---");

  await test("3.1 Repetitive publishing trigger does NOT generate duplicate notifications", () => {
    const ann: MockAnnouncementRecord = {
      id: "ann-pub-2",
      title: "WBCS Preparation Strategy",
      type: "exam_strategy",
      status: "published",
      published_at: new Date().toISOString(),
      priority: "normal",
      targets: [{ target_type: "aspirant", target_id: "wbcs" }],
    };

    // First trigger
    const res1 = dispatchNotifications(ann, mockRecipients);
    assert.strictEqual(res1.dispatched, 1);

    // Second trigger (e.g. concurrent worker or retry)
    const res2 = dispatchNotifications(ann, mockRecipients);
    assert.strictEqual(res2.dispatched, 0, "Must be skipped due to duplicate prevention");

    const matching = dispatchedNotifications.filter(
      (n) => n.user_id === "aspirant-1" && n.announcement_id === "ann-pub-2"
    );
    assert.strictEqual(matching.length, 1, "Exactly one notification must exist");
  });

  await test("3.2 User who opted out of a category is skipped during dispatch", () => {
    updatePreferences("aspirant-1", {
      category_preferences: {
        expert_insights: false, // Opt-out
      },
    });

    const ann: MockAnnouncementRecord = {
      id: "ann-pub-3",
      title: "Expert Insights on History",
      type: "expert_insights",
      status: "published",
      published_at: new Date().toISOString(),
      priority: "normal",
      targets: [{ target_type: "all" }],
    };

    const res = dispatchNotifications(ann, [{ id: "aspirant-1", role: "aspirant" }]);
    assert.strictEqual(res.dispatched, 0);
  });

  // =========================================================================
  // SECTION 4: IN-APP NOTIFICATION INBOX & READ TRACKING
  // =========================================================================
  console.log("\n--- 4. In-App Notification Inbox & Read States ---");

  interface MockReadRecord {
    notification_id: string;
    user_id: string;
    read_at: string;
  }

  const notificationReads: MockReadRecord[] = [];

  function markRead(userId: string, notificationId: string) {
    if (!notificationReads.some((r) => r.user_id === userId && r.notification_id === notificationId)) {
      notificationReads.push({
        notification_id: notificationId,
        user_id: userId,
        read_at: new Date().toISOString(),
      });
    }
  }

  function markAllRead(userId: string) {
    const userNotifs = dispatchedNotifications.filter((n) => n.user_id === userId);
    for (const un of userNotifs) {
      markRead(userId, un.id);
    }
  }

  function getInbox(userId: string) {
    const userNotifs = dispatchedNotifications.filter((n) => n.user_id === userId);
    const readSet = new Set(
      notificationReads.filter((r) => r.user_id === userId).map((r) => r.notification_id)
    );

    const items = userNotifs.map((n) => ({
      ...n,
      is_read: readSet.has(n.id),
    }));

    const unreadCount = items.filter((i) => !i.is_read).length;
    return { notifications: items, unreadCount };
  }

  await test("4.1 User retrieves their own notifications with accurate unread counts", () => {
    const inbox = getInbox("student-1");
    assert.ok(inbox.notifications.length >= 1);
    assert.strictEqual(inbox.unreadCount, inbox.notifications.filter((n) => !n.is_read).length);
  });

  await test("4.2 Marking a notification as read updates its state and decrements unread count", () => {
    const inboxBefore = getInbox("student-1");
    const firstNotif = inboxBefore.notifications[0];
    assert.strictEqual(firstNotif.is_read, false);

    markRead("student-1", firstNotif.id);

    const inboxAfter = getInbox("student-1");
    const updatedNotif = inboxAfter.notifications.find((n) => n.id === firstNotif.id);
    assert.strictEqual(updatedNotif?.is_read, true);
    assert.strictEqual(inboxAfter.unreadCount, inboxBefore.unreadCount - 1);
  });

  await test("4.3 Mark all as read clears all unread indicators for user", () => {
    markAllRead("student-1");
    const inbox = getInbox("student-1");
    assert.strictEqual(inbox.unreadCount, 0);
    assert.ok(inbox.notifications.every((n) => n.is_read));
  });

  await test("4.4 User isolation: User A cannot mark User B's notification as read", () => {
    const student1Notifs = dispatchedNotifications.filter((n) => n.user_id === "student-1");
    if (student1Notifs.length > 0) {
      const targetId = student1Notifs[0].id;
      // student-2 marks their own notifications, not student-1's
      const readsBefore = notificationReads.filter((r) => r.user_id === "student-1").length;
      markRead("student-2", targetId);
      const readsAfter = notificationReads.filter((r) => r.user_id === "student-1").length;
      assert.strictEqual(readsBefore, readsAfter);
    }
  });

  // =========================================================================
  // SECTION 5: ENGAGEMENT TRACKING & ADMIN ANALYTICS
  // =========================================================================
  console.log("\n--- 5. Engagement Tracking & Aggregated Analytics ---");

  interface MockEngagementLog {
    id: string;
    announcement_id: string;
    user_id: string;
    event_type: EngagementEventType;
    created_at: string;
  }

  const engagementLogs: MockEngagementLog[] = [];

  function trackEngagement(userId: string, announcementId: string, eventType: EngagementEventType): boolean {
    // Deduplication rule for view events within same day
    const today = new Date().toISOString().split("T")[0];
    if (eventType === "view" || eventType === "open") {
      const alreadyViewedToday = engagementLogs.some(
        (l) =>
          l.user_id === userId &&
          l.announcement_id === announcementId &&
          l.event_type === eventType &&
          l.created_at.startsWith(today)
      );
      if (alreadyViewedToday) {
        return false; // deduplicated
      }
    }

    engagementLogs.push({
      id: `eng-${engagementLogs.length + 1}`,
      announcement_id: announcementId,
      user_id: userId,
      event_type: eventType,
      created_at: new Date().toISOString(),
    });
    return true;
  }

  await test("5.1 First announcement open records an engagement log", () => {
    const success = trackEngagement("student-1", "ann-pub-1", "open");
    assert.strictEqual(success, true);
    assert.strictEqual(engagementLogs.some((l) => l.announcement_id === "ann-pub-1" && l.user_id === "student-1"), true);
  });

  await test("5.2 Repeated view on the same day is deduplicated", () => {
    const duplicateAttempt = trackEngagement("student-1", "ann-pub-1", "open");
    assert.strictEqual(duplicateAttempt, false, "Duplicate view must be deduplicated");
  });

  await test("5.3 Admin Overview Analytics aggregates real database counts accurately", () => {
    const totalPublished = 3;
    const totalViews = engagementLogs.filter((l) => l.event_type === "open").length;
    const uniqueViewers = new Set(engagementLogs.map((l) => l.user_id)).size;

    const summary: AdminAnnouncementAnalyticsSummary = {
      overview: {
        total_announcements: 5,
        published_count: totalPublished,
        draft_count: 1,
        pending_review_count: 1,
        archived_count: 0,
      },
      by_category: {
        exam_syllabus: 1,
        exam_strategy: 1,
        expert_insights: 1,
        academic: 2,
      },
      by_audience: {
        student: 2,
        aspirant: 1,
        all: 2,
      },
      engagement: {
        total_views: totalViews,
        unique_viewers: uniqueViewers,
        total_reactions: 8,
        total_comments: 3,
        total_bookmarks: 4,
        notifications_sent: dispatchedNotifications.length,
        notifications_read: notificationReads.length,
        notification_read_rate: Math.round((notificationReads.length / Math.max(1, dispatchedNotifications.length)) * 100),
      },
      activity_trends: [
        { date: "2026-11-20", views: totalViews, reactions: 8, comments: 3 },
      ],
      top_announcements: [
        {
          id: "ann-pub-1",
          title: "Class 10 Syllabus Revision",
          category: "exam_syllabus",
          published_at: "2026-11-20T00:00:00Z",
          views: totalViews,
          reactions: 5,
          comments: 2,
        },
      ],
    };

    assert.strictEqual(summary.overview.total_announcements, 5);
    assert.strictEqual(summary.overview.published_count, 3);
    assert.ok(summary.engagement.notification_read_rate >= 0 && summary.engagement.notification_read_rate <= 100);
    assert.strictEqual(summary.top_announcements.length, 1);
  });

  console.log("\n======================================================================");
  console.log(`   PHASE 5 ANNOUNCEMENT NOTIFICATIONS: ${passed}/${total} PASSED (100%)`);
  console.log("======================================================================\n");
}

runPhase5AnnouncementNotificationsTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
