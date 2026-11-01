"use client";

import React, { useState, useEffect } from "react";
import { Sparkles } from "lucide-react";

// Singleton Client-Side Cache to prevent duplicate API requests across multiple avatars on the screen
interface EntitlementState {
  state: string;
  hasPremiumAccess: boolean;
  trial: boolean;
  endsAt: string | null;
  planName: string | null;
}

let cachedEntitlement: EntitlementState | null = null;
let activeFetchPromise: Promise<EntitlementState | null> | null = null;
const entitlementListeners = new Set<(data: EntitlementState | null) => void>();

function fetchEntitlementState(): Promise<EntitlementState | null> {
  if (cachedEntitlement) return Promise.resolve(cachedEntitlement);
  if (activeFetchPromise) return activeFetchPromise;

  activeFetchPromise = fetch("/api/subscription/details")
    .then((res) => {
      if (!res.ok) throw new Error("Failed to load subscription details");
      return res.json();
    })
    .then((json) => {
      const ent = json?.entitlement;
      const sub = json?.userSub;
      
      const state: EntitlementState = {
        state: ent?.state || "FREE",
        hasPremiumAccess: !!ent?.hasPremiumAccess,
        trial: !!ent?.trial,
        endsAt: ent?.endsAt || sub?.expiresOn || null,
        planName: ent?.plan?.name || sub?.planName || null,
      };
      
      cachedEntitlement = state;
      // Notify listeners
      entitlementListeners.forEach((listener) => listener(state));
      return state;
    })
    .catch((err) => {
      console.warn("[PremiumAvatarRing] Fetch failed, falling back to FREE:", err.message);
      const fallback: EntitlementState = {
        state: "FREE",
        hasPremiumAccess: false,
        trial: false,
        endsAt: null,
        planName: null,
      };
      cachedEntitlement = fallback;
      entitlementListeners.forEach((listener) => listener(fallback));
      return fallback;
    })
    .finally(() => {
      activeFetchPromise = null;
    });

  return activeFetchPromise;
}

interface PremiumAvatarRingProps {
  avatarUrl?: string | null;
  initials: string;
  size?: "sm" | "md" | "lg";
  altLabel?: string;
  isPremiumOverride?: boolean; // For manual verification/dev testing
}

