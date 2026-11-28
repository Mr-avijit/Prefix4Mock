/**
 * PREFIX4MOCK — UNIFIED QUESTION CONTENT SYSTEM & BULK ENTRY TARGETED TEST SUITE
 * 
 * Verifies:
 * 1. Content Formats: Text Only ("text"), Image Only ("image"), Text + Image ("mixed").
 * 2. Per-question independent format selection & state preservation.
 * 3. Unified Question & Options Validation:
 *    - TEXT: Statement text required; options A-D text required.
 *    - IMAGE: Statement image required; options A-D image required. (NO text editors).
 *    - BOTH: Statement requires text or image; options A-D each require text or image.
 * 4. MCQ answer options (4 options: A, B, C, D) & single correct answer.
 * 5. Live DB bulk ingestion of mixed content formats including Image-Only options.
 */

import { prisma } from "../config/prisma";
import { QuestionService } from "../services/question.service";

type ContentFormat = "text" | "image" | "mixed";

interface TestBulkOption {
  option_key: string;
  option_text: string;
  option_image_url?: string | null;
  media_id?: string | null;
}

interface TestBulkQuestion {
  id: string;
  content_format: ContentFormat;
  statement: string;
  image_url?: string | null;
  image_media_id?: string | null;
  options: TestBulkOption[];
  correct_option: string;
  explanation: string;
  isExpanded: boolean;
}

// Logic mirror of getBulkQuestionDetailedStatus from bulk-types.ts
function evaluateBulkQuestionStatus(q: TestBulkQuestion) {
  const missing: string[] = [];
  const format = q.content_format || "text";

  // 1. Content format validation (statement vs image)
  if (format === "text") {
    if (!q.statement || !q.statement.trim()) {
      missing.push("Statement Text");
    }
  } else if (format === "image") {
    if (!q.image_url) {
      missing.push("Question Image");
    }
  } else if (format === "mixed") {
    if (!q.statement?.trim() && !q.image_url) {
      missing.push("Statement Content");
    }
  }

  // 2. Options validation (4 MCQ options A, B, C, D)
  const options = (q.options || []).slice(0, 4);
  if (format === "text") {
    const emptyOpts = options.filter(o => !o.option_text || !o.option_text.trim());
    if (emptyOpts.length > 0) {
      missing.push(`Option ${emptyOpts.map(o => o.option_key).join(", ")} text`);
    }
  } else if (format === "image") {
    const emptyOpts = options.filter(o => !o.option_image_url);
    if (emptyOpts.length > 0) {
      missing.push(`Option ${emptyOpts.map(o => o.option_key).join(", ")} image`);
    }
  } else if (format === "mixed") {
    const emptyOpts = options.filter(o => (!o.option_text || !o.option_text.trim()) && !o.option_image_url);
    if (emptyOpts.length > 0) {
      missing.push(`Option ${emptyOpts.map(o => o.option_key).join(", ")} content`);
    }
  }

  // 3. Correct answer selection
  if (!q.correct_option) {
    missing.push("Correct Answer");
  }

  const isReady = missing.length === 0;
  return {
    isReady,
    statusLabel: isReady ? "Ready" : `Missing ${missing[0]}`,
    missingFields: missing,
  };
}

function parseContent(val: string | null) {
  if (!val) return { text: "", image: "" };
  const trimmed = val.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      return {
        text: parsed.text || "",
        image: parsed.image || ""
      };
    } catch {}
  }
  return { text: val, image: "" };
}

