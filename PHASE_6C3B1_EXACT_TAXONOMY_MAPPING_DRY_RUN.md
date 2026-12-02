# PREFIX4MOCK — PHASE 6C.3B.1
## Admin Mapping Decision Collection & Exact Read-Only Dry-Run Plan

**Status:** **`PHASE 6C.3B.1 — EXACT DRY-RUN READY (AWAITING FINAL INSERT APPROVAL)`**  
**Timestamp:** `2026-12-02T20:56:09+05:30` (`2026-12-02T15:26:09Z`)  
**Mode:** Strictly **READ-ONLY** (Zero `INSERT`, `UPDATE`, `DELETE`, or `UPSERT` statements executed)

---

## 1. Verified Staging Environment & Data Preservation (`FACT`)

- **Supabase Project Reference:** `oeqhtwianluoghquplkl` (`db.oeqhtwianluoghquplkl.supabase.co`, `postgres`)
- **Migration `0076_taxonomy_hierarchy_mappings.sql`:** Applied (`2026-12-02T14:31:41.666Z`)
- **Target Tables & RLS Status:**
  - `public.class_subjects`: exists, `rowsecurity = true`, unique constraint `unique_class_subject`, FK constraints `class_subjects_class_id_fkey`, `class_subjects_subject_id_fkey`
  - `public.exam_category_subjects`: exists, `rowsecurity = true`, unique constraint `unique_exam_category_subject`, FK constraints `exam_category_subjects_exam_category_id_fkey`, `exam_category_subjects_subject_id_fkey`
- **Preserved Existing Staging State (`0` modifications performed):**
  - `classes`: `8` | `exam_categories`: `3` | `subjects`: `10` | `topics`: `10`
  - `questions`: `250` | `question_subjects`: `34` | `question_topics`: `0` | `question_exams`: `0`
  - `question_media`: `8` (`5` `p6c_*` rows preserved) | Cloudflare R2 `prefix4mock` `questions/`: `7` objects preserved (`5` `p6c_*` objects untouched)
  - `class_subjects`: `0` | `exam_category_subjects`: `0`

---

## 2. Complete Admin-Decided 10-Subject Matrix

All 20 independent track decisions (`10` Student + `10` Aspirant) were explicitly provided and validated (zero blank/ambiguous entries remaining; initial conflict on `Physics` Student Track explicitly resolved by Admin to `Class 5 through Class 12`):

| # | Subject | `subject_id` (UUID) | Approved Student Classes (`class_subjects`) | Approved Aspirant Categories (`exam_category_subjects`) | Validation Status |
|---|---|---|---|---|---|
| 1 | **Physics** (`physics`) | `50b1ec10-0000-0000-0000-000000000001` | `Class 5`, `Class 6`, `Class 7`, `Class 8`, `Class 9`, `Class 10`, `Class 11`, `Class 12` (`8` rows) | `Engineering` (`1` row) | **DECIDED & VALID** |
| 2 | **Chemistry** (`chemistry`) | `50b1ec20-0000-0000-0000-000000000002` | `Class 5`, `Class 6`, `Class 7`, `Class 8`, `Class 9`, `Class 10`, `Class 11`, `Class 12` (`8` rows) | `Engineering` (`1` row) | **DECIDED & VALID** |
| 3 | **Mathematics** (`mathematics`) | `50b1ec30-0000-0000-0000-000000000003` | `Class 12` (`1` row) | `Engineering` (`1` row) | **DECIDED & VALID** |
| 4 | **Biology** (`biology`) | `50b1ec40-0000-0000-0000-000000000004` | `Class 5`, `Class 11` (`2` rows) | `Medical` (`1` row) | **DECIDED & VALID** |
| 5 | **Computer Science** (`computer_science`) | `49548ea6-134d-4e0d-ae20-4f45af5f23eb` | `Class 6`, `Class 10` (`2` rows) | `Engineering` (`1` row) | **DECIDED & VALID** |
| 6 | **Logical Reasoning** (`logical_reasoning`) | `14a0cbb0-6602-42b5-827c-faca2906a746` | `Class 10` (`1` row) | `Engineering` (`1` row) | **DECIDED & VALID** |
| 7 | **English** (`english`) | `50b1ec50-0000-0000-0000-000000000005` | `Class 10` (`1` row) | `Engineering` (`1` row) | **DECIDED & VALID** |
| 8 | **General Studies** (`general_studies`) | `bc79e14d-49f6-4b85-b856-6f5988c88092` | `Class 10` (`1` row) | `Engineering` (`1` row) | **DECIDED & VALID** |
| 9 | **Current Affairs** (`current_affairs`) | `82a9047a-bc43-45d8-9b1a-af2d83caa582` | `Class 10` (`1` row) | `Engineering` (`1` row) | **DECIDED & VALID** |
| 10 | **Quantitative Aptitude** (`quantitative_aptitude`) | `bb3006b0-4f42-4aee-895c-7e6c65631bd6` | `Class 10` (`1` row) | `Engineering` (`1` row) | **DECIDED & VALID** |

