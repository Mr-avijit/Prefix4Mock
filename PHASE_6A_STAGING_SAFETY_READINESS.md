# PREFIX4MOCK — PHASE 6A
## Staging Environment Identity Verification, Database Backup Readiness & Legacy Taxonomy Plan

**Review Timestamp:** `2026-12-01T21:05:06+05:30`  
**Mode:** Strictly Read-Only Verification & Planning (Zero DDL/DML writes executed; migration `0076` not run)

---

## 1. Approval Checklist Summary

| Requirement | Status |
|---|---|
| Supabase project identity confirmed as staging | **User confirmation required** |
| Production project excluded | **Unverified** |
| Recoverable backup verified | **User confirmation required** (`BACKUP VERIFICATION REQUIRED`) |
| Migration 0076 reviewed | **Passed** |
| Existing data preservation assessed | **Passed** |
| Legacy mapping plan prepared | **Passed** |
| Safe to request migration approval | **Yes** *(contingent on User confirming staging identity & backup above before execution)* |

---

## 2. Supabase Project Identity Verification

- **Configured Project Reference:** `oeqhtwianluoghquplkl`
- **Configured Supabase API Host:** `oeqhtwianluoghquplkl.supabase.co`
- **Configured PostgreSQL Host:** `db.oeqhtwianluoghquplkl.supabase.co:5432` (database name: `postgres`, PostgreSQL `17.6`)
- **R2 Bucket Configured:** `prefix4mock` (`backend/.env` has R2 credentials and Supabase service-role presence; no secrets printed)
- **Local Config Sources Inspected:**
  - [`backend/.env`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/.env): sets `NODE_ENV=development`, `PORT=4000`, `NEXT_PUBLIC_APP_URL=http://localhost:3000`
  - [`frontend/.env`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/.env): sets `NEXT_PUBLIC_APP_URL=http://localhost:3000` and points `NEXT_PUBLIC_SUPABASE_URL` to `oeqhtwianluoghquplkl.supabase.co`
  - [`frontend/.env.example`](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/.env.example) and [`README.md`](file:///Users/apple/Desktop/Prefix4Mock-New/README.md): contain generic placeholder examples (`your-project.supabase.co`), not project ref ownership labels
  - [`backend/src/config/phase21-database-guard.ts`](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/config/phase21-database-guard.ts): explicitly guards against running financial test suites against shared remote `supabase.co` hosts
  - **Missing Staging/Deployment Markers:** No `.env.staging`, `.env.production`, `supabase/config.toml`, `supabase/.temp/project-ref`, `vercel.json`, or `render.yaml` files exist in the workspace, and `supabase` CLI is not installed.

### Identity Conclusion
> **Status: `USER CONFIRMATION REQUIRED`**  
> Neither the repository configuration files nor non-secret environment metadata establish whether Supabase project reference **`oeqhtwianluoghquplkl`** is a dedicated **staging** project, shared development project, or production project. Per policy, `NODE_ENV=development` and URL/data inspection are not treated as proof of staging identity.

---

## 3. Backup and Recovery Verification

- **Backup Availability:** **`BACKUP VERIFICATION REQUIRED`**
- **Most Recent Backup / PITR Recovery Point:** Unverified — cannot be determined from PostgreSQL SQL queries, local config files, or available workspace tools (no Supabase CLI or Supabase Management API / MCP integration is present).
- **Recovery Capability:** Unverified (must be confirmed in Supabase Dashboard → Project `oeqhtwianluoghquplkl` → Database → Backups / Point-in-Time Recovery).
- **Evidence Source Checked:** Local filesystem, `supabase` CLI check (`supabase CLI not installed`), available MCP server registry, and read-only PostgreSQL system catalogs (`2026-12-01T21:05:06+05:30`).
- **Action Taken:** None (no backup created, restored, or modified).

---

## 4. Migration `0076_taxonomy_hierarchy_mappings.sql` Technical Review

Inspected [`supabase/migrations/0076_taxonomy_hierarchy_mappings.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0076_taxonomy_hierarchy_mappings.sql) against live PostgreSQL `information_schema`, `pg_tables`, `pg_indexes`, `pg_policies`, and `pg_proc`:

### Expected Objects Created
1. **Table `public.class_subjects`:**
   - Columns: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE`, `subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE`, `sort_order INT NOT NULL DEFAULT 0`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - Unique Constraint: `CONSTRAINT unique_class_subject UNIQUE (class_id, subject_id)`
   - Indexes: `idx_class_subjects_class (class_id)`, `idx_class_subjects_subject (subject_id)`
2. **Table `public.exam_category_subjects`:**
   - Columns: `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, `exam_category_id UUID NOT NULL REFERENCES public.exam_categories(id) ON DELETE CASCADE`, `subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE`, `sort_order INT NOT NULL DEFAULT 0`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - Unique Constraint: `CONSTRAINT unique_exam_category_subject UNIQUE (exam_category_id, subject_id)`
   - Indexes: `idx_exam_category_subjects_category (exam_category_id)`, `idx_exam_category_subjects_subject (subject_id)`
3. **Existing Table Index (Idempotent):**
   - `CREATE INDEX IF NOT EXISTS idx_question_topics_topic ON public.question_topics(topic_id);` *(Verified: `idx_question_topics_topic` already exists on `public.question_topics`, so `IF NOT EXISTS` is a safe no-op.)*
4. **Row Level Security Policies (`DO $$` Idempotent Blocks):**
   - `ALTER TABLE public.class_subjects ENABLE ROW LEVEL SECURITY;`
   - `ALTER TABLE public.exam_category_subjects ENABLE ROW LEVEL SECURITY;`
   - Policies:
     - `policy_class_subjects_select` (`FOR SELECT USING (true)`)
     - `policy_class_subjects_write` (`FOR ALL TO authenticated USING (public.is_admin())`)
     - `policy_exam_category_subjects_select` (`FOR SELECT USING (true)`)
     - `policy_exam_category_subjects_write` (`FOR ALL TO authenticated USING (public.is_admin())`)
   - Verified prerequisite `public.is_admin()` exists in DB (`IS_ADMIN_FN: [{"proname":"is_admin"}]`) and matches [`0003_rls_policies.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0003_rls_policies.sql).

### Compatibility & Migration Engine Convention
- **Zero Destructive DDL/DML:** No `DROP`, `TRUNCATE`, `DELETE`, `UPDATE`, or column type mutations exist in `0076`. Existing records in `classes`, `exams`, `exam_categories`, `subjects`, `topics`, `questions`, `question_subjects`, `question_topics`, `question_exams`, and `mocks` remain completely untouched.
- **Migration Tracking Convention ([`supabase/scripts/run_migrations.js`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/scripts/run_migrations.js)):**
  - The repository includes `supabase/scripts/run_migrations.js` which executes pending SQL files atomically inside a transaction (`BEGIN; ... COMMIT;`), verifies `information_schema.tables`, and records executed migration filenames in `public._migrations (name, run_at)` (e.g., `"0073_payment_integration_readiness_and_idempotency.sql"` is currently recorded).
  - Running `node supabase/scripts/run_migrations.js --target 0076 --execute` (only **after** explicit authorization) preserves full tracking parity in `public._migrations`.

---

## 5. Read-Only Legacy Taxonomy Inventory & Admin Mapping Worksheet

Read-only inventory queried directly from `oeqhtwianluoghquplkl` (`2026-12-01T21:05:06+05:30`):

### 5.1 Existing Active Classes (`8`)
| Class Name | Code | Sort Order | ID | Status |
|---|---|---|---|---|
| Class 5 | `class_5` | 5 | `1d54bd6c-1f80-454d-98bc-7aeebb3b091d` | `active` |
| Class 6 | `class_6` | 6 | `53eb082e-80be-4b79-aced-464b65562c98` | `active` |
| Class 7 | `class_7` | 7 | `617b2c06-2ac8-4bdd-92c4-c59c8f4babe0` | `active` |
| Class 8 | `class_8` | 8 | `9b543410-5b84-4d1c-bfc3-016a32f42077` | `active` |
| Class 9 | `class_9` | 9 | `dce9984f-1cbe-4c95-8ddb-ccca0e1bb907` | `active` |
| Class 10 | `class_10` | 10 | `c1a55100-0000-0000-0000-000000000010` | `active` |
| Class 11 | `class_11` | 11 | `c1a55110-0000-0000-0000-000000000011` | `active` |
| Class 12 | `class_12` | 12 | `c1a55120-0000-0000-0000-000000000012` | `active` |

### 5.2 Existing Active Exam Categories (`3`) & Exams (`15` Exams Total)
| Exam Category | Code | Parent Exam (`exam_id`) | Category ID | Status |
|---|---|---|---|---|
| Civil Services | `civil_services` | UPSC (`e1ab0000-...-0003`) | `c47e0000-0000-0000-0000-000000000003` | `active` |
| Engineering | `engineering` | JEE Main (`e1ab0000-...-0001`) | `c47e0000-0000-0000-0000-000000000001` | `active` |
| Medical | `medical` | NEET (`e1ab0000-...-0002`) | `c47e0000-0000-0000-0000-000000000002` | `active` |

*(Note: 15 active rows exist in `public.exams`, including AFCAT, CAT, CDS, CLAT, GATE, IBPS PO, JEE Main, NDA, NEET, RRB NTPC, SBI PO, SSC CGL, UPSC, UPSC CSE, and WBCS; only 3 currently have rows in `exam_categories`.)*

### 5.3 Existing Subjects (`10`), Current Usage & Admin Mapping Worksheet
All `10` Subjects currently have **0 hierarchy mappings** (because `class_subjects` and `exam_category_subjects` do not exist yet). Below is their exact observed database usage without any invented mappings:

| Subject | Code | Linked Questions | Existing Topics | Observed Question Combinations (Factual Read-Only) | Required Admin Mapping Decision (Post-0076 via TaxonomyModal) |
|---|---|---|---|---|---|
| Biology | `biology` | 2 | 0 | `student` Class 5 (1), `student` unclassed (1) | Needs explicit Student Class(es) &/or Exam Category (`Medical`) assignment by Admin |
| Chemistry | `chemistry` | 2 | 0 | `student` Class 10 + `Engineering` category mixed (2) | Needs explicit Student Class(es) &/or Exam Category (`Engineering`, `Medical`) assignment by Admin |
| Computer Science | `computer_science` | 6 | 0 | `student` Class 10 + `Engineering` category mixed (6) | Needs explicit Class &/or Exam Category assignment by Admin |
| Current Affairs | `current_affairs` | 0 | 0 | None | Unmapped (`0` usage) — assign to Exam Category (e.g., `Civil Services`) or leave unmapped until needed |
| English | `english` | 0 | 0 | None | Unmapped (`0` usage) — assign to applicable Classes &/or Exam Categories |
| General Studies | `general_studies` | 0 | 0 | None | Unmapped (`0` usage) — assign to applicable Classes &/or Exam Categories |
| Logical Reasoning | `logical_reasoning` | 4 | 0 | `student` Class 10 + `Engineering` category mixed (4) | Needs explicit Class &/or Exam Category assignment by Admin |
| Mathematics | `mathematics` | 0 | 4 | None (Topics: `Algebra`, `Calculus`, `Complex Numbers`, `Quadratic Equations`) | Assign to applicable Classes (e.g., Class 9–12) &/or Exam Category (`Engineering`) |
| Physics | `physics` | 20 | 6 | `student` Class 10 (10), `student` unclassed (3), `aspirant` no category (7) (Topics: `Mechanics`, `Electromagnetism`, `Kinematics`, `Laws of Motion`, `Projectile Motion`, `Relative Velocity`) | Assign to applicable Classes (e.g., Class 9–12) &/or Exam Categories (`Engineering`, `Medical`) |
| Quantitative Aptitude | `quantitative_aptitude` | 0 | 0 | None | Unmapped (`0` usage) — assign to applicable Classes / Exam Categories |

### 5.4 Existing Topics (`10`)
- Under **Mathematics** (`50b1ec30-...-0003`): `Algebra`, `Calculus`, `Quadratic Equations` (parent: `Algebra`), `Complex Numbers` (parent: `Algebra`).
- Under **Physics** (`50b1ec10-...-0001`): `Mechanics`, `Electromagnetism`, `Kinematics` (parent: `Mechanics`), `Laws of Motion` (parent: `Mechanics`), `Projectile Motion` (parent: `Kinematics`), `Relative Velocity` (parent: `Kinematics`).
- Note on legacy data integrity: `210` out of `250` existing `questions` currently have `null` for `class_id`, `exam_category_id`, and `subject_id`; `12` legacy rows carry **both** `class_id = Class 10` and `exam_category_id = Engineering`; `0` rows currently exist in `question_topics`; `mocks` has `51` rows (`1` with `subject_id`, `1` with `class_id`, `1` with `exam_category_id`). Phase 4 edit compatibility preserves legacy rows cleanly while enforcing track isolation whenever edited.

---

## 6. Unresolved Questions & Required User Confirmations (Strict Stop)

Before Phase 6 migration execution or live staging E2E testing can proceed, please explicitly confirm:
1. **Staging Project Identity:** Is Supabase project ref **`oeqhtwianluoghquplkl`** (`db.oeqhtwianluoghquplkl.supabase.co`) explicitly your **staging** database (and definitely **not** production)?
2. **Recoverable Backup:** Have you verified in the Supabase Dashboard that a recent recoverable backup or PITR recovery point exists for **`oeqhtwianluoghquplkl`**?
3. **Migration Authorization:** After confirming (1) and (2), do you authorize executing [`supabase/migrations/0076_taxonomy_hierarchy_mappings.sql`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/migrations/0076_taxonomy_hierarchy_mappings.sql) via [`supabase/scripts/run_migrations.js`](file:///Users/apple/Desktop/Prefix4Mock-New/supabase/scripts/run_migrations.js) (`--target 0076 --execute`) against that confirmed staging database?
