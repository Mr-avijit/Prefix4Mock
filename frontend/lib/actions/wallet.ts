"use server";

import { cookies } from "next/headers";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { getCanonicalBackendOrigin } from "@/lib/api-config";
import { logger } from "@/lib/logger";
import { UserWallet } from "@/lib/services/wallet.service";

export interface WalletActionResult {
  success: boolean;
  wallet?: UserWallet;
  error?: string;
}

/**
 * Server Action to fetch authoritative wallet balance for the authenticated user.
 * Securely retrieves the session token from HttpOnly cookies and delegates
 * directly to the backend Express pg.Pool wallet service.
 * Supports all roles: admin, expert, aspirant, student.
 */
export async function getWalletBalanceAction(): Promise<WalletActionResult> {
  try {
    // 1. Authenticate user from native session
    const user = await getAuthenticatedUser();

    if (!user) {
      return { success: false, error: "Unauthorized: No active session." };
    }

    const userRole = String((user as { role?: string }).role || "").toLowerCase();
    if (
      userRole !== "student" &&
      userRole !== "aspirant" &&
      userRole !== "expert"
    ) {
      return {
        success: false,
        error: "Wallet balance is restricted to eligible beneficiary roles.",
      };
    }

    // 2. Resolve session token
    const cookieStore = await cookies();
    const token =
      cookieStore.get("app_access_token")?.value ||
      cookieStore.get("app_session")?.value ||
      "";

    // 3. Delegate to Express backend
    const backendOrigin = getCanonicalBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/wallet/my`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: `app_session=${token}; app_access_token=${token}`,
      },
      cache: "no-store",
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return {
        success: false,
        error: json.message || "Failed to query wallet balance from backend.",
      };
    }

    const walletData = json.data || json;

    return {
      success: true,
      wallet: walletData as UserWallet,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    logger.error("[getWalletBalanceAction] error:", msg);
    return {
      success: false,
      error: msg || "Failed to communicate with wallet service.",
    };
  }
}
