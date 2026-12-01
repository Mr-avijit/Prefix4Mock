"use client";

import React, { useState, useEffect } from "react";
import { User } from "lucide-react";
import { getAuthorInitials } from "@/lib/utils/questionAuthor";

interface UserAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md";
  alt?: string;
}

const SIZE_CLASSES: Record<"xs" | "sm" | "md", { box: string; text: string; icon: string }> = {
  xs: { box: "w-5 h-5", text: "text-[9px]", icon: "w-3 h-3" },
  sm: { box: "w-6 h-6", text: "text-[10px]", icon: "w-3.5 h-3.5" },
  md: { box: "w-8 h-8", text: "text-xs", icon: "w-4 h-4" },
};

/**
 * Lightweight, zero-side-effect avatar for displaying a question creator's actual profile photo
 * with deterministic initials / icon fallback when avatarUrl is null, empty, or fails to load.
 */
export default function UserAvatar({
  name,
  avatarUrl,
  size = "sm",
  alt,
}: UserAvatarProps) {
  const [imageError, setImageError] = useState(false);
  const trimmedUrl = typeof avatarUrl === "string" && avatarUrl.trim().length > 0 ? avatarUrl.trim() : null;
  const displayName = typeof name === "string" && name.trim().length > 0 ? name.trim() : "Unknown Author";
  const initials = getAuthorInitials(displayName);
  const dims = SIZE_CLASSES[size];

  useEffect(() => {
    setImageError(false);
  }, [trimmedUrl]);

  return (
    <span
      className={`${dims.box} rounded-full inline-flex items-center justify-center shrink-0 overflow-hidden select-none border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold`}
      aria-hidden={alt ? undefined : true}
    >
      {trimmedUrl && !imageError ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={trimmedUrl}
          alt={alt || displayName}
          loading="lazy"
          onError={() => setImageError(true)}
          className="w-full h-full object-cover rounded-full"
        />
      ) : initials === "?" ? (
        <User className={`${dims.icon} text-slate-500 dark:text-slate-400`} />
      ) : (
        <span className={dims.text}>{initials}</span>
      )}
    </span>
  );
}
