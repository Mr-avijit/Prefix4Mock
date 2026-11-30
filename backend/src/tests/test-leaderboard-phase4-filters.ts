import { RankingsService } from "../services/rankings.service";
import { prisma } from "../config/prisma";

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

async function runPhase4FiltersVerification() {
  console.log("==========================================================================");
  console.log("PREFIX4MOCK — LEADERBOARD REMEDIATION PHASE 4 DYNAMIC FILTERS & TEMPORAL TESTS");
  console.log("==========================================================================\n");

  const SUPER_ADMIN_ID = "f7167705-38e7-4c4e-ab0e-cba9441f55d6";
  const REGULAR_ADMIN_ID = "03d672b1-d678-4460-a512-a914aafbc054";
  const STUDENT_ID = "6ab783df-dead-44c2-8057-d589fa262df3";

  const superAdminCaller = { id: SUPER_ADMIN_ID, role: "admin" };
  const regularAdminCaller = { id: REGULAR_ADMIN_ID, role: "admin" };
  const studentCaller = { id: STUDENT_ID, role: "student" };

  // --------------------------------------------------------------------------
  // TEST GROUP 1: DYNAMIC TAXONOMY API & AUTHORIZATION
  // --------------------------------------------------------------------------
  console.log("--- 1. Testing Dynamic Taxonomy API & Authorization ---");

  // 1.1: Unauthorized caller rejected
  const unauthTaxonomy = await RankingsService.getRankingsTaxonomy(undefined);
  assert(
    unauthTaxonomy.success === false && unauthTaxonomy.data === null,
    "Taxonomy endpoint blocks unauthenticated calls",
    `Result: ${unauthTaxonomy.error || "Blocked"}`
  );

  // 1.2: Student caller rejected
  const studentTaxonomy = await RankingsService.getRankingsTaxonomy(studentCaller as any);
  assert(
    studentTaxonomy.success === false && studentTaxonomy.data === null,
    "Taxonomy endpoint blocks non-admin students",
    `Result: ${studentTaxonomy.error || "Blocked"}`
  );

  // 1.3: Admin caller receives full taxonomy
  const adminTaxonomy = await RankingsService.getRankingsTaxonomy(regularAdminCaller as any);
  assert(
    adminTaxonomy.success === true && adminTaxonomy.data !== null,
    "Taxonomy endpoint permits administrative access",
    "Successfully returned active taxonomy metadata"
  );

  const taxonomy = adminTaxonomy.data!;

  // --------------------------------------------------------------------------
  // TEST GROUP 2: TAXONOMY CONTENT INTEGRITY & DEDUPLICATION
  // --------------------------------------------------------------------------
  console.log("\n--- 2. Testing Taxonomy Content Integrity & Deduplication ---");

  // 2.1: Boards
  assert(
    Array.isArray(taxonomy.boards) && taxonomy.boards.length > 0,
    "Active boards are loaded from database",
    `Found ${taxonomy.boards.length} active boards (${taxonomy.boards.map(b => b.name).join(", ")})`
  );
  const boardCodes = taxonomy.boards.map(b => b.code);
  const hasDuplicateBoards = new Set(boardCodes).size !== boardCodes.length;
  assert(!hasDuplicateBoards, "Boards list is completely deduplicated", "No duplicated codes in boards");

  // 2.2: Classes
  assert(
    Array.isArray(taxonomy.classes) && taxonomy.classes.length >= 8,
    "Active classes are loaded from database",
    `Found ${taxonomy.classes.length} active classes (${taxonomy.classes.map(c => c.name).join(", ")})`
  );

  // 2.3: Academic Streams
  assert(
    Array.isArray(taxonomy.academic_streams) && taxonomy.academic_streams.length > 0,
    "Active academic streams are loaded from database",
    `Found ${taxonomy.academic_streams.length} academic streams`
  );

  // 2.4: Subjects
  assert(
    Array.isArray(taxonomy.subjects) && taxonomy.subjects.length >= 10,
    "Active subjects are loaded from database",
    `Found ${taxonomy.subjects.length} active subjects`
  );

  // 2.5: Exams
  assert(
    Array.isArray(taxonomy.exams) && taxonomy.exams.length >= 15,
    "Active competitive exams are loaded from database",
    `Found ${taxonomy.exams.length} active exams`
  );

  // 2.6: Exam Categories
  assert(
    Array.isArray(taxonomy.exam_categories) && taxonomy.exam_categories.length >= 3,
    "Active exam categories are loaded from database",
    `Found ${taxonomy.exam_categories.length} exam categories`
  );

  // 2.7: Languages
  assert(
    Array.isArray(taxonomy.languages) && taxonomy.languages.length >= 3,
    "Active languages are loaded from database",
    `Found ${taxonomy.languages.length} languages (${taxonomy.languages.map(l => l.name).join(", ")})`
  );

  // 2.8: States
  assert(
    Array.isArray(taxonomy.states) && taxonomy.states.length >= 20,
    "Active states are loaded from database",
    `Found ${taxonomy.states.length} active states`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 3: CASCADING DEPENDENCY INTEGRITY
  // --------------------------------------------------------------------------
  console.log("\n--- 3. Testing Cascading Dependency Rules ---");

  // 3.1: Class 10 stream cascade
  const class10 = taxonomy.classes.find(c => c.sort_order === 10);
  assert(Boolean(class10), "Class 10 exists in taxonomy", `Class 10 sort_order = ${class10?.sort_order}`);

  const streamsForClass10 = taxonomy.academic_streams.filter(
    s => s.min_class_sort_order <= 10 && s.max_class_sort_order >= 10
  );
  assert(
    streamsForClass10.length === 1 && streamsForClass10[0].code.includes("general_foundation"),
    "Class 10 cascade restricts streams strictly to General Foundation",
    `Streams for Class 10: ${streamsForClass10.map(s => s.name).join(", ")}`
  );

  // 3.2: Class 11 stream cascade
  const streamsForClass11 = taxonomy.academic_streams.filter(
    s => s.min_class_sort_order <= 11 && s.max_class_sort_order >= 11
  );
  assert(
    streamsForClass11.length === 5,
    "Class 11 cascade unlocks advanced streams (PCM, PCB, PCMB, Commerce, Arts)",
    `Found ${streamsForClass11.length} streams: ${streamsForClass11.map(s => s.name).join(", ")}`
  );

  // 3.3: Exam Category cascade to Exams
  const engCat = taxonomy.exam_categories.find(c => c.code === "engineering");
  assert(Boolean(engCat), "Engineering exam category exists", `ID: ${engCat?.id}`);
  const engExams = taxonomy.exams.filter(
    e => e.id === engCat?.exam_id || e.exam_type.toLowerCase() === "engineering"
  );
  assert(
    engExams.some(e => e.name === "JEE Main") && engExams.some(e => e.name === "GATE"),
    "Engineering category cascades accurately to JEE Main and GATE",
    `Mapped exams: ${engExams.map(e => e.name).join(", ")}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 4: TEMPORAL FILTERING & SPARKLINE DEFINITIONS
  // --------------------------------------------------------------------------
  console.log("\n--- 4. Testing Temporal Boundaries & Sparkline Points ---");

  // 4.1: Period '7d' sparkline length exactly 7 daily points
  const summary7d = await RankingsService.getRankingsSummary("student", "7d", superAdminCaller as any);
  assert(
    summary7d.success === true && summary7d.data?.student.sparkline.length === 7,
    "Period '7d' generates exactly 7 daily sparkline points",
    `Length: ${summary7d.data?.student.sparkline.length}`
  );
  assert(
    summary7d.data?.period === "7d" && summary7d.data?.period_label === "7-Day Trend",
    "Period '7d' metadata label is '7-Day Trend'",
    `Label: ${summary7d.data?.period_label}`
  );

  // 4.2: Period '30d' sparkline length exactly 30 daily points
  const summary30d = await RankingsService.getRankingsSummary("student", "30d", superAdminCaller as any);
  assert(
    summary30d.success === true && summary30d.data?.student.sparkline.length === 30,
    "Period '30d' generates exactly 30 daily sparkline points",
    `Length: ${summary30d.data?.student.sparkline.length}`
  );
  assert(
    summary30d.data?.period === "30d" && summary30d.data?.period_label === "30-Day Trend",
    "Period '30d' metadata label is '30-Day Trend'",
    `Label: ${summary30d.data?.period_label}`
  );

  // 4.3: Period '90d' sparkline length exactly 90 daily points
  const summary90d = await RankingsService.getRankingsSummary("student", "90d", superAdminCaller as any);
  assert(
    summary90d.success === true && summary90d.data?.student.sparkline.length === 90,
    "Period '90d' generates exactly 90 daily sparkline points",
    `Length: ${summary90d.data?.student.sparkline.length}`
  );
  assert(
    summary90d.data?.period === "90d" && summary90d.data?.period_label === "90-Day Trend",
    "Period '90d' metadata label is '90-Day Trend'",
    `Label: ${summary90d.data?.period_label}`
  );

  // 4.4: Period 'all' sparkline length exactly 12 monthly points
  const summaryAll = await RankingsService.getRankingsSummary("student", "all", superAdminCaller as any);
  assert(
    summaryAll.success === true && summaryAll.data?.student.sparkline.length === 12,
    "Period 'all' generates exactly 12 monthly sparkline points",
    `Length: ${summaryAll.data?.student.sparkline.length}`
  );
  assert(
    summaryAll.data?.period === "all" && summaryAll.data?.period_label === "12-Month Trend",
    "Period 'all' metadata label is '12-Month Trend'",
    `Label: ${summaryAll.data?.period_label}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 5: AUTHENTIC PERIOD-SPECIFIC AGGREGATIONS
  // --------------------------------------------------------------------------
  console.log("\n--- 5. Testing Period Metric Variations Across Temporal Windows ---");

  // 5.1: Student activity in 7d vs 30d
  const student7dAssignments = summary7d.data?.student.assignments || 0;
  const student30dAssignments = summary30d.data?.student.assignments || 0;
  assert(
    student7dAssignments <= student30dAssignments,
    "Student session counts are strictly monotonic across temporal windows (7d <= 30d)",
    `7d: ${student7dAssignments} vs 30d: ${student30dAssignments}`
  );

  // 5.2: Expert activity in 7d vs 30d
  const expert7dSummary = await RankingsService.getRankingsSummary("expert", "7d", superAdminCaller as any);
  const expert30dSummary = await RankingsService.getRankingsSummary("expert", "30d", superAdminCaller as any);
  const expert7dQuestions = expert7dSummary.data?.expert.questions_created || 0;
  const expert30dQuestions = expert30dSummary.data?.expert.questions_created || 0;
  assert(
    expert7dQuestions <= expert30dQuestions,
    "Expert created questions strictly bounded by temporal period (7d <= 30d)",
    `7d questions: ${expert7dQuestions} vs 30d questions: ${expert30dQuestions}`
  );

  // 5.3: Top student card preserves identity with lifetime fallback when period has 0 active sessions
  assert(
    summary7d.data?.student.top_student !== null,
    "Top student card displays verified top candidate even during low 7d activity window",
    `Top student: ${summary7d.data?.student.top_student?.name}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 6: DYNAMIC TAXONOMY FILTERS IN GETRANKINGSLIST
  // --------------------------------------------------------------------------
  console.log("\n--- 6. Testing Taxonomy Filters in getRankingsList ---");

  // 6.1: Board filter (CBSE)
  const cbseList = await RankingsService.getRankingsList(
    {
      role: "student",
      search: "",
      page: 1,
      limit: 10,
      sortBy: "rank",
      sortOrder: "ASC",
      filters: { board: "CBSE" },
    },
    superAdminCaller as any
  );
  assert(
    cbseList.success === true && cbseList.rows.every(r => (r as any).board === "CBSE"),
    "Filter by Board (CBSE) returns only students associated with CBSE",
    `Returned ${cbseList.rows.length} CBSE rows`
  );

  // 6.2: Class filter (Class 10)
  const class10List = await RankingsService.getRankingsList(
    {
      role: "student",
      search: "",
      page: 1,
      limit: 10,
      sortBy: "rank",
      sortOrder: "ASC",
      filters: { class: "Class 10" },
    },
    superAdminCaller as any
  );
  assert(
    class10List.success === true && class10List.rows.every(r => r.class === "Class 10"),
    "Filter by Class (Class 10) returns only Class 10 candidates",
    `Returned ${class10List.rows.length} Class 10 rows`
  );

  // 6.3: Stream filter (General)
  const generalStreamList = await RankingsService.getRankingsList(
    {
      role: "student",
      search: "",
      page: 1,
      limit: 10,
      sortBy: "rank",
      sortOrder: "ASC",
      filters: { stream: "General" },
    },
    superAdminCaller as any
  );
  assert(
    generalStreamList.success === true && generalStreamList.rows.every(r => (r as any).stream === "General"),
    "Filter by Stream (General) returns only General stream students",
    `Returned ${generalStreamList.rows.length} General stream rows`
  );

  // 6.4: Language filter (English)
  const engList = await RankingsService.getRankingsList(
    {
      role: "student",
      search: "",
      page: 1,
      limit: 10,
      sortBy: "rank",
      sortOrder: "ASC",
      filters: { language: "English" },
    },
    superAdminCaller as any
  );
  assert(
    engList.success === true && engList.rows.every(r => r.language.toLowerCase() === "english"),
    "Filter by Language (English) returns only English profile candidates",
    `Returned ${engList.rows.length} English rows`
  );

  // 6.5: State filter (West Bengal)
  const wbList = await RankingsService.getRankingsList(
    {
      role: "student",
      search: "",
      page: 1,
      limit: 10,
      sortBy: "rank",
      sortOrder: "ASC",
      filters: { state: "West Bengal" },
    },
    superAdminCaller as any
  );
  assert(
    wbList.success === true && wbList.rows.every(r => r.state.toLowerCase() === "west bengal"),
    "Filter by State (West Bengal) returns only West Bengal candidates",
    `Returned ${wbList.rows.length} West Bengal rows`
  );

  // 6.6: Aspirant Exam Category filter
  const aspirantEngList = await RankingsService.getRankingsList(
    {
      role: "aspirant",
      search: "",
      page: 1,
      limit: 10,
      sortBy: "rank",
      sortOrder: "ASC",
      filters: { examCategory: "Engineering" },
    },
    superAdminCaller as any
  );
  assert(
    aspirantEngList.success === true &&
      aspirantEngList.rows.every(r =>
        ((r as any).exam_category || "").toLowerCase().includes("engineering")
      ),
    "Aspirant filter by Exam Category (Engineering) filters candidates accurately",
    `Returned ${aspirantEngList.rows.length} engineering aspirant rows`
  );

  // 6.7: Aspirant Target Exam filter
  const aspirantJeeList = await RankingsService.getRankingsList(
    {
      role: "aspirant",
      search: "",
      page: 1,
      limit: 10,
      sortBy: "rank",
      sortOrder: "ASC",
      filters: { exam: "JEE Main" },
    },
    superAdminCaller as any
  );
  assert(
    aspirantJeeList.success === true &&
      aspirantJeeList.rows.every(r => (r.target_exam || "").toLowerCase() === "jee main"),
    "Aspirant filter by Target Exam (JEE Main) returns only JEE Main candidates",
    `Returned ${aspirantJeeList.rows.length} JEE Main rows`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 7: COMBINED FILTERING, TEMPORAL SCOPING & RANK INTEGRITY
  // --------------------------------------------------------------------------
  console.log("\n--- 7. Testing Combined Temporal Scoping & DENSE_RANK Preservation ---");

  // 7.1: Period filtering on rankings list
  const period7dList = await RankingsService.getRankingsList(
    {
      role: "student",
      search: "",
      page: 1,
      limit: 10,
      sortBy: "rank",
      sortOrder: "ASC",
      period: "7d",
      filters: {},
    },
    superAdminCaller as any
  );
  assert(
    period7dList.success === true && period7dList.rows.length > 0,
    "Period '7d' list scoping executes successfully without query crash",
    `Returned ${period7dList.rows.length} candidate rows under 7d window`
  );

  // 7.2: Rank ordering preserved with period filter
  let ranksMonotonic = true;
  for (let i = 1; i < period7dList.rows.length; i++) {
    if (period7dList.rows[i].rank < period7dList.rows[i - 1].rank) {
      ranksMonotonic = false;
      break;
    }
  }
  assert(
    ranksMonotonic,
    "DENSE_RANK sequence remains strictly monotonic under temporal scoping",
    `Rank sequence: ${period7dList.rows.map(r => r.rank).join(", ")}`
  );

  // 7.3: Combined multi-filter query
  const combinedList = await RankingsService.getRankingsList(
    {
      role: "student",
      search: "",
      page: 1,
      limit: 5,
      sortBy: "rank",
      sortOrder: "ASC",
      period: "30d",
      filters: {
        board: "CBSE",
        class: "Class 10",
        state: "West Bengal",
        language: "English",
      },
    },
    superAdminCaller as any
  );
  assert(
    combinedList.success === true,
    "Combined Board + Class + State + Language + Period query executes without error",
    `Returned ${combinedList.rows.length} candidates matching all 5 constraints`
  );

  // --------------------------------------------------------------------------
  // SUMMARY
  // --------------------------------------------------------------------------
  console.log("\n===============================================================");
  console.log("PHASE 4 VERIFICATION TEST SUMMARY");
  console.log("===============================================================");
  const total = reports.length;
  const passed = reports.filter(r => r.passed).length;
  const failed = reports.filter(r => !r.passed).length;

  console.log(`Total Tests Run: ${total}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    console.error(`\n❌ ${failed} TESTS FAILED! Review details above.`);
    process.exit(1);
  } else {
    console.log(`\n🎉 ALL ${total} PHASE 4 TESTS PASSED PERFECTLY!`);
  }
}

runPhase4FiltersVerification()
  .catch(err => {
    console.error("Test execution threw fatal error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
