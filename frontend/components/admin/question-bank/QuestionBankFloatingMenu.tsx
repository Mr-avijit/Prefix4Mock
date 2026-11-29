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

  // Construct actions based on role permissions (ordered top-to-bottom so Single Question sits closest to FAB)
  const actions = [
    {
      id: "sub_category",
      label: "Add with Sub-Category",
      description: "Assign subject, chapter & topics",
      icon: <FolderTree className="w-4 h-4 text-indigo-300" />,
      iconBg: "bg-indigo-600/30 border-indigo-500/40 text-indigo-300",
      action: onSelectSubCategory,
      visible: role === "admin"
    },
    {
      id: "expert_queue",
      label: expertPendingCount > 0 ? `From Expert Queue (${expertPendingCount})` : "From Expert Queue",
      description: "Review expert submissions",
      icon: <Clock className="w-4 h-4 text-amber-300" />,
      iconBg: "bg-amber-600/30 border-amber-500/40 text-amber-300",
      action: onSelectExpertQueue,
      visible: role === "admin"
    },
    {
      id: "bulk_upload",
      label: "Bulk Upload",
      description: "Upload Excel or CSV file",
      icon: <Upload className="w-4 h-4 text-blue-300" />,
      iconBg: "bg-blue-600/30 border-blue-500/40 text-blue-300",
      action: onSelectBulkUpload,
      visible: true
    },
    {
      id: "single",
      label: "Single Question",
      description: "Create one question manually",
      icon: <Pencil className="w-4 h-4 text-purple-300" />,
      iconBg: "bg-purple-600/30 border-purple-500/40 text-purple-300",
      action: onSelectSingle,
      visible: true
    }
  ].filter(a => a.visible);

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
                  <div className="px-3 py-1.5 rounded-xl bg-[#0f172a]/95 border border-slate-700/80 shadow-[0_4px_16px_rgba(0,0,0,0.5)] text-xs font-semibold text-white group-hover:border-purple-500/50 group-hover:text-purple-200 transition-colors whitespace-nowrap">
                    {item.label}
                  </div>

                  {/* Circular Icon Button (mr-2 centers 40px icon over 56px FAB) */}
                  <div className={`w-10 h-10 rounded-full border shadow-md flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 mr-2 ${item.iconBg}`}>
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
          onClick={() => setIsOpen(prev => !prev)}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Close action menu" : "Open action menu"}
          className="pointer-events-auto w-14 h-14 rounded-full bg-gradient-to-tr from-purple-700 via-purple-600 to-indigo-500 text-white flex items-center justify-center shadow-[0_0_24px_rgba(168,85,247,0.55)] border border-purple-400/40 active:scale-95 transition-all cursor-pointer"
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
