/**
 * PREFIX4MOCK — UNIVERSAL SESSION BUILDER PHASE 3
 * Schedule & Publish Verification Suite (Dual Media Uploads, Quiz Venue, R2, Quiz Key, Mock Review)
 */

import http from "http";
import crypto from "crypto";
import { createApp } from "../app";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import sharp from "sharp";

let server: http.Server;
let baseUrl: string;
let passed = 0;
let failed = 0;

function check(cond: boolean, name: string, detail?: any) {
  if (cond) {
    console.log(`  \x1b[32mPASS\x1b[0m: ${name}`);
    passed++;
  } else {
    console.error(
      `  \x1b[31mFAIL\x1b[0m: ${name}`,
      detail !== undefined ? JSON.stringify(detail) : ""
    );
    failed++;
  }
}

async function apiReq(
  method: string,
  endpoint: string,
  token?: string,
  body?: any
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, baseUrl);
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    let rawPayload: string | undefined;
    if (body !== undefined) {
      rawPayload = JSON.stringify(body);
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = String(Buffer.byteLength(rawPayload));
    }

    const req = http.request(url, { method, headers }, (res) => {
      let raw = "";
      res.on("data", (chunk) => (raw += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode || 500, body: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode || 500, body: raw });
        }
      });
    });
    req.on("error", reject);
    if (rawPayload) req.write(rawPayload);
    req.end();
  });
}

