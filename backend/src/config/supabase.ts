import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { config } from "./env";

/**
 * Service Role administrative Supabase client.
 * Bypasses RLS. Used exclusively in trusted server operations.
 */
let adminInstance: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient {
  if (adminInstance) return adminInstance;

  if (!config.SUPABASE_URL || !config.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("[SupabaseConfig] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.");
  }

  adminInstance = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return adminInstance;
}

/**
 * Creates a user-scoped Supabase client that respects Row Level Security (RLS)
 * for a specific authenticated user token.
 */
export function createUserClient(accessToken: string): SupabaseClient {
  return createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY || config.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
