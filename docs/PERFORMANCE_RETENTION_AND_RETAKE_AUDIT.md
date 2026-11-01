# PERFORMANCE RETENTION AND RETAKE AUDIT
**Author: Antigravity pair-programming assistant**
**Date: August 25, 2026**

---

## Answers to All 10 Forensic Architecture Questions

### 1. Can users retake the same mock?
**Yes.** There is no hard limit on the number of times a student or aspirant can attempt a mock. Every new attempt is tracked with an incrementing `attempt_number`.

### 2. Are all historical attempts retained?
**Yes.** Every submitted, force-submitted, expired, or abandoned attempt is permanently retained in `public.test_sessions` along with cascaded records in `test_results` and `test_answers`. Starting a retake **never deletes** prior sessions.

### 3. Can multiple active sessions exist simultaneously?
**No.** A user is strictly blocked from having more than one concurrent active/paused/created session for the same mock. Any attempt to open a second active session returns **HTTP 409 Conflict**.

### 4. How is active-session locking enforced?
At the **database layer** using a PostgreSQL Partial Unique Index (not application code):
```sql
CREATE UNIQUE INDEX unique_active_user_mock_session
ON test_sessions (user_id, mock_id)
WHERE (status = ANY (ARRAY['created'::test_session_status_enum, 'active'::test_session_status_enum, 'paused'::test_session_status_enum]));
```
This index only covers rows where the session is active. Rows with status `submitted`, `expired`, or `abandoned` are invisible to the index, so any number of completed attempts for the same user+mock is allowed.

**Application enforcement**: `/api/student/mocks/start` additionally checks for an existing active session and returns **HTTP 409** if found, with the existing `sessionId` in the response body so the UI can redirect to the in-progress exam.

### 5. How is Average Score calculated?
$$\text{Average Score} = \frac{\sum \text{test\_results.percentage}}{\text{Completed Attempt Count}}$$
`test_results.percentage` = `(marks_obtained / total_marks) × 100`, factoring in negative marking. Only `submitted` and `force_submitted` sessions are included.

### 6. How is Average Accuracy calculated?
$$\text{Average Accuracy} = \frac{\sum \text{test\_sessions.accuracy}}{\text{Completed Attempt Count}}$$
Where `accuracy = (correct_answers / attempted_questions) × 100`.
This measures precision on attempted questions only — unanswered questions are excluded from the denominator.

**These are distinct metrics.** Verified with a negative-marking scenario (8 correct, 2 wrong):
- Score = `(8×1 − 2×0.33)/10 × 100` = **73.4%**
- Accuracy = `8/(8+2) × 100` = **80.0%**

### 7. How is Percentile calculated?
**Percentile is NOT calculated.** The database has no authoritative global percentile data. The system returns `null` / `N/A` rather than fabricating a value.

### 8. How is Estimated Rank calculated?
Rank is **simulated** from average accuracy for display purposes:
- **Student**: `#max(1, round(500 − (avg_accuracy × 4.9)))`
- **Aspirant**: `AIR max(1, round(800 − (avg_accuracy × 7.5)))`

Clearly labeled in the UI as **"Estimated Rank"** with a hover tooltip:
> *"Estimated from available performance data. This is not an official examination rank."*

### 9. How are historical trends calculated?
- **Same-mock progression**: All attempts for the same mock are returned sorted by `attempt_number`, allowing the UI to plot attempt 1→2→3 progression.
- **Cross-mock chronological trend**: The full history timeline orders ALL sessions by `submitted_at` ascending across all mocks (Mock A → Mock B → Mock C → Mock A retake → Mock D), giving a true chronological performance curve. The trend chart is NOT limited to a single mock's retakes.

### 10. How is Performance protected from IDOR?
- **Identity binding**: All APIs derive `user_id` from the Supabase Auth JWT (`supabase.auth.getUser()`). There is no `user_id` query parameter — callers cannot request another user's data.
- **Role enforcement**: `/api/student/performance/history` returns 403 if the authenticated user's role ≠ `student`. `/api/aspirant/performance/history` returns 403 if role ≠ `aspirant`.
- **Resource ownership**: `/api/student/mocks/session/[id]` queries `test_sessions WHERE id=$id AND user_id=auth.uid()`. If the session belongs to another user, the query returns 0 rows → **HTTP 404** (resource existence is not disclosed).

---

## Database Index Verification Output (Live)

```
Connected to database.
Old UNIQUE constraint status: ABSENT (SUCCESS)

New Partial Index details:
Index Name: unique_active_user_mock_session
Definition: CREATE UNIQUE INDEX unique_active_user_mock_session ON public.test_sessions
            USING btree (user_id, mock_id)
            WHERE (status = ANY (ARRAY['created'::test_session_status_enum,
                                       'active'::test_session_status_enum,
                                       'paused'::test_session_status_enum]))
```

---

## PRODUCTION READINESS VERDICT

### ✅ PASS — All 12 Verification Categories

| # | Category | Verdict | Key Output |
|:--|:---|:---:|:---|
| 1 | Database Index | ✅ PASS | Old constraint absent. Partial index present with correct predicate. |
| 2 | Concurrent Session Lock | ✅ PASS | Session B → HTTP 409. After Session A submitted, Session B → HTTP 200. |
| 3 | Historical Retention | ✅ PASS | 3 attempts retained after 3 retakes. No deletion observed. |
| 4 | Multi-Retake | ✅ PASS | `Count=3, Avg=60%, Best=80%, Worst=40%, Trend=1→40%→2→60%→3→80%` |
| 5 | Negative Marking | ✅ PASS | Score=73.4% ≠ Accuracy=80%. Both match formulas exactly. |
| 6 | Score vs. Accuracy | ✅ PASS | Confirmed distinct fields. Computed from separate columns. |
| 7 | Status Semantics | ✅ PASS | Only `submitted`/`force_submitted` in aggregates. All others retained in audit. |
| 8 | Overall Trend | ✅ PASS | Chronological cross-mock timeline confirmed. Not single-mock limited. |
| 9 | Subject Analytics | ✅ PASS | Aggregates across all retained attempts per subject. |
| 10 | IDOR Security | ✅ PASS | Guest→401, Cross-role→403, Fake ID→404, Own resource→200. |
| 11 | Overview Consistency | ✅ PASS | `mocksTaken=2=total_tests=2`, `avgScore=80=average_score=80%`. Same source. |
| 12 | Production Build | ✅ PASS | `next build` → exit 0. Compiled in 41s. 0 TypeScript errors. |

### Bugs Fixed During Audit

| Bug | Root Cause | Fix Applied |
|:---|:---|:---|
| `avgScore=0` in Dashboard Summary | Join to `test_results` returned null array; no fallback. | Added `score` + `mocks(total_marks)` to select; derive `pct = score/total_marks*100` as fallback. |
| Session B not blocked (HTTP 200 instead of 409) | `start` route returned 200 with `status:"conflict"`, making lock invisible to clients/tests. | Changed to HTTP **409 Conflict** with `success:false`. UI updated to handle 409 as redirect to existing session. |

### Test Cleanup
All seeded test sessions, test_results, and temporary passwords used during verification have been cleaned up from the production database. No residual test data remains.