async function main() {
  console.log("\n=======================================================");
  console.log("  UNIVERSAL SESSION BUILDER PHASE 3 — VERIFICATION SUITE");
  console.log("=======================================================\n");

  const createdUserIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdMockIds: string[] = [];
  const createdQuestionIds: string[] = [];

  try {
    const app = createApp();
    server = app.listen(0);
    const addr = server.address() as any;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const stamp = Date.now();
    const roles = await prisma.roles.findMany({
      where: { code: { in: ["admin", "expert", "student"] } },
    });
    const roleMap = new Map(roles.map((r) => [r.code, r.id]));

    const createTestUser = async (
      roleName: "admin" | "expert" | "student",
      prefix: string,
      displayName: string
    ) => {
      const uid = crypto.randomUUID();
      const email = `${prefix}.${stamp}@prefix4mock.test`;
      await prisma.public_users.create({
        data: {
          id: uid,
          email,
          account_status: "active",
          onboarding_completed: true,
        },
      });
      await prisma.user_profiles.create({
        data: {
          user_id: uid,
          display_name: displayName,
          first_name: displayName.split(" ")[0] || "Test",
          last_name: displayName.split(" ")[1] || "User",
          onboarding_completed: true,
        },
      });
      const rid = roleMap.get(roleName);
      if (rid) {
        await prisma.user_roles.create({ data: { user_id: uid, role_id: rid } });
      }
      if (roleName === "expert") {
        await prisma.expert_profiles.create({
          data: {
            user_id: uid,
            qualification: "PhD",
            designation: "Subject Expert",
            verification_status: "verified" as any,
          },
        });
      }
      const sess = await SessionService.createSession(
        {
          id: uid,
          email,
          role: roleName,
          accountStatus: "active",
          onboardingCompleted: true,
        },
        { headers: { "user-agent": "Phase3-Backend-Suite/1.0" } } as any
      );
      createdUserIds.push(uid);
      if (sess.sessionId) createdSessionIds.push(sess.sessionId);
      return { id: uid, email, token: sess.accessToken };
    };

    console.log("1. Setting up synthetic test accounts & questions...");
    const adminUser = await createTestUser("admin", "p3_admin", "Phase 3 Admin");
    const expertUser = await createTestUser("expert", "p3_expert", "Phase 3 Expert");

    // Fetch real taxonomy IDs for questions
    const lang = await prisma.languages.findFirst({ select: { id: true } });
    const diff = await prisma.difficulties.findFirst({ select: { id: true } });
    if (!lang || !diff) {
      throw new Error("Database missing seeded languages or difficulties.");
    }

    // Create 15 synthetic questions for testing
    for (let i = 1; i <= 15; i++) {
      const q = await prisma.questions.create({
        data: {
          question_code: `P3Q-${stamp}-${i}`,
          statement: `Synthetic Phase 3 Question #${i} (${stamp})`,
          question_type: "single_choice",
          marks: 1.0,
          negative_marks: 0.33,
          language_id: lang.id,
          difficulty_id: diff.id,
          created_by: adminUser.id,
          status: "approved",
          session_type: "mock",
          question_options: {
            create: [
              { option_key: "A", option_text: "Option A", is_correct: true },
              { option_key: "B", option_text: "Option B", is_correct: false },
            ],
          },
        },
      });
      createdQuestionIds.push(q.id);
    }
    check(createdQuestionIds.length === 15, "Created 15 synthetic test questions");

    // ─────────────────────────────────────────────────────────
    // TEST SECTION 1: Dual Image Uploads to Cloudflare R2
    // ─────────────────────────────────────────────────────────
    console.log("\n2. Media Uploads (Profile 1:1 & Banner Wide) to Cloudflare R2...");

    // Generate valid test PNGs with Sharp
    const validSquarePng = await sharp({
      create: {
        width: 300,
        height: 300,
        channels: 4,
        background: { r: 124, g: 58, b: 237, alpha: 1 }, // Purple
      },
    })
      .png()
      .toBuffer();

    const validWidePng = await sharp({
      create: {
        width: 1200,
        height: 600,
        channels: 4,
        background: { r: 29, g: 107, b: 255, alpha: 1 }, // Blue
      },
    })
      .png()
      .toBuffer();

    // 1.1 Upload square profile image (poster)
    const profileUploadRes = await apiReq(
      "POST",
      "/api/admin/mocks/upload-media",
      adminUser.token,
      {
        mediaType: "poster",
        fileName: "quiz_profile_test.png",
        mimeType: "image/png",
        base64Data: validSquarePng.toString("base64"),
      }
    );
    check(
      profileUploadRes.status === 200 && Boolean(profileUploadRes.body?.data?.publicUrl),
      "Admin uploads Square Profile Image (1:1) to R2 successfully",
      profileUploadRes.body
    );
    const profileUrl = profileUploadRes.body?.data?.publicUrl;

    // 1.2 Upload wide banner image
    const bannerUploadRes = await apiReq(
      "POST",
      "/api/admin/mocks/upload-media",
      adminUser.token,
      {
        mediaType: "banner",
        fileName: "quiz_banner_test.png",
        mimeType: "image/png",
        base64Data: validWidePng.toString("base64"),
      }
    );
    check(
      bannerUploadRes.status === 200 && Boolean(bannerUploadRes.body?.data?.publicUrl),
      "Admin uploads Wide Banner Image (16:9) to R2 successfully",
      bannerUploadRes.body
    );
    const bannerUrl = bannerUploadRes.body?.data?.publicUrl;

    // 1.3 Expert uploads media
    const expertUploadRes = await apiReq(
      "POST",
      "/api/expert/mocks/upload-media",
      expertUser.token,
      {
        mediaType: "poster",
        fileName: "expert_poster.png",
        mimeType: "image/png",
        base64Data: validSquarePng.toString("base64"),
      }
    );
    check(
      expertUploadRes.status === 200 && Boolean(expertUploadRes.body?.data?.publicUrl),
      "Expert uploads Profile Image to R2 successfully"
    );

    // 1.4 Reject invalid MIME
    const badMimeRes = await apiReq(
      "POST",
      "/api/admin/mocks/upload-media",
      adminUser.token,
      {
        mediaType: "poster",
        fileName: "malicious.exe",
        mimeType: "application/x-msdownload",
        base64Data: Buffer.from("MZ fake executable header").toString("base64"),
      }
    );
    check(
      badMimeRes.status === 400,
      "Upload rejects non-whitelisted MIME type (application/x-msdownload -> 400)",
      badMimeRes.body
    );

    // 1.5 Reject oversized profile image (> 2 MB)
    const oversizedProfileBuffer = Buffer.alloc(2.5 * 1024 * 1024, 0); // 2.5 MB
    const oversizeRes = await apiReq(
      "POST",
      "/api/admin/mocks/upload-media",
      adminUser.token,
      {
        mediaType: "poster",
        fileName: "oversized_profile.png",
        mimeType: "image/png",
        base64Data: oversizedProfileBuffer.toString("base64"),
      }
    );
    check(
      oversizeRes.status === 400,
      "Upload rejects profile image exceeding 2 MB limit (400 Bad Request)"
    );

    // ─────────────────────────────────────────────────────────
    // TEST SECTION 2: Quiz Session Schedule & Direct Publish with Venue
    // ─────────────────────────────────────────────────────────
    console.log("\n3. Quiz Session Schedule & Publish with Venue + Entry Key...");

    // 2.1 Create Quiz Draft with venue and images
    const quizDraftRes = await apiReq(
      "POST",
      "/api/admin/mocks/draft",
      adminUser.token,
      {
        session_type: "quiz",
        title: `Geography Chapter-wise Quiz - Set 01 (${stamp})`,
        description: "A chapter-wise quiz on Geography for Class 10.",
        instructions: "Read all instructions carefully before starting the quiz.",
        target_role: "all",
        est_duration_mins: 60,
        marks_per_question: 1,
        negative_marks: 0.33,
        difficulty: "Medium",
        venue: "Dhaka City College, Dhanmondi, Dhaka – 1205",
        profile_image_url: profileUrl,
        banner_image_url: bannerUrl,
        schedule: {
          exam_type: "scheduled",
          exam_date: "2026-11-20",
          start_time: "10:00",
          grace_time_mins: 10,
        },
        registration: {
          registration_start: "2026-11-13T10:00:00.000Z",
          registration_end: "2026-11-19T23:59:00.000Z",
          max_participants: 500,
        },
      }
    );
    check(quizDraftRes.status === 200, "Admin saves Quiz Session Draft in PostgreSQL");
    const quizId = quizDraftRes.body?.data?.mock?.id;
    if (quizId) createdMockIds.push(quizId);

    // 2.2 Reserve 3 questions for the quiz
    const quizReserveRes = await apiReq(
      "POST",
      `/api/admin/mocks/${quizId}/questions/reserve`,
      adminUser.token,
      { question_ids: [createdQuestionIds[0], createdQuestionIds[1], createdQuestionIds[2]] }
    );
    check(quizReserveRes.status === 200, "Reserved 3 questions into Quiz session");

    // 2.3 Publish Quiz Session directly
    const quizPublishRes = await apiReq(
      "PUT",
      `/api/admin/mocks/${quizId}`,
      adminUser.token,
      {
        status: "scheduled",
        title: `Geography Chapter-wise Quiz - Set 01 (${stamp})`,
        venue: "Dhaka City College, Dhanmondi, Dhaka – 1205",
        profile_image_url: profileUrl,
        banner_image_url: bannerUrl,
        schedule: {
          exam_type: "scheduled",
          exam_date: "2026-11-20",
          start_time: "10:00",
          grace_time_mins: 10,
        },
        registration: {
          registration_start: "2026-11-13T10:00:00.000Z",
          registration_end: "2026-11-19T23:59:00.000Z",
          max_participants: 500,
        },
      }
    );
    check(
      quizPublishRes.status === 200,
      "Quiz Session published directly as scheduled",
      quizPublishRes.body
    );

    const publishedQuiz = quizPublishRes.body?.data?.mock;
    check(
      Boolean(publishedQuiz?.quiz_key && publishedQuiz.quiz_key.length === 4),
      `Quiz auto-generated secure 4-character Quiz Entry Key: "${publishedQuiz?.quiz_key}"`
    );
    check(
      publishedQuiz?.venue === "Dhaka City College, Dhanmondi, Dhaka – 1205",
      "Quiz persisted venue in public.mocks table"
    );
    check(
      Boolean(publishedQuiz?.profile_image_url || publishedQuiz?.poster_media_id),
      "Quiz persisted poster image reference in database"
    );

    // ─────────────────────────────────────────────────────────
    // TEST SECTION 3: Expert Mock Submission for Review & Admin Approval Workflow
    // ─────────────────────────────────────────────────────────
    console.log("\n4. Mock Session Schedule, Expert Submit Review, & Admin Approval Workflow...");

    // 3.1 Expert creates Mock Draft with 10 questions
    const mockDraftRes = await apiReq(
      "POST",
      "/api/expert/mocks/draft",
      expertUser.token,
      {
        session_type: "mock",
        title: `Full-Length Mock Exam – Stage 1 (${stamp})`,
        description: "Full-length mock exam created by Expert.",
        target_role: "all",
        est_duration_mins: 60,
        marks_per_question: 1,
        negative_marks: 0.25,
        difficulty: "Medium",
        profile_image_url: profileUrl,
        banner_image_url: bannerUrl,
        schedule: {
          exam_type: "scheduled",
          exam_date: "2026-11-25",
          start_time: "11:00",
          grace_time_mins: 15,
        },
      }
    );
    check(mockDraftRes.status === 200, "Expert creates Mock session draft");
    const mockId = mockDraftRes.body?.data?.mock?.id;
    if (mockId) createdMockIds.push(mockId);

    // 3.2 Reserve 10 questions into Mock session
    const mockQuestionsToReserve = createdQuestionIds.slice(3, 13);
    const mockReserveRes = await apiReq(
      "POST",
      `/api/expert/mocks/${mockId}/questions/reserve`,
      expertUser.token,
      { question_ids: mockQuestionsToReserve }
    );
    check(mockReserveRes.status === 200, "Expert reserves 10 questions into Mock draft");

    // 3.3 Expert submits for review
    const submitReviewRes = await apiReq(
      "POST",
      `/api/expert/mocks/${mockId}/submit`,
      expertUser.token
    );
    check(
      submitReviewRes.status === 200 && submitReviewRes.body?.data?.newStatus === "pending_review",
      "Expert submits Mock for review -> status transitions to 'pending_review'"
    );

    // 3.4 Verify questions remain reserved exclusively while in 'pending_review'
    const conflictRes = await apiReq(
      "POST",
      `/api/admin/mocks/${quizId}/questions/reserve`,
      adminUser.token,
      { question_ids: [mockQuestionsToReserve[0]] }
    );
    check(
      conflictRes.status === 409,
      "Under-review Mock questions remain strictly locked against other sessions (409 Conflict)"
    );

    // 3.5 Admin approves Expert Mock
    const approveRes = await apiReq(
      "POST",
      "/api/admin/mocks/approval",
      adminUser.token,
      {
        id: mockId,
        mock_id: mockId,
        action: "approve",
        review_notes: "Approved by Admin for scheduled release",
      }
    );
    check(
      approveRes.status === 200,
      "Admin approves Expert Mock session -> transitions to 'scheduled'"
    );

    // 3.6 Verify approved Mock in database
    if (mockId) {
      const approvedMockDb = await prisma.mocks.findUnique({
        where: { id: mockId },
        include: {
          mock_media_mock_media_mock_idTomocks: true,
        },
      });
      check(
        approvedMockDb?.status === "scheduled" || approvedMockDb?.status === "live",
        "Database confirms Mock status is scheduled/live"
      );
      check(
        (approvedMockDb?.mock_media_mock_media_mock_idTomocks?.length ?? 0) >= 1,
        "Database confirms mock_media records persisted for profile/banner"
      );
    }

    console.log("\n=======================================================");
    console.log(`  PHASE 3 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log("=======================================================\n");

  } catch (fatalErr: any) {
    console.error("Fatal error during Phase 3 verification:", fatalErr);
    failed++;
  } finally {
    console.log("Cleaning up synthetic Phase 3 verification records...");
    for (const mid of createdMockIds) {
      await prisma.mock_questions.deleteMany({ where: { mock_id: mid } });
      await prisma.mock_media.deleteMany({ where: { mock_id: mid } });
      await prisma.mock_schedules.deleteMany({ where: { mock_id: mid } });
      await prisma.mock_rules_and_security.deleteMany({ where: { mock_id: mid } });
      await prisma.mock_registrations.deleteMany({ where: { mock_id: mid } });
      await prisma.mocks.deleteMany({ where: { id: mid } });
    }
    for (const qid of createdQuestionIds) {
      await prisma.question_options.deleteMany({ where: { question_id: qid } });
      await prisma.session_question_reservations.deleteMany({ where: { question_id: qid } });
      await prisma.questions.deleteMany({ where: { id: qid } });
    }
    for (const uid of createdUserIds) {
      await prisma.user_roles.deleteMany({ where: { user_id: uid } });
      await prisma.expert_profiles.deleteMany({ where: { user_id: uid } });
      await prisma.user_profiles.deleteMany({ where: { user_id: uid } });
      await prisma.public_users.deleteMany({ where: { id: uid } });
    }
    for (const sid of createdSessionIds) {
      await prisma.user_sessions.deleteMany({ where: { id: sid } });
    }
    if (server) server.close();
    await prisma.$disconnect();
  }

  if (failed > 0) {
    process.exit(1);
  }
}

main();
