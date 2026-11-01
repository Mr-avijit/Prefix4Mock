"use client";

import React, { useState, useEffect } from "react";
import { HelpCircle, Sparkles, X, ChevronRight, BookOpen, ExternalLink } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";
import { HelpArticle, HelpFAQ } from "@/types/support";
import { getPublicHelpData, getHelpArticleBySlug } from "@/lib/actions/support";

interface ContextualHelpWidgetProps {
  contextTitle?: string;
  contextArticles?: { title: string; slug: string; summary: string }[];
}

export default function ContextualHelpWidget({
  contextTitle,
  contextArticles,
}: ContextualHelpWidgetProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [activeArticle, setActiveArticle] = useState<HelpArticle | null>(null);

  useEffect(() => {
    async function loadContextData() {
      try {
        const data = await getPublicHelpData();
        setArticles(data.popularArticles);
      } catch (err) {
        console.error("Failed to load contextual help:", err);
      }
    }
    loadContextData();
  }, []);

  // Determine context based on current path
  let computedTitle = contextTitle || "Contextual Help & Guidelines";
  if (!contextTitle) {
    if (pathname.includes("/expert/question-bank") || pathname.includes("/expert/qbank")) {
      computedTitle = "Question Submission & Approval Help";
    } else if (pathname.includes("/mocks") || pathname.includes("/live-mock")) {
      computedTitle = "Live Mock Builder & Examination Help";
    } else if (pathname.includes("/student") || pathname.includes("/aspirant")) {
      computedTitle = "Student Candidate Help";
    }
  }

  return (
    <>
      {/* Floating Trigger Button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-40 px-3.5 py-2.5 rounded-full bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs shadow-xl shadow-sky-950/60 border border-sky-400/30 flex items-center gap-2 cursor-pointer backdrop-blur-md"
      >
        <HelpCircle className="w-4 h-4 text-sky-200" />
        <span>Need Help?</span>
      </motion.button>

      {/* Drawer Popover */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="w-full max-w-md h-full bg-slate-900 border-l border-slate-800 p-6 shadow-2xl flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
                  <div className="flex items-center gap-2 text-sky-400">
                    <Sparkles className="w-4 h-4" />
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                      {computedTitle}
                    </h3>
                  </div>
                  <button
                    onClick={() => setIsOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold text-slate-300 mb-2">
                    Recommended Help Guides:
                  </div>

                  {articles.slice(0, 4).map((art) => (
                    <button
                      key={art.id}
                      onClick={async () => {
                        const full = await getHelpArticleBySlug(art.slug);
                        if (full) setActiveArticle(full);
                      }}
                      className="w-full text-left p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-sky-500/40 transition-all cursor-pointer group"
                    >
                      <div className="text-xs font-bold text-white group-hover:text-sky-400 mb-1 flex items-center justify-between">
                        <span>{art.title}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:translate-x-1 transition-transform" />
                      </div>
                      <div className="text-[11px] text-slate-400 line-clamp-2">
                        {art.summary || art.content.slice(0, 80)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Footer Link to Full Help Center */}
              <div className="pt-4 border-t border-slate-800">
                <a
                  href="/help-and-support"
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-400 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all text-center"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Full Help Center</span>
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Article Modal */}
      <AnimatePresence>
        {activeArticle && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg max-h-[80vh] bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl overflow-y-auto relative"
            >
              <button
                onClick={() => setActiveArticle(null)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="text-xs font-semibold text-sky-400 mb-1">Help Article</div>
              <h3 className="text-sm font-bold text-white mb-3">{activeArticle.title}</h3>

              <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                {activeArticle.content}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
