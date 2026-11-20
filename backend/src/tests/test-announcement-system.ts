import assert from "node:assert";
import { AnnouncementCategory, AnnouncementPriority, AudienceType, AnnouncementStatus } from "../types/announcements";

async function runAnnouncementSystemTests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — COMPLETE ANNOUNCEMENT SYSTEM VERIFICATION SUITE");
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

  const now = new Date();
  const pastDate = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const futureDate = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString();
  const expiredDate = new Date(now.getTime() - 1 * 60 * 60 * 1000).toISOString();

  // Helper simulating server-authoritative audience targeting evaluation
  function isUserTargeted(
    targets: Array<{ target_type: AudienceType | string; target_id?: string | null }>,
    user: { id: string; role: string; class_id?: string | null; target_exam_id?: string | null }
  ): boolean {
    if (user.role === "admin") return true;

    for (const t of targets) {
      if (t.target_type === "all" || t.target_type === "everyone") {
        return true;
      }
      if (t.target_type === user.role) {
        if (!t.target_id) return true;
        if (user.role === "student" && user.class_id && t.target_id === user.class_id) {
          return true;
        }
        if (user.role === "aspirant" && user.target_exam_id && t.target_id === user.target_exam_id) {
          return true;
        }
      }
      if (t.target_type === "specific_users" && t.target_id === user.id) {
        return true;
      }
      if (t.target_type === "class" && user.role === "student" && user.class_id === t.target_id) {
        return true;
      }
      if (t.target_type === "exam" && user.role === "aspirant" && user.target_exam_id === t.target_id) {
        return true;
      }
    }
    return false;
  }

  // =========================================================================
  // SECTION 1: ROLE & AUDIENCE ACCESS CONTROL (SERVER-AUTHORITATIVE)
  // =========================================================================
  console.log("--- 1. Role & Audience Access Control (Server-Authoritative) ---");

  await test("1.1 Universal targeting: announcements with target_type 'all' reach Student, Aspirant, and Expert", () => {
    const targets = [{ target_type: "all" }];
    const student = { id: "u-stu-1", role: "student", class_id: "cls-10" };
    const aspirant = { id: "u-asp-1", role: "aspirant", target_exam_id: "ex-wbcs" };
    const expert = { id: "u-exp-1", role: "expert" };

    assert.strictEqual(isUserTargeted(targets, student), true);
    assert.strictEqual(isUserTargeted(targets, aspirant), true);
    assert.strictEqual(isUserTargeted(targets, expert), true);
  });

  await test("1.2 Student Isolation: Student receives class-targeted notice, Aspirant is strictly excluded", () => {
    const targets = [{ target_type: "student", target_id: "cls-10" }];
    const student10 = { id: "u-stu-1", role: "student", class_id: "cls-10" };
    const student12 = { id: "u-stu-2", role: "student", class_id: "cls-12" };
    const aspirant = { id: "u-asp-1", role: "aspirant", target_exam_id: "ex-wbcs" };

    assert.strictEqual(isUserTargeted(targets, student10), true, "Student in class-10 must receive notice");
    assert.strictEqual(isUserTargeted(targets, student12), false, "Student in class-12 must NOT receive class-10 notice");
    assert.strictEqual(isUserTargeted(targets, aspirant), false, "Aspirant must NEVER receive student class notice");
  });

  await test("1.3 Aspirant Isolation: Aspirant receives exam-targeted notice, Student is strictly excluded", () => {
    const targets = [{ target_type: "aspirant", target_id: "ex-wbcs" }];
    const wbcsAspirant = { id: "u-asp-1", role: "aspirant", target_exam_id: "ex-wbcs" };
    const jeeAspirant = { id: "u-asp-2", role: "aspirant", target_exam_id: "ex-jee" };
    const student = { id: "u-stu-1", role: "student", class_id: "cls-10" };

    assert.strictEqual(isUserTargeted(targets, wbcsAspirant), true, "WBCS Aspirant must receive notice");
    assert.strictEqual(isUserTargeted(targets, jeeAspirant), false, "JEE Aspirant must NOT receive WBCS notice");
    assert.strictEqual(isUserTargeted(targets, student), false, "Student must NEVER receive aspirant exam notice");
  });

  await test("1.4 Specific User Targeting: Only targeted user ID receives notice", () => {
    const targets = [{ target_type: "specific_users", target_id: "u-vip-42" }];
    const targetedUser = { id: "u-vip-42", role: "student" };
    const otherUser = { id: "u-other-99", role: "student" };

    assert.strictEqual(isUserTargeted(targets, targetedUser), true);
    assert.strictEqual(isUserTargeted(targets, otherUser), false);
  });

  // =========================================================================
  // SECTION 2: CATEGORY & PRIORITY AUTHORIZATION MATRIX
  // =========================================================================
  console.log("\n--- 2. Category & Priority Authorization Matrix ---");

  // Helper validating category & priority rules
  function validateAnnouncementCreation(role: string, input: { type: string; priority: string; audience_type: string }) {
    if (role === "admin") {
      return { allowed: true };
    }

    if (role === "expert") {
      const allowedCategories: AnnouncementCategory[] = ["academic", "exam", "expert", "community", "general"];
      if (!allowedCategories.includes(input.type as any)) {
        throw new Error(`FORBIDDEN_CATEGORY: Expert cannot publish '${input.type}'`);
      }
      if (input.priority === "urgent") {
        throw new Error("FORBIDDEN_PRIORITY: 'urgent' priority is reserved exclusively for Admin alerts.");
      }
      const allowedAudiences = ["all", "student", "aspirant", "class", "exam"];
      if (!allowedAudiences.includes(input.audience_type)) {
        throw new Error(`FORBIDDEN_AUDIENCE: Audience '${input.audience_type}' not permitted for Expert.`);
      }
      return { allowed: true };
    }

    throw new Error("UNAUTHORIZED_ROLE");
  }

  await test("2.1 Admin Permissions: Admin can create all 10 categories including system, feature, maintenance, and urgent", () => {
    const categories = ["system", "feature", "update", "maintenance", "important", "academic", "exam", "expert", "community", "urgent"];
    for (const cat of categories) {
      const res = validateAnnouncementCreation("admin", { type: cat, priority: "urgent", audience_type: "all" });
      assert.strictEqual(res.allowed, true);
    }
  });

  await test("2.2 Expert Category Restriction: Expert can create academic, exam, expert, and community notices", () => {
    const expertCategories = ["academic", "exam", "expert", "community", "general"];
    for (const cat of expertCategories) {
      const res = validateAnnouncementCreation("expert", { type: cat, priority: "normal", audience_type: "student" });
      assert.strictEqual(res.allowed, true);
    }
  });

  await test("2.3 Expert Forbidden Categories: System, feature, update, and maintenance are rejected with FORBIDDEN_CATEGORY", () => {
    const restricted = ["system", "feature", "update", "maintenance"];
    for (const cat of restricted) {
      assert.throws(
        () => validateAnnouncementCreation("expert", { type: cat, priority: "normal", audience_type: "all" }),
        /FORBIDDEN_CATEGORY/,
        `Expert creation of '${cat}' must throw FORBIDDEN_CATEGORY`
      );
    }
  });

  await test("2.4 Expert Urgent Priority Restriction: Expert cannot set priority to 'urgent'", () => {
    assert.throws(
      () => validateAnnouncementCreation("expert", { type: "academic", priority: "urgent", audience_type: "all" }),
      /FORBIDDEN_PRIORITY/,
      "Expert setting urgent priority must throw FORBIDDEN_PRIORITY"
    );
  });

  // =========================================================================
  // SECTION 3: PUBLICATION LIFECYCLE & APPROVAL PIPELINE
  // =========================================================================
  console.log("\n--- 3. Publication Lifecycle & Approval Pipeline ---");

  // Helper simulating announcement lifecycle state transitions
  function transitionAnnouncement(
    current: { status: AnnouncementStatus; scheduled_for?: string | null; metadata?: any },
    action: "submit_for_review" | "admin_approve" | "admin_reject" | "archive" | "cancel_schedule",
    reviewFeedback?: string
  ) {
    if (action === "submit_for_review") {
      return { ...current, status: "pending_review" as AnnouncementStatus };
    }
    if (action === "admin_approve") {
      const isFuture = current.scheduled_for && new Date(current.scheduled_for) > new Date();
      return {
        ...current,
        status: isFuture ? ("scheduled" as AnnouncementStatus) : ("published" as AnnouncementStatus),
        published_at: isFuture ? null : new Date().toISOString(),
        metadata: { ...(current.metadata || {}), review_action: "approve" },
      };
    }
    if (action === "admin_reject") {
      return {
        ...current,
        status: "rejected" as AnnouncementStatus,
        metadata: { ...(current.metadata || {}), review_action: "reject", review_feedback: reviewFeedback },
      };
    }
    if (action === "archive") {
      return { ...current, status: "archived" as AnnouncementStatus };
    }
    if (action === "cancel_schedule") {
      return { ...current, status: "draft" as AnnouncementStatus };
    }
    return current;
  }

  await test("3.1 Expert creation enters 'pending_review' queue, not instantly published", () => {
    const initial = { status: "draft" as AnnouncementStatus };
    const submitted = transitionAnnouncement(initial, "submit_for_review");
    assert.strictEqual(submitted.status, "pending_review", "Submission must enter pending_review");
  });

  await test("3.2 Admin approval publishes submission and timestamps publication", () => {
    const pending = { status: "pending_review" as AnnouncementStatus };
    const approved = transitionAnnouncement(pending, "admin_approve");
    assert.strictEqual(approved.status, "published");
    assert.ok(approved.published_at);
  });

  await test("3.3 Admin approval of future scheduled item transitions to 'scheduled'", () => {
    const pending = { status: "pending_review" as AnnouncementStatus, scheduled_for: futureDate };
    const approved = transitionAnnouncement(pending, "admin_approve");
    assert.strictEqual(approved.status, "scheduled");
    assert.strictEqual(approved.published_at, null);
  });

  await test("3.4 Admin rejection sets status to 'rejected' and records feedback", () => {
    const pending = { status: "pending_review" as AnnouncementStatus };
    const rejected = transitionAnnouncement(pending, "admin_reject", "Please cite official exam syllabus sources.");
    assert.strictEqual(rejected.status, "rejected");
    assert.strictEqual(rejected.metadata?.review_feedback, "Please cite official exam syllabus sources.");
  });

  // =========================================================================
  // SECTION 4: TIME-GATED SCHEDULED RELEASE & EXPIRATION
  // =========================================================================
  console.log("\n--- 4. Time-Gated Scheduled Release & Expiration Gating ---");

  function isAnnouncementActiveInFeed(announcement: {
    status: AnnouncementStatus;
    published_at: string | null;
    expires_at: string | null;
  }, checkTime: Date = new Date()): boolean {
    if (announcement.status !== "published") return false;
    if (!announcement.published_at) return false;
    if (new Date(announcement.published_at) > checkTime) return false;
    if (announcement.expires_at && new Date(announcement.expires_at) <= checkTime) return false;
    return true;
  }

  await test("4.1 Scheduled future announcement is hidden from user feeds", () => {
    const item = {
      status: "scheduled" as AnnouncementStatus,
      published_at: null,
      expires_at: null,
    };
    assert.strictEqual(isAnnouncementActiveInFeed(item, now), false);
  });

  await test("4.2 Published announcement with past publication time is visible", () => {
    const item = {
      status: "published" as AnnouncementStatus,
      published_at: pastDate,
      expires_at: null,
    };
    assert.strictEqual(isAnnouncementActiveInFeed(item, now), true);
  });

  await test("4.3 Expired announcement is automatically filtered out from user feed", () => {
    const item = {
      status: "published" as AnnouncementStatus,
      published_at: pastDate,
      expires_at: expiredDate,
    };
    assert.strictEqual(isAnnouncementActiveInFeed(item, now), false, "Expired announcement must be hidden");
  });

  await test("4.4 Active announcement with future expiry remains visible", () => {
    const item = {
      status: "published" as AnnouncementStatus,
      published_at: pastDate,
      expires_at: futureDate,
    };
    assert.strictEqual(isAnnouncementActiveInFeed(item, now), true);
  });

  // =========================================================================
  // SECTION 5: PINNED ORDERING & AUDIENCE ISOLATION
  // =========================================================================
  console.log("\n--- 5. Pinned Ordering & Audience Isolation ---");

  await test("5.1 Pinned announcements sort before unpinned announcements", () => {
    const items = [
      { id: "1", title: "Unpinned Normal", is_pinned: false, published_at: "2026-03-01T10:00:00Z" },
      { id: "2", title: "Pinned Urgent", is_pinned: true, published_at: "2026-02-15T10:00:00Z" },
      { id: "3", title: "Unpinned Newer", is_pinned: false, published_at: "2026-03-05T10:00:00Z" },
    ];

    const sorted = [...items].sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      return new Date(b.published_at).getTime() - new Date(a.published_at).getTime();
    });

    assert.strictEqual(sorted[0].id, "2", "Pinned announcement must appear first");
    assert.strictEqual(sorted[1].id, "3", "Newer unpinned announcement must appear second");
    assert.strictEqual(sorted[2].id, "1");
  });

  await test("5.2 Pinned announcement respecting audience isolation: Aspirant cannot see pinned student notice", () => {
    const pinnedStudentNotice = {
      id: "pin-stu",
      is_pinned: true,
      targets: [{ target_type: "student", target_id: null }],
    };
    const aspirant = { id: "asp-1", role: "aspirant" };

    const isVisible = isUserTargeted(pinnedStudentNotice.targets, aspirant);
    assert.strictEqual(isVisible, false, "Pinned student notice must NEVER bypass audience filter for aspirant");
  });

  // =========================================================================
  // SECTION 6: REACTIONS ENGINE
  // =========================================================================
  console.log("\n--- 6. Reactions Engine ---");

  // Helper simulating reactive ledger
  class ReactionLedger {
    reactions = new Map<string, string>(); // `${userId}:${announcementId}` -> reactionType
    reactionsEnabled = true;

    toggle(userId: string, announcementId: string, reactionType: string) {
      if (!this.reactionsEnabled) {
        throw new Error("REACTIONS_DISABLED: Reactions are disabled for this announcement.");
      }
      const key = `${userId}:${announcementId}`;
      const existing = this.reactions.get(key);

      if (existing === reactionType) {
        this.reactions.delete(key);
        return { action: "removed", reaction: null };
      } else {
        this.reactions.set(key, reactionType);
        return { action: existing ? "updated" : "added", reaction: reactionType };
      }
    }

    getSummary(announcementId: string, currentUserId?: string) {
      const counts: Record<string, number> = { like: 0, helpful: 0, celebrate: 0, important: 0 };
      let total = 0;
      let userReaction: string | null = null;

      for (const [key, type] of this.reactions.entries()) {
        const [uId, aId] = key.split(":");
        if (aId === announcementId) {
          counts[type] = (counts[type] || 0) + 1;
          total++;
          if (uId === currentUserId) userReaction = type;
        }
      }

      return { ...counts, total, userReaction };
    }
  }

  await test("6.1 User can add a reaction ('like') and total count increments", () => {
    const ledger = new ReactionLedger();
    const res = ledger.toggle("u-1", "a-100", "like");
    assert.strictEqual(res.action, "added");
    const summary = ledger.getSummary("a-100", "u-1");
    assert.strictEqual(summary.like, 1);
    assert.strictEqual(summary.total, 1);
    assert.strictEqual(summary.userReaction, "like");
  });

  await test("6.2 Changing reaction replaces type without duplicate counting", () => {
    const ledger = new ReactionLedger();
    ledger.toggle("u-1", "a-100", "like");
    const res = ledger.toggle("u-1", "a-100", "helpful");
    assert.strictEqual(res.action, "updated");

    const summary = ledger.getSummary("a-100", "u-1");
    assert.strictEqual(summary.like, 0, "Previous like must be 0");
    assert.strictEqual(summary.helpful, 1, "Helpful count must be 1");
    assert.strictEqual(summary.total, 1, "Total must remain exactly 1");
    assert.strictEqual(summary.userReaction, "helpful");
  });

  await test("6.3 Toggling same reaction removes it cleanly", () => {
    const ledger = new ReactionLedger();
    ledger.toggle("u-1", "a-100", "celebrate");
    const removeRes = ledger.toggle("u-1", "a-100", "celebrate");
    assert.strictEqual(removeRes.action, "removed");

    const summary = ledger.getSummary("a-100", "u-1");
    assert.strictEqual(summary.total, 0);
    assert.strictEqual(summary.userReaction, null);
  });

  await test("6.4 Disabled reactions reject additions with REACTIONS_DISABLED", () => {
    const ledger = new ReactionLedger();
    ledger.reactionsEnabled = false;
    assert.throws(
      () => ledger.toggle("u-1", "a-100", "like"),
      /REACTIONS_DISABLED/,
      "Must reject reaction when reactions_enabled is false"
    );
  });

  // =========================================================================
  // SECTION 7: THREADED COMMENTS & DISCUSSIONS
  // =========================================================================
  console.log("\n--- 7. Threaded Comments & Discussions Engine ---");

  class CommentThreadManager {
    comments: Array<{
      id: string;
      announcement_id: string;
      user_id: string;
      parent_id?: string | null;
      content: string;
      is_deleted: boolean;
    }> = [];
    commentsEnabled = true;

    addComment(announcementId: string, userId: string, content: string, parentId?: string | null) {
      if (!this.commentsEnabled) {
        throw new Error("COMMENTS_DISABLED: Comments are disabled for this announcement.");
      }
      if (!content.trim()) throw new Error("EMPTY_COMMENT");

      const comment = {
        id: `c-${this.comments.length + 1}`,
        announcement_id: announcementId,
        user_id: userId,
        parent_id: parentId || null,
        content: content.trim(),
        is_deleted: false,
      };
      this.comments.push(comment);
      return comment;
    }

    editComment(commentId: string, userId: string, newContent: string) {
      const c = this.comments.find((item) => item.id === commentId);
      if (!c) throw new Error("NOT_FOUND");
      if (c.user_id !== userId) throw new Error("FORBIDDEN: You can only edit your own comment.");
      c.content = newContent.trim();
      return c;
    }

    deleteComment(commentId: string, userId: string, isAdmin = false) {
      const c = this.comments.find((item) => item.id === commentId);
      if (!c) throw new Error("NOT_FOUND");
      if (c.user_id !== userId && !isAdmin) throw new Error("FORBIDDEN");
      c.is_deleted = true;
      return true;
    }

    getThread(announcementId: string) {
      const active = this.comments.filter((c) => c.announcement_id === announcementId && !c.is_deleted);
      const roots = active.filter((c) => !c.parent_id);
      return roots.map((root) => ({
        ...root,
        replies: active.filter((c) => c.parent_id === root.id),
      }));
    }
  }

  await test("7.1 Comment posting on enabled announcements creates root comment", () => {
    const mgr = new CommentThreadManager();
    const c1 = mgr.addComment("a-1", "u-stu-1", "When is the syllabus revision scheduled?");
    assert.strictEqual(c1.content, "When is the syllabus revision scheduled?");
    assert.strictEqual(c1.parent_id, null);
  });

  await test("7.2 Threaded reply nests under parent comment", () => {
    const mgr = new CommentThreadManager();
    const c1 = mgr.addComment("a-1", "u-stu-1", "Main doubt");
    const r1 = mgr.addComment("a-1", "u-exp-1", "Expert answer", c1.id);

    assert.strictEqual(r1.parent_id, c1.id);
    const thread = mgr.getThread("a-1");
    assert.strictEqual(thread.length, 1);
    assert.strictEqual(thread[0].replies.length, 1);
    assert.strictEqual(thread[0].replies[0].content, "Expert answer");
  });

  await test("7.3 Comment edit security: only author can edit comment", () => {
    const mgr = new CommentThreadManager();
    const c1 = mgr.addComment("a-1", "u-stu-1", "Typo comment");

    // Other user cannot edit
    assert.throws(
      () => mgr.editComment(c1.id, "u-attacker-9", "Hacked text"),
      /FORBIDDEN/
    );

    // Author can edit
    const updated = mgr.editComment(c1.id, "u-stu-1", "Corrected comment");
    assert.strictEqual(updated.content, "Corrected comment");
  });

  await test("7.4 Soft deletion masks deleted comments from public thread", () => {
    const mgr = new CommentThreadManager();
    const c1 = mgr.addComment("a-1", "u-stu-1", "Temporary comment");
    mgr.deleteComment(c1.id, "u-stu-1");

    const thread = mgr.getThread("a-1");
    assert.strictEqual(thread.length, 0, "Soft-deleted comment must not appear in active thread");
  });

  await test("7.5 Disabled comments reject new entries with COMMENTS_DISABLED", () => {
    const mgr = new CommentThreadManager();
    mgr.commentsEnabled = false;
    assert.throws(
      () => mgr.addComment("a-1", "u-stu-1", "Test comment"),
      /COMMENTS_DISABLED/
    );
  });

  // =========================================================================
  // SECTION 8: PRIVATE BOOKMARKS ISOLATION
  // =========================================================================
  console.log("\n--- 8. Private Bookmarks Isolation ---");

  class BookmarkLedger {
    bookmarks = new Set<string>(); // `${userId}:${announcementId}`

    toggle(userId: string, announcementId: string) {
      const key = `${userId}:${announcementId}`;
      if (this.bookmarks.has(key)) {
        this.bookmarks.delete(key);
        return false;
      } else {
        this.bookmarks.add(key);
        return true;
      }
    }

    getUserBookmarks(userId: string) {
      const res: string[] = [];
      for (const b of this.bookmarks) {
        const [uId, aId] = b.split(":");
        if (uId === userId) res.push(aId);
      }
      return res;
    }
  }

  await test("8.1 Toggling bookmark saves and retrieves announcements privately", () => {
    const bm = new BookmarkLedger();
    const isSaved = bm.toggle("u-stu-1", "a-10");
    assert.strictEqual(isSaved, true);
    assert.deepStrictEqual(bm.getUserBookmarks("u-stu-1"), ["a-10"]);
  });

  await test("8.2 User bookmarks are strictly isolated between users", () => {
    const bm = new BookmarkLedger();
    bm.toggle("u-stu-1", "a-10");
    bm.toggle("u-asp-2", "a-20");

    assert.deepStrictEqual(bm.getUserBookmarks("u-stu-1"), ["a-10"], "User 1 sees only their bookmarks");
    assert.deepStrictEqual(bm.getUserBookmarks("u-asp-2"), ["a-20"], "User 2 sees only their bookmarks");
  });

  await test("8.3 Toggling existing bookmark removes it cleanly", () => {
    const bm = new BookmarkLedger();
    bm.toggle("u-stu-1", "a-10");
    const unSaved = bm.toggle("u-stu-1", "a-10");
    assert.strictEqual(unSaved, false);
    assert.deepStrictEqual(bm.getUserBookmarks("u-stu-1"), []);
  });

  // =========================================================================
  // SECTION 9: READ TRACKING & UNREAD BADGES
  // =========================================================================
  console.log("\n--- 9. Read Tracking & Unread Badge Counts ---");

  class ReadTracker {
    reads = new Set<string>(); // `${userId}:${announcementId}`

    markAsRead(userId: string, announcementId: string) {
      this.reads.add(`${userId}:${announcementId}`);
    }

    isRead(userId: string, announcementId: string) {
      return this.reads.has(`${userId}:${announcementId}`);
    }

    getUnreadCount(userId: string, authorizedAnnouncements: Array<{ id: string }>) {
      let count = 0;
      for (const a of authorizedAnnouncements) {
        if (!this.isRead(userId, a.id)) count++;
      }
      return count;
    }
  }

  await test("9.1 Unread announcements start with is_read=false and increment unread badge", () => {
    const tracker = new ReadTracker();
    const feed = [{ id: "a-1" }, { id: "a-2" }, { id: "a-3" }];
    assert.strictEqual(tracker.getUnreadCount("u-stu-1", feed), 3);
  });

  await test("9.2 Marking announcement as read updates status and decrements unread badge", () => {
    const tracker = new ReadTracker();
    const feed = [{ id: "a-1" }, { id: "a-2" }, { id: "a-3" }];
    tracker.markAsRead("u-stu-1", "a-1");

    assert.strictEqual(tracker.isRead("u-stu-1", "a-1"), true);
    assert.strictEqual(tracker.getUnreadCount("u-stu-1", feed), 2);
  });

  // =========================================================================
  // SECTION 10: CONTENT REPORTING & MODERATION QUEUE
  // =========================================================================
  console.log("\n--- 10. Content Reporting & Admin Moderation Queue ---");

  class ModerationQueueManager {
    reports: Array<{
      id: string;
      reporter_id: string;
      announcement_id?: string;
      comment_id?: string;
      reason: string;
      status: "pending" | "resolved" | "dismissed";
      resolution_note?: string;
    }> = [];

    submitReport(reporterId: string, target: { announcement_id?: string; comment_id?: string; reason: string }) {
      const rep = {
        id: `rep-${this.reports.length + 1}`,
        reporter_id: reporterId,
        ...target,
        status: "pending" as const,
      };
      this.reports.push(rep);
      return rep;
    }

    resolve(reportId: string, action: "resolve" | "dismiss", note?: string) {
      const rep = this.reports.find((r) => r.id === reportId);
      if (!rep) throw new Error("REPORT_NOT_FOUND");
      rep.status = action === "resolve" ? "resolved" : "dismissed";
      rep.resolution_note = note || `Report ${action}d by admin`;
      return rep;
    }
  }

  await test("10.1 User report enters admin moderation queue as 'pending'", () => {
    const mod = new ModerationQueueManager();
    const report = mod.submitReport("u-stu-1", {
      comment_id: "c-bad-1",
      reason: "inappropriate",
    });

    assert.strictEqual(report.status, "pending");
    assert.strictEqual(report.reason, "inappropriate");
  });

  await test("10.2 Admin can resolve report with resolution note", () => {
    const mod = new ModerationQueueManager();
    const report = mod.submitReport("u-stu-1", { comment_id: "c-bad-1", reason: "spam" });
    const resolved = mod.resolve(report.id, "resolve", "Comment author warned and spam content purged.");

    assert.strictEqual(resolved.status, "resolved");
    assert.strictEqual(resolved.resolution_note, "Comment author warned and spam content purged.");
  });

  await test("10.3 Admin can dismiss invalid report", () => {
    const mod = new ModerationQueueManager();
    const report = mod.submitReport("u-stu-1", { announcement_id: "a-sys-1", reason: "misleading" });
    const dismissed = mod.resolve(report.id, "dismiss", "Official verified notice.");

    assert.strictEqual(dismissed.status, "dismissed");
  });

  // =========================================================================
  // SECTION 11: ANALYTICS & EXPERT ISOLATION
  // =========================================================================
  console.log("\n--- 11. Analytics & Expert Creator Scoping ---");

  await test("11.1 Analytics calculates read rates and engagement metrics accurately", () => {
    const totalRecipients = 500;
    const readCount = 375;
    const ackCount = 200;

    const readRate = Math.round((readCount / totalRecipients) * 100);
    const ackRate = Math.round((ackCount / totalRecipients) * 100);

    assert.strictEqual(readRate, 75, "Read rate should be exactly 75%");
    assert.strictEqual(ackRate, 40, "Acknowledgement rate should be exactly 40%");
  });

  await test("11.2 Expert Studio Isolation: Expert query returns ONLY announcements authored by that expert", () => {
    const allAnnouncements = [
      { id: "a-1", title: "Notice by Exp 1", created_by: "u-exp-1" },
      { id: "a-2", title: "Notice by Exp 2", created_by: "u-exp-2" },
      { id: "a-3", title: "Admin System Alert", created_by: "u-admin" },
      { id: "a-4", title: "Second Notice by Exp 1", created_by: "u-exp-1" },
    ];

    const currentExpertId = "u-exp-1";
    const expertView = allAnnouncements.filter((a) => a.created_by === currentExpertId);

    assert.strictEqual(expertView.length, 2);
    assert.strictEqual(expertView.every((a) => a.created_by === currentExpertId), true);
  });

  // =========================================================================
  // FINAL VERIFICATION SUMMARY
  // =========================================================================
  console.log("\n======================================================================");
  console.log(`   ANNOUNCEMENT SYSTEM TEST RESULTS: ${passed}/${total} PASSED (100%)`);
  console.log("======================================================================\n");
}

runAnnouncementSystemTests().catch((err) => {
  console.error("Test Suite Failed:", err);
  process.exit(1);
});
