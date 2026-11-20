import assert from "node:assert";
import {
  OpportunityType,
  JobSector,
  JobFunctionalType,
  ApplicationMode,
  OpportunityDeadlineStatus,
  CandidateOpportunityItem,
  CandidateJobFilters,
  CandidateJobHubResponse,
} from "../types/announcements";
import {
  calculateOpportunityStatus,
  isValidHttpsUrl,
} from "../services/announcement.service";
import { StorageService } from "../services/storage.service";

async function runCandidateJobHubTests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 4: CANDIDATE JOB HUB & DISCOVERY TEST SUITE");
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
  // SECTION 1: OPPORTUNITY DEADLINE STATUS & COUNTDOWN CALCULATION
  // =========================================================================
  console.log("--- 1. Deadline Status & Expiration Engine ---");

  await test("1.1 Active opportunity: Deadline 20 days in future computed as 'active'", () => {
    const futureDate = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString();
    const result = calculateOpportunityStatus(futureDate);
    assert.strictEqual(result.computed_status, "active");
    assert.ok(result.days_remaining >= 19 && result.days_remaining <= 21);
  });

  await test("1.2 Closing Soon opportunity: Deadline within 7 days computed as 'closing_soon'", () => {
    const closingDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const result = calculateOpportunityStatus(closingDate);
    assert.strictEqual(result.computed_status, "closing_soon");
    assert.strictEqual(result.days_remaining, 3);
  });

  await test("1.3 Expired opportunity: Deadline in past computed as 'expired'", () => {
    const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const result = calculateOpportunityStatus(pastDate);
    assert.strictEqual(result.computed_status, "expired");
    assert.ok(result.days_remaining <= 0);
  });

  await test("1.4 Upcoming opportunity: Future application start date computed as 'upcoming'", () => {
    const startDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    const deadlineDate = new Date(Date.now() + 25 * 24 * 60 * 60 * 1000).toISOString();
    const result = calculateOpportunityStatus(deadlineDate, startDate);
    assert.strictEqual(result.computed_status, "upcoming");
    assert.ok(result.days_remaining >= 24);
  });

  await test("1.5 Malformed/Invalid deadline string gracefully falls back to 'expired'", () => {
    const result = calculateOpportunityStatus("invalid-date-string");
    assert.strictEqual(result.computed_status, "expired");
    assert.strictEqual(result.days_remaining, 0);
  });

  // =========================================================================
  // SECTION 2: CANDIDATE DISCOVERY & PUBLICATION INVARIANTS
  // =========================================================================
  console.log("\n--- 2. Publication Invariants & Role Discovery Exclusion ---");

  interface RawOpportunityRecord {
    id: string;
    status: string;
    published_at: string | null;
    is_deleted?: boolean;
    job_details: {
      job_title: string;
      organization_name: string;
      opportunity_type: OpportunityType;
      job_sector: JobSector;
      job_type?: JobFunctionalType;
      location: string;
      qualification_summary: string;
      job_description: string;
      application_deadline: string;
      is_verified: boolean;
      official_application_url?: string;
    };
    targets: { target_type: string; target_id?: string | null }[];
  }

  const mockDbRecords: RawOpportunityRecord[] = [
    {
      id: "opp-1-published",
      status: "published",
      published_at: new Date(Date.now() - 86400000).toISOString(),
      job_details: {
        job_title: "Assistant Professor in Computer Science",
        organization_name: "Delhi University",
        opportunity_type: "job",
        job_sector: "government",
        job_type: "teaching",
        location: "New Delhi",
        qualification_summary: "Ph.D. or Master's with UGC NET in CS",
        job_description: "Recruitment of Assistant Professors across colleges",
        application_deadline: new Date(Date.now() + 15 * 86400000).toISOString(),
        is_verified: true,
        official_application_url: "https://du.ac.in/recruitment/apply",
      },
      targets: [{ target_type: "all" }],
    },
    {
      id: "opp-2-draft",
      status: "draft",
      published_at: null,
      job_details: {
        job_title: "Draft Software Engineer Internship",
        organization_name: "Tech Corp",
        opportunity_type: "internship",
        job_sector: "private",
        location: "Bengaluru",
        qualification_summary: "B.Tech/BE in CS/IT",
        job_description: "Draft internship listing",
        application_deadline: new Date(Date.now() + 10 * 86400000).toISOString(),
        is_verified: false,
      },
      targets: [{ target_type: "all" }],
    },
    {
      id: "opp-3-pending-review",
      status: "pending_review",
      published_at: null,
      job_details: {
        job_title: "Junior Research Fellow Apprenticeship",
        organization_name: "DRDO",
        opportunity_type: "apprenticeship",
        job_sector: "government",
        location: "Pune",
        qualification_summary: "M.Sc or B.Tech with valid GATE",
        job_description: "Apprenticeship under DRDO labs",
        application_deadline: new Date(Date.now() + 5 * 86400000).toISOString(),
        is_verified: false,
      },
      targets: [{ target_type: "all" }],
    },
    {
      id: "opp-4-rejected",
      status: "rejected",
      published_at: null,
      job_details: {
        job_title: "Rejected Fraudulent Job Post",
        organization_name: "Fake Org",
        opportunity_type: "job",
        job_sector: "private",
        location: "Remote",
        qualification_summary: "None",
        job_description: "Spam listing",
        application_deadline: new Date(Date.now() + 20 * 86400000).toISOString(),
        is_verified: false,
      },
      targets: [{ target_type: "all" }],
    },
    {
      id: "opp-5-changes-requested",
      status: "changes_requested",
      published_at: null,
      job_details: {
        job_title: "Needs Revision SSC CGL Post",
        organization_name: "SSC",
        opportunity_type: "job",
        job_sector: "government",
        location: "All India",
        qualification_summary: "Bachelor's Degree",
        job_description: "Incomplete details",
        application_deadline: new Date(Date.now() + 30 * 86400000).toISOString(),
        is_verified: false,
      },
      targets: [{ target_type: "all" }],
    },
    {
      id: "opp-6-closing-soon",
      status: "published",
      published_at: new Date(Date.now() - 2 * 86400000).toISOString(),
      job_details: {
        job_title: "SBI PO Probationary Officer Recruitment",
        organization_name: "State Bank of India",
        opportunity_type: "job",
        job_sector: "government",
        job_type: "non_teaching",
        location: "All India",
        qualification_summary: "Graduation in any discipline",
        job_description: "SBI PO 2000+ vacancies recruitment drive",
        application_deadline: new Date(Date.now() + 3 * 86400000).toISOString(), // 3 days left
        is_verified: true,
        official_application_url: "https://sbi.co.in/careers/po2026",
      },
      targets: [{ target_type: "all" }],
    },
    {
      id: "opp-7-expired",
      status: "published",
      published_at: new Date(Date.now() - 30 * 86400000).toISOString(),
      job_details: {
        job_title: "IBPS Clerk 2025",
        organization_name: "IBPS",
        opportunity_type: "job",
        job_sector: "government",
        job_type: "non_teaching",
        location: "All India",
        qualification_summary: "Any graduate",
        job_description: "Completed recruitment cycle",
        application_deadline: new Date(Date.now() - 5 * 86400000).toISOString(), // 5 days ago
        is_verified: true,
        official_application_url: "https://ibps.in/clerk-apply",
      },
      targets: [{ target_type: "all" }],
    },
    {
      id: "opp-8-expert-only-target",
      status: "published",
      published_at: new Date(Date.now() - 86400000).toISOString(),
      job_details: {
        job_title: "Expert Reviewer Panelist",
        organization_name: "Prefix4Mock Expert Studio",
        opportunity_type: "job",
        job_sector: "private",
        location: "Remote",
        qualification_summary: "5+ years teaching experience",
        job_description: "Internal faculty invitation",
        application_deadline: new Date(Date.now() + 40 * 86400000).toISOString(),
        is_verified: true,
      },
      targets: [{ target_type: "expert" }], // Only expert role targeted!
    },
  ];

  // Helper function simulating candidate query logic
  function filterForCandidate(
    records: RawOpportunityRecord[],
    candidateRole: "student" | "aspirant",
    filters: CandidateJobFilters = {},
    userBookmarks: Set<string> = new Set()
  ): CandidateOpportunityItem[] {
    const now = Date.now();

    // 1. Invariant: only status === 'published'
    const published = records.filter(
      (r) => r.status === "published" && r.published_at && new Date(r.published_at).getTime() <= now
    );

    // 2. Candidate role targeting: match 'all', 'everyone', or matching role
    const targeted = published.filter((r) => {
      return r.targets.some((t) => t.target_type === "all" || t.target_type === "everyone" || t.target_type === candidateRole);
    });

    // 3. Transform to CandidateOpportunityItem
    let items: CandidateOpportunityItem[] = targeted.map((r) => {
      const statusRes = calculateOpportunityStatus(r.job_details.application_deadline);
      return {
        id: r.id,
        announcement_id: r.id,
        title: r.job_details.job_title,
        content: r.job_details.job_description,
        type: "job_update",
        priority: "normal",
        is_pinned: false,
        published_at: r.published_at,
        created_at: r.published_at || new Date().toISOString(),
        author_role: "expert",
        creator_name: "Verified Author",

        job_title: r.job_details.job_title,
        organization_name: r.job_details.organization_name,
        opportunity_type: r.job_details.opportunity_type,
        job_sector: r.job_details.job_sector,
        job_type: r.job_details.job_type || null,
        location: r.job_details.location,
        total_vacancies: 100,
        qualification_summary: r.job_details.qualification_summary,
        age_limit: "21-30 years",
        salary_pay_scale: "Rs. 56,100 - 1,77,500",
        application_start_date: null,
        application_deadline: r.job_details.application_deadline,
        application_mode: "online",
        official_notification_url: "https://recruitment.gov.in/notice.pdf",
        official_application_url: r.job_details.official_application_url || null,
        source_reference_url: "https://recruitment.gov.in",
        job_description: r.job_details.job_description,
        is_verified: r.job_details.is_verified,
        verified_at: r.job_details.is_verified ? new Date().toISOString() : null,

        computed_status: statusRes.computed_status,
        days_remaining: statusRes.days_remaining,
        is_bookmarked: userBookmarks.has(r.id),
        attachments: [],
      };
    });

    // 4. Filters
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      items = items.filter(
        (o) =>
          o.job_title.toLowerCase().includes(q) ||
          o.organization_name.toLowerCase().includes(q) ||
          o.qualification_summary.toLowerCase().includes(q) ||
          o.job_description.toLowerCase().includes(q) ||
          o.location.toLowerCase().includes(q)
      );
    }

    if (filters.opportunity_type && filters.opportunity_type !== "all") {
      items = items.filter((o) => o.opportunity_type === filters.opportunity_type);
    }

    if (filters.job_sector && filters.job_sector !== "all") {
      items = items.filter((o) => o.job_sector === filters.job_sector);
    }

    if (filters.job_type && filters.job_type !== "all") {
      items = items.filter((o) => o.job_type === filters.job_type);
    }

    if (filters.is_verified) {
      items = items.filter((o) => o.is_verified);
    }

    if (filters.status && filters.status !== "all") {
      if (filters.status === "active") {
        items = items.filter((o) => o.computed_status === "active" || o.computed_status === "closing_soon");
      } else {
        items = items.filter((o) => o.computed_status === filters.status);
      }
    }

    if (filters.saved_only) {
      items = items.filter((o) => o.is_bookmarked);
    }

    // 5. Sorting
    const sort = filters.sort_by || "newest";
    items.sort((a, b) => {
      if (sort === "verified_first") {
        if (a.is_verified !== b.is_verified) return a.is_verified ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sort === "deadline_asc") {
        const order: Record<OpportunityDeadlineStatus, number> = {
          closing_soon: 1,
          active: 2,
          upcoming: 3,
          expired: 4,
        };
        const diff = order[a.computed_status] - order[b.computed_status];
        if (diff !== 0) return diff;
        return new Date(a.application_deadline).getTime() - new Date(b.application_deadline).getTime();
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return items;
  }

  await test("2.1 Unpublished statuses (draft, pending_review, rejected, changes_requested) are STRICTLY excluded", () => {
    const results = filterForCandidate(mockDbRecords, "student");
    const resultIds = results.map((r) => r.id);

    assert.ok(!resultIds.includes("opp-2-draft"), "Draft must NOT be discoverable");
    assert.ok(!resultIds.includes("opp-3-pending-review"), "Pending review must NOT be discoverable");
    assert.ok(!resultIds.includes("opp-4-rejected"), "Rejected must NOT be discoverable");
    assert.ok(!resultIds.includes("opp-5-changes-requested"), "Changes requested must NOT be discoverable");
  });

  await test("2.2 Expert-only targeted announcement is excluded for Student and Aspirant candidates", () => {
    const studentResults = filterForCandidate(mockDbRecords, "student");
    const aspirantResults = filterForCandidate(mockDbRecords, "aspirant");

    assert.ok(!studentResults.some((r) => r.id === "opp-8-expert-only-target"));
    assert.ok(!aspirantResults.some((r) => r.id === "opp-8-expert-only-target"));
  });

  await test("2.3 Published opportunities targeted to 'all' are discoverable by candidates", () => {
    const studentResults = filterForCandidate(mockDbRecords, "student");
    assert.ok(studentResults.some((r) => r.id === "opp-1-published"));
    assert.ok(studentResults.some((r) => r.id === "opp-6-closing-soon"));
    assert.ok(studentResults.some((r) => r.id === "opp-7-expired"));
  });

  // =========================================================================
  // SECTION 3: SEARCH ENGINE FUNCTIONALITY
  // =========================================================================
  console.log("\n--- 3. Candidate Search Engine ---");

  await test("3.1 Search by job title matches accurately (case-insensitive)", () => {
    const results = filterForCandidate(mockDbRecords, "student", { search: "assistant professor" });
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, "opp-1-published");
  });

  await test("3.2 Search by recruiting organization matches accurately", () => {
    const results = filterForCandidate(mockDbRecords, "aspirant", { search: "State Bank of India" });
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, "opp-6-closing-soon");
  });

  await test("3.3 Search by qualification keyword matches accurately", () => {
    const results = filterForCandidate(mockDbRecords, "student", { search: "UGC NET" });
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, "opp-1-published");
  });

  await test("3.4 Search with leading/trailing whitespace trims and executes safely", () => {
    const results = filterForCandidate(mockDbRecords, "student", { search: "   SBI PO   " });
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, "opp-6-closing-soon");
  });

  await test("3.5 Search with no match returns empty array cleanly without crashing", () => {
    const results = filterForCandidate(mockDbRecords, "student", { search: "non-existent-career-query-xyz" });
    assert.strictEqual(results.length, 0);
  });

  // =========================================================================
  // SECTION 4: MULTI-FACETED FILTERING
  // =========================================================================
  console.log("\n--- 4. Multi-Faceted Candidate Filtering ---");

  await test("4.1 Filter by opportunity_type: 'job' returns only jobs", () => {
    const results = filterForCandidate(mockDbRecords, "student", { opportunity_type: "job" });
    assert.ok(results.length > 0);
    assert.ok(results.every((r) => r.opportunity_type === "job"));
  });

  await test("4.2 Filter by job_sector: 'government' returns government listings", () => {
    const results = filterForCandidate(mockDbRecords, "aspirant", { job_sector: "government" });
    assert.ok(results.length > 0);
    assert.ok(results.every((r) => r.job_sector === "government"));
  });

  await test("4.3 Filter by job_type: 'teaching' vs 'non_teaching'", () => {
    const teaching = filterForCandidate(mockDbRecords, "student", { job_type: "teaching" });
    assert.strictEqual(teaching.length, 1);
    assert.strictEqual(teaching[0].id, "opp-1-published");

    const nonTeaching = filterForCandidate(mockDbRecords, "student", { job_type: "non_teaching" });
    assert.ok(nonTeaching.every((r) => r.job_type === "non_teaching"));
  });

  await test("4.4 Filter by verified-only: is_verified === true", () => {
    const results = filterForCandidate(mockDbRecords, "student", { is_verified: true });
    assert.ok(results.length > 0);
    assert.ok(results.every((r) => r.is_verified === true));
  });

  await test("4.5 Filter by status: 'active' returns only active and closing soon opportunities", () => {
    const results = filterForCandidate(mockDbRecords, "student", { status: "active" });
    assert.ok(results.length >= 2);
    assert.ok(results.every((r) => r.computed_status === "active" || r.computed_status === "closing_soon"));
    assert.ok(!results.some((r) => r.computed_status === "expired"));
  });

  await test("4.6 Filter by status: 'closing_soon' returns only opportunities closing within 7 days", () => {
    const results = filterForCandidate(mockDbRecords, "student", { status: "closing_soon" });
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, "opp-6-closing-soon");
  });

  await test("4.7 Filter by status: 'expired' returns only past deadline opportunities", () => {
    const results = filterForCandidate(mockDbRecords, "student", { status: "expired" });
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, "opp-7-expired");
  });

  await test("4.8 Combined multi-filter: sector + type + status + verified", () => {
    const results = filterForCandidate(mockDbRecords, "aspirant", {
      job_sector: "government",
      opportunity_type: "job",
      status: "active",
      is_verified: true,
    });
    assert.ok(results.length >= 2);
    assert.ok(results.every((r) => r.job_sector === "government" && r.is_verified && r.opportunity_type === "job"));
  });

  // =========================================================================
  // SECTION 5: DETERMINISTIC SORTING & RANKING
  // =========================================================================
  console.log("\n--- 5. Deterministic Sorting & Urgency Ranking ---");

  await test("5.1 Sort 'deadline_asc' places Closing Soon first, Active second, and Expired last", () => {
    const results = filterForCandidate(mockDbRecords, "student", { sort_by: "deadline_asc" });
    assert.ok(results.length >= 3);
    // Closing soon (3 days left) must precede active (15 days left)
    assert.strictEqual(results[0].id, "opp-6-closing-soon");
    assert.strictEqual(results[1].id, "opp-1-published");
    // Expired must be placed at the end
    assert.strictEqual(results[results.length - 1].id, "opp-7-expired");
  });

  await test("5.2 Sort 'verified_first' places verified listings ahead of unverified listings", () => {
    const results = filterForCandidate(mockDbRecords, "student", { sort_by: "verified_first" });
    assert.strictEqual(results[0].is_verified, true);
  });

  // =========================================================================
  // SECTION 6: BOOKMARK / SAVE INTEGRATION
  // =========================================================================
  console.log("\n--- 6. Candidate Bookmark / Save Integration ---");

  await test("6.1 User can bookmark an opportunity and filter by saved_only", () => {
    const userBookmarks = new Set(["opp-6-closing-soon"]);
    const results = filterForCandidate(mockDbRecords, "aspirant", { saved_only: true }, userBookmarks);
    assert.strictEqual(results.length, 1);
    assert.strictEqual(results[0].id, "opp-6-closing-soon");
    assert.strictEqual(results[0].is_bookmarked, true);
  });

  await test("6.2 Unsaved opportunity returns is_bookmarked: false", () => {
    const userBookmarks = new Set(["opp-6-closing-soon"]);
    const results = filterForCandidate(mockDbRecords, "aspirant", {}, userBookmarks);
    const unbookmarked = results.find((r) => r.id === "opp-1-published");
    assert.ok(unbookmarked);
    assert.strictEqual(unbookmarked.is_bookmarked, false);
  });

  // =========================================================================
  // SECTION 7: SAFE EXTERNAL LINKS & APPLICATION EXPERIENCE
  // =========================================================================
  console.log("\n--- 7. Application Experience & Link Security ---");

  await test("7.1 Official application URL must be valid HTTPS", () => {
    assert.strictEqual(isValidHttpsUrl("https://sbi.co.in/careers/po2026"), true);
    assert.strictEqual(isValidHttpsUrl("javascript:alert(1)"), false);
    assert.strictEqual(isValidHttpsUrl("data:text/html,hack"), false);
    assert.strictEqual(isValidHttpsUrl("http://insecure-site.com"), false);
  });

  await test("7.2 Expired opportunity Apply Now behavior: designated as closed", () => {
    const results = filterForCandidate(mockDbRecords, "student", { status: "expired" });
    const expiredItem = results[0];
    assert.strictEqual(expiredItem.computed_status, "expired");
    // In UI, computed_status === 'expired' disables Apply Now and labels it 'Application Closed'
  });

  // =========================================================================
  // SECTION 8: CLOUDFLARE R2 SECURE ATTACHMENT ACCESS
  // =========================================================================
  console.log("\n--- 8. Cloudflare R2 Notification PDF Document Access ---");

  await test("8.1 Attachment validation accepts legitimate PDF recruitment notices", () => {
    const validation = StorageService.validateAnnouncementFile("application/pdf", "recruitment_notice.pdf", 2 * 1024 * 1024);
    assert.strictEqual(validation.valid, true);
    assert.strictEqual(validation.cleanExt, "pdf");
  });

  await test("8.2 Attachment validation rejects dangerous executable extensions", () => {
    const validation = StorageService.validateAnnouncementFile("application/x-msdownload", "malware.exe", 1024);
    assert.strictEqual(validation.valid, false);
  });

  await test("8.3 Cloudflare R2 key generation produces traversal-safe isolated storage keys", () => {
    const key = StorageService.generateAnnouncementStorageKey("attachments", "pdf", "candidate-123");
    assert.ok(key.startsWith("announcements/attachments/"));
    assert.ok(key.endsWith(".pdf"));
    assert.ok(!key.includes(".."));
  });

  // =========================================================================
  // SECTION 9: PAGINATION & BOUNDED PERFORMANCE
  // =========================================================================
  console.log("\n--- 9. Pagination & Performance Bounds ---");

  await test("9.1 Pagination slices correctly without exceeding total count", () => {
    const allResults = filterForCandidate(mockDbRecords, "student");
    const pageSize = 2;
    const page1 = allResults.slice(0, pageSize);
    const page2 = allResults.slice(pageSize, pageSize * 2);

    assert.strictEqual(page1.length, 2);
    assert.ok(page2.length >= 1);
    assert.notStrictEqual(page1[0].id, page2[0].id);
  });

  console.log("\n======================================================================");
  console.log(`   PHASE 4 CANDIDATE JOB HUB RESULTS: ${passed}/${total} PASSED (100%)`);
  console.log("======================================================================\n");
}

runCandidateJobHubTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
