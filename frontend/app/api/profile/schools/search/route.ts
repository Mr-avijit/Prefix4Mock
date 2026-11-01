import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    const postalCode = searchParams.get("postalCode") || "";
    const city = searchParams.get("city") || "";
    const state = searchParams.get("state") || "";
    const limit = Math.min(Number(searchParams.get("limit") || 12), 30);

    // Normalize search query
    const normQ = q.toLowerCase().replace(/\s+/g, " ").trim();

    let schools: any[] = [];

    if (!normQ) {
      // Suggestion mode (location-aware suggestion set when q is empty)
      // Attempt 1: match pin_code
      if (postalCode) {
        const { data } = await supabase
          .from("schools")
          .select("id, name, udise_code, district, block, state, pin_code")
          .eq("status", "active")
          .eq("pin_code", postalCode)
          .limit(limit);
        if (data) schools.push(...data);
      }

      // Attempt 2: match district/city if not enough results
      if (schools.length < limit && city) {
        const { data } = await supabase
          .from("schools")
          .select("id, name, udise_code, district, block, state, pin_code")
          .eq("status", "active")
          .ilike("district", city)
          .limit(limit - schools.length);
        if (data) {
          // Avoid duplicates
          const existingIds = new Set(schools.map(s => s.id));
          data.forEach((item: any) => {
            if (!existingIds.has(item.id)) schools.push(item);
          });
        }
      }

      // Attempt 3: match state if still not enough
      if (schools.length < limit && state) {
        const { data } = await supabase
          .from("schools")
          .select("id, name, udise_code, district, block, state, pin_code")
          .eq("status", "active")
          .ilike("state", state)
          .limit(limit - schools.length);
        if (data) {
          const existingIds = new Set(schools.map(s => s.id));
          data.forEach((item: any) => {
            if (!existingIds.has(item.id)) schools.push(item);
          });
        }
      }

      // Fallback: default active schools if absolutely no matches found
      if (schools.length === 0) {
        const { data } = await supabase
          .from("schools")
          .select("id, name, udise_code, district, block, state, pin_code")
          .eq("status", "active")
          .limit(limit);
        if (data) schools = data;
      }

      return NextResponse.json({ success: true, schools });
    }

    // Active search mode
    // Query maximum 80 rows for in-memory ranking
    let dbQuery = supabase
      .from("schools")
      .select("id, name, udise_code, district, block, state, pin_code")
      .eq("status", "active");

    // Search by name containing phrase or UDISE code matching prefix
    if (/^\d+$/.test(normQ)) {
      dbQuery = dbQuery.like("udise_code", `${normQ}%`);
    } else {
      dbQuery = dbQuery.ilike("name", `%${normQ}%`);
    }

    const { data: searchData, error } = await dbQuery.limit(80);

    if (error) {
      console.error("[School Search DB Error]:", error);
      return NextResponse.json({ error: "Failed to search schools database" }, { status: 500 });
    }

    if (!searchData || searchData.length === 0) {
      return NextResponse.json({ success: true, schools: [] });
    }

    // Rank results in memory
    const ranked = searchData.map((school: any) => {
      let score = 0;
      const schoolNameNorm = school.name.toLowerCase();
      
      // 1. Exact or prefix matches
      if (schoolNameNorm === normQ) {
        score += 1000;
      } else if (schoolNameNorm.startsWith(normQ)) {
        score += 500;
      } else if (schoolNameNorm.includes(normQ)) {
        score += 200;
      }

      // 2. Location matches (boosting results closer to the user)
      if (postalCode && school.pin_code === postalCode) {
        score += 300;
      }
      if (city && school.district && school.district.toLowerCase() === city.toLowerCase()) {
        score += 150;
      }
      if (state && school.state && school.state.toLowerCase() === state.toLowerCase()) {
        score += 50;
      }

      return { school, score };
    });

    // Sort by score descending
    ranked.sort((a: any, b: any) => b.score - a.score);

    // Limit output results
    const results = ranked.slice(0, limit).map((r: any) => r.school);

    return NextResponse.json({ success: true, schools: results });

  } catch (err: any) {
    console.error("[api/profile/schools/search GET] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
