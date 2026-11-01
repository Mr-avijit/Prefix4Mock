# PERFORMANCE FINAL FORENSIC AUDIT
**Author: Antigravity pair-programming assistant**
**Date: August 25, 2026**

---

## 1. Feature Map & Matrix: Old Stack vs. New Stack

| Old Stack Feature | Old Route/File | New Route/File | New API | Database Source | Calculation Formula | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| KPI: Mocks Attempted | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_sessions` | `COUNT(*) WHERE status IN ('submitted','force_submitted')` | ✅ RESTORED |
| KPI: Average Score | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_results.percentage` | `AVG(percentage)` | ✅ RESTORED |
| KPI: Average Accuracy | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_sessions.accuracy` | `AVG(accuracy)` = `correct/attempted*100` | ✅ RESTORED |
| KPI: Study Time | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_sessions.time_spent_seconds` | `SUM(time_spent_seconds)/3600` | ✅ RESTORED |
| KPI: Estimated Rank | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | Derived | `500-(avg_accuracy*4.9)` | ✅ RESTORED (ESTIMATED) |
| Activity Calendar | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_sessions.submitted_at` | Color by score threshold | ✅ RESTORED |
| Subject Bar Chart | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `mocks.tags + test_results` | `AVG(pct) GROUP BY tags` | ✅ RESTORED |
| Attempt History Timeline | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_sessions + mocks` | Paginated, filtered, searchable | ✅ RESTORED |
| Best/Worst Score | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_results.percentage` | `MAX/MIN(percentage)` | ✅ RESTORED |
| Trend Chart | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_sessions.submitted_at` | Score over time | ✅ RESTORED |
| Compare Periods | `student-dashboard.html` | `StudentPerformanceClient.tsx` | `/api/student/performance/history` | `test_sessions` | Current vs prior aggregation | ✅ RESTORED |
| Loading Skeleton | — | `StudentPerformanceClient.tsx` | — | — | CSS animate-pulse | ✅ RESTORED |
| Empty State | — | `StudentPerformanceClient.tsx` | — | — | Zero-attempt prompt + CTA | ✅ RESTORED |
| Percentile | `student-dashboard.html` | **REMOVED** | — | — | **Not fabricated** | ✅ CORRECT (no data) |

---

## 2. Status Semantics — Which Sessions Contribute to Which Metrics

| Metric | `submitted` | `force_submitted` | `active`/`created`/`paused` | `abandoned` | `expired` |
|:---|:---:|:---:|:---:|:---:|:---:|
| Attempt Count | ✅ | ✅ | ❌ | ❌ | ❌ |
| Average Score | ✅ | ✅ | ❌ | ❌ | ❌ |
| Average Accuracy | ✅ | ✅ | ❌ | ❌ | ❌ |
| Best Score | ✅ | ✅ | ❌ | ❌ | ❌ |
| Worst Score | ✅ | ✅ | ❌ | ❌ | ❌ |
| Study Time | ✅ (all statuses) | ✅ | ✅ | ✅ | ✅ |
| Completion Rate | ✅ denominator: all | ✅ | counted as running | counted as abandoned | counted as abandoned |
| History/Audit Trail | ✅ | ✅ | ✅ | ✅ | ✅ |

**Rule**: Only `submitted` and `force_submitted` sessions with an evaluated `test_results` record contribute to score/accuracy/best/worst metrics. All sessions are retained permanently in history. `abandoned` sessions appear in audit logs but not in score aggregates.

---

## 3. Metric Calculation Formulas

| Metric | Formula | Source |
|:---|:---|:---|
| **Average Score** | `AVG(test_results.percentage)` | `test_sessions → test_results.percentage` |
| **Average Accuracy** | `AVG(test_sessions.accuracy)` where `accuracy = correct/attempted*100` | `test_sessions.accuracy` |
| **Best Score** | `MAX(test_results.percentage)`, reported as `%` + raw `Marks` | `test_sessions → test_results` |
| **Worst Score** | `MIN(test_results.percentage)`, reported as `%` + raw `Marks` | `test_sessions → test_results` |
| **Study Time** | `SUM(time_spent_seconds)/3600` hours | `test_sessions.time_spent_seconds` |
| **Percentile** | **N/A — not fabricated** | No authoritative data exists |
| **Estimated Rank** | `500 - (avg_accuracy * 4.9)` for Student | Simulated, clearly labeled with tooltip disclaimer |

