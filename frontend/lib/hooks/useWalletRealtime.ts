"use client";

import { useContext, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { AuthContext } from "@/components/shared/AuthProvider";

const WALLET_BROADCAST_CHANNEL = "prefix4mock_wallet_sync";
const ALLOWED_BENEFICIARY_ROLES = new Set(["student", "aspirant", "expert"]);

export interface WalletRealtimeOptions {
  role?: string;
  enabled?: boolean;
  onRefresh: () => void | Promise<void>;
}

/**
 * Broadcasts a wallet mutation event to other same-origin tabs for the affected beneficiary.
 */
export function emitWalletSyncBroadcast(targetUserId?: string): void {
  if (typeof window === "undefined") return;

  try {
    window.dispatchEvent(
      new CustomEvent("prefix4mock:wallet-updated", {
        detail: { userId: targetUserId || null, timestamp: Date.now() },
      })
    );
  } catch {
    // Ignore CustomEvent failure
  }

  if ("BroadcastChannel" in window) {
    try {
      const bc = new BroadcastChannel(WALLET_BROADCAST_CHANNEL);
      bc.postMessage({ userId: targetUserId || null, timestamp: Date.now() });
      bc.close();
    } catch {
      // Ignore BroadcastChannel restriction
    }
  }
}

/**
 * Synchronizes an authenticated Student, Aspirant, or Expert wallet across:
 *  1. Express SSE channel (/api/wallet/events)
 *  2. Supabase Realtime postgres_changes (strictly filtered to user_id=eq.<authUserId>)
 *  3. Cross-tab BroadcastChannel + same-tab CustomEvent
 *  4. Window focus, online reconnect, and visibility resume
 *
 * Strictly disabled for Admin / SuperAdmin / Partner shells.
 * All listeners trigger authoritative server-verified re-fetches via `onRefresh`.
 */
export function useWalletRealtime({
  role,
  enabled = true,
  onRefresh,
}: WalletRealtimeOptions): void {
  const authCtx = useContext(AuthContext);
  const user = authCtx?.user ?? null;
  const activeRole = authCtx?.activeRole ?? null;
  const isAdmin = authCtx?.isAdmin ?? false;
  const onRefreshRef = useRef(onRefresh);
  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  const resolvedRole = (role || activeRole || "").toLowerCase();
  const userId = user?.id || "";
  const isEligible =
    enabled &&
    !isAdmin &&
    Boolean(userId) &&
    ALLOWED_BENEFICIARY_ROLES.has(resolvedRole);

  useEffect(() => {
    if (!isEligible || typeof window === "undefined") {
      return;
    }

    let disposed = false;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTriggerAt = 0;

    const triggerRefresh = (forceImmediate = false) => {
      if (disposed) return;
      const now = Date.now();
      if (!forceImmediate && now - lastTriggerAt < 500) {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          if (!disposed) {
            lastTriggerAt = Date.now();
            void onRefreshRef.current();
          }
        }, 250);
        return;
      }
      lastTriggerAt = now;
      void onRefreshRef.current();
    };

    // 1. Authenticated Server-Sent Events stream (immediate backend ledger updates)
    let eventSource: EventSource | null = null;
    let sseHadDisconnect = false;
    if ("EventSource" in window) {
      try {
        eventSource = new EventSource("/api/wallet/events", {
          withCredentials: true,
        });
        eventSource.addEventListener("wallet_updated", () => {
          triggerRefresh(true);
        });
        eventSource.onopen = () => {
          if (sseHadDisconnect) {
            sseHadDisconnect = false;
            triggerRefresh(true);
          }
        };
        eventSource.onerror = () => {
          sseHadDisconnect = true;
        };
      } catch {
        // Fallback mechanisms continue to operate
      }
    }

    // 2. Supabase Realtime Postgres Changes (strictly filtered to authenticated user_id)
    let supabaseClient: ReturnType<typeof createClient> | null = null;
    let realtimeChannel: any = null;
    try {
      supabaseClient = createClient();
      realtimeChannel = supabaseClient
        .channel(`wallet-sync-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "user_wallets",
            filter: `user_id=eq.${userId}`,
          },
          () => {
            triggerRefresh(true);
          }
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "wallet_transactions",
            filter: `user_id=eq.${userId}`,
          },
          () => {
            triggerRefresh(true);
          }
        )
        .subscribe();
    } catch {
      // Non-fatal if realtime socket disabled in offline/test env
    }

    // 3. Cross-tab BroadcastChannel & same-tab CustomEvent
    let bc: BroadcastChannel | null = null;
    if ("BroadcastChannel" in window) {
      try {
        bc = new BroadcastChannel(WALLET_BROADCAST_CHANNEL);
        bc.onmessage = (evt) => {
          const targetId = evt?.data?.userId;
          if (!targetId || targetId === userId) {
            triggerRefresh(true);
          }
        };
      } catch {
        // Ignore
      }
    }

    const handleCustomEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: string | null }>).detail;
      if (!detail?.userId || detail.userId === userId) {
        triggerRefresh(true);
      }
    };
    window.addEventListener("prefix4mock:wallet-updated", handleCustomEvent);

    // 4. Visibility, Focus & Reconnect Authoritative Re-fetch
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        triggerRefresh();
      }
    };
    const handleFocus = () => triggerRefresh();
    const handleOnline = () => triggerRefresh(true);

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);

    return () => {
      disposed = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      if (eventSource) {
        try {
          eventSource.close();
        } catch {
          // Ignore
        }
      }
      if (supabaseClient && realtimeChannel) {
        try {
          void supabaseClient.removeChannel(realtimeChannel);
        } catch {
          // Ignore
        }
      }
      if (bc) {
        try {
          bc.close();
        } catch {
          // Ignore
        }
      }
      window.removeEventListener("prefix4mock:wallet-updated", handleCustomEvent);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
    };
  }, [isEligible, userId]);
}
