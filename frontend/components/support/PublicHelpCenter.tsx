"use client";

import React, { useState, useEffect } from "react";
import {
  Search,
  HelpCircle,
  User,
  FileText,
  PlayCircle,
  BookOpen,
  CheckSquare,
  Layers,
  BarChart2,
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  Lock,
  ExternalLink,
  MessageSquare,
  Sparkles,
  X,
  FileDown,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HelpCategory, HelpArticle, HelpFAQ } from "@/types/support";
import { getPublicHelpData, searchHelpContent, getHelpArticleBySlug } from "@/lib/actions/support";

const ICON_MAP: Record<string, any> = {
  User,
  FileText,
  PlayCircle,
  BookOpen,
  CheckSquare,
  Layers,
  BarChart2,
  AlertTriangle,
  HelpCircle,
};

export default function PublicHelpCenter() {
  const router = useRouter();
  const [categories, setCategories] = useState<HelpCategory[]>([]);
  const [popularArticles, setPopularArticles] = useState<HelpArticle[]>([]);
  const [faqs, setFaqs] = useState<HelpFAQ[]>([]);
  const [loading, setLoading] = useState(true);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{
    articles: HelpArticle[];
    faqs: HelpFAQ[];
  } | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // Category filter
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Article View Modal
  const [activeArticle, setActiveArticle] = useState<HelpArticle | null>(null);

  // Auth requirement modal
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Expanded FAQ IDs
  const [expandedFaqs, setExpandedFaqs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const data = await getPublicHelpData();
        setCategories(data.categories);
        setPopularArticles(data.popularArticles);
        setFaqs(data.faqs);
      } catch (err) {
        console.error("Failed to load public help center:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      setIsSearching(true);
      const res = await searchHelpContent(searchQuery);
      setSearchResults(res);
    } catch (err) {
      console.error("Search error:", err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleOpenArticle = async (slug: string) => {
    try {
      const article = await getHelpArticleBySlug(slug);
      if (article) {
        setActiveArticle(article);
      }
    } catch (err) {
      console.error("Failed to fetch article:", err);
    }
  };

  const toggleFaq = (id: string) => {
    setExpandedFaqs((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredArticles = selectedCategory
    ? popularArticles.filter((a) => a.category_id === selectedCategory)
    : popularArticles;

  const filteredFaqs = selectedCategory
    ? faqs.filter((f) => f.category_id === selectedCategory)
    : faqs;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-sky-500 selection:text-white pb-16">
      {/* Header Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-30 px-4 lg:px-8 py-3.5 flex items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 text-slate-300 hover:text-white transition-colors text-xs font-semibold"
        >
          <ArrowLeft className="w-4 h-4 text-sky-400" />
          <span>Back to Home</span>
        </Link>
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/?auth=signin")}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white border border-slate-700/80 hover:bg-slate-800/60 transition-all cursor-pointer"
          >
            Sign In
          </button>
          <button
            onClick={() => router.push("/?auth=signup")}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 shadow-md shadow-sky-900/20 transition-all cursor-pointer"
          >
            Create Account
          </button>
        </div>
      </header>

      {/* Hero Section with Search */}
      <section className="relative overflow-hidden pt-12 pb-16 px-4 lg:px-8 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 border-b border-slate-800/50">
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-medium mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Prefix4Mock Enterprise Help Center</span>
          </div>

          <h1 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight mb-3">
            How can we help you today?
          </h1>
          <p className="text-slate-400 text-sm max-w-xl mx-auto mb-8">
            Search our knowledge base, browse public categories, or find instant answers to common questions about mock tests and exam preparation.
          </p>

          {/* Search Bar Form */}
          <form onSubmit={handleSearch} className="max-w-2xl mx-auto relative">
            <div className="relative flex items-center">
              <Search className="w-5 h-5 text-slate-400 absolute left-4 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search help articles, FAQs, account recovery..."
                className="w-full pl-12 pr-28 py-3.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 text-sm shadow-xl transition-all"
              />
              <button
                type="submit"
                disabled={isSearching}
                className="absolute right-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
              >
                {isSearching ? "Searching..." : "Search"}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-4 lg:px-8 pt-10">
        {/* Search Results Display */}
        {searchResults && (
          <div className="mb-12 bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Search className="w-4 h-4 text-sky-400" />
                Search Results for &quot;{searchQuery}&quot;
              </h2>
              <button
                onClick={() => setSearchResults(null)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Clear Results
              </button>
            </div>

            {searchResults.articles.length === 0 && searchResults.faqs.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs">
                No matching help articles or FAQs found for &quot;{searchQuery}&quot;.
              </div>
            ) : (
              <div className="space-y-6">
                {searchResults.articles.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                      Matching Help Articles ({searchResults.articles.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {searchResults.articles.map((art) => (
                        <button
                          key={art.id}
                          onClick={() => handleOpenArticle(art.slug)}
                          className="text-left p-3.5 rounded-xl bg-slate-800/50 hover:bg-slate-800 border border-slate-700/60 hover:border-sky-500/50 transition-all cursor-pointer group"
                        >
                          <div className="text-xs font-bold text-sky-400 group-hover:text-sky-300 mb-1">
                            {art.title}
                          </div>
                          <div className="text-[11px] text-slate-400 line-clamp-2">
                            {art.summary || art.content.slice(0, 100)}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {searchResults.faqs.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                      Matching FAQs ({searchResults.faqs.length})
                    </h3>
                    <div className="space-y-2">
                      {searchResults.faqs.map((faq) => (
                        <div
                          key={faq.id}
                          className="p-3.5 rounded-xl bg-slate-800/40 border border-slate-800"
                        >
                          <div className="text-xs font-semibold text-slate-200 mb-1">
                            Q: {faq.question}
                          </div>
                          <div className="text-xs text-slate-400">A: {faq.answer}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Categories Grid */}
        <section className="mb-12">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-sky-400" />
              Browse Help Categories
            </h2>
            {selectedCategory && (
              <button
                onClick={() => setSelectedCategory(null)}
                className="text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Show All Categories
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {categories.map((cat) => {
              const IconComp = ICON_MAP[cat.icon] || HelpCircle;
              const isSelected = selectedCategory === cat.id;

              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(isSelected ? null : cat.id)}
                  className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? "bg-sky-950/60 border-sky-500 shadow-lg shadow-sky-950/50"
                      : "bg-slate-900/60 hover:bg-slate-900 border-slate-800/80 hover:border-slate-700"
                  }`}
                >
                  <div>
                    <div className="w-9 h-9 rounded-lg bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-sky-400 mb-3">
                      <IconComp className="w-5 h-5" />
                    </div>
                    <h3 className="text-xs font-bold text-white mb-1.5">{cat.name}</h3>
                    <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">
                      {cat.description || "General information and resources."}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-[11px] text-sky-400 font-semibold pt-2 border-t border-slate-800/60">
                    <span>{isSelected ? "Selected" : "Browse"}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Popular Articles */}
        <section className="mb-12">
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-sky-400" />
            {selectedCategory ? "Category Help Articles" : "Popular Help Articles"}
          </h2>

          {loading ? (
            <div className="text-center py-10 text-slate-500 text-xs">Loading articles...</div>
          ) : filteredArticles.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-900/40 border border-slate-800 text-center text-xs text-slate-400">
              No help articles available for this category yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredArticles.map((art) => (
                <div
                  key={art.id}
                  onClick={() => handleOpenArticle(art.slug)}
                  className="p-4 rounded-xl bg-slate-900/60 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/40 transition-all cursor-pointer flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                        {art.category?.name || "General"}
                      </span>
                      <span>{art.views_count || 0} views</span>
                    </div>
                    <h3 className="text-xs font-bold text-white group-hover:text-sky-400 transition-colors mb-1.5">
                      {art.title}
                    </h3>
                    <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-3">
                      {art.summary || art.content.slice(0, 120)}
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-slate-800/50 flex items-center text-[11px] font-semibold text-sky-400 group-hover:translate-x-1 transition-transform">
                    Read Article →
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Public FAQs */}
        <section className="mb-16">
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-sky-400" />
            Frequently Asked Questions
          </h2>

          <div className="space-y-3">
            {filteredFaqs.map((faq) => {
              const isExpanded = !!expandedFaqs[faq.id];
              return (
                <div
                  key={faq.id}
                  className="rounded-xl bg-slate-900/60 border border-slate-800/80 overflow-hidden transition-all"
                >
                  <button
                    onClick={() => toggleFaq(faq.id)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between text-xs font-bold text-white hover:bg-slate-900 cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${
                        isExpanded ? "rotate-180 text-sky-400" : ""
                      }`}
                    />
                  </button>
                  {isExpanded && (
                    <div className="px-5 pb-4 text-xs text-slate-300 leading-relaxed border-t border-slate-800/60 pt-3 bg-slate-950/40">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Contact Support Banner */}
        <section className="p-8 rounded-2xl bg-gradient-to-r from-sky-950/60 via-slate-900 to-indigo-950/60 border border-sky-500/20 shadow-2xl text-center relative overflow-hidden">
          <div className="relative z-10 max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 mx-auto mb-4 shadow-lg shadow-sky-950">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-extrabold text-white mb-2">Still need help?</h3>
            <p className="text-slate-400 text-xs mb-6">
              Our dedicated support team is available to assist you with account issues, technical inquiries, or mock exam questions.
            </p>
            <button
              onClick={() => setShowAuthModal(true)}
              className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-lg shadow-sky-900/40 transition-all cursor-pointer inline-flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              CREATE SUPPORT TICKET
            </button>
          </div>
        </section>
      </main>

      {/* Auth Requirement Modal */}
      <AnimatePresence>
        {showAuthModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative"
            >
              <button
                onClick={() => setShowAuthModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="w-12 h-12 rounded-full bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 mb-4">
                <Lock className="w-6 h-6" />
              </div>

              <h3 className="text-base font-bold text-white mb-2">Authentication Required</h3>
              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                Please sign in or create an account to submit and track a support request.
              </p>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setShowAuthModal(false);
                    router.push("/?auth=signin");
                  }}
                  className="flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all cursor-pointer text-center"
                >
                  Sign In
                </button>
                <button
                  onClick={() => {
                    setShowAuthModal(false);
                    router.push("/?auth=signup");
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-900/30 transition-all cursor-pointer text-center"
                >
                  Create Account
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Article Detail View Modal */}
      <AnimatePresence>
        {activeArticle && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="w-full max-w-3xl max-h-[85vh] bg-slate-900 border border-slate-800 rounded-2xl p-6 lg:p-8 shadow-2xl overflow-y-auto relative"
            >
              <button
                onClick={() => setActiveArticle(null)}
                className="absolute top-5 right-5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-xs font-semibold text-sky-400 mb-2">
                <span>{activeArticle.category?.name || "Help Article"}</span>
                <span>•</span>
                <span>{activeArticle.views_count} views</span>
              </div>

              <h2 className="text-xl font-extrabold text-white mb-4">{activeArticle.title}</h2>

              {activeArticle.summary && (
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs text-slate-300 mb-6 italic">
                  {activeArticle.summary}
                </div>
              )}

              <div className="prose prose-invert prose-xs max-w-none text-xs text-slate-300 leading-relaxed space-y-4 whitespace-pre-line">
                {activeArticle.content}
              </div>

              <div className="mt-8 pt-4 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => setActiveArticle(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Close Article
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
