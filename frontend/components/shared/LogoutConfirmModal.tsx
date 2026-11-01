"use client";

import React, { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { LogOutIcon, LogOutIconHandle } from "@animateicons/react/lucide";
import { Loader2 } from "lucide-react";

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isLoading: boolean;
}

export default function LogoutConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  isLoading,
}: LogoutConfirmModalProps) {
  const [mounted, setMounted] = useState(false);
  const iconRef = useRef<LogOutIconHandle>(null);

  // Mount logic for SSR safety
  useEffect(() => {
    setMounted(true);
  }, []);

  // Keyboard accessibility: Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, isLoading]);

  // Subtle single icon animation trigger on modal open
  useEffect(() => {
    if (isOpen && mounted) {
      const timer = setTimeout(() => {
        iconRef.current?.startAnimation();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen, mounted]);

  if (!mounted || !isOpen) return null;

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 dark:bg-slate-950/90 backdrop-blur-md transition-opacity">
      {/* Backdrop click handler */}
      <div
        className="absolute inset-0 cursor-default"
        onClick={() => {
          if (!isLoading) onClose();
        }}
      />

      {/* Centered glassmorphic card container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="relative w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800/80 shadow-2xl p-6 text-slate-100 backdrop-blur-2xl z-[10000] flex flex-col items-center text-center space-y-5"
      >
        {/* Animated LogOut Icon Circle */}
        <div
          className="w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 group cursor-pointer"
          onMouseEnter={() => iconRef.current?.startAnimation()}
          onMouseLeave={() => iconRef.current?.stopAnimation()}
        >
          <LogOutIcon ref={iconRef} size={28} className="text-rose-500" />
        </div>

        {/* Informative copy block */}
        <div className="space-y-1.5">
          <h3 className="text-lg font-bold text-white tracking-tight">
            Log out of Prefix4Mock?
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed px-2">
            Are you sure you want to sign out of your account? Your current session will be ended securely.
          </p>
        </div>

        {/* Buttons Action Group */}
        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full pt-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="w-full sm:w-1/2 py-2.5 bg-slate-800 hover:bg-slate-700/80 disabled:opacity-50 text-slate-300 font-semibold text-xs sm:text-sm rounded-xl transition-all border border-slate-700/50 cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className="w-full sm:w-1/2 py-2.5 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer text-center"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Signing out...</span>
              </>
            ) : (
              "Log Out"
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