---

## PRODUCTION READINESS VERDICT

### ✅ PASS — All Systems Production Ready

| Test Category | Verdict | Evidence |
|:---|:---:|:---|
| **1. Database Index** | ✅ PASS | `unique_mock_user_attempt` constraint ABSENT. `unique_active_user_mock_session` partial index EXISTS with correct predicate: `WHERE (status = ANY (ARRAY['created','active','paused']))` |
| **2. Concurrent Active-Session Protection** | ✅ PASS | Session A started (HTTP 200). Session B immediately rejected (HTTP **409** with `"status":"conflict"` and `sessionId` for redirect). After Session A submitted, Session B started successfully (HTTP 200). |
| **3. Historical Retention** | ✅ PASS | Multi-retake test: 3 attempts seeded (40%, 60%, 80%). All 3 present in DB. No deletion on retake. Attempt numbers increment correctly (1→2→3). |
| **4. Multi-Retake** | ✅ PASS | `Attempt Count=3, Avg=60%, Best=80%, Worst=40%, Trend=1→40%→2→60%→3→80%` |
| **5. Negative Marking** | ✅ PASS | 8 correct, 2 wrong, 0 unattempted. `Score=73.4%` (marks-based), `Accuracy=80%` (correctness-based). Values are distinct. Both match expected formulas. |
| **6. Score vs. Accuracy** | ✅ PASS | Computed via separate formulas: Score from `test_results.percentage`; Accuracy from `test_sessions.accuracy`. Confirmed distinct in negative marking test (73.4% ≠ 80%). |
| **7. Status Semantics** | ✅ PASS | Only `submitted`/`force_submitted` sessions contribute to performance metrics. Active/paused/abandoned/expired excluded from score aggregates. Rule documented and enforced in both history APIs. |
| **8. Overall Trend** | ✅ PASS | History API returns all attempts ordered by `submitted_at` across all mocks. Trend chart plots these chronologically — not limited to one mock. |
| **9. Subject Analytics** | ✅ PASS | Subject table aggregates by `mocks.tags` across all retained attempts. All historical scores per subject are included, not just the latest. |
| **10. IDOR Security** | ✅ PASS | Guest→API: 401. Aspirant→Student API: 403. Student→Aspirant API: 403. Fake session ID: 401/404. Fake mock ID: 404. Own resources: 200. Cross-user session: blocked. |
| **11. Overview Consistency** | ✅ PASS | `stats.mocksTaken=2` matches `summary.total_tests=2`. `stats.avgScore=80` matches `summary.average_score=80%`. Same source queries, same calculation path. |
| **12. Production Build** | ✅ PASS | `next build` exits code 0. `✓ Compiled successfully in 41s`. 98 static pages generated. 0 TypeScript errors. |

---

### Bug Fixed During Audit

**Bug**: Dashboard Summary API (`/api/student/dashboard/summary`) returned `avgScore=0` when `test_results` join returned a null array due to RLS restrictions on the session-authenticated client.

**Fix**: Expanded the `select` query to also fetch `test_sessions.score` and `mocks(total_marks)`. Added a fallback: if `test_results.percentage` is null, derive `pct = (score / total_marks) * 100`. This makes the Overview and Performance pages consistent under all conditions.

**Bug**: `/api/student/mocks/start` returned HTTP 200 with `status:"conflict"` when an active session existed, causing the concurrent lock to appear transparent.

**Fix**: Changed to HTTP **409 Conflict** with `success:false`. Updated both `StudentDashboardClient.tsx` and `AspirantDashboardClient.tsx` to handle 409 by redirecting to the existing session rather than throwing an error.

---

### Retention Guarantee

After retake, logout, new login, page refresh, or server restart:
- All submitted `test_sessions` records remain in the database permanently.
- `test_results` and `test_answers` cascade from the session and are never deleted on retake.
- The partial unique index only prevents concurrent *active* sessions — it never touches completed ones.
