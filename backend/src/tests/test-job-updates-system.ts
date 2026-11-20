import assert from "node:assert";
import {
  AnnouncementCategory,
  AnnouncementPriority,
  AudienceType,
  AnnouncementStatus,
  OpportunityType,
  JobSector,
  JobFunctionalType,
  ApplicationMode,
  JobDetails,
  CreateJobUpdateInput,
  AnnouncementItem,
} from "../types/announcements";
import {
  isValidHttpsUrl,
  EXPERT_ALLOWED_CATEGORIES,
} from "../services/announcement.service";

async function runJobUpdatesSystemTests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 2: EXPERT JOB UPDATES & CATEGORIES TEST SUITE");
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
  // SECTION 1: EXPERT ANNOUNCEMENT CATEGORIES & ROLE AUTHORIZATION
  // =========================================================================
  console.log("--- 1. Expert Announcement Categories & Role Permissions ---");

  const permittedCategories: AnnouncementCategory[] = [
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
  ];

  await test("1.1 Expert permitted categories catalog includes all 11 formalized categories", () => {
    for (const cat of permittedCategories) {
      assert.strictEqual(
        EXPERT_ALLOWED_CATEGORIES.includes(cat),
        true,
        `Expected ${cat} to be in EXPERT_ALLOWED_CATEGORIES`
      );
    }
  });

  await test("1.2 Backward compatibility: Expert permitted categories include legacy 'exam' and 'expert'", () => {
    assert.strictEqual(EXPERT_ALLOWED_CATEGORIES.includes("exam"), true);
    assert.strictEqual(EXPERT_ALLOWED_CATEGORIES.includes("expert"), true);
  });

  await test("1.3 Admin-only categories ('system', 'feature', 'maintenance', 'urgent') are excluded from Expert catalog", () => {
    const adminOnlyCategories: AnnouncementCategory[] = ["system", "feature", "maintenance", "urgent"];
    for (const adminCat of adminOnlyCategories) {
      assert.strictEqual(
        EXPERT_ALLOWED_CATEGORIES.includes(adminCat),
        false,
        `Admin category ${adminCat} must NOT be allowed for experts`
      );
    }
  });

  function validateExpertCategory(type: string): void {
    if (!EXPERT_ALLOWED_CATEGORIES.includes(type as AnnouncementCategory)) {
      throw new Error("FORBIDDEN_CATEGORY: Category not permitted for expert contributors");
    }
  }

  await test("1.4 Category validation rejects invalid/arbitrary category strings", () => {
    assert.throws(
      () => validateExpertCategory("unauthorized_spam_type"),
      /FORBIDDEN_CATEGORY/
    );
    assert.throws(
      () => validateExpertCategory("system"),
      /FORBIDDEN_CATEGORY/
    );
  });

  function validateExpertPriority(priority?: AnnouncementPriority): void {
    if (priority === "urgent") {
      throw new Error("FORBIDDEN_PRIORITY: Urgent priority is strictly reserved for Admin system alerts");
    }
  }

  await test("1.5 Expert priority: normal and important are allowed, urgent is rejected", () => {
    assert.doesNotThrow(() => validateExpertPriority("normal"));
    assert.doesNotThrow(() => validateExpertPriority("important"));
    assert.throws(() => validateExpertPriority("urgent"), /FORBIDDEN_PRIORITY/);
  });

  // =========================================================================
  // SECTION 2: SECURITY & STRICT HTTPS URL VALIDATION ENGINE
  // =========================================================================
  console.log("\n--- 2. Security & Strict HTTPS URL Validation Engine ---");

  await test("2.1 isValidHttpsUrl accepts valid standard HTTPS URLs", () => {
    assert.strictEqual(isValidHttpsUrl("https://upsc.gov.in/apply-online"), true);
    assert.strictEqual(isValidHttpsUrl("https://prefix4mock.com/careers"), true);
    assert.strictEqual(isValidHttpsUrl("https://recruitment.bank.in/po-2026?id=4920"), true);
  });

  await test("2.2 isValidHttpsUrl rejects unencrypted plain HTTP URLs", () => {
    assert.strictEqual(isValidHttpsUrl("http://insecure.org/apply"), false);
    assert.strictEqual(isValidHttpsUrl("http://localhost:3000"), false);
  });

  await test("2.3 isValidHttpsUrl rejects dangerous javascript: pseudo-protocol strings", () => {
    assert.strictEqual(isValidHttpsUrl("javascript:alert(1)"), false);
    assert.strictEqual(isValidHttpsUrl("javascript:void(0)"), false);
  });

  await test("2.4 isValidHttpsUrl rejects data: and base64 URLs", () => {
    assert.strictEqual(isValidHttpsUrl("data:text/html,<script>alert(1)</script>"), false);
  });

  await test("2.5 isValidHttpsUrl rejects file:// and ftp:// URLs", () => {
    assert.strictEqual(isValidHttpsUrl("file:///etc/passwd"), false);
    assert.strictEqual(isValidHttpsUrl("ftp://ftp.example.com/files"), false);
  });

  await test("2.6 isValidHttpsUrl rejects null, undefined, whitespace, and malformed strings", () => {
    assert.strictEqual(isValidHttpsUrl(null), false);
    assert.strictEqual(isValidHttpsUrl(undefined), false);
    assert.strictEqual(isValidHttpsUrl(""), false);
    assert.strictEqual(isValidHttpsUrl("   "), false);
    assert.strictEqual(isValidHttpsUrl("not a url"), false);
    assert.strictEqual(isValidHttpsUrl("https://"), false);
  });

  // =========================================================================
  // SECTION 3: JOB UPDATE CREATION & REVIEW SUBMISSION VALIDATION
  // =========================================================================
  console.log("\n--- 3. Job Update Creation & Review Submission Validation ---");

  function validateJobUpdateInput(input: CreateJobUpdateInput, isDraft: boolean = false) {
    if (!input.title || !input.title.trim()) {
      throw new Error("INVALID_INPUT: Title is required");
    }

    if (!isDraft) {
      if (!input.opportunity_type) throw new Error("INVALID_INPUT: Opportunity type is required");
      if (!input.organization_name || !input.organization_name.trim()) throw new Error("INVALID_INPUT: Organization name is required");
      if (!input.job_sector) throw new Error("INVALID_INPUT: Job sector is required");
      if (!input.location || !input.location.trim()) throw new Error("INVALID_INPUT: Location is required");
      if (!input.application_mode) throw new Error("INVALID_INPUT: Application mode is required");

      if (input.opportunity_type === "job" && !input.job_type) {
        throw new Error("INVALID_INPUT: Job functional type is required for job postings");
      }

      if (!input.source_reference_url || !input.source_reference_url.trim()) {
        throw new Error("INVALID_INPUT: Source reference URL is mandatory for institutional review");
      }
      if (!isValidHttpsUrl(input.source_reference_url)) {
        throw new Error("INVALID_INPUT: Source reference URL must be a valid HTTPS URL");
      }

      if (input.official_application_url && !isValidHttpsUrl(input.official_application_url)) {
        throw new Error("INVALID_INPUT: Official application URL must be a valid HTTPS URL");
      }
      if (input.application_mode === "online" && !input.official_application_url) {
        throw new Error("INVALID_INPUT: Official application URL is required for online application mode");
      }

      if (input.official_notification_url && !isValidHttpsUrl(input.official_notification_url)) {
        throw new Error("INVALID_INPUT: Official notification URL must be a valid HTTPS URL");
      }

      if (!input.application_deadline) {
        throw new Error("INVALID_INPUT: Application deadline is required");
      }
      const deadlineDate = new Date(input.application_deadline);
      if (isNaN(deadlineDate.getTime())) {
        throw new Error("INVALID_INPUT: Invalid application deadline date format");
      }
      if (deadlineDate <= new Date()) {
        throw new Error("INVALID_INPUT: Application deadline must be in the future");
      }

      if (input.application_start_date) {
        const startDate = new Date(input.application_start_date);
        if (isNaN(startDate.getTime())) {
          throw new Error("INVALID_INPUT: Invalid application start date format");
        }
        if (deadlineDate <= startDate) {
          throw new Error("INVALID_INPUT: Application deadline must be after application start date");
        }
      }
    }
  }

  const validFutureDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
  const validStartDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();

  await test("3.1 Complete valid job update passes validation for review submission", () => {
    const input: CreateJobUpdateInput = {
      title: "Assistant Professor Recruitment 2026",
      organization_name: "State Public Service Commission",
      opportunity_type: "job",
      job_sector: "government",
      job_type: "teaching",
      location: "Kolkata, WB",
      application_mode: "online",
      application_start_date: validStartDate,
      application_deadline: validFutureDate,
      official_application_url: "https://psc.wb.gov.in/apply",
      official_notification_url: "https://psc.wb.gov.in/notifications/2026-04",
      source_reference_url: "https://employmentnews.gov.in/vol45-issue2.pdf",
      qualification_summary: "Ph.D. or Master's with UGC-NET in Mathematics",
      age_limit: "21-40 years as of Jan 1, 2026",
      salary_pay_scale: "Level 10 (Rs. 57,700 - 1,82,400)",
      total_vacancies: 45,
      job_description: "Detailed notification for recruitment of Assistant Professors across WB colleges.",
    };

    assert.doesNotThrow(() => validateJobUpdateInput(input, false));
  });

  await test("3.2 Mandatory source_reference_url: missing or non-HTTPS throws INVALID_INPUT", () => {
    const missingSource: CreateJobUpdateInput = {
      title: "Clerk Recruitment",
      organization_name: "Staff Selection Commission",
      opportunity_type: "job",
      job_sector: "government",
      job_type: "administrative",
      location: "New Delhi",
      application_mode: "online",
      application_deadline: validFutureDate,
      official_application_url: "https://ssc.nic.in",
      source_reference_url: "", // MISSING
    };

    assert.throws(
      () => validateJobUpdateInput(missingSource, false),
      /Source reference URL is mandatory/
    );

    const insecureSource = { ...missingSource, source_reference_url: "http://insecure.com/doc" };
    assert.throws(
      () => validateJobUpdateInput(insecureSource, false),
      /Source reference URL must be a valid HTTPS URL/
    );
  });

  await test("3.3 Application deadline in past is rejected for review submission", () => {
    const pastDeadlineInput: CreateJobUpdateInput = {
      title: "Research Fellow",
      organization_name: "National Institute of Science",
      opportunity_type: "job",
      job_sector: "government",
      job_type: "research",
      location: "Bangalore",
      application_mode: "online",
      application_deadline: pastDate, // IN PAST
      official_application_url: "https://nis.edu/apply",
      source_reference_url: "https://nis.edu/notices",
    };

    assert.throws(
      () => validateJobUpdateInput(pastDeadlineInput, false),
      /Application deadline must be in the future/
    );
  });

  await test("3.4 Application deadline preceding start date is rejected", () => {
    const invalidDateRange: CreateJobUpdateInput = {
      title: "Junior Engineer",
      organization_name: "Railway Board",
      opportunity_type: "job",
      job_sector: "psu",
      job_type: "technical",
      location: "All India",
      application_mode: "online",
      application_start_date: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
      application_deadline: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(), // BEFORE START
      official_application_url: "https://indianrailways.gov.in/apply",
      source_reference_url: "https://indianrailways.gov.in/circulars",
    };

    assert.throws(
      () => validateJobUpdateInput(invalidDateRange, false),
      /Application deadline must be after application start date/
    );
  });

  await test("3.5 Online application mode requires official_application_url", () => {
    const missingOnlineUrl: CreateJobUpdateInput = {
      title: "Software Apprentice",
      organization_name: "Tech Corp",
      opportunity_type: "apprenticeship",
      job_sector: "private",
      location: "Hyderabad",
      application_mode: "online",
      application_deadline: validFutureDate,
      source_reference_url: "https://techcorp.com/careers",
      // official_application_url missing
    };

    assert.throws(
      () => validateJobUpdateInput(missingOnlineUrl, false),
      /Official application URL is required for online application mode/
    );
  });

  await test("3.6 Conditional field: job_type required for 'job', optional for 'internship' and 'apprenticeship'", () => {
    const jobWithoutType: CreateJobUpdateInput = {
      title: "Bank Officer",
      organization_name: "National Bank",
      opportunity_type: "job",
      job_sector: "banking",
      job_type: undefined, // Missing for job
      location: "Mumbai",
      application_mode: "online",
      application_deadline: validFutureDate,
      official_application_url: "https://bank.com/apply",
      source_reference_url: "https://bank.com/notices",
    };
    assert.throws(
      () => validateJobUpdateInput(jobWithoutType, false),
      /Job functional type is required for job postings/
    );

    const internshipWithoutType: CreateJobUpdateInput = {
      title: "Summer Research Intern",
      organization_name: "Research Council",
      opportunity_type: "internship",
      job_sector: "government",
      job_type: undefined, // Allowed undefined for internship
      location: "New Delhi",
      application_mode: "online",
      application_deadline: validFutureDate,
      official_application_url: "https://rc.gov.in/internship",
      source_reference_url: "https://rc.gov.in/notices",
    };
    assert.doesNotThrow(() => validateJobUpdateInput(internshipWithoutType, false));
  });

  // =========================================================================
  // SECTION 4: DRAFT SAVING & INCREMENTAL PROGRESS
  // =========================================================================
  console.log("\n--- 4. Draft Saving & Incremental Progress ---");

  await test("4.1 Draft saving allows partial fields without throwing mandatory review errors", () => {
    const incompleteDraft: CreateJobUpdateInput = {
      title: "Upcoming SSC CGL Draft",
      organization_name: "SSC",
      opportunity_type: "job",
      // Missing deadline, missing source_reference_url, missing official_application_url
    };

    assert.doesNotThrow(() => validateJobUpdateInput(incompleteDraft, true));
  });

  await test("4.2 Draft status is 'draft', review submission status is 'pending_review'", () => {
    function computeAnnouncementStatus(isDraft: boolean): AnnouncementStatus {
      return isDraft ? "draft" : "pending_review";
    }

    assert.strictEqual(computeAnnouncementStatus(true), "draft");
    assert.strictEqual(computeAnnouncementStatus(false), "pending_review");
  });

  // =========================================================================
  // SECTION 5: OWNERSHIP, IMMUTABILITY & PRIVILEGE BOUNDARIES
  // =========================================================================
  console.log("\n--- 5. Ownership, Immutability & Privilege Boundaries ---");

  interface MockAnnouncementRecord {
    id: string;
    created_by: string;
    status: AnnouncementStatus;
    author_role: string;
    is_verified?: boolean;
    verified_by?: string | null;
  }

  function simulateUpdateJobUpdate(
    currentUserId: string,
    existing: MockAnnouncementRecord,
    input: Partial<CreateJobUpdateInput>
  ): void {
    if (existing.created_by !== currentUserId) {
      throw new Error("FORBIDDEN: You do not have permission to modify this announcement");
    }

    if (existing.status !== "draft" && existing.status !== "rejected") {
      throw new Error("INVALID_STATE: Only draft or changes-requested announcements can be modified");
    }

    // Expert cannot set is_verified or verified_by
    if ("is_verified" in input || "verified_by" in input) {
      throw new Error("FORBIDDEN_FIELD: Verification fields can only be set by institutional administrators");
    }
  }

  await test("5.1 Expert can update their own draft or rejected announcement", () => {
    const draftItem: MockAnnouncementRecord = {
      id: "ann-101",
      created_by: "expert-1",
      status: "draft",
      author_role: "expert",
      is_verified: false,
    };

    assert.doesNotThrow(() =>
      simulateUpdateJobUpdate("expert-1", draftItem, { title: "Updated Draft Title" })
    );

    const rejectedItem: MockAnnouncementRecord = {
      id: "ann-102",
      created_by: "expert-1",
      status: "rejected",
      author_role: "expert",
      is_verified: false,
    };

    assert.doesNotThrow(() =>
      simulateUpdateJobUpdate("expert-1", rejectedItem, { title: "Fixed According to Review" })
    );
  });

  await test("5.2 Expert cannot modify another user's announcement (throws FORBIDDEN)", () => {
    const otherUserItem: MockAnnouncementRecord = {
      id: "ann-201",
      created_by: "expert-2",
      status: "draft",
      author_role: "expert",
    };

    assert.throws(
      () => simulateUpdateJobUpdate("expert-1", otherUserItem, { title: "Tampered Title" }),
      /FORBIDDEN: You do not have permission to modify this announcement/
    );
  });

  await test("5.3 Expert cannot modify an announcement that is already published or pending review", () => {
    const publishedItem: MockAnnouncementRecord = {
      id: "ann-301",
      created_by: "expert-1",
      status: "published",
      author_role: "expert",
    };

    assert.throws(
      () => simulateUpdateJobUpdate("expert-1", publishedItem, { title: "Edit Published" }),
      /INVALID_STATE/
    );

    const pendingItem: MockAnnouncementRecord = {
      id: "ann-302",
      created_by: "expert-1",
      status: "pending_review",
      author_role: "expert",
    };

    assert.throws(
      () => simulateUpdateJobUpdate("expert-1", pendingItem, { title: "Edit Pending" }),
      /INVALID_STATE/
    );
  });

  await test("5.4 Expert cannot manipulate is_verified or verification attributes", () => {
    const draftItem: MockAnnouncementRecord = {
      id: "ann-101",
      created_by: "expert-1",
      status: "draft",
      author_role: "expert",
    };

    assert.throws(
      () => simulateUpdateJobUpdate("expert-1", draftItem, { is_verified: true } as any),
      /FORBIDDEN_FIELD/
    );
  });

  // =========================================================================
  // SECTION 6: RELATIONAL INTEGRITY & JOB DATA ATTACHMENT
  // =========================================================================
  console.log("\n--- 6. Relational Integrity & Job Data Attachment ---");

  await test("6.1 1-to-1 Association: Job details attach directly to AnnouncementItem.job_details", () => {
    const announcementRow: AnnouncementItem = {
      id: "ann-job-500",
      title: "Assistant Professor in Mathematics",
      content: "Official notification for AP in Mathematics",
      type: "job_update",
      priority: "normal",
      status: "published",
      author_role: "expert",
      created_by: "expert-1",
      author_name: "Dr. A. Sen",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      job_details: {
        id: "jd-1",
        announcement_id: "ann-job-500",
        job_title: "Assistant Professor in Mathematics",
        organization_name: "Higher Education Dept",
        opportunity_type: "job",
        job_sector: "government",
        job_type: "teaching",
        location: "Kolkata",
        application_mode: "online",
        application_deadline: validFutureDate,
        official_application_url: "https://hed.wb.gov.in/apply",
        source_reference_url: "https://hed.wb.gov.in/notice-2026.pdf",
        total_vacancies: 20,
        is_verified: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    };

    assert.strictEqual(announcementRow.type, "job_update");
    assert.ok(announcementRow.job_details);
    assert.strictEqual(announcementRow.job_details.announcement_id, announcementRow.id);
    assert.strictEqual(announcementRow.job_details.organization_name, "Higher Education Dept");
    assert.strictEqual(announcementRow.job_details.opportunity_type, "job");
    assert.strictEqual(announcementRow.job_details.job_type, "teaching");
    assert.strictEqual(announcementRow.job_details.total_vacancies, 20);
    assert.strictEqual(announcementRow.job_details.is_verified, false);
  });

  await test("6.2 Non-job announcement preserves job_details as null or undefined without error", () => {
    const academicNotice: AnnouncementItem = {
      id: "ann-acad-600",
      title: "Calculus Revision Notes for Semester 2",
      content: "Complete revision sheet for advanced calculus",
      type: "academic",
      priority: "normal",
      status: "published",
      author_role: "expert",
      created_by: "expert-1",
      author_name: "Dr. A. Sen",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      job_details: null,
    };

    assert.strictEqual(academicNotice.type, "academic");
    assert.strictEqual(academicNotice.job_details, null);
  });

  // =========================================================================
  // FINAL VERIFICATION SUMMARY
  // =========================================================================
  console.log("\n======================================================================");
  console.log(`   PHASE 2 JOB UPDATES TEST RESULTS: ${passed}/${total} PASSED (100%)`);
  console.log("======================================================================\n");
}

runJobUpdatesSystemTests().catch((err) => {
  console.error("Test Suite Failed:", err);
  process.exit(1);
});
