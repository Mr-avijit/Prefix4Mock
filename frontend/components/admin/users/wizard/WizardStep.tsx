"use client";

import React from "react";
import { motion } from "framer-motion";

interface WizardStepProps {
  children: React.ReactNode;
  isActive: boolean;
}

export default function WizardStep({ children, isActive }: WizardStepProps) {
  if (!isActive) return null;

  return (
    <motion.div
      initial={{ opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -8 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="w-full flex-1 flex flex-col gap-4"
    >
      {children}
    </motion.div>
  );
}
