import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/student/mocks/open/taxonomy
 * Returns taxonomy tree for wizard steps 2 (Class/Category) and 3 (Subject/Exam).
 *
 * Role-aware:
 *  - student  ? returns classes (boards/classes table) with their subjects
 *  - aspirant ? returns exams with their categories/subjects
 *
 * Query params:
 *  ?type=class|category    (optional override; defaults to role-based)
 *  ?parentId=UUID          (optional; for fetching subjects under a specific class/exam)
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    // Determine role
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = ((rolesData as any)?.roles?.code || "student").toLowerCase();

    const { searchParams } = new URL(request.url);
    const typeOverride = searchParams.get("type"); // 'class' | 'category'
    const parentId = searchParams.get("parentId");

    const taxonomyType = typeOverride || (userRole === "student" ? "class" : "category");

    if (taxonomyType === "class") {
      // Students: return classes with subjects
      if (parentId) {
        // Fetch subjects linked to questions of this class
        // (subjects table, filtered to those with approved questions)
        const { data: subjects, error } = await supabase
          .from("subjects")
          .select("id, name, code")
          .eq("status", "active")
          .order("name", { ascending: true });

        if (error) throw new Error(error.message);
        return NextResponse.json({ success: true, type: "subjects", items: subjects || [] });
      }

      // Fetch all active classes
      const { data: classes, error } = await supabase
        .from("classes")
        .select("id, name, code, sort_order")
        .eq("status", "active")
        .order("sort_order", { ascending: true });

      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, type: "class", items: classes || [] });

    } else {
      // Aspirants: return exams with categories
      if (parentId) {
        // Fetch subjects linked to this exam
        const { data: examSubjects, error } = await supabase
          .from("subjects")
          .select("id, name, code")
          .eq("status", "active")
          .order("name", { ascending: true });

        if (error) throw new Error(error.message);
        return NextResponse.json({ success: true, type: "subjects", items: examSubjects || [] });
      }

      const { data: exams, error } = await supabase
        .from("exams")
        .select("id, name, code, exam_type")
        .eq("status", "active")
        .order("name", { ascending: true });

      if (error) throw new Error(error.message);
      return NextResponse.json({ success: true, type: "category", items: exams || [] });
    }

  } catch (err: any) {
    console.error("[open/taxonomy GET] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
