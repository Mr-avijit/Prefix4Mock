import { createBrowserClient } from "@supabase/ssr";
import { PUBLIC_ENV } from "@/lib/constants/env";

/**
 * Creates a client-side Supabase client for use inside browser components.
 */
export function createClient() {
  return createBrowserClient(
    PUBLIC_ENV.SUPABASE_URL,
    PUBLIC_ENV.SUPABASE_PUBLISHABLE_KEY
  );
}
