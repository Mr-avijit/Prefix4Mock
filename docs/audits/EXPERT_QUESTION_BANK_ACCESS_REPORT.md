# PREFIX4MOCK — EXPERT QUESTION BANK ACCESS & RBAC IMPLEMENTATION REPORT

**Executive Architecture & Role-Based Access Audit**  
**Date:** November 4, 2026  
**Roles Evaluated:** Expert vs. Administrator vs. Student  
**Architecture:** Next.js (Frontend) → Authenticated Express API → Prisma 6.19.3 → PostgreSQL (Supabase)  
**Verification Results:** 18/18 RBAC Tests Passed (100% Exit Code 0)  

---

## 1. Executive Summary

This engineering audit and implementation establishes complete, secure Question Bank access for the **Expert** role in Prefix4Mock. Prior to this enhancement, the Question Bank had been migrated from direct Supabase access to an authenticated Express backend with Prisma ORM for administrators, but lacked dedicated Expert navigation, role-scoped KPI analytics, and server-side RBAC protection around author-level isolation, read-only locking on approved questions, revision feedback, and taxonomy mutation guards.

### Key Milestones Delivered:
1. **Dedicated Expert Dashboard Navigation**: Added a prominent Question Bank navigation item pointing directly to `/expert/questions` with a `HelpCircle` icon, active route highlighting, and strict role gating (visible only to Experts and Admins).
2. **Dedicated Expert Workspace Route**: Implemented `/expert/questions/page.tsx` utilizing the high-performance Liquid Glass `QuestionBankClient` configured for `role="expert"`. Added automatic redirect from legacy `/expert/question-bank`.
3. **Role-Scoped KPI Cards**: Configured live database-backed metrics for Experts ("My Total Questions", "Approved", "Pending Review", "Needs Revision") strictly computed from live PostgreSQL queries filtered by `created_by: userId`.
4. **Cross-Author Isolation**: Verified and enforced that Experts can only view and edit their own questions and system-approved reference questions. Draft, pending, and rejected questions from other Experts are strictly invisible and inaccessible.
5. **Read-Only Lock on Approved Questions**: Enforced server-side checks returning HTTP 403 Forbidden if an Expert attempts to edit or delete a question once approved by an administrator.
6. **Rejection & Resubmission Workflow**: Implemented admin rejection feedback (`rejection_reason` + `question_reviews` audit log). When an Expert updates a rejected question, it automatically transitions status back to `pending_review` and clears the rejection reason.
7. **Strict Taxonomy Protection**: Locked Class, Subject, Topic, and Exam Category mutations strictly to `role === "admin"`. Expert attempts are rejected with HTTP 403 Forbidden.
8. **100% Test Coverage**: Executed targeted integration test suite `backend/src/tests/expert-question-rbac.test.ts` covering all 18 RBAC assertions without regressions.

---

## 2. Existing Question Bank & Expert Role Audit

An exhaustive code inspection was conducted across the frontend and backend architectures:

| Architectural Layer | File / Location | Findings & Resolutions |
| :--- | :--- | :--- |
| **Expert Navigation** | `frontend/components/dashboard/navigationConfig.ts` | Found legacy link pointing to `/expert/question-bank`. Updated to `/expert/questions` with `HelpCircle` icon and strict role visibility `roles: ["expert"]`. |
| **Expert Page Route** | `frontend/app/expert/questions/page.tsx` | Created standard Next.js route wrapping `QuestionBankClient role="expert"` inside `PageContainer`. Maintained backward compatibility via redirect on `/expert/question-bank`. |
| **Question Routes** | `backend/src/routes/question.routes.ts` | Gated queries (`GET /`, `GET /metadata`, `GET /stats`), creation (`POST /`), editing (`PUT /:id`), and deletion (`DELETE /:id`) to `["expert", "admin"]`. Locked status patch (`PATCH /:id/status`, `PATCH /batch/status`) and taxonomy mutations to `["admin"]`. |
| **Question Controller** | `backend/src/controllers/question.controller.ts` | Updated all controller methods to properly map `result.error` to standard HTTP status codes (`403 Forbidden`, `404 Not Found`, `400 Bad Request`) rather than returning 200 with error objects. |
| **Question Service** | `backend/src/services/question.service.ts` | Added author verification in `updateQuestion` and `deleteQuestion`. Added status checks ensuring approved questions cannot be modified/deleted by non-admins. Scoped stats and question lists by `created_by: userId`. Added review audit log integration. |

