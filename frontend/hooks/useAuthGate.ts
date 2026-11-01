"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

export function useAuthGate() {
  const router = useRouter();
  const { 
    accountAccessState, 
    authResolutionStatus 
  } = useAuth();

  const handleProtectedAction = (destination: string, fallbackMode: "signin" | "signup" = "signin") => {
    if (authResolutionStatus !== "resolved") {
      return;
    }

    if (accountAccessState === "unauthenticated") {
      const event = new CustomEvent("trigger_auth_modal", {
        detail: { mode: fallbackMode }
      });
      window.dispatchEvent(event);
      return;
    }

    if (accountAccessState === "unregistered") {
      const event = new CustomEvent("trigger_auth_modal", {
        detail: { mode: "signup" }
      });
      window.dispatchEvent(event);
      return;
    }

    if (accountAccessState === "registration_pending") {
      const event = new CustomEvent("trigger_auth_modal", {
        detail: { mode: "pending" }
      });
      window.dispatchEvent(event);
      return;
    }

    if (accountAccessState === "rejected") {
      const event = new CustomEvent("trigger_auth_modal", {
        detail: { mode: "rejected" }
      });
      window.dispatchEvent(event);
      return;
    }

    if (accountAccessState === "suspended" || accountAccessState === "blocked") {
      const event = new CustomEvent("trigger_auth_modal", {
        detail: { mode: "suspended" }
      });
      window.dispatchEvent(event);
      return;
    }

    if (accountAccessState === "approved_needs_onboarding") {
      router.push("/onboarding");
      return;
    }

    if (accountAccessState === "approved_active") {
      router.push(destination);
      return;
    }
  };

  const openAuthModal = (mode: "signin" | "signup") => {
    const event = new CustomEvent("trigger_auth_modal", {
      detail: { mode }
    });
    window.dispatchEvent(event);
  };

  return { handleProtectedAction, openAuthModal };
}
