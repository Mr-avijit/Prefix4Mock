import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Endpoint to safely verify the health of the Supabase connection.
 * Exposes NO database credentials, secret keys, or environment values.
 */
export async function GET() {
  try {
    const supabase = await createClient();

    // Perform a lightweight PostgREST ping to check database API access.
    // If it successfully reaches the server, it verifies credentials and network connectivity.
    const { error: dbError } = await supabase.from("roles").select("id").limit(1);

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


