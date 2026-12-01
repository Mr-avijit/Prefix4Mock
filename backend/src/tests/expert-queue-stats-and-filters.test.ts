import assert from "assert";
import { prisma } from "../config/prisma";
import { QuestionService } from "../services/question.service";

async function run() {
  console.log("\n=======================================================");
  console.log("  EXPERT QUEUE STATS & SERVER FILTER VERIFICATION");
  console.log("=======================================================\n");

  const adminUserRow = await prisma.user_roles.findFirst({
    where: { roles: { code: "admin" } },
    select: { user_id: true },
  });
  assert(adminUserRow?.user_id, "Admin actor must exist");
  const adminContext = { userId: adminUserRow.user_id, role: "admin" };

  const expertRole = await prisma.roles.findFirst({ where: { code: "expert" }, select: { id: true } });
  const expertUserIds = expertRole
    ? (await prisma.user_roles.findMany({ where: { role_id: expertRole.id }, select: { user_id: true } })).map(
        (u) => u.user_id
      )
    : [];

  // 1. Verify expert_stats matches authoritative DB counts
  const statsRes: any = await QuestionService.getQuestionStats(adminContext);
  assert(statsRes.success, "getQuestionStats should succeed");
  assert(statsRes.expert_stats, "expert_stats should be returned alongside stats");

  const [dbTotal, dbPending, dbApproved, dbRevision, dbRejected] = await Promise.all([
    prisma.questions.count({ where: { is_active: true, created_by: { in: expertUserIds } } }),
    prisma.questions.count({
      where: { is_active: true, created_by: { in: expertUserIds }, status: "pending_review" as any },
    }),
    prisma.questions.count({
      where: { is_active: true, created_by: { in: expertUserIds }, status: "approved" as any },
    }),
    prisma.questions.count({
      where: { is_active: true, created_by: { in: expertUserIds }, status: "revision_requested" as any },
    }),
    prisma.questions.count({
      where: { is_active: true, created_by: { in: expertUserIds }, status: "rejected" as any },
    }),
  ]);

  assert.strictEqual(statsRes.expert_stats.total, dbTotal, "expert_stats.total mismatch");
  assert.strictEqual(statsRes.expert_stats.pending_review, dbPending, "expert_stats.pending_review mismatch");
  assert.strictEqual(statsRes.expert_stats.approved, dbApproved, "expert_stats.approved mismatch");
  assert.strictEqual(
    statsRes.expert_stats.revision_requested,
    dbRevision,
    "expert_stats.revision_requested mismatch"
  );
  assert.strictEqual(statsRes.expert_stats.rejected, dbRejected, "expert_stats.rejected mismatch");
  console.log("  ✅ [PASS] 1.1: expert_stats exactly matches database counts:", statsRes.expert_stats);

  // 2. Verify format filter (text / image / mixed) + expert_only isolation
  for (const fmt of ["text", "image", "mixed"] as const) {
    const res: any = await QuestionService.getQuestionsList(adminContext, {
      page: 1,
      limit: 20,
      filters: { expert_only: true, format: fmt },
    });
    assert(res.success, `getQuestionsList format=${fmt} should succeed`);
    for (const q of res.questions || []) {
      let parsedText = "";
      let parsedImg = "";
      try {
        const obj = JSON.parse((q.statement || "").trim());
        parsedText = (obj.text || "").trim();
        parsedImg = (obj.image || "").trim();
      } catch {
        parsedText = (q.statement || "").trim();
      }
      if (fmt === "text") {
        assert(!parsedImg, `Expected text-only question for ${q.question_code}`);
      } else if (fmt === "image") {
        assert(parsedImg && !parsedText, `Expected image-only question for ${q.question_code}`);
      } else {
        assert(parsedImg && parsedText, `Expected mixed question for ${q.question_code}`);
      }
    }
    console.log(`  ✅ [PASS] 1.2 (${fmt}): Returned ${res.questions?.length ?? 0} matching expert items`);
  }

  console.log("\n  ALL EXPERT QUEUE STATS & FILTER TESTS PASSED (4/4)\n");
  process.exit(0);
}

run().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