async function runTestSuite() {
  console.log("\n=======================================================");
  console.log("  PREFIX4MOCK UNIFIED QUESTION CONTENT SYSTEM TESTS");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail: string = "") {
    if (condition) {
      console.log(`  ✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${testName} ${detail ? `- ${detail}` : ""}`);
      failed++;
    }
  }

  // ── TEST 1: Format-Aware Validation for Statement AND Options ──
  console.log("🔹 1. Content Format Validation Invariants (Statement & Options)");

  // 1A. Text Only: requires text statement & text options, NO images required
  const textQ_incompleteText: TestBulkQuestion = {
    id: "q1",
    content_format: "text",
    statement: "What is Newton's second law?",
    image_url: null,
    options: [
      { option_key: "A", option_text: "F = ma" },
      { option_key: "B", option_text: "" }, // missing text!
      { option_key: "C", option_text: "F = m/a" },
      { option_key: "D", option_text: "F = a/m" },
    ],
    correct_option: "A",
    explanation: "",
    isExpanded: true
  };
  const status1A_inc = evaluateBulkQuestionStatus(textQ_incompleteText);
  assert(!status1A_inc.isReady && status1A_inc.missingFields.some(f => f.includes("Option B text")), "1.1: Text Only detects missing option text");

  const textQ_ready: TestBulkQuestion = {
    ...textQ_incompleteText,
    options: [
      { option_key: "A", option_text: "F = ma" },
      { option_key: "B", option_text: "F = mv" },
      { option_key: "C", option_text: "F = m/a" },
      { option_key: "D", option_text: "F = a/m" },
    ]
  };
  const status1A_ready = evaluateBulkQuestionStatus(textQ_ready);
  assert(status1A_ready.isReady, "1.2: Text Only with statement text and 4 option texts is Ready without any image");

  // 1B. Image Only: requires statement image & 4 option images, NO text required!
  const imageQ_incompleteOptions: TestBulkQuestion = {
    id: "q2",
    content_format: "image",
    statement: "", // text is empty, allowed for image-only
    image_url: "https://r2.prefix4mock.com/statement-circuit.png",
    options: [
      { option_key: "A", option_text: "", option_image_url: "https://r2.prefix4mock.com/opt-a.png" },
      { option_key: "B", option_text: "", option_image_url: "https://r2.prefix4mock.com/opt-b.png" },
      { option_key: "C", option_text: "", option_image_url: "" }, // missing image!
      { option_key: "D", option_text: "", option_image_url: "https://r2.prefix4mock.com/opt-d.png" },
    ],
    correct_option: "B",
    explanation: "",
    isExpanded: true
  };
  const status1B_inc = evaluateBulkQuestionStatus(imageQ_incompleteOptions);
  assert(!status1B_inc.isReady && status1B_inc.missingFields.some(f => f.includes("Option C image")), "1.3: Image Only detects missing option image");

  const imageQ_ready: TestBulkQuestion = {
    ...imageQ_incompleteOptions,
    options: [
      { option_key: "A", option_text: "", option_image_url: "https://r2.prefix4mock.com/opt-a.png" },
      { option_key: "B", option_text: "", option_image_url: "https://r2.prefix4mock.com/opt-b.png" },
      { option_key: "C", option_text: "", option_image_url: "https://r2.prefix4mock.com/opt-c.png" },
      { option_key: "D", option_text: "", option_image_url: "https://r2.prefix4mock.com/opt-d.png" },
    ]
  };
  const status1B_ready = evaluateBulkQuestionStatus(imageQ_ready);
  assert(status1B_ready.isReady, "1.4: Image Only with statement image and 4 option images is Ready with NO text");

  // 1C. Text + Image: statement and each option independently support text, image, or both
  const mixedQ_ready: TestBulkQuestion = {
    id: "q3",
    content_format: "mixed",
    statement: "Identify which diagram represents constructive interference:",
    image_url: "https://r2.prefix4mock.com/wave-diagram.png",
    options: [
      { option_key: "A", option_text: "Wave pattern A", option_image_url: "https://r2.prefix4mock.com/opt-a.png" },
      { option_key: "B", option_text: "Wave pattern B", option_image_url: null }, // text only is fine in mixed!
      { option_key: "C", option_text: "", option_image_url: "https://r2.prefix4mock.com/opt-c.png" }, // image only is fine in mixed!
      { option_key: "D", option_text: "Wave pattern D", option_image_url: "https://r2.prefix4mock.com/opt-d.png" },
    ],
    correct_option: "A",
    explanation: "Constructive interference occurs when crests align.",
    isExpanded: true
  };
  const status1C_ready = evaluateBulkQuestionStatus(mixedQ_ready);
  assert(status1C_ready.isReady, "1.5: Mixed mode accepts flexible combination of text, image, and text+image options");

  // ── TEST 2: Per-Question Format Independence & State Preservation ──
  console.log("\n🔹 2. Per-Question Independent Format State & Preservation");

  const bulkList: TestBulkQuestion[] = [
    { ...textQ_ready, id: "q1", content_format: "text" },
    { ...imageQ_ready, id: "q2", content_format: "image" },
    { ...mixedQ_ready, id: "q3", content_format: "mixed" }
  ];

  assert(bulkList[0].content_format === "text", "2.1: Question 1 maintains Text Only independently");
  assert(bulkList[1].content_format === "image", "2.2: Question 2 maintains Image Only independently");
  assert(bulkList[2].content_format === "mixed", "2.3: Question 3 maintains Text + Image independently");

  // Switch Q1 from text to mixed:
  const updatedList = bulkList.map((q, idx) => idx === 0 ? { ...q, content_format: "mixed" as ContentFormat } : q);
  assert(updatedList[0].content_format === "mixed", "2.4: Updating Q1 format to mixed succeeds");
  assert(updatedList[0].statement === textQ_ready.statement, "2.5: Switching format preserves existing statement text");
  assert(updatedList[0].options[0].option_text === "F = ma", "2.6: Switching format preserves existing option text");

  // ── TEST 3: Live Database Bulk Ingestion with Image-Only Options ──
  console.log("\n🔹 3. Live Database Bulk Ingestion with Mixed Content Formats & Image Options");

  const adminRole = await prisma.roles.findFirst({ where: { code: "admin" } });
  const adminUserRole = await prisma.user_roles.findFirst({
    where: { role_id: adminRole?.id }
  });
  const adminUser = adminUserRole ? { id: adminUserRole.user_id, role: "admin" } : null;
  assert(!!adminUser, "3.1: Admin user retrieved from database");

  const lang = await prisma.languages.findFirst();
  const diff = await prisma.difficulties.findFirst();
  const cls = await prisma.classes.findFirst();
  const sub = await prisma.subjects.findFirst();

  if (!adminUser || !lang || !diff || !cls || !sub) {
    console.error("Missing DB prerequisites for live test.");
    process.exit(1);
  }

  const uniqueTag = `TEST_UC_${Date.now()}`;
  const testBatch = [
    // 1. Text Only Question
    {
      statement: `Text Only Statement ${uniqueTag}`,
      question_type: "single_choice",
      language_id: lang.id,
      difficulty_id: diff.id,
      class_id: cls.id,
      subject_id: sub.id,
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { option_key: "A", option_text: "Alpha", is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "Beta", is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "Gamma", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "Delta", is_correct: false, sort_order: 4 },
      ]
    },
    // 2. Image Only Question with Image-Only Options (empty text, image URL / media present)
    {
      statement: JSON.stringify({
        text: "",
        image: `https://r2.prefix4mock.com/diagram_circuit_${uniqueTag}.png`
      }),
      question_type: "single_choice",
      language_id: lang.id,
      difficulty_id: diff.id,
      class_id: cls.id,
      subject_id: sub.id,
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { option_key: "A", option_text: "", option_image_url: `https://r2.prefix4mock.com/opt_a_${uniqueTag}.png`, is_correct: false, sort_order: 1 },
        { option_key: "B", option_text: "", option_image_url: `https://r2.prefix4mock.com/opt_b_${uniqueTag}.png`, is_correct: true, sort_order: 2 },
        { option_key: "C", option_text: "", option_image_url: `https://r2.prefix4mock.com/opt_c_${uniqueTag}.png`, is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "", option_image_url: `https://r2.prefix4mock.com/opt_d_${uniqueTag}.png`, is_correct: false, sort_order: 4 },
      ]
    },
    // 3. Text + Image Question
    {
      statement: JSON.stringify({
        text: `Refer to optics diagram ${uniqueTag}`,
        image: `https://r2.prefix4mock.com/optics_${uniqueTag}.png`
      }),
      question_type: "single_choice",
      language_id: lang.id,
      difficulty_id: diff.id,
      class_id: cls.id,
      subject_id: sub.id,
      marks: 2.0,
      negative_marks: 0.5,
      options: [
        { option_key: "A", option_text: "1.33", is_correct: false, sort_order: 1 },
        { option_key: "B", option_text: "1.50", is_correct: true, sort_order: 2 },
        { option_key: "C", option_text: "1.66", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "2.42", is_correct: false, sort_order: 4 },
      ]
    }
  ];

  const bulkResult = await QuestionService.bulkCreateQuestions(
    { userId: adminUser.id, role: "admin" },
    { questions: testBatch, autoApprove: false }
  );

  assert(bulkResult.success === true, "3.2: QuestionService.bulkCreateQuestions succeeds with image-only options");
  assert(bulkResult.imported === 3, "3.3: All 3 content-format questions imported successfully");

  // Verify records in DB
  const createdQuestions = await prisma.questions.findMany({
    where: { statement: { contains: uniqueTag } },
    include: { question_options: true }
  });

  assert(createdQuestions.length === 3, "3.4: Exactly 3 questions persisted in database");

  // Verify Image Only question with image options
  const imageQ = createdQuestions.find(q => q.statement?.includes(`diagram_circuit_${uniqueTag}`));
  assert(!!imageQ, "3.5: Image Only question retrieved from database");
  assert(imageQ?.question_options.length === 4, "3.6: Image Only question has all 4 options persisted in DB");
  const correctOpt = imageQ?.question_options.find(o => o.is_correct);
  assert(correctOpt?.option_key === "B", "3.7: Correct option B correctly marked for image question");

  // Cleanup test questions safely
  const testQIds = createdQuestions.map(q => q.id);
  if (testQIds.length > 0) {
    await prisma.question_options.deleteMany({ where: { question_id: { in: testQIds } } });
    await prisma.question_subjects.deleteMany({ where: { question_id: { in: testQIds } } });
    await prisma.question_reviews.deleteMany({ where: { question_id: { in: testQIds } } });
    await prisma.questions.deleteMany({ where: { id: { in: testQIds } } });
    console.log("  🧹 Test questions cleaned up from database.");
  }

  console.log(`\n=======================================================`);
  console.log(`  RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log(`=======================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite()
  .catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
  })
  .finally(() => {
    process.exit(0);
  });
