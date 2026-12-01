"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  X,
  Pencil,
  Upload,
  Sparkles,
  FolderTree,
  Clock
} from "lucide-react";

interface QuestionBankFloatingMenuProps {
  role: "admin" | "expert";
  onSelectSingle: () => void;
  onSelectBulkUpload: () => void;
  onSelectExpertQueue: () => void;
  onSelectSubCategory: () => void;
  expertPendingCount?: number;
}

export default function QuestionBankFloatingMenu({
  role,
  onSelectSingle,
  onSelectBulkUpload,
  onSelectExpertQueue,
  onSelectSubCategory,
  expertPendingCount = 0
}: QuestionBankFloatingMenuProps) {
  const [isOpen, setIsOpen] = useState(false);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const actions = [
    {
      id: "sub_category",
      label: "Add Subject & Category",
      description: "Assign subject, chapter & topics",
      icon: <FolderTree className="w-4 h-4 text-violet-600 dark:text-violet-300" />,
      iconBg:
        "bg-violet-50 dark:bg-violet-600/30 border-violet-200 dark:border-violet-500/40 text-violet-600 dark:text-violet-300",
      action: onSelectSubCategory,
      visible: role === "admin",
    },
    {
      id: "expert_queue",
      label:
        expertPendingCount > 0
          ? `Expert Queue (${expertPendingCount})`
          : "Expert Queue",
      description: "Review expert submissions",
      icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-300" />,
      iconBg:
        "bg-amber-50 dark:bg-amber-600/30 border-amber-200 dark:border-amber-500/40 text-amber-600 dark:text-amber-300",
      action: onSelectExpertQueue,
      visible: role === "admin",
    },
    {
      id: "bulk_upload",
      label: "Bulk Upload",
      description: "Upload CSV or JSON file",
      icon: <Upload className="w-4 h-4 text-sky-600 dark:text-sky-300" />,
      iconBg:
        "bg-sky-50 dark:bg-sky-600/30 border-sky-200 dark:border-sky-500/40 text-sky-600 dark:text-sky-300",
      action: onSelectBulkUpload,
      visible: true,
    },
    {
      id: "single",
      label: "New Question",
      description: "Create one question manually",
      icon: <Pencil className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />,
      iconBg:
        "bg-emerald-50 dark:bg-emerald-600/30 border-emerald-200 dark:border-emerald-500/40 text-emerald-600 dark:text-emerald-300",
      action: onSelectSingle,
      visible: true,
    },
  ].filter((a) => a.visible);

  return (
    <div className="md:hidden">
      {/* ── Subtle Backdrop to Dismiss Speed-Dial ── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* ── Fixed Floating Action Container ── */}
      <div
        className="fixed z-50 flex flex-col items-end pointer-events-none"
        style={{
          bottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))",
          right: "calc(1.25rem + env(safe-area-inset-right, 0px))"
        }}
      >
        {/* ── Speed-Dial Actions (Expand upward from FAB) ── */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="flex flex-col items-end gap-2.5 mb-3 pointer-events-auto"
            >
              {actions.map((item, idx) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 12, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.9 }}
                  transition={{
                    duration: 0.18,
                    delay: (actions.length - 1 - idx) * 0.035,
                    ease: "easeOut"
                  }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    setIsOpen(false);
                    item.action();
                  }}
                  className="flex items-center gap-2.5 cursor-pointer select-none group"
                >
                  {/* Compact Floating Label Pill */}
                  <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700/80 shadow-lg text-xs font-semibold text-slate-900 dark:text-white group-hover:border-violet-500/50 transition-colors whitespace-nowrap">
                    {item.label}
                  </div>

                  {/* Circular Icon Button (mr-2 centers 40px icon over 56px FAB) */}
                  <div
                    className={`w-10 h-10 rounded-full border shadow-md flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 mr-2 ${item.iconBg}`}
                  >
                    {item.icon}
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Primary Floating Action Button (+) / (X) ── */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Close action menu" : "Open action menu"}
          className="pointer-events-auto w-14 h-14 rounded-full bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shadow-lg border border-violet-500 active:scale-95 transition-colors cursor-pointer"
        >
          <motion.div
            animate={{ rotate: isOpen ? 135 : 0 }}
            transition={{ type: "spring", stiffness: 350, damping: 22 }}
          >
            <Plus className="w-7 h-7 stroke-[2.5]" />
          </motion.div>
        </button>
      </div>
    </div>
  );
}