### Unselected / Excluded Parent-Subject Relationships
- **Aspirant Exam Category `Civil Services` (`c47e0000-0000-0000-0000-000000000003`):** `0` mapped subjects (`not selected` across all 10 subjects).
- **Aspirant Exam Category `Medical` (`c47e0000-0000-0000-0000-000000000002`):** Mapped only to `Biology`; unmapped from the remaining 9 subjects.
- **Aspirant Exam Category `Engineering` (`c47e0000-0000-0000-0000-000000000001`):** Unmapped from `Biology`; mapped to the other 9 subjects.
- **Student Classes not selected per Subject:** For `Mathematics` (Classes 5–11), `Biology` (Classes 6–10, 12), `Computer Science` (Classes 5, 7–9, 11–12), and `Logical Reasoning` / `English` / `General Studies` / `Current Affairs` / `Quantitative Aptitude` (Classes 5–9, 11–12), zero Student mappings are proposed.

---

## 3. Exact Proposed Insert Rows (`PROPOSAL` — NOT YET EXECUTED)

### 3.1 Proposed `public.class_subjects` Inserts (`26` Rows)

| # | `class_id` | Class Name | `subject_id` | Subject Name | `sort_order` | Duplicate Check |
|---:|---|---|---|---|---:|---|
| 1 | `1d54bd6c-1f80-454d-98bc-7aeebb3b091d` | `Class 5` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `5` | New (`not exists`) |
| 2 | `53eb082e-80be-4b79-aced-464b65562c98` | `Class 6` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `6` | New (`not exists`) |
| 3 | `617b2c06-2ac8-4bdd-92c4-c59c8f4babe0` | `Class 7` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `7` | New (`not exists`) |
| 4 | `9b543410-5b84-4d1c-bfc3-016a32f42077` | `Class 8` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `8` | New (`not exists`) |
| 5 | `dce9984f-1cbe-4c95-8ddb-ccca0e1bb907` | `Class 9` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `9` | New (`not exists`) |
| 6 | `c1a55100-0000-0000-0000-000000000010` | `Class 10` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `10` | New (`not exists`) |
| 7 | `c1a55110-0000-0000-0000-000000000011` | `Class 11` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `11` | New (`not exists`) |
| 8 | `c1a55120-0000-0000-0000-000000000012` | `Class 12` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `12` | New (`not exists`) |
| 9 | `1d54bd6c-1f80-454d-98bc-7aeebb3b091d` | `Class 5` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `5` | New (`not exists`) |
| 10 | `53eb082e-80be-4b79-aced-464b65562c98` | `Class 6` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `6` | New (`not exists`) |
| 11 | `617b2c06-2ac8-4bdd-92c4-c59c8f4babe0` | `Class 7` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `7` | New (`not exists`) |
| 12 | `9b543410-5b84-4d1c-bfc3-016a32f42077` | `Class 8` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `8` | New (`not exists`) |
| 13 | `dce9984f-1cbe-4c95-8ddb-ccca0e1bb907` | `Class 9` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `9` | New (`not exists`) |
| 14 | `c1a55100-0000-0000-0000-000000000010` | `Class 10` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `10` | New (`not exists`) |
| 15 | `c1a55110-0000-0000-0000-000000000011` | `Class 11` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `11` | New (`not exists`) |
| 16 | `c1a55120-0000-0000-0000-000000000012` | `Class 12` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `12` | New (`not exists`) |
| 17 | `c1a55120-0000-0000-0000-000000000012` | `Class 12` | `50b1ec30-0000-0000-0000-000000000003` | `Mathematics` | `12` | New (`not exists`) |
| 18 | `1d54bd6c-1f80-454d-98bc-7aeebb3b091d` | `Class 5` | `50b1ec40-0000-0000-0000-000000000004` | `Biology` | `5` | New (`not exists`) |
| 19 | `c1a55110-0000-0000-0000-000000000011` | `Class 11` | `50b1ec40-0000-0000-0000-000000000004` | `Biology` | `11` | New (`not exists`) |
| 20 | `53eb082e-80be-4b79-aced-464b65562c98` | `Class 6` | `49548ea6-134d-4e0d-ae20-4f45af5f23eb` | `Computer Science` | `6` | New (`not exists`) |
| 21 | `c1a55100-0000-0000-0000-000000000010` | `Class 10` | `49548ea6-134d-4e0d-ae20-4f45af5f23eb` | `Computer Science` | `10` | New (`not exists`) |
| 22 | `c1a55100-0000-0000-0000-000000000010` | `Class 10` | `14a0cbb0-6602-42b5-827c-faca2906a746` | `Logical Reasoning` | `10` | New (`not exists`) |
| 23 | `c1a55100-0000-0000-0000-000000000010` | `Class 10` | `50b1ec50-0000-0000-0000-000000000005` | `English` | `10` | New (`not exists`) |
| 24 | `c1a55100-0000-0000-0000-000000000010` | `Class 10` | `bc79e14d-49f6-4b85-b856-6f5988c88092` | `General Studies` | `10` | New (`not exists`) |
| 25 | `c1a55100-0000-0000-0000-000000000010` | `Class 10` | `82a9047a-bc43-45d8-9b1a-af2d83caa582` | `Current Affairs` | `10` | New (`not exists`) |
| 26 | `c1a55100-0000-0000-0000-000000000010` | `Class 10` | `bb3006b0-4f42-4aee-895c-7e6c65631bd6` | `Quantitative Aptitude` | `10` | New (`not exists`) |

