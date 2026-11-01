import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { PUBLIC_ENV, SERVER_ENV } from "@/lib/constants/env";
import { Database } from "@/types/database";

/**
 * Creates a server-side Supabase client for Server Components, Server Actions, or Route Handlers.
 * Authenticated with the user's cookies/session, enforcing RLS.
 */
export async function createClient() {
  const reqHeaders = await headers();
  const authHeader = reqHeaders.get("authorization");

  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    return createServerClient<Database>(
      PUBLIC_ENV.SUPABASE_URL,
      PUBLIC_ENV.SUPABASE_PUBLISHABLE_KEY,
      {
        cookies: {
          getAll() {
            return [];
          },
          setAll() {},
        },
        global: {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      }
    );
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(
    PUBLIC_ENV.SUPABASE_URL,
    PUBLIC_ENV.SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    }
  );
}

/**
 * Creates an administrative Supabase client using the service role key.
 * Bypasses RLS. Should only be called inside secure server-only environments.
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(
    PUBLIC_ENV.SUPABASE_URL,
    SERVER_ENV.SUPABASE_SECRET_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
}