---

## 3. Expert Dashboard Navigation

The Expert sidebar navigation was enhanced in `frontend/components/dashboard/navigationConfig.ts`:

```typescript
// frontend/components/dashboard/navigationConfig.ts
{
  label: "Question Bank",
  href: "/expert/questions",
  icon: HelpCircle,
  roles: ["expert"],
  section: "main"
}
```

### Route & Highlighting Behavior:
- **Path Matching**: Matches `/expert/questions` and all sub-routes (e.g. `/expert/questions/bulk-entry`).
- **Sidebar Integration**: Utilizes `SidebarNavItem.tsx` with Framer Motion spring-animated active indicator bar (`layoutId="sidebar-active-indicator"`) and Sky/Indigo active badge styling.
- **Role Isolation**: Only rendered when the authenticated session role is `expert`.

---

## 4. Dedicated Expert Question Bank Interface

The dedicated interface was implemented at `frontend/app/expert/questions/page.tsx`:

```tsx
// frontend/app/expert/questions/page.tsx
import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import QuestionBankClient from "@/components/admin/question-bank/QuestionBankClient";

export default function ExpertQuestionsPage() {
  return (
    <PageContainer>
      <QuestionBankClient role="expert" />
    </PageContainer>
  );
}
```

### UI Features for the Expert Role:
1. **Dynamic Header**: Displays *"My Question Bank"* and subtitle *"Author, review, and manage your academic and competitive mock questions."*
2. **Action Controls**:
   - `New Question`: Launches the multi-mode authoring modal (Text, Image, Mixed).
   - `Bulk Queue`: Launches the CSV/JSON question import workspace.
   - `Builder Tool`: Routes directly to `/expert/question-bank/bulk-entry`.
   - `Add Sub & Cat`: **Hidden** for Expert role (Admin-only).
3. **Filter Chips**:
   - `All`, `Approved`, `In Review`, `Needs Revision` (direct access to rejected questions), and `Drafts`.
4. **Card Action Buttons**:
   - `View Details`: Enabled for all visible questions.
   - `Edit Question`: Enabled **only** for questions owned by the Expert (`isOwner`) that are **not approved** (`q.status !== "approved"`).
   - `Delete Question`: Enabled **only** for questions owned by the Expert (`isOwner`) that are **not approved** (`q.status !== "approved"`).

---

## 5. Scoped Question Bank KPI Cards

KPI metrics for Experts are computed directly in PostgreSQL via Prisma and strictly scoped to the authenticated user's ID:

| KPI Card | Expert Title | Data Aggregation Filter (`role === "expert"`) | Admin Equivalent |
| :--- | :--- | :--- | :--- |
| **Card 1** | **My Total Questions** | `created_by: userId, is_active: true` | All active questions |
| **Card 2** | **Approved** | `created_by: userId, is_active: true, status: "approved"` | All approved questions |
| **Card 3** | **Pending Review** | `created_by: userId, is_active: true, status: in ["pending_review", "draft"]` | All pending questions |
| **Card 4** | **Needs Revision** | `created_by: userId, is_active: true, status: "rejected"` | Suspended/Archived questions |

### Implementation in `backend/src/services/question.service.ts`:
```typescript
static async getQuestionStats(user: { userId: string; role: string }) {
  const { userId, role } = user;
  const isExpert = role === "expert";

  const whereBase: any = { is_active: true };
  if (isExpert && userId) {
    whereBase.created_by = userId;
  }

  const [total, approved, pending, suspended] = await Promise.all([
    prisma.questions.count({ where: whereBase }),
    prisma.questions.count({ where: { ...whereBase, status: "approved" as any } }),
    prisma.questions.count({
      where: { ...whereBase, status: { in: ["pending_review", "draft"] as any } }
    }),
    prisma.questions.count({
      where: {
        ...whereBase,
        status: isExpert
          ? ("rejected" as any)
          : ({ in: ["suspended", "archived", "rejected"] as any })
      }
    })
  ]);

  return {
    success: true,
    stats: { total, approved, pending, suspended }
  };
}
```