### 3.2 Proposed `public.exam_category_subjects` Inserts (`10` Rows)

| # | `exam_category_id` | Category Name | `subject_id` | Subject Name | `sort_order` | Duplicate Check |
|---:|---|---|---|---|---:|---|
| 1 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `50b1ec10-0000-0000-0000-000000000001` | `Physics` | `0` | New (`not exists`) |
| 2 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `50b1ec20-0000-0000-0000-000000000002` | `Chemistry` | `0` | New (`not exists`) |
| 3 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `50b1ec30-0000-0000-0000-000000000003` | `Mathematics` | `0` | New (`not exists`) |
| 4 | `c47e0000-0000-0000-0000-000000000002` | `Medical` | `50b1ec40-0000-0000-0000-000000000004` | `Biology` | `0` | New (`not exists`) |
| 5 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `49548ea6-134d-4e0d-ae20-4f45af5f23eb` | `Computer Science` | `0` | New (`not exists`) |
| 6 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `14a0cbb0-6602-42b5-827c-faca2906a746` | `Logical Reasoning` | `0` | New (`not exists`) |
| 7 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `50b1ec50-0000-0000-0000-000000000005` | `English` | `0` | New (`not exists`) |
| 8 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `bc79e14d-49f6-4b85-b856-6f5988c88092` | `General Studies` | `0` | New (`not exists`) |
| 9 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `82a9047a-bc43-45d8-9b1a-af2d83caa582` | `Current Affairs` | `0` | New (`not exists`) |
| 10 | `c47e0000-0000-0000-0000-000000000001` | `Engineering` | `bb3006b0-4f42-4aee-895c-7e6c65631bd6` | `Quantitative Aptitude` | `0` | New (`not exists`) |

---

## 4. UUID, Duplicate & Row Count Validation Summary

- **UUID & Foreign-Key Check:** Every `subject_id` (`10`/`10`), `class_id` (`8`/`8`), and `exam_category_id` (`2` used / `3` total) matched active staging records in `public.subjects`, `public.classes`, and `public.exam_categories`.
- **In-Plan & Database Duplicate Check:**
  - `proposedClassSubjects = 26`, `duplicateExistingClassSubjects = 0`, in-plan duplicates = `0`.
  - `proposedExamCategorySubjects = 10`, `duplicateExistingExamCategorySubjects = 0`, in-plan duplicates = `0`.
- **Expected Before / After Row Counts:**

| Table | Current Count (Before) | Proposed Delta | Expected Count After Approved Execution |
|---|---:|---:|---:|
| `public.class_subjects` | `0` | `+26` | **`26`** |
| `public.exam_category_subjects` | `0` | `+10` | **`10`** |
| `public.questions` | `250` | `0` | `250` |
| `public.question_media` | `8` (`5` `p6c_*`) | `0` | `8` (`5` `p6c_*`) |

---

## 5. Outstanding Approval Requirement (STOP Gate)

No SQL writes have been executed. To execute this plan in the next transactional execution phase, please explicitly confirm:
**"Approved to execute these exact `26` `class_subjects` and `10` `exam_category_subjects` insert rows on staging `oeqhtwianluoghquplkl`."**
