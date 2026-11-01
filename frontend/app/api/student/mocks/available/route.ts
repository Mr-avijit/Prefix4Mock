import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    // 1. Fetch User Role
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const userRole = ((rolesData as any)?.roles?.code || "student").toLowerCase();

    // 2. Fetch Live Mocks matching user's role
    const { data: mocks, error } = await supabase
      .from("mocks")
      .select("id, mock_code, title, description, duration_seconds, total_marks, negative_marks, target_role")
      .eq("status", "live")
      .in("target_role", [userRole, "all"])
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[available mocks] Database error:", error.message);
      return NextResponse.json({ error: "Failed to fetch mocks" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      mocks: mocks || []
    });

  } catch (err: any) {
    console.error("[available mocks GET] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
