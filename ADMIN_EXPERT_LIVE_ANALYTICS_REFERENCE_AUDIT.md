# PREFIX4MOCK — STUDENT & ASPIRANT EXECUTE SESSION SYSTEM
# ARCHITECTURE AUDIT: ADMIN & EXPERT LIVE SESSION ANALYTICS AS GOLDEN REFERENCE

**Document Version:** 1.0.0  
**Phase:** Source Audit & UX/Data Architecture Assessment  
**Mode:** STRICTLY AUDIT ONLY — ZERO CODE MODIFICATIONS  
**Date:** November 13, 2026  
**Auditor:** Antigravity AI Engineering Team  

---

## 1. Executive Summary

The Admin and Expert Live Session Analytics architecture represents the authoritative operational reference in Prefix4Mock. It manages the complete assessment catalog across all lifecycle stages (`draft`, `pending_review`, `approved`, `scheduled`, `live`, `completed`, `rejected`, `archived`) and both assessment paradigms (**Mock Tests** and **Quizzes**).

This audit documents how the Admin and Expert systems orchestrate sessions, track participants, enforce role boundaries, and expose session states, establishing the ground truth for designing the Student and Aspirant **Execute Session** experience.

---

## 2. Admin & Expert Live Analytics Source Code Architecture

### 2.1 File & Component Inventory

| Role / Feature | File Path | Key Responsibilities |
|---|---|---|
| **Admin Analytics Page** | `frontend/app/admin/mocks/page.tsx` | Global orchestration, date-scoped KPI aggregations, creator filters (`mine`, `all`, `expert`), taxonomy filters, and session table pagination. |
| **Expert Analytics Page** | `frontend/app/expert/mocks/page.tsx` | Expert studio dashboard strictly scoped to sessions where `mock.created_by === expert.id`. |
| **Session Table Component** | `frontend/components/admin/mocks/analytics/SessionTable.tsx` | Universal 5-column responsive table, lifecycle status badges, Quiz Entry Key badge, contextual action buttons, and pagination. |
| **Filter Toolbar** | `frontend/components/admin/mocks/analytics/SessionFilterToolbar.tsx` | Multi-select filters for Session Type (All/Mock/Quiz), Status, Class, Subject, Category, Audience, and Date. |
| **KPI Grid** | `frontend/components/admin/mocks/analytics/KPICardsGrid.tsx` | Real-time operational metrics: Total Sessions, Active Live, Scheduled, Total Participants. |
| **Backend Service** | `backend/src/services/mock.service.ts` | Authoritative query builder (`getMocksList`), status transitions, attendance aggregation, and RBAC scoping. |
| **Admin Controller** | `backend/src/controllers/admin.controller.ts` | `AdminController.getMocks` & `AdminController.getMockSummary`. |
| **Expert Controller** | `backend/src/controllers/expert.controller.ts` | `ExpertController.getMocks` & `ExpertController.getMockSummary`. |

---

## 3. Session Table Column Definitions & Visual Hierarchy

