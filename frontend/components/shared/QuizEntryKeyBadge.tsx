"use client";

import React, { useState, useEffect } from "react";
import { Key, Copy, Check, RefreshCw, AlertTriangle } from "lucide-react";

interface QuizEntryKeyBadgeProps {
  mockId: string;
  role: "admin" | "expert";
  status: string;
  className?: string;
}

export default function QuizEntryKeyBadge({
  mockId,
  role,
  status,
  className = "",
}: QuizEntryKeyBadgeProps) {
  const [entryKey, setEntryKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadKey() {
      if (!["scheduled", "live"].includes(status)) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`/api/${role}/mocks/${mockId}/entry-key`);
        if (res.ok) {
          const json = await res.json();
          const key = json.data?.entryKey || json.entryKey;
          if (isMounted) setEntryKey(key || null);
        }
      } catch (err) {
        console.error("Failed to load Quiz entry key:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadKey();
    return () => {
      isMounted = false;
    };
  }, [mockId, role, status]);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!entryKey) return;
    navigator.clipboard.writeText(entryKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegenerate = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setRegenerating(true);
    setError(null);
    try {
      const res = await fetch(`/api/${role}/mocks/${mockId}/regenerate-entry-key`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || json.message || "Failed to regenerate key");
      }
      const newKey = json.data?.entryKey || json.entryKey;
      setEntryKey(newKey);
      setShowConfirm(false);
    } catch (err: any) {
      setError(err.message || "Failed to regenerate");
    } finally {
      setRegenerating(false);
    }
  };

  if (!["scheduled", "live"].includes(status)) {
    return null;
  }

  if (loading) {
    return (
      <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25 text-[10px] text-amber-700 dark:text-amber-400 animate-pulse ${className}`}>
        <Key className="w-2.5 h-2.5" />
        <span>Loading key...</span>
      </div>
    );
  }

  if (!entryKey) {
    return null;
  }

  return (
    <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-[11px] font-mono font-bold text-amber-800 dark:text-amber-300 shadow-xs ${className}`}>
      <Key className="w-3 h-3 text-amber-600 dark:text-amber-400" />
      <span className="tracking-widest select-all">{entryKey}</span>
      <button
        onClick={handleCopy}
        title="Copy Entry Key"
        className="p-0.5 hover:bg-amber-500/20 rounded transition text-amber-700 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white cursor-pointer ml-1"
      >
        {copied ? (
          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Copy className="w-3 h-3" />
        )}
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setShowConfirm(true);
        }}
        title="Regenerate Entry Key"
        className="p-0.5 hover:bg-amber-500/20 rounded transition text-amber-700/80 dark:text-amber-400/70 hover:text-amber-950 dark:hover:text-amber-200 cursor-pointer"
      >
        <RefreshCw className="w-3 h-3" />
      </button>

      {showConfirm && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 font-sans text-left"
        >
          <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-amber-500/30 rounded-xl p-5 max-w-sm w-full shadow-2xl text-slate-700 dark:text-slate-200">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 mb-2">
              <AlertTriangle className="w-5 h-5" />
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">Regenerate Entry Key?</h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4 leading-relaxed">
              Regenerating will invalidate the existing key (<span className="font-mono text-amber-700 dark:text-amber-300 font-bold">{entryKey}</span>). Participants who have not joined yet will need the new key.
            </p>
            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mb-3 bg-rose-50 dark:bg-rose-500/10 p-2 rounded border border-rose-200 dark:border-rose-500/20">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                disabled={regenerating}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={regenerating}
                className="px-3 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 rounded-lg flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
              >
                {regenerating ? (
                  <>
                    <RefreshCw className="w-3 h-3 animate-spin" /> Regenerating...
                  </>
                ) : (
                  "Confirm & Issue Key"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

