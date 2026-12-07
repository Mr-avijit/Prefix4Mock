"use client";

import React from "react";
import { HelpCircle } from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";

interface HelpProps {
  role: string;
}

export default function Help({ role }: HelpProps) {
  const helpHref = role.toLowerCase() === "partner" ? "/help-and-support" : `/${role}/help`;
  return (
    <motion.div whileHover={{ scale: 1.08 }} transition={{ duration: 0.14, ease: "easeOut" }}>
      <Link
        href={helpHref}
        className="w-9 h-9 flex items-center justify-center rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-900/60 dark:hover:bg-slate-900/90 border border-border/60 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer shadow-sm"
        title="Help & Documentation"
      >
        <HelpCircle className="w-4.5 h-4.5" />
      </Link>
    </motion.div>
  );
}