In `frontend/components/admin/mocks/analytics/SessionTable.tsx` (Lines 468–479 and Lines 613–750), the desktop grid layout uses:
`lg:grid-cols-[minmax(0,1fr)_124px_124px_148px_254px]`

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ SESSION TABLE DESKTOP SPECIFICATION                                                                    │
├────────────────────┬─────────────────────┬──────────────┬────────────────────────┬─────────────────────┤
│ 1. Session Details │ 2. Audience & Taxon │ 3. Status    │ 4. Participants/Att.   │ 5. Sched & Actions  │
│ (1fr / Fluid)      │ (124px / Center)    │ (124px/Cent) │ (148px / Center)       │ (254px / Right)     │
├────────────────────┼─────────────────────┼──────────────┼────────────────────────┼─────────────────────┤
│ • Icon (Mock/Quiz) │ • Audience Badge    │ • Status Pill│ • Total Registered     │ • Time / Date       │
│ • Type & Code Tag  │   (Student/Aspirant)│   (Live/Sched│ • Active In-Session    │ • Action Button     │
│ • Entry Key Badge  │ • Taxonomy String   │    /Approved/│ • Completed Count      │   (Control Center / │
│ • Title & Creator  │   (Class • Subject) │    Completed)│                        │    Analytics/Review)│
│ • Qs & Total Marks │                     │              │                        │ • More Options Menu │
└────────────────────┴─────────────────────┴──────────────┴────────────────────────┴─────────────────────┘
```

### Column Specifications:

1. **Column 1: Session Details (Fluid minmax(0, 1fr))**
   - **Type Icon:** Purple `Sparkles` icon for Quiz (`bg-purple-500/10`); Blue `FileText` icon for Mock (`bg-[#131E36]`).
   - **Type Tag & Code:** `#WB-MOCK-01` font-mono tag alongside uppercase `MOCK` or `QUIZ` pill badge.
   - **Quiz Entry Key Badge:** If `session_type === 'quiz'` and `status IN ['scheduled', 'live']`, mounts `<QuizEntryKeyBadge mockId={session.id} role="admin" />` showing the encrypted/HMAC key.
   - **Session Title:** Semi-bold truncated text with hover state linking to control room.
   - **Metadata Row:** Creator name, question count (`session.questionsCount`), and total marks (`session.total_marks`).
2. **Column 2: Audience & Taxonomy (124px, Centered)**
   - **Audience Badge:** `Students`, `Aspirants`, `All Audiences`, or `Experts` formatted via `formatAudience(session.target_role)`.
   - **Taxonomy String:** `Class • Subject • Category` concatenated from `session.class_info`, `session.subject_info`, and `session.category_info`.
3. **Column 3: Status Badge (124px, Centered)**
   - Renders canonical status badges using `renderStatusBadge(session.status)`.
4. **Column 4: Participants & Attempts (148px, Centered)**
   - Displays aggregated attendance from database relations:
     - `registeredCount`: Unique users in `session_registrations` (`COUNT(DISTINCT user_id)`).
     - `joinedCount`: Candidates with `test_sessions.status != 'created'`.
     - `completedCount`: Candidates with `test_sessions.status IN ('submitted', 'force_submitted', 'expired')`.
5. **Column 5: Schedule & Actions (254px, Right Aligned)**
   - Scheduled date tooltip and primary context action button:
     - `live` status: **Control Center** button (`/admin/mocks/[id]/control-room`).
     - `pending_review` status: **Review** modal trigger (`ApprovalReviewModal`).
     - `completed` status: **Analytics** button (`/admin/mocks/[id]/analytics`).
     - `scheduled` / `draft`: **Manage** button.

---

## 4. Assessment Type Differentiation: Mock vs. Quiz

The system models Mock and Quiz sessions with shared underlying entities but distinctly separate business logic:

| Dimension | Mock Session (`mock`) | Quiz Session (`quiz`) |
|---|---|---|
| **Theme / Accent** | Blue / Cyan accents (`text-blue-400`, `border-blue-500/30`) | Purple / Violet accents (`text-purple-400`, `border-purple-500/30`) |
| **Session Icon** | `FileText` / `Layers` | `Sparkles` / `Zap` |
| **Creation Flow** | 3-step builder with Question Bank / Paper generation | 3-step builder with Question Bank / Paper generation |
| **Approval Workflow** | **Expert-created Mock requires Admin approval** (`pending_review` -> `approved`) | **Quizzes bypass Admin approval**; published directly by Expert |
| **Access Verification** | Pre-registration required in `session_registrations` | **4-character alphanumeric Entry Key** (`quiz_entry_keys`) required |
| **Venue Support** | Strictly online/browser-based | Supports physical venue string (`mock.venue`) for hybrid/on-campus events |
| **Auto-Registration** | Manual pre-registration prior to start | Auto-registered upon valid Entry Key submission |

---

## 5. Session Lifecycle State Machine

The canonical status of any session is stored in `public.mocks.status` (`enum mock_status_enum`):

```
                     ┌──────────────────┐
                     │      draft       │
                     └────────┬─────────┘
                              │
          ┌───────────────────┴───────────────────┐
          │ (Mock created by Expert)              │ (Quiz created by Expert
          ▼                                       │  OR Mock/Quiz by Admin)
┌──────────────────┐                              ▼
│  pending_review  │                     ┌──────────────────┐
└─────────┬────────┘                     │    scheduled     │
          │ Admin Approval               └────────┬─────────┘
          ├───────────────┐                       │
          ▼               ▼                       │ Scheduled time arrived OR
┌──────────────────┐ ┌──────────┐                 │ Manual Proctor Start
│     approved     │ │ rejected │                 ▼
└─────────┬────────┘ └──────────┘        ┌──────────────────┐
          │                              │       live       │◄─── (Active Testing & Control Room)
          ▼                              └────────┬─────────┘
┌──────────────────┐                              │
│    scheduled     │                              │ Proctor End OR Duration Expiry
└──────────────────┘                              ▼
                                         ┌──────────────────┐
                                         │    completed     │
                                         └────────┬─────────┘
                                                  │
                                                  ▼
                                         ┌──────────────────┐
                                         │     archived     │
                                         └──────────────────┘
```

### Business Rules Governing Student/Aspirant Discovery:
1. **Publicly Executable:** Only sessions in **`live`** or **`scheduled`** status are visible to Students and Aspirants for execution.
2. **Completed Sessions:** Visible exclusively under History/Results tabs (`/student/dashboard/history`).
3. **Hidden States:** Sessions in **`draft`**, **`pending_review`**, **`rejected`**, or **`archived`** are strictly filtered out by the backend query:
   `backend/src/controllers/student.controller.ts:410-418`
   `query = query.in("status", ["live", "scheduled"])`

---

## 6. Server-Side Query Logic (`MockService.getMocksList`)

The authoritative implementation in `backend/src/services/mock.service.ts` (Lines 384–620) demonstrates how session filtering, counting, and attendance are calculated in a single round-trip:

```typescript
// Evidence from backend/src/services/mock.service.ts:525-554
const [rawMocks, total, mockCount, quizCount] = await Promise.all([
  prisma.mocks.findMany({
    where,
    skip,
    take: limit,
    orderBy: { created_at: 'desc' },
    include: {
      users: {
        select: {
          id: true,
          email: true,
          user_profiles: { select: { display_name: true, first_name: true, last_name: true } },
        },
      },
      classes: { select: { id: true, name: true, code: true } },
      subjects: { select: { id: true, name: true, code: true } },
      exams: { select: { id: true, name: true, code: true } },
      exam_categories: { select: { id: true, name: true, code: true } },
      mock_schedules: true,
      mock_questions: { select: { id: true } },
      session_registrations: { select: { id: true, user_id: true } },
      test_sessions: { select: { id: true, status: true } },
    },
  }),
  prisma.mocks.count({ where }),
  prisma.mocks.count({ where: { ...baseTabWhere, session_type: 'mock' } }),
  prisma.mocks.count({ where: { ...baseTabWhere, session_type: 'quiz' } }),
]);
```

### Attendance Metric Derivations:
- `registeredCount`: `new Set(m.session_registrations?.map((r) => r.user_id) || []).size`
- `joinedCount`: `m.test_sessions?.filter((s) => s.status !== 'created').length || 0`
- `completedCount`: `m.test_sessions?.filter((s) => ['submitted', 'force_submitted', 'expired'].includes(s.status)).length || 0`

---

## 7. Lessons for the Student/Aspirant Unified Modal

From the Admin and Expert reference architecture, the following design lessons directly translate to the Student/Aspirant Execute Session modal:

1. **Category vs. Status Distinction:**
   - Assessment Categories: **Mock Test** (`session_type: "mock"`), **Quiz** (`session_type: "quiz"`), **Customized Mock** (`mock_session_type: "open"`).
   - Status Filters: **Live Now** (`status: "live"`), **Upcoming / Scheduled** (`status: "scheduled"`), **Completed / Previous Attempts** (`status: "completed"`).
2. **Multi-Type Live Filter:** "Live Now" must show both Live Mocks and Live Quizzes side-by-side with clear color badges.
3. **Quiz Entry Key Integration:** A Quiz session must display a key input trigger (`Enter 4-digit key`) instead of a generic start button.
4. **Registration State Awareness:** The UI must display whether the student is already registered, requiring a 1-click registration if not yet registered for a Mock session.
5. **Conflict Resumption:** If an active session is in-progress, the action button must display **Resume Attempt** instead of "Start".