export default function PremiumAvatarRing({
  avatarUrl,
  initials,
  size = "md",
  altLabel = "User profile picture",
  isPremiumOverride,
}: PremiumAvatarRingProps) {
  const [entitlement, setEntitlement] = useState<EntitlementState | null>(cachedEntitlement);
  const [loading, setLoading] = useState(!cachedEntitlement && isPremiumOverride === undefined);
  const [imageError, setImageError] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (isPremiumOverride !== undefined) {
      setLoading(false);
      return;
    }

    // Subscribe to cache updates
    const handleUpdate = (state: EntitlementState | null) => {
      setEntitlement(state);
      setLoading(false);
    };

    entitlementListeners.add(handleUpdate);
    fetchEntitlementState().then(handleUpdate);

    return () => {
      entitlementListeners.delete(handleUpdate);
    };
  }, [isPremiumOverride]);

  // Determine if active paid premium status is confirmed
  const isPremium =
    isPremiumOverride !== undefined
      ? isPremiumOverride
      : entitlement?.hasPremiumAccess === true && entitlement?.trial === false;

  const isTrial = entitlement?.state === "FREE_TRIAL" || entitlement?.trial === true;

  // Build sizes helper
  const sizeClasses = {
    sm: {
      outer: "w-[36px] h-[36px]",
      inner: "w-[30px] h-[30px]",
      avatar: "w-[28px] h-[28px]",
      text: "text-[10px]",
      ringWidth: "p-[2.5px]",
    },
    md: {
      outer: "w-[44px] h-[44px]",
      inner: "w-[38px] h-[38px]",
      avatar: "w-[36px] h-[36px]",
      text: "text-xs",
      ringWidth: "p-[2.5px]",
    },
    lg: {
      outer: "w-[72px] h-[72px]",
      inner: "w-[66px] h-[66px]",
      avatar: "w-[64px] h-[64px]",
      text: "text-base",
      ringWidth: "p-[3px]",
    },
  };

  const selectedSize = sizeClasses[size];

  // Render normal avatar (Trial or Free or Loading)
  const renderBaseAvatar = () => {
    // Subtle border for trial users to look clean
    const trialBorderClass = isTrial
      ? "border-2 border-dashed border-indigo-400/50"
      : "border border-slate-200 dark:border-slate-800";

    return (
      <div
        className={`${selectedSize.inner} rounded-full bg-gradient-to-tr from-indigo-500 to-violet-500 dark:from-indigo-600 dark:to-violet-600 flex items-center justify-center text-white font-bold shadow-sm shrink-0 select-none overflow-hidden ${trialBorderClass} hover:brightness-110 transition-all`}
        aria-label={altLabel}
      >
        {avatarUrl && !imageError ? (
          <img
            src={avatarUrl}
            alt={altLabel}
            className="w-full h-full object-cover rounded-full"
            onError={() => setImageError(true)}
          />
        ) : (
          <span className={selectedSize.text}>{initials}</span>
        )}
      </div>
    );
  };

  if (loading || !isPremium) {
    return renderBaseAvatar();
  }

  // Format expiry tooltip if available
  const expiryText = entitlement?.endsAt
    ? `Expires ${new Date(entitlement.endsAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })}`
    : "Active Plan";

  const tooltipLabel = `Premium Active · ${expiryText}`;

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* 1. Animated Conic-Gradient Ring */}
      <div
        className={`${selectedSize.outer} rounded-full flex items-center justify-center overflow-hidden transition-all duration-300 ${selectedSize.ringWidth}`}
        style={{
          boxShadow: isHovered
            ? "0 0 16px rgba(139, 92, 246, 0.45)"
            : "0 0 10px rgba(139, 92, 246, 0.22)",
        }}
      >
        {/* Rotating gradient backdrop (class is loaded in globals.css) */}
        <div className="absolute inset-0 premium-avatar-spin-ring rounded-full" />

        {/* 2. Inner background gap */}
        <div className="absolute inset-[2.5px] rounded-full bg-white dark:bg-[#0a0f1d] z-10" />

        {/* 3. Actual Avatar */}
        <div
          className={`${selectedSize.avatar} rounded-full bg-slate-900 flex items-center justify-center text-white font-bold select-none overflow-hidden z-20`}
          aria-label={`${altLabel} (Premium Active Member)`}
        >
          {avatarUrl && !imageError ? (
            <img
              src={avatarUrl}
              alt={altLabel}
              className="w-full h-full object-cover rounded-full"
              onError={() => setImageError(true)}
            />
          ) : (
            <span className={selectedSize.text}>{initials}</span>
          )}
        </div>
      </div>

      {/* 4. Small Gold Crown Badge (Only visible on medium or large avatars for visual detail) */}
      {size !== "sm" && (
        <span className="absolute -top-1 -right-1 bg-yellow-500 rounded-full p-[3px] border border-slate-950 shadow-md z-30 flex items-center justify-center text-slate-950">
          <Sparkles size={8} className="fill-current text-slate-950" />
        </span>
      )}

      {/* 5. Tooltip on Hover */}
      {isHovered && (
        <div
          className="absolute bottom-full mb-2 bg-slate-950/90 border border-slate-800 text-white text-[9px] font-black uppercase tracking-wider py-1 px-2.5 rounded-lg shadow-2xl backdrop-blur-md z-50 whitespace-nowrap pointer-events-none select-none flex items-center gap-1.5 animate-fade-in"
          style={{ transition: "all 0.15s ease" }}
        >
          <Sparkles size={10} className="text-yellow-500 fill-yellow-500" />
          <span>{tooltipLabel}</span>
        </div>
      )}
    </div>
  );
}
