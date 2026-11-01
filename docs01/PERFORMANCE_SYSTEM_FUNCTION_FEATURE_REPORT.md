# PERFORMANCE SYSTEM FUNCTION & FEATURE REPORT
**Author: Antigravity pair-programming assistant**
**Date: August 25, 2026**

---

## 1. Executive Summary
This report documents the forensic audit and restoration of the **Performance System** for the Student and Aspirant dashboards in the new Next.js / Supabase stack, reproducing the features of the legacy PHP/HTML codebase (`performance-dashboard.html` / `student-dashboard.html` `#page-performance`).

---

## 2. Legacy Features & Specifications Audited
The legacy performance system consists of the following visual modules:
1. **KPI Metric Grid**:
   - *Mocks Attempted*: Total count of completed assessments.
   - *Average Accuracy*: Overall score percentage mean.
   - *Total Study Time*: Accumulated test attempt duration hours.
   - *Academy Rank*: User rank classification within class/exam scope.
2. **Academic Activity Calendar (Monthly Heat Map)**:
   - Dynamic month rendering where dates are color-coded based on user marks:
     - **Emerald (90-100%)**: Outstanding performance.
     - **Indigo/Blue (75-89%)**: High performance.
     - **Amber/Orange (50-74%)**: Passing performance.
     - **Rose/Red (<50%)**: Low performance.
     - **Slate/Gray**: No test completed.
   - Clickable date cells populate a **Selected Date details panel** displaying mock name, score, and pass/fail indicators.
3. **Compare Performance Widget**:
   - Filters (Today, Week, Month, Year) comparing current period vs. preceding period metrics.
4. **Subject Performance Analytics (ApexCharts & Table)**:
   - Interactive bar chart showing average score by subject.
   - Sortable, paginated subject table with attempts, high/low scores, accuracy, and growth trends.
5. **Performance Timeline**:
   - Complete paginated list of completed attempts supporting month, year, search keyword filters, and sorting.
6. **Accuracy Trend Chart**:
   - Area line chart showing accuracy progression over time.

---

## 3. Database Schema Mapping: Old vs. New

| Legacy PHP/MySQL Table & Column | Supabase PostgreSQL Table & Column | Mapping & Calculation Formula |
| :--- | :--- | :--- |
| `test_results.score_pct` | `public.test_sessions.score` / `mocks.total_marks` | `(score / total_marks) * 100` to prevent floating-point mismatch. |
| `test_results.completed_at` | `public.test_sessions.submitted_at` | Date-time timestamp indicating mock submission. |
| `test_results.duration_mins` | `public.mocks.duration_seconds / 60` | Total mock test duration converted to minutes. |
| `test_results.subject` | `public.mocks.tags` or derived | Derived from mock metadata classification. |
| `test_results.questions_correct` | `public.test_results.correct_answers` | Count of correctly answered questions. |
| `test_results.questions_total` | `public.test_results.total_questions` | Count of total questions in mock. |
| `test_sessions.status` | `public.test_sessions.status` | Status flags: `submitted`, `active`, `paused`, `abandoned`. |

---

## 4. Architectural Implementation Comparison

### Legacy Stack (PHP/HTML)
- **Data Transport**: Client loops pages fetching from `get_my_tests_dashboard.php` and `get_dashboard.php` into browser-local arrays (`_perfAllTests`).
- **Graph Library**: Injected via static CDN script `<script src="https://cdn.jsdelivr.net/npm/apexcharts"></script>`, rendering onto div placeholders.
- **State Management**: JQuery and vanilla JS DOM selectors (`setEl`, `setImg`) updating global elements.

### New Stack (React/Next.js)
- **Unified Endpoint**: Optimized backend route `/api/[role]/performance/history` returning metrics, weekly study hours, and paginated attempts list.
- **State & UI**: Clean React hooks state (`useState`, `useEffect`) driving responsive tailwind bento cards.
- **ApexCharts Safety**: Dynamic `import('apexcharts')` inside client components to avoid Next.js Server Side Rendering (SSR) compilation failures and window reference crashes.

---

## 5. Security & Isolation Controls
To prevent data leaks and tampering, we implemented:
1. **Server-Side Verification**: Cookie-based Supabase session tokens verified on every request.
2. **IDOR Prevention**: Databases queries scoped strictly to `user_id === auth.uid()`.
3. **Role Isolation**: Strict endpoints separation preventing Students from accessing Aspirant dashboards and vice-versa.
