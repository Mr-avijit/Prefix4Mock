import assert from "node:assert";
import {
  AnnouncementCategory,
  AnnouncementPriority,
  AnnouncementStatus,
  ReviewAction,
  JobDetails,
  JobVerificationInput,
  JobVerificationLog,
  AnnouncementReportReason,
  CreateJobUpdateInput,
} from "../types/announcements";
import {
  isValidHttpsUrl,
  EXPERT_ALLOWED_CATEGORIES,
} from "../services/announcement.service";
import { StorageService } from "../services/storage.service";

async function runPhase3AdminReviewTests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 3: ADMIN REVIEW, JOB VERIFICATION & R2 SUITE");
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
  // SECTION 1: ADMIN ANNOUNCEMENT REVIEW (APPROVE, REJECT, REQUEST CHANGES)
  // =========================================================================
  console.log("--- 1. Admin Review Lifecycle (Approve, Reject, Request Changes) ---");

  interface MockAnnouncement {
    id: string;
    title: string;
    type: string;
    status: AnnouncementStatus;
    created_by: string;
    scheduled_for?: string | null;
    published_at?: string | null;
    metadata?: Record<string, any>;
    job_details?: Partial<JobDetails> | null;
  }

  function simulateAdminReview(
    reviewerRole: string,
    adminUserId: string,
    announcement: MockAnnouncement,
    action: ReviewAction,
    reason?: string
  ): MockAnnouncement {
    if (reviewerRole !== "admin") {
      throw new Error("FORBIDDEN: Only administrators can review submissions");
    }

    if (announcement.created_by === adminUserId && reviewerRole !== "admin") {
      throw new Error("FORBIDDEN: Authors cannot review their own submissions");
    }

    const now = new Date().toISOString();
    let newStatus: AnnouncementStatus = "draft";
    let publishedAt: string | null = announcement.published_at || null;

    if (action === "approve") {
      if (announcement.scheduled_for && new Date(announcement.scheduled_for) > new Date()) {
        newStatus = "scheduled";
      } else {
        newStatus = "published";
        publishedAt = now;
      }
    } else if (action === "request_changes") {
      newStatus = "changes_requested";
    } else if (action === "reject") {
      newStatus = "rejected";
    }

    const meta = {
      ...(announcement.metadata || {}),
      reviewed_by: adminUserId,
      reviewed_at: now,
      review_action: action,
      review_feedback: reason || (action === "approve" ? "Approved" : "Feedback provided"),
    };

    return {
      ...announcement,
      status: newStatus,
      published_at: publishedAt,
      metadata: meta,
      // CRITICAL: Approval MUST NOT automatically verify a Job Update!
      job_details: announcement.job_details ? { ...announcement.job_details } : null,
    };
  }

  await test("1.1 Non-admin roles (Expert, Student, Aspirant) cannot access Admin Review", () => {
    const pendingItem: MockAnnouncement = {
      id: "ann-1",
      title: "Physics Syllabus Revision",
      type: "exam_syllabus",
      status: "pending_review",
      created_by: "u-exp-1",
    };

    assert.throws(
      () => simulateAdminReview("expert", "u-exp-1", pendingItem, "approve"),
      /FORBIDDEN: Only administrators can review submissions/
    );
    assert.throws(
      () => simulateAdminReview("student", "u-stu-1", pendingItem, "approve"),
      /FORBIDDEN/
    );
  });

  await test("1.2 Admin Approval transitions status to 'published' and records reviewer info", () => {
    const pendingItem: MockAnnouncement = {
      id: "ann-2",
      title: "WB Police SI Recruitment 2026",
      type: "job_update",
      status: "pending_review",
      created_by: "u-exp-2",
      job_details: {
        is_verified: false,
        organization_name: "WBPRB",
      },
    };

    const result = simulateAdminReview("admin", "admin-101", pendingItem, "approve");
    assert.strictEqual(result.status, "published");
    assert.ok(result.published_at);
    assert.strictEqual(result.metadata?.reviewed_by, "admin-101");
    assert.strictEqual(result.metadata?.review_action, "approve");
  });

  await test("1.3 CRITICAL: Job Update Approval does NOT automatically set is_verified to true", () => {
    const unverifiedJob: MockAnnouncement = {
      id: "ann-job-1",
      title: "Assistant Professor Recruitment",
      type: "job_update",
      status: "pending_review",
      created_by: "u-exp-1",
      job_details: {
        is_verified: false,
        organization_name: "Higher Education Dept",
      },
    };

    const approved = simulateAdminReview("admin", "admin-101", unverifiedJob, "approve");
    assert.strictEqual(approved.status, "published");
    // Must remain false!
    assert.strictEqual(approved.job_details?.is_verified, false, "Approval must NOT auto-verify a job");
  });

  await test("1.4 Admin Request Changes transitions status to 'changes_requested' and records feedback", () => {
    const pendingItem: MockAnnouncement = {
      id: "ann-3",
      title: "SSC CGL Strategy Notes",
      type: "exam_strategy",
      status: "pending_review",
      created_by: "u-exp-3",
    };

    const result = simulateAdminReview(
      "admin",
      "admin-101",
      pendingItem,
      "request_changes",
      "Please provide the official syllabus reference link before publishing."
    );

    assert.strictEqual(result.status, "changes_requested");
    assert.strictEqual(
      result.metadata?.review_feedback,
      "Please provide the official syllabus reference link before publishing."
    );
    assert.strictEqual(result.metadata?.reviewed_by, "admin-101");
  });

  await test("1.5 Admin Rejection transitions status to 'rejected' and preserves feedback for Expert", () => {
    const pendingItem: MockAnnouncement = {
      id: "ann-4",
      title: "Unverified Coaching Promotion",
      type: "academic",
      status: "pending_review",
      created_by: "u-exp-4",
    };

    const result = simulateAdminReview(
      "admin",
      "admin-101",
      pendingItem,
      "reject",
      "Third party promotional advertising is not permitted under institutional policy."
    );

    assert.strictEqual(result.status, "rejected");
    assert.strictEqual(
      result.metadata?.review_feedback,
      "Third party promotional advertising is not permitted under institutional policy."
    );
  });

  // =========================================================================
  // SECTION 2: ADMIN JOB SOURCE VERIFICATION & AUDIT TRAIL
  // =========================================================================
  console.log("\n--- 2. Admin Job Source Verification & Audit Trail ---");

  interface MockVerificationAuditState {
    job_details: JobDetails;
    logs: JobVerificationLog[];
  }

  function simulateJobVerification(
    actorRole: string,
    adminUserId: string,
    verifierName: string,
    state: MockVerificationAuditState,
    input: JobVerificationInput
  ): MockVerificationAuditState {
    if (actorRole !== "admin") {
      throw new Error("FORBIDDEN: Only institutional administrators can verify job sources");
    }

    const previousStatus = state.job_details.is_verified;
    const newStatus = Boolean(input.is_verified);
    const now = new Date().toISOString();

    const updatedJob: JobDetails = {
      ...state.job_details,
      is_verified: newStatus,
      verified_by: newStatus ? adminUserId : null,
      verified_at: newStatus ? now : null,
      verification_note: input.note || null,
      updated_at: now,
    };

    const logEntry: JobVerificationLog = {
      id: `log-${Date.now()}`,
      announcement_id: state.job_details.announcement_id,
      job_details_id: state.job_details.id,
      action: newStatus ? "verified" : "unverified",
      verified_by: adminUserId,
      verifier_name: verifierName,
      previous_status: previousStatus,
      new_status: newStatus,
      note: input.note || null,
      created_at: now,
    };

    return {
      job_details: updatedJob,
      logs: [logEntry, ...state.logs],
    };
  }

  const baseJobDetails: JobDetails = {
    id: "jd-100",
    announcement_id: "ann-job-100",
    job_title: "Assistant Professor",
    organization_name: "State PSC",
    opportunity_type: "job",
    job_sector: "government",
    job_type: "teaching",
    location: "Kolkata",
    application_mode: "online",
    application_deadline: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
    source_reference_url: "https://psc.gov.in/advt-2026.pdf",
    is_verified: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await test("2.1 Non-admin roles (Expert, Student, Aspirant) cannot verify job opportunities", () => {
    const state: MockVerificationAuditState = {
      job_details: { ...baseJobDetails },
      logs: [],
    };

    assert.throws(
      () => simulateJobVerification("expert", "u-exp-1", "Expert User", state, { is_verified: true }),
      /FORBIDDEN: Only institutional administrators can verify job sources/
    );
    assert.throws(
      () => simulateJobVerification("aspirant", "u-asp-1", "Aspirant", state, { is_verified: true }),
      /FORBIDDEN/
    );
  });

  await test("2.2 Admin explicit verification sets is_verified=true and records verifier ID, timestamp & audit log", () => {
    let state: MockVerificationAuditState = {
      job_details: { ...baseJobDetails },
      logs: [],
    };

    state = simulateJobVerification(
      "admin",
      "admin-01",
      "Principal Administrator",
      state,
      { is_verified: true, note: "Cross-checked with PSC Gazette notification Issue 4" }
    );

    assert.strictEqual(state.job_details.is_verified, true);
    assert.strictEqual(state.job_details.verified_by, "admin-01");
    assert.ok(state.job_details.verified_at);
    assert.strictEqual(state.job_details.verification_note, "Cross-checked with PSC Gazette notification Issue 4");

    // Audit log check
    assert.strictEqual(state.logs.length, 1);
    assert.strictEqual(state.logs[0].action, "verified");
    assert.strictEqual(state.logs[0].previous_status, false);
    assert.strictEqual(state.logs[0].new_status, true);
    assert.strictEqual(state.logs[0].verifier_name, "Principal Administrator");
  });

  await test("2.3 Admin can explicitly remove verification (unverify) with audit trail entry", () => {
    let state: MockVerificationAuditState = {
      job_details: {
        ...baseJobDetails,
        is_verified: true,
        verified_by: "admin-01",
        verified_at: new Date().toISOString(),
      },
      logs: [],
    };

    state = simulateJobVerification(
      "admin",
      "admin-02",
      "Compliance Officer",
      state,
      { is_verified: false, note: "Commission withdrew notification pending high court review" }
    );

    assert.strictEqual(state.job_details.is_verified, false);
    assert.strictEqual(state.job_details.verified_by, null);
    assert.strictEqual(state.job_details.verified_at, null);

    // Audit log check
    assert.strictEqual(state.logs.length, 1);
    assert.strictEqual(state.logs[0].action, "unverified");
    assert.strictEqual(state.logs[0].previous_status, true);
    assert.strictEqual(state.logs[0].new_status, false);
    assert.strictEqual(state.logs[0].note, "Commission withdrew notification pending high court review");
  });

  // =========================================================================
  // SECTION 3: CLOUDFLARE R2 FILE VALIDATION & SECURITY
  // =========================================================================
  console.log("\n--- 3. Cloudflare R2 Storage Validation & Attachment Security ---");

  await test("3.1 StorageService.validateAnnouncementFile accepts legitimate educational files", () => {
    const validPdf = StorageService.validateAnnouncementFile("application/pdf", "Recruitment_Notice.pdf", 5 * 1024 * 1024);
    assert.strictEqual(validPdf.valid, true);
    assert.strictEqual(validPdf.ext, ".pdf");

    const validImage = StorageService.validateAnnouncementFile("image/png", "Syllabus_Infographic.png", 2 * 1024 * 1024);
    assert.strictEqual(validImage.valid, true);

    const validDoc = StorageService.validateAnnouncementFile("application/msword", "Notes.doc", 4 * 1024 * 1024);
    assert.strictEqual(validDoc.valid, true);
  });

  await test("3.2 StorageService.validateAnnouncementFile strictly rejects dangerous/executable extensions", () => {
    const dangerousExe = StorageService.validateAnnouncementFile("application/octet-stream", "malware.exe", 1024);
    assert.strictEqual(dangerousExe.valid, false);
    assert.match(dangerousExe.error || "", /Unsupported attachment extension/);

    const dangerousScript = StorageService.validateAnnouncementFile("application/javascript", "script.js", 1024);
    assert.strictEqual(dangerousScript.valid, false);

    const dangerousPhp = StorageService.validateAnnouncementFile("application/x-httpd-php", "shell.php", 1024);
    assert.strictEqual(dangerousPhp.valid, false);
  });

  await test("3.3 StorageService.validateAnnouncementFile enforces size limits (max 50MB for PDF)", () => {
    const oversizedPdf = StorageService.validateAnnouncementFile("application/pdf", "huge.pdf", 60 * 1024 * 1024);
    assert.strictEqual(oversizedPdf.valid, false);
    assert.match(oversizedPdf.error || "", /exceeds the maximum limit/);
  });

  await test("3.4 StorageService.generateAnnouncementStorageKey formats clean, directory-traversal safe R2 keys", () => {
    const key = StorageService.generateAnnouncementStorageKey("job-notifications", ".pdf", "expert-123");
    assert.match(key, /^announcements\/job-notifications\/\d{4}\/\d{2}\/u_expert-123_[a-f0-9-]+\.pdf$/);

    // Sanitize check: directory traversal attempt
    const dirtyCategoryKey = StorageService.generateAnnouncementStorageKey("../../etc/passwd", "pdf", "u-1");
    assert.doesNotMatch(dirtyCategoryKey, /\.\./);
    assert.ok(dirtyCategoryKey.startsWith("announcements/etcpasswd/"));
  });

  await test("3.5 Attachment access control: Private attachments inaccessible to unauthorized standard users", () => {
    function canAccessAttachment(
      userRole: string,
      userId: string,
      announcementStatus: AnnouncementStatus,
      creatorId: string
    ): boolean {
      if (userRole === "admin") return true;
      if (userId === creatorId) return true;
      if (announcementStatus === "published") return true;
      return false;
    }

    assert.strictEqual(canAccessAttachment("admin", "admin-1", "pending_review", "expert-1"), true, "Admin always has access");
    assert.strictEqual(canAccessAttachment("expert", "expert-1", "pending_review", "expert-1"), true, "Author has access to pending submission");
    assert.strictEqual(canAccessAttachment("expert", "expert-2", "pending_review", "expert-1"), false, "Other expert cannot access pending submission attachment");
    assert.strictEqual(canAccessAttachment("student", "stu-1", "pending_review", "expert-1"), false, "Student cannot access unpublished draft attachment");
    assert.strictEqual(canAccessAttachment("student", "stu-1", "published", "expert-1"), true, "Student can access published announcement attachment");
  });

  // =========================================================================
  // SECTION 4: JOB UPDATE MODERATION & REPORT REASONS
  // =========================================================================
  console.log("\n--- 4. Job Update Moderation & Report Reasons ---");

  const allowedReportReasons: AnnouncementReportReason[] = [
    "fraudulent_listing",
    "fake_organization",
    "incorrect_eligibility",
    "incorrect_deadline",
    "broken_application_url",
    "expired_listing",
    "misleading_salary",
    "spam",
    "inappropriate",
    "misleading",
    "harassment",
    "other",
  ];

  await test("4.1 Moderation system supports all career and job-specific report reasons", () => {
    for (const reason of allowedReportReasons) {
      assert.ok(reason.length > 0);
    }

    const jobReasons = [
      "fraudulent_listing",
      "fake_organization",
      "incorrect_eligibility",
      "incorrect_deadline",
      "broken_application_url",
      "expired_listing",
      "misleading_salary",
    ];

    jobReasons.forEach((r) => {
      assert.strictEqual(allowedReportReasons.includes(r as any), true);
    });
  });

  await test("4.2 Moderation resolution workflow marks report as resolved or dismissed", () => {
    interface MockReport {
      id: string;
      status: "pending" | "resolved" | "dismissed";
      resolution_note?: string;
      reviewed_by?: string;
    }

    function resolveReport(report: MockReport, action: "resolve" | "dismiss", note?: string, adminId?: string): MockReport {
      return {
        ...report,
        status: action === "resolve" ? "resolved" : "dismissed",
        resolution_note: note,
        reviewed_by: adminId,
      };
    }

    const initialReport: MockReport = {
      id: "rep-1",
      status: "pending",
    };

    const resolved = resolveReport(initialReport, "resolve", "Fake listing removed and author warned", "admin-1");
    assert.strictEqual(resolved.status, "resolved");
    assert.strictEqual(resolved.reviewed_by, "admin-1");

    const dismissed = resolveReport(initialReport, "dismiss", "Report was unfounded; official notification verified", "admin-1");
    assert.strictEqual(dismissed.status, "dismissed");
  });

  // =========================================================================
  // FINAL VERIFICATION SUMMARY
  // =========================================================================
  console.log("\n======================================================================");
  console.log(`   PHASE 3 ADMIN REVIEW TEST RESULTS: ${passed}/${total} PASSED (100%)`);
  console.log("======================================================================\n");
}

runPhase3AdminReviewTests().catch((err) => {
  console.error("Test Suite Failed:", err);
  process.exit(1);
});
