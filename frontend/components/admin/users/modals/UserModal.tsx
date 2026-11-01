"use client";

import React, { useEffect, useState } from "react";
import { X, ShieldAlert } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";

interface UserModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  isDirty?: boolean;
  children: React.ReactNode;
  widthClass?: string;
}

export default function UserModal({
  isOpen,
  onClose,
  title,
  description,
  isDirty = false,
  children,
  widthClass = "max-w-xl" // 600px - 760px range
}: UserModalProps) {
  const [showConfirmDiscard, setShowConfirmDiscard] = useState(false);

  // 1. Body Scroll Lock
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // 2. Escape Key Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleCloseRequest();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isDirty]);

  const handleCloseRequest = () => {
    if (isDirty) {
      setShowConfirmDiscard(true);
    } else {
      onClose();
    }
  };

  const handleConfirmDiscard = () => {
    setShowConfirmDiscard(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 select-text">
      {/* Backdrop Overlay */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleCloseRequest}
        className="fixed inset-0 bg-[#020617]/65 backdrop-blur-xs transition-opacity duration-200"
      />

      {/* Centered Modal Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className={`relative w-full ${widthClass} max-h-[calc(100vh-32px)] bg-white dark:bg-slate-950 border border-border dark:border-slate-800 rounded-2xl flex flex-col shadow-2xl z-10 overflow-hidden`}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-5 border-b border-border/80 dark:border-slate-800/80 shrink-0">
          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-bold text-text-primary dark:text-white capitalize leading-tight">
              {title}
            </h2>
            {description && (
              <p className="text-[10px] sm:text-xs text-text-secondary dark:text-slate-400">
                {description}
              </p>
            )}
          </div>
          <button
            onClick={handleCloseRequest}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 min-h-0 no-scrollbar">
          {children}
        </div>
      </motion.div>

      {/* Discard Changes confirmation overlay */}
      <AnimatePresence>
        {showConfirmDiscard && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowConfirmDiscard(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-xs bg-white dark:bg-slate-950 border border-border dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-center"
            >
              <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center">
                <ShieldAlert className="w-6 h-6 text-rose-500" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-text-primary dark:text-white">
                  Discard changes?
                </h3>
                <p className="text-[11px] text-text-secondary dark:text-slate-400 leading-normal">
                  You have unsaved changes in this form. Discarding will lose all entered data permanently.
                </p>
              </div>
              <div className="flex items-center gap-3 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowConfirmDiscard(false)}
                  className="flex-1 font-semibold select-none cursor-pointer text-xs"
                >
                  Keep Editing
                </Button>
                <Button
                  size="sm"
                  onClick={handleConfirmDiscard}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold select-none cursor-pointer text-xs"
                >
                  Discard
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