---

## 6. Server-Side RBAC Enforcement

The server-side security layer guarantees that client-side tampering cannot bypass ownership or lifecycle controls:

### Matrix of Enforced Permissions:

| Action / Operation | Expert (Own Question) | Expert (Other's Question) | Expert (Approved Question) | Administrator |
| :--- | :---: | :---: | :---: | :---: |
| **List / View** | ✅ Allowed | ❌ Hidden (unless Approved) | ✅ View-Only Reference | ✅ Full Visibility |
| **Create Question** | ✅ Allowed (`pending_review`) | N/A | N/A | ✅ Allowed (`approved`) |
| **Edit Question** | ✅ Allowed | ❌ 403 Forbidden | ❌ 403 Forbidden | ✅ Full Edit |
| **Delete Question** | ✅ Allowed (if not in mock) | ❌ 403 Forbidden | ❌ 403 Forbidden | ✅ Full Delete |
| **Approve / Reject** | ❌ 403 Forbidden | ❌ 403 Forbidden | ❌ 403 Forbidden | ✅ Full Moderation |
| **Mutate Taxonomy** | ❌ 403 Forbidden | ❌ 403 Forbidden | ❌ 403 Forbidden | ✅ Full CRUD |

### Core Security Logic in `QuestionService`:
```typescript
// Authorship and Read-Only Guard on Update
const existingQ = await prisma.questions.findUnique({
  where: { id: questionId },
  select: { id: true, created_by: true, status: true, rejection_reason: true }
});

if (!existingQ) {
  return { success: false, error: "Question not found." };
}

if (role !== "admin") {
  if (existingQ.created_by !== userId) {
    return { success: false, error: "Unauthorized. You can only edit your own questions." };
  }
  if (existingQ.status === "approved") {
    return { success: false, error: "Approved questions are read-only for experts and cannot be modified." };
  }
}

// Automatic resubmission transition on expert update
const nextStatus: QuestionStatus = role === "admin" ? "approved" : "pending_review";
```

---

## 7. Review History & Feedback Visibility

When an administrator reviews a question:
1. **Rejection Action**:
   - Admin enters rejection feedback in `QuestionViewModal`.
   - `PATCH /api/questions/:id/status` saves `status = "rejected"` and `rejection_reason = comment`.
   - Records audit entry in `question_reviews` with `action = "rejected"` and `comment = reason`.
   - Creates in-app system notification for the author.
2. **Author Visibility**:
   - Rejection Alert Banner is rendered at the top of `QuestionViewModal` with the admin's exact comments in red/rose alert styling.
   - Moderation History timeline is rendered showing chronological entries from `question_reviews` with reviewer name, action badge, and timestamp.
3. **Correction & Resubmission**:
   - In `QuestionModal`, an alert banner informs the Expert: *"Revision Feedback: [reason]. Saving changes will automatically resubmit for admin approval."*
   - On save, `rejection_reason` is reset to `null`, `status` moves to `"pending_review"`, and a `"submitted"` review audit log is created.

---

## 8. Class and Category Taxonomy RBAC Protection

Experts must NOT modify system taxonomy:
- Routes `POST /taxonomy/class`, `PUT /taxonomy/class/:id`, `DELETE /taxonomy/class/:id`, `POST /taxonomy/exam-category`, `PUT /taxonomy/exam-category/:id`, and `DELETE /taxonomy/exam-category/:id` in `backend/src/routes/question.routes.ts` are guarded with `requireRole(["admin"])`.
- Service-level methods in `QuestionService` additionally verify `if (!userId || role !== "admin") return { success: false, error: "Unauthorized. Admin privileges required." };`.
- Any non-admin request fails at both middleware and service layers with HTTP 403 Forbidden.

---

## 9. Verification & Test Evidence

A dedicated, isolated integration test suite was authored and executed: `backend/src/tests/expert-question-rbac.test.ts`.

### Test Execution Summary:
```
=======================================================
  PREFIX4MOCK EXPERT QUESTION BANK & RBAC FOCUSED TESTS
=======================================================

  Identified test actors:
    Admin:   f7167705-38e7-4c4e-ab0e-cba9441f55d6
    Expert1: 96533657-fc5a-46e6-953c-769b9e91270e
    Expert2: ac6d802d-29fe-4087-82cd-4af8f64168b1

🔹 1. Question Creation & Authorship Verification
  ✅ [PASS] 1.1: Expert 1 can create a new question (status defaults to pending_review)
  ✅ [PASS] 1.2: Expert 2 can create their own question

🔹 2. Scoped KPI Stats & Cross-Expert Isolation
  ✅ [PASS] 2.1: Expert 1 KPI stats are strictly scoped to their own questions
  ✅ [PASS] 2.2: Expert 2 CANNOT see Expert 1's pending_review question in listing
  ✅ [PASS] 2.3: Expert 1 CAN see their own pending_review question

🔹 3. Question Update & Cross-Expert Security
  ✅ [PASS] 3.1: Expert 1 can edit their own pending question
  ✅ [PASS] 3.2: Expert 2 is BLOCKED from editing Expert 1's question (403)

🔹 4. Review Lifecycle: Rejection & Resubmission
  ✅ [PASS] 4.1: Expert is BLOCKED from approving or rejecting questions (403)
  ✅ [PASS] 4.2: Admin rejects Expert 1's question with feedback
  ✅ [PASS] 4.3: Expert 1 sees rejection feedback and review history
  ✅ [PASS] 4.4: Expert 1 resubmits corrected question (status -> pending_review, rejection_reason cleared)

🔹 5. Read-Only Lock on Approved Questions
  ✅ [PASS] 5.1: Admin approves the resubmitted question
  ✅ [PASS] 5.2: Expert 1 is BLOCKED from modifying approved question (403)
  ✅ [PASS] 5.3: Expert 1 is BLOCKED from deleting approved question (403)

🔹 6. Deletion Permissions & Taxonomy Protection
  ✅ [PASS] 6.1: Expert 1 is BLOCKED from deleting Expert 2's question (403)
  ✅ [PASS] 6.2: Expert 2 CAN delete their own pending_review question
  ✅ [PASS] 6.3: Expert is BLOCKED from mutating Class/Category taxonomy (403)

🔹 7. Admin Full Privilege & Cleanup
  ✅ [PASS] 7.1: Admin can delete approved questions without restriction

=======================================================
  EXPERT RBAC RESULTS: 18 PASSED | 0 FAILED (Exit Code: 0)
=======================================================
```

### Regression Verification:
The previous Question Bank & Taxonomy test suite (`backend/src/tests/question-bank-taxonomy.test.ts`) was re-run:
```
=======================================================
  RESULTS: 14 PASSED, 0 FAILED (Exit Code: 0)
=======================================================
```

---

## 10. Architectural Consistency & Production Sign-Off

1. **No Frontend Database Bypasses**: Next.js components and Server Actions do NOT use `supabase.from()` or `createAdminClient()`. All data queries route through authenticated Express API endpoints backed by Prisma 6.19.3.
2. **Strict Identity Resolution**: `userId` and `role` are extracted from verified JWT/session tokens on the server, never trusted from client request bodies.
3. **Zero Compilation Errors**:
   - Backend TypeScript: `cd backend && npx tsc --noEmit` passed with **0 errors**.
   - Frontend TypeScript: `cd frontend && npx tsc --noEmit` passed with **0 errors**.
4. **Backward Compatibility**: Existing Admin Question Bank, Builder Tool, and Mock Test modules operate without disruption.

The Expert Question Bank access and role-based workflow are complete, tested, and ready for production deployment.

