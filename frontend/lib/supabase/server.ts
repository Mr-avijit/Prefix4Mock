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
  const cookieStore = await cookies();

  let client: any;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    client = createServerClient<Database>(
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
  } else {
    client = createServerClient<Database>(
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

  // Intercept auth.getUser and auth.getSession to resolve through native backend JWT
  const originalGetUser = client.auth.getUser.bind(client.auth);
  client.auth.getUser = async (jwt?: string) => {
    const authUser = await getAuthenticatedUser();
    if (authUser) {
      return {
        data: {
          user: {
            id: authUser.id,
            email: authUser.email,
            phone: authUser.phone || "",
            role: authUser.role,
            aud: "authenticated",
            app_metadata: { provider: "custom", role: authUser.role },
            user_metadata: authUser.user_metadata || {},
            created_at: new Date().toISOString(),
          },
        },
        error: null,
      };
    }
    return originalGetUser(jwt);
  };

  const originalGetSession = client.auth.getSession.bind(client.auth);
  client.auth.getSession = async () => {
    const authUser = await getAuthenticatedUser();
    if (authUser) {
      return {
        data: {
          session: {
            access_token: "",
            token_type: "bearer",
            user: {
              id: authUser.id,
              email: authUser.email,
              phone: authUser.phone || "",
              role: authUser.role,
              aud: "authenticated",
              app_metadata: { provider: "custom", role: authUser.role },
              user_metadata: authUser.user_metadata || {},
              created_at: new Date().toISOString(),
            },
          },
        },
        error: null,
      };
    }
    return originalGetSession();
  };

  return client;
}

/**
 * Creates an administrative Supabase client using the service role key.
 * Bypasses RLS.
 *
 * NOTE: Prefix4Mock architectural rule: Supabase is strictly a managed PostgreSQL database.
 * The Next.js frontend MUST NOT initialize or use a Supabase service role client for application data access.
 * All database operations must execute via the Express backend through pg.Pool.
 */
export function createAdminClient() {
  if (!SERVER_ENV.SUPABASE_SECRET_KEY) {
    throw new Error(
      "[createAdminClient] Supabase service role secret is not configured in the frontend runtime. " +
      "All application database queries must route through the Express backend via pg.Pool."
    );
  }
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

export interface ServerAuthUser {
  id: string;
  email: string;
  phone?: string | null;
  role: string;
  accountStatus: string;
  onboardingCompleted: boolean;
  user_metadata?: Record<string, any>;
}

import crypto from "crypto";
import { getCanonicalBackendOrigin } from "../api-config";

/**
 * Authoritatively resolves the current authenticated user in Server Actions and Route Handlers.
 * Evaluates:
 * 1. Bearer token in Authorization header.
 * 2. Native JWT Access Token (app_access_token or app_session cookie).
 * 3. Transparent server-side refresh via app_refresh_token if access token expired.
 * (Zero dependency on Supabase GoTrue Auth)
 */
export async function getAuthenticatedUser(): Promise<ServerAuthUser | null> {
  let token: string | null = null;

  try {
    const reqHeaders = await headers();
    const authHeader = reqHeaders.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    }
  } catch (_) {}

  const cookieStore = await cookies();
  if (!token) {
    token = cookieStore.get("app_access_token")?.value || cookieStore.get("app_session")?.value || null;
  }

  const secrets = [
    SERVER_ENV.JWT_ACCESS_SECRET,
    SERVER_ENV.APP_SESSION_SECRET,
    process.env.JWT_ACCESS_SECRET,
    process.env.APP_SESSION_SECRET,
  ].filter(Boolean) as string[];

  if (token && token.includes(".")) {
    try {
      const parts = token.split(".");
      if (parts.length === 3) {
        const [headerB64, payloadB64, sigB64] = parts;
        const payloadJson = Buffer.from(payloadB64, "base64url").toString("utf-8");
        const payload = JSON.parse(payloadJson);

        // Verify cryptographic signature against configured secrets
        let isSignatureValid = false;
        if (secrets.length > 0) {
          const dataToVerify = `${headerB64}.${payloadB64}`;
          for (const secret of secrets) {
            const expectedSig = crypto
              .createHmac("sha256", secret)
              .update(dataToVerify)
              .digest("base64url");
            if (crypto.timingSafeEqual(Buffer.from(sigB64), Buffer.from(expectedSig))) {
              isSignatureValid = true;
              break;
            }
          }
        }

        // STRICT SECURITY: Decoding an unverified JWT is NEVER treated as cryptographic authentication.
        // If signature fails or secrets are missing, reject immediately.
        if (!isSignatureValid) {
          return null;
        }

        const isNotExpired = !payload.exp || payload.exp * 1000 > Date.now();
        const hasRefreshToken = Boolean(cookieStore.get("app_refresh_token")?.value);

        // If access token signature is valid and active, or backed by refresh token for SSR rendering
        if (isSignatureValid && payload.sub && (isNotExpired || hasRefreshToken)) {
          return {
            id: payload.sub,
            email: payload.email || "",
            phone: null,
            role: payload.role || cookieStore.get("app_user_role")?.value || "student",
            accountStatus: payload.accountStatus || "active",
            onboardingCompleted: Boolean(payload.onboardingCompleted),
            user_metadata: {
              role: payload.role || cookieStore.get("app_user_role")?.value,
              account_status: payload.accountStatus,
              onboarding_completed: payload.onboardingCompleted,
            },
          };
        }
      }
    } catch {
      // Signature verification failed or malformed token
    }
  }

  // 4. In Server Action / Route Handler context where token was completely absent,
  // allow refresh ONLY if cookies can be safely modified (strictly avoids Server Component read-only trap)
  const refreshToken = cookieStore.get("app_refresh_token")?.value;
  if (refreshToken) {
    try {
      let isWritable = false;
      try {
        cookieStore.set("__auth_test_write", "1", { maxAge: 1 });
        cookieStore.delete("__auth_test_write");
        isWritable = true;
      } catch {
        isWritable = false;
      }

      if (isWritable) {
        const backendOrigin = getCanonicalBackendOrigin();
        const res = await fetch(`${backendOrigin}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
          cache: "no-store",
        });

        if (res.ok) {
          const json = await res.json();
          const data = json.data;
          if (data?.accessToken && data?.user) {
            cookieStore.set("app_access_token", data.accessToken, {
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              path: "/",
              maxAge: 15 * 60,
            });
            cookieStore.set("app_session", data.accessToken, {
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              path: "/",
              maxAge: 15 * 60,
            });
            if (data.refreshToken) {
              cookieStore.set("app_refresh_token", data.refreshToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "lax",
                path: "/",
                maxAge: 7 * 24 * 60 * 60,
              });
            }
            if (data.user?.role) {
              cookieStore.set("app_user_role", data.user.role, {
                httpOnly: false,
                secure: process.env.NODE_ENV === "production",
                sameSite: "lax",
                path: "/",
                maxAge: 7 * 24 * 60 * 60,
              });
            }

            return {
              id: data.user.id,
              email: data.user.email || "",
              phone: null,
              role: data.user.role,
              accountStatus: data.user.accountStatus || "active",
              onboardingCompleted: Boolean(data.user.onboardingCompleted),
              user_metadata: {
                role: data.user.role,
                account_status: data.user.accountStatus,
                onboarding_completed: data.user.onboardingCompleted,
              },
            };
          }
        }
      }
    } catch (_) {
      // Refresh network failure
    }
  }

  return null;
}
