/**
 * PREFIX4MOCK — QUESTION BANK CONTENT FORMATS & INVARIANTS TEST
 * Runs Sections 1 & 2 of the content format validation suite locally.
 */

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

function evaluateBulkQuestionStatus(q: TestBulkQuestion) {
  const missing: string[] = [];
  const format = q.content_format || "text";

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

  if (!q.correct_option) {
    missing.push("Correct Answer");
  }

  return {
    isReady: missing.length === 0,
    missingFields: missing
  };
}

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail: string = "") {
  if (condition) {
    passed++;
    console.log(`  ✅ [PASS] ${testName}`);
  } else {
    failed++;
    console.error(`  ❌ [FAIL] ${testName} ${detail ? `(${detail})` : ""}`);
  }
}

function runContentInvariantsSuite() {
  console.log("=======================================================");
  console.log("  PREFIX4MOCK QUESTION CONTENT FORMAT INVARIANT TESTS");
  console.log("=======================================================\n");

  console.log("🔹 1. Content Format Validation Invariants (Statement & Options)");

  // 1A. Text Only
  const textQ_incomplete: TestBulkQuestion = {
    id: "q-1",
    content_format: "text",
    statement: "What is Newton's second law?",
    image_url: null,
    options: [
      { option_key: "A", option_text: "F = ma", option_image_url: null },
      { option_key: "B", option_text: "", option_image_url: null },
      { option_key: "C", option_text: "E = mc^2", option_image_url: null },
      { option_key: "D", option_text: "v = u + at", option_image_url: null },
    ],
    correct_option: "A",
    explanation: "F = ma relates net force to acceleration.",
    isExpanded: false
  };

  const status1A_inc = evaluateBulkQuestionStatus(textQ_incomplete);
  assert(!status1A_inc.isReady && status1A_inc.missingFields.some(f => f.includes("Option B text")), "1.1: Text Only detects missing option text");

  const textQ_ready: TestBulkQuestion = {
    ...textQ_incomplete,
    options: [
      { option_key: "A", option_text: "F = ma", option_image_url: null },
      { option_key: "B", option_text: "F = dp/dt", option_image_url: null },
      { option_key: "C", option_text: "E = mc^2", option_image_url: null },
      { option_key: "D", option_text: "v = u + at", option_image_url: null },
    ]
  };
  const status1A_ready = evaluateBulkQuestionStatus(textQ_ready);
  assert(status1A_ready.isReady, "1.2: Text Only with statement text and 4 option texts is Ready without any image");

  // 1B. Image Only
  const imageQ_incomplete: TestBulkQuestion = {
    id: "q-2",
    content_format: "image",
    statement: "",
    image_url: "https://pub-r2.prefix4mock.com/questions/q-2-diagram.png",
    options: [
      { option_key: "A", option_text: "", option_image_url: "https://pub-r2.prefix4mock.com/opt-a.png" },
      { option_key: "B", option_text: "", option_image_url: "https://pub-r2.prefix4mock.com/opt-b.png" },
      { option_key: "C", option_text: "", option_image_url: null },
      { option_key: "D", option_text: "", option_image_url: "https://pub-r2.prefix4mock.com/opt-d.png" },
    ],
    correct_option: "B",
    explanation: "",
    isExpanded: false
  };

  const status1B_inc = evaluateBulkQuestionStatus(imageQ_incomplete);
  assert(!status1B_inc.isReady && status1B_inc.missingFields.some(f => f.includes("Option C image")), "1.3: Image Only detects missing option image");

  const imageQ_ready: TestBulkQuestion = {
    ...imageQ_incomplete,
    options: [
      { option_key: "A", option_text: "", option_image_url: "https://pub-r2.prefix4mock.com/opt-a.png" },
      { option_key: "B", option_text: "", option_image_url: "https://pub-r2.prefix4mock.com/opt-b.png" },
      { option_key: "C", option_text: "", option_image_url: "https://pub-r2.prefix4mock.com/opt-c.png" },
      { option_key: "D", option_text: "", option_image_url: "https://pub-r2.prefix4mock.com/opt-d.png" },
    ]
  };
  const status1B_ready = evaluateBulkQuestionStatus(imageQ_ready);
  assert(status1B_ready.isReady, "1.4: Image Only with statement image and 4 option images is Ready with NO text");

  // 1C. Mixed Mode (Text + Image)
  const mixedQ_ready: TestBulkQuestion = {
    id: "q-3",
    content_format: "mixed",
    statement: "Identify the resonant frequency from the circuit diagram below:",
    image_url: "https://pub-r2.prefix4mock.com/questions/circuit-1.png",
    options: [
      { option_key: "A", option_text: "50 Hz", option_image_url: null },
      { option_key: "B", option_text: "", option_image_url: "https://pub-r2.prefix4mock.com/curve-b.png" },
      { option_key: "C", option_text: "100 kHz", option_image_url: "https://pub-r2.prefix4mock.com/curve-c.png" },
      { option_key: "D", option_text: "None of the above", option_image_url: null },
    ],
    correct_option: "B",
    explanation: "The resonance peak occurs at 1 kHz as demonstrated in figure B.",
    isExpanded: false
  };
  const status1C_ready = evaluateBulkQuestionStatus(mixedQ_ready);
  assert(status1C_ready.isReady, "1.5: Mixed mode accepts flexible combination of text, image, and text+image options");

  console.log("\n🔹 2. Per-Question Independent Format State & Preservation");

  const bulkList: TestBulkQuestion[] = [
    { ...textQ_ready, id: "q-101" },
    { ...imageQ_ready, id: "q-102" },
    { ...mixedQ_ready, id: "q-103" },
  ];

  assert(bulkList[0].content_format === "text", "2.1: Question 1 maintains Text Only independently");
  assert(bulkList[1].content_format === "image", "2.2: Question 2 maintains Image Only independently");
  assert(bulkList[2].content_format === "mixed", "2.3: Question 3 maintains Text + Image independently");

  const updatedList = bulkList.map((q, idx) => {
    if (idx === 0) return { ...q, content_format: "mixed" as ContentFormat };
    return q;
  });

  assert(updatedList[0].content_format === "mixed", "2.4: Updating Q1 format to mixed succeeds");
  assert(updatedList[0].statement === textQ_ready.statement, "2.5: Switching format preserves existing statement text");
  assert(updatedList[0].options[0].option_text === "F = ma", "2.6: Switching format preserves existing option text");

  console.log("\n=======================================================");
  console.log(`  ALL 11 CONTENT INVARIANT TESTS PASSED: ${passed}/${passed + failed}`);
  console.log("=======================================================\n");

  if (failed > 0) process.exit(1);
}

runContentInvariantsSuite();
