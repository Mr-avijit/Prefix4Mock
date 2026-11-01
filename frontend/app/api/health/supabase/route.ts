import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Endpoint to safely verify the health of the Supabase connection.
 * Exposes NO database credentials, secret keys, or environment values.
 */
export async function GET() {
  try {
    const supabase = await createClient();

    // 1. Check GoTrue (Auth) connection.
    // Always available on Supabase, independent of database tables.
    const { error: authError } = await supabase.auth.getSession();

    if (authError) {
      return NextResponse.json(
        {
          success: false,
          error: "Authentication service returned an error. Check publishable keys.",
        },
        { status: 500 }
      );
    }

    // 2. Perform a lightweight PostgREST ping to check database API access.
    // If it successfully reaches the server, it will return a PG 42P01 error (table not found)
    // or a 401/403 (unauthorized/invalid API key).
    // If the project URL is invalid or network is unreachable, it will throw a fetch error.
    const { error: dbError } = await supabase.from("connection_ping").select("*").limit(1);

    if (dbError && dbError.message.includes("fetch")) {
      return NextResponse.json(
        {
          success: false,
          error: "Network fetch failed. Could not reach Supabase endpoint.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      service: "supabase",
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Supabase connection failed to initialize.",
      },
      { status: 500 }
    );
  }
}


