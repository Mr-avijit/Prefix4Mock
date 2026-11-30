import { RankingsService } from "../services/rankings.service";

interface TestReport {
  name: string;
  passed: boolean;
  details: string;
}

const reports: TestReport[] = [];

function assert(condition: boolean, name: string, details: string) {
  reports.push({
    name,
    passed: condition,
    details: condition ? details : `FAILED: ${details}`,
  });
  console.log(`${condition ? "✅ PASS" : "❌ FAIL"}: ${name} - ${details}`);
}

async function runPhase1Verification() {
  console.log("===============================================================");
  console.log("PREFIX4MOCK — LEADERBOARD REMEDIATION PHASE 1 VERIFICATION");
  console.log("===============================================================\n");

  const adminCaller = { id: "f7167705-38e7-4c4e-ab0e-cba9441f55d6", role: "admin" };

  // --------------------------------------------------------------------------
  // TEST GROUP 1: RANKING CORRECTNESS (STUDENT)
  // --------------------------------------------------------------------------
  console.log("--- 1. Testing Ranking Correctness (Student) ---");
  const studentPage1 = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  assert(
    studentPage1.success === true && Array.isArray(studentPage1.rows) && studentPage1.rows.length > 0,
    "Student Page 1 Retrieval",
    `Loaded ${studentPage1.rows?.length || 0} rows, total: ${studentPage1.pagination?.total || 0}`
  );

  const topStudent = studentPage1.rows?.[0];
  assert(
    topStudent?.rank === 1,
    "Rank #1 Assigned to First Row",
    `First row has rank ${topStudent?.rank} (${topStudent?.name}, score: ${topStudent?.score}, accuracy: ${topStudent?.accuracy}%)`
  );

  assert(
    topStudent?.email === "day2_student@prefix4mock.com" && parseFloat(topStudent?.score || "0") > 0,
    "Highest-Performing Student Receives Rank #1",
    `Top student is ${topStudent?.email} with score ${topStudent?.score} and accuracy ${topStudent?.accuracy}%`
  );

  // Verify non-performers are not Rank #1
  const zeroAttemptStudent = studentPage1.rows?.find((s: any) => s.assignments === 0);
  if (zeroAttemptStudent) {
    assert(
      zeroAttemptStudent.rank > 1,
      "Zero-attempt Student is NOT Rank #1",
      `${zeroAttemptStudent.name} has 0 assignments and rank #${zeroAttemptStudent.rank}`
    );
  }

  // --------------------------------------------------------------------------
  // TEST GROUP 2: TABLE SORTING PRESERVES OFFICIAL LEADERBOARD RANK
  // --------------------------------------------------------------------------
  console.log("\n--- 2. Testing Sort Switching Preserves Official Rank ---");
  const studentSortedByName = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "name",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  const firstByName = studentSortedByName.rows?.[0];
  const day2InNameSort = studentSortedByName.rows?.find((s: any) => s.email === "day2_student@prefix4mock.com");

  assert(
    studentSortedByName.success === true,
    "Sorting by Name ASC Success",
    `Sorted ${studentSortedByName.rows?.length} rows by name`
  );

  assert(
    day2InNameSort?.rank === 1,
    "Table Display Sort by Name DOES NOT Corrupt Official Leaderboard Rank",
    `day2_student in Name-sorted list maintains official rank #${day2InNameSort?.rank}`
  );

  const studentSortedByScore = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "score",
    sortOrder: "DESC",
    filters: {},
  }, adminCaller as any);

  const topScoreCandidate = studentSortedByScore.rows?.[0];
  assert(
    topScoreCandidate?.email === "day2_student@prefix4mock.com" && topScoreCandidate?.rank === 1,
    "Sorting by Score DESC Displays Top Scorer with Official Rank #1",
    `Top scorer is ${topScoreCandidate?.name} (score: ${topScoreCandidate?.score}, rank: #${topScoreCandidate?.rank})`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 3: DATABASE-LEVEL PAGINATION ACROSS PAGES
  // --------------------------------------------------------------------------
  console.log("\n--- 3. Testing Database-Level Pagination (No Reset to #1) ---");
  const pageSize = 3;
  const p1 = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: pageSize,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  const p2 = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 2,
    limit: pageSize,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  const p3 = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 3,
    limit: pageSize,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  assert(
    p1.pagination?.total === p2.pagination?.total && p2.pagination?.total === p3.pagination?.total,
    "Total Count Consistent Across All Pages",
    `Total count: ${p1.pagination?.total} on all pages`
  );

  const p1Ids = (p1.rows || []).map((r: any) => r.id);
  const p2Ids = (p2.rows || []).map((r: any) => r.id);
  const p3Ids = (p3.rows || []).map((r: any) => r.id);

  const hasDuplicate = p1Ids.some((id: string) => p2Ids.includes(id)) || p2Ids.some((id: string) => p3Ids.includes(id));
  assert(
    !hasDuplicate,
    "No Duplicate Candidates Across Pages",
    `Page 1 IDs: ${p1Ids.length}, Page 2 IDs: ${p2Ids.length}, Page 3 IDs: ${p3Ids.length}`
  );

  const p2FirstRank = p2.rows?.[0]?.rank;
  assert(
    p2FirstRank !== undefined && p2FirstRank > 1,
    "Page 2 DOES NOT Restart Rank at #1",
    `Page 2 first candidate rank is #${p2FirstRank}`
  );

  const p3FirstRank = p3.rows?.[0]?.rank;
  assert(
    p3FirstRank !== undefined && p3FirstRank > p2FirstRank!,
    "Page 3 Advances Rank Incrementally",
    `Page 3 first candidate rank is #${p3FirstRank}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 4: SAFE INPUT HANDLING & BOUNDARY CHECKS
  // --------------------------------------------------------------------------
  console.log("\n--- 4. Testing Input Sanitization & Boundaries ---");
  const invalidPageRes = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: -5,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  assert(
    invalidPageRes.pagination?.page === 1,
    "Negative Page Input Fallback to Page 1",
    `Requested page -5, received page ${invalidPageRes.pagination?.page}`
  );

  const excessiveLimitRes = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 99999,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  assert(
    excessiveLimitRes.pagination?.limit === 100,
    "Excessive Limit Clamped to Maximum 100",
    `Requested limit 99999, clamped to ${excessiveLimitRes.pagination?.limit}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 5: SEARCH & ADVANCED FILTERS
  // --------------------------------------------------------------------------
  console.log("\n--- 5. Testing Search & Advanced Filters ---");
  const searchRes = await RankingsService.getRankingsList({
    role: "student",
    search: "Rahul",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  assert(
    searchRes.success === true && searchRes.rows?.length === 1 && searchRes.rows[0].name.includes("Rahul"),
    "Search by Candidate Name",
    `Found ${searchRes.rows?.length} match: ${searchRes.rows?.[0]?.name} (rank #${searchRes.rows?.[0]?.rank})`
  );

  const filterClass11Res = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: { class: "Class 11" },
  }, adminCaller as any);

  assert(
    filterClass11Res.success === true && filterClass11Res.rows?.every((r: any) => r.class === "Class 11"),
    "Class Level Filter Applied in SQL",
    `Filtered ${filterClass11Res.rows?.length} candidates in Class 11`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 6: ASPIRANT AND EXPERT ROLES COVERAGE
  // --------------------------------------------------------------------------
  console.log("\n--- 6. Testing Aspirant & Expert Rankings ---");
  const aspirantRes = await RankingsService.getRankingsList({
    role: "aspirant",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  assert(
    aspirantRes.success === true && aspirantRes.rows?.length! > 0,
    "Aspirant Rankings Query",
    `Loaded ${aspirantRes.rows?.length} aspirants, AIR #1: ${aspirantRes.rows?.[0]?.name} (percentile: ${aspirantRes.rows?.[0]?.percentile}%)`
  );

  const expertRes = await RankingsService.getRankingsList({
    role: "expert",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, adminCaller as any);

  assert(
    expertRes.success === true && expertRes.rows?.length! > 0,
    "Expert Rankings Query",
    `Loaded ${expertRes.rows?.length} experts, Rank #1: ${expertRes.rows?.[0]?.name} (questions: ${expertRes.rows?.[0]?.questions}, approvals: ${expertRes.rows?.[0]?.approvals}, rating: ${expertRes.rows?.[0]?.rating})`
  );

  // --------------------------------------------------------------------------
  // SUMMARY
  // --------------------------------------------------------------------------
  console.log("\n===============================================================");
  const total = reports.length;
  const passed = reports.filter((r) => r.passed).length;
  const failed = total - passed;
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log("===============================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase1Verification()
  .catch((err) => {
    console.error("Test execution failed with error:", err);
    process.exit(1);
  })
  .finally(() => process.exit(0));
