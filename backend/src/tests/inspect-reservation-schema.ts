import { prisma } from '../config/prisma';

async function inspectSchema() {
  try {
    console.log("=== COLUMNS IN session_question_reservations ===");
    const columns = await prisma.$queryRaw<Array<{
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>>`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'session_question_reservations'
      ORDER BY ordinal_position ASC
    `;
    console.table(columns);

    console.log("\n=== CONSTRAINTS IN session_question_reservations ===");
    const constraints = await prisma.$queryRaw<Array<{
      constraint_name: string;
      constraint_type: string;
    }>>`
      SELECT constraint_name, constraint_type
      FROM information_schema.table_constraints
      WHERE table_schema = 'public'
        AND table_name = 'session_question_reservations'
      ORDER BY constraint_name ASC
    `;
    console.table(constraints);

    console.log("\n=== INDEXES ON session_question_reservations ===");
    const indexes = await prisma.$queryRaw<Array<{
      indexname: string;
      indexdef: string;
    }>>`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'session_question_reservations'
      ORDER BY indexname ASC
    `;
    console.table(indexes);

    console.log("\n=== ROW COUNT IN session_question_reservations ===");
    const count = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM public.session_question_reservations
    `;
    console.log("Current total rows:", count[0]?.count.toString());

    console.log("\n=== CHECK CONSTRAINT DEFINITIONS ===");
    const checkDefs = await prisma.$queryRaw<Array<{ conname: string; condef: string }>>`
      SELECT conname, pg_get_constraintdef(c.oid) AS condef
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'session_question_reservations'
    `;
    console.table(checkDefs);

    console.log("\n=== EXISTING ROW SAMPLE ===");
    const sample = await prisma.$queryRaw<Array<any>>`
      SELECT r.id, r.question_id, r.session_id, r.reserved_by, r.reserved_role, r.session_type, r.status, r.lock_reason, r.reserved_at,
             m.mock_code, m.title AS session_title, m.status AS session_status
      FROM public.session_question_reservations r
      LEFT JOIN public.mocks m ON m.id = r.session_id
      LIMIT 5
    `;
    console.table(sample);

    console.log("\n=== RLS & POLICIES ON session_question_reservations ===");
    const rls = await prisma.$queryRaw<Array<{ relname: string; relrowsecurity: boolean }>>`
      SELECT relname, relrowsecurity
      FROM pg_class
      WHERE relname = 'session_question_reservations'
    `;
    console.table(rls);

    const policies = await prisma.$queryRaw<Array<{ policyname: string; cmd: string; qual: string; with_check: string }>>`
      SELECT policyname, cmd, qual, with_check
      FROM pg_policies
      WHERE tablename = 'session_question_reservations'
    `;
    console.table(policies);
  } catch (err: any) {
    console.error("Schema inspection error:", err.message || err);
    throw err;
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await inspectSchema();
      return;
    } catch (e: any) {
      console.log(`Attempt ${attempt} failed: ${e.message}. Retrying in 2s...`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
}

main();
