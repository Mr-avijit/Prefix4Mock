"use client";

import React, { useState, useEffect, useRef } from "react";
import { ImageIcon, RefreshCw, Loader2 } from "lucide-react";
import { refreshMediaUrl } from "@/lib/services/media.service";

interface QuestionImageProps {
  src: string | null | undefined;
  mediaId?: string | null;
  alt: string;
  className?: string;
  compact?: boolean;
  loading?: "eager" | "lazy";
  onClick?: () => void;
  onResolvedUrl?: (freshUrl: string) => void;
}

/**
 * Resilient question media renderer.
 * Automatically attempts one signed URL refresh via `mediaId` if an image fails to load
 * (e.g. after a 30-minute presigned URL expires), and falls back to an honest error card
 * instead of a broken image icon.
 */
export default function QuestionImage({
  src,
  mediaId,
  alt,
  className = "w-full h-full object-contain",
  compact = false,
  loading = "lazy",
  onClick,
  onResolvedUrl,
}: QuestionImageProps) {
  const [activeSrc, setActiveSrc] = useState<string | null>(src || null);
  const [hasError, setHasError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const autoRetriedRef = useRef(false);

  useEffect(() => {
    setActiveSrc(src || null);
    setHasError(false);
    setIsRefreshing(false);
    autoRetriedRef.current = false;
  }, [src, mediaId]);

  const handleRefresh = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!mediaId || isRefreshing) return;
    setIsRefreshing(true);
    try {
      const freshUrl = await refreshMediaUrl(mediaId);
      setActiveSrc(freshUrl);
      setHasError(false);
      onResolvedUrl?.(freshUrl);
    } catch {
      setHasError(true);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!activeSrc && mediaId && !autoRetriedRef.current) {
      autoRetriedRef.current = true;
      void handleRefresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSrc, mediaId]);

  const handleImgError = () => {
    if (mediaId && !autoRetriedRef.current) {
      autoRetriedRef.current = true;
      void handleRefresh();
      return;
    }
    setHasError(true);
  };

  if (isRefreshing) {
    return (
      <div className="flex items-center justify-center gap-1.5 w-full h-full min-h-[36px] text-slate-500 dark:text-slate-400 text-[11px] p-2">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        {!compact && <span>Loading image...</span>}
      </div>
    );
  }

  if (!activeSrc || hasError) {
    return (
      <div className="flex items-center justify-center gap-2 w-full h-full min-h-[36px] px-2.5 py-2 text-slate-500 dark:text-slate-400 text-[11px]">
        <ImageIcon className="w-4 h-4 shrink-0 text-slate-400" />
        {!compact && <span className="truncate">Image unavailable</span>}
        {mediaId && !compact && (
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-semibold cursor-pointer shrink-0"
          >
            <RefreshCw className="w-2.5 h-2.5" />
            Retry
          </button>
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={activeSrc}
      alt={alt}
      loading={loading}
      onLoad={() => setHasError(false)}
      onError={handleImgError}
      onClick={onClick}
      className={className}
    />
  );
}
