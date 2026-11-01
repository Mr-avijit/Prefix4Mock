"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface GradientCardProps {
  title: string;
  description: string;
  href: string;
  badge?: string;
  badgeColor?: "blue" | "purple" | "emerald" | "amber" | "rose";
  icon: LucideIcon;
  colorTheme?: "blue" | "purple" | "emerald" | "amber" | "rose";
}

const themeStyles = {
  blue: {
    glow: "bg-blue-500/10 group-hover:bg-blue-500/15",
    border: "group-hover:border-blue-500/30",
    textGlow: "text-blue-400",
    badge: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    accent: "bg-blue-500",
  },
  purple: {
    glow: "bg-purple-500/10 group-hover:bg-purple-500/15",
    border: "group-hover:border-purple-500/30",
    textGlow: "text-purple-400",
    badge: "bg-purple-500/10 text-purple-650 dark:text-purple-400 border-purple-500/20",
    accent: "bg-purple-500",
  },
  emerald: {
    glow: "bg-emerald-500/10 group-hover:bg-emerald-500/15",
    border: "group-hover:border-emerald-500/30",
    textGlow: "text-emerald-400",
    badge: "bg-emerald-500/10 text-emerald-650 dark:text-emerald-400 border-emerald-500/20",
    accent: "bg-emerald-500",
  },
  amber: {
    glow: "bg-amber-500/10 group-hover:bg-amber-500/15",
    border: "group-hover:border-amber-500/30",
    textGlow: "text-amber-400",
    badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    accent: "bg-amber-500",
  },
  rose: {
    glow: "bg-rose-500/10 group-hover:bg-rose-500/15",
    border: "group-hover:border-rose-500/30",
    textGlow: "text-rose-400",
    badge: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    accent: "bg-rose-500",
  },
};

export default function GradientCard({
  title,
  description,
  href,
  badge,
  badgeColor = "blue",
  icon: Icon,
  colorTheme = "blue",
}: GradientCardProps) {
  const styles = themeStyles[colorTheme] || themeStyles.blue;

  return (
    <Link href={href} className="group block w-full h-full">
      <motion.div
        whileHover={{ y: -4 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className={cn(
          "relative h-full overflow-hidden p-6 rounded-2xl flex flex-col justify-between",
          "bg-slate-900/60 dark:bg-slate-950/40 backdrop-blur-md",
          "border border-slate-200 dark:border-slate-800/80 transition-all duration-300",
          styles.border
        )}
      >
        {/* Subtle Background Glow Orb */}
        <div
          className={cn(
            "absolute -right-16 -top-16 w-36 h-36 rounded-full blur-3xl pointer-events-none transition-all duration-500",
            styles.glow
          )}
        />

        {/* Large subtle background Lucide icon as decorative watermark */}
        <Icon
          className="absolute right-4 bottom-4 w-24 h-24 opacity-[0.03] text-white pointer-events-none transition-all duration-500 ease-out group-hover:scale-110 group-hover:rotate-6"
        />

        {/* Top Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            {badge && (
              <span
                className={cn(
                  "px-2.5 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase border",
                  themeStyles[badgeColor].badge
                )}
              >
                {badge}
              </span>
            )}
            <div className={cn("p-2 rounded-xl bg-slate-850 dark:bg-slate-900/60 text-slate-400 transition-colors group-hover:bg-slate-800", styles.textGlow)}>
              <Icon className="w-5 h-5" />
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="font-extrabold text-slate-900 dark:text-white text-base leading-snug group-hover:text-indigo-400 dark:group-hover:text-indigo-400 transition-colors">
              {title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pr-6">
              {description}
            </p>
          </div>
        </div>

        {/* Bottom CTA Section */}
        <div className="mt-6 pt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs font-bold text-slate-750 dark:text-slate-350">
          <span className="group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
            Open Module
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400 dark:text-slate-550 transition-transform duration-300 ease-out group-hover:translate-x-1.5 group-hover:text-slate-900 dark:group-hover:text-white" />
        </div>
      </motion.div>
    </Link>
  );
}
