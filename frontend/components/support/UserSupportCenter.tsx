"use client";

import React, { useState, useEffect, useCallback } from "react";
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
  ChevronDown,
  Plus,
  MessageSquare,
  Paperclip,
  Send,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  File,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  HelpCategory,
  HelpArticle,
  HelpFAQ,
  SupportTicket,
  TicketMessage,
  TicketPriority,
  TicketStatus,
} from "@/types/support";
import {
  getUserHelpData,
  getUserTickets,
  getTicketDetails,
  createSupportTicket,
  addTicketMessage,
  closeUserTicket,
  searchHelpContent,
  getHelpArticleBySlug,
} from "@/lib/actions/support";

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

const STATUS_CONFIG: Record<
  TicketStatus,
  { label: string; bg: string; text: string; border: string; icon: any }
> = {
  OPEN: {
    label: "Open",
    bg: "bg-emerald-500/10",
    text: "text-emerald-400",
    border: "border-emerald-500/30",
    icon: Clock,
  },
  IN_PROGRESS: {
    label: "In Progress",
    bg: "bg-sky-500/10",
    text: "text-sky-400",
    border: "border-sky-500/30",
    icon: RefreshCw,
  },
  WAITING_FOR_USER: {
    label: "Waiting for Reply",
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    border: "border-amber-500/30",
    icon: AlertCircle,
  },
  ESCALATED: {
    label: "Escalated",
    bg: "bg-purple-500/10",
    text: "text-purple-400",
    border: "border-purple-500/30",
    icon: AlertTriangle,
  },
  RESOLVED: {
    label: "Resolved",
    bg: "bg-blue-500/10",
    text: "text-blue-400",
    border: "border-blue-500/30",
    icon: CheckCircle2,
  },
  CLOSED: {
    label: "Closed",
    bg: "bg-slate-800",
    text: "text-slate-400",
    border: "border-slate-700",
    icon: CheckCircle2,
  },
};

const PRIORITY_CONFIG: Record<TicketPriority, { label: string; text: string }> = {
  LOW: { label: "Low Priority", text: "text-slate-400" },
  NORMAL: { label: "Normal Priority", text: "text-sky-400" },
  HIGH: { label: "High Priority", text: "text-amber-400" },
  URGENT: { label: "Urgent Priority", text: "text-rose-400" },
};

interface UserSupportCenterProps {
  role: "student" | "aspirant" | "expert";
}

export default function UserSupportCenter({ role }: UserSupportCenterProps) {
  const [activeTab, setActiveTab] = useState<"help_center" | "my_tickets">("help_center");

  // Help Content State
  const [categories, setCategories] = useState<HelpCategory[]>([]);
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [faqs, setFaqs] = useState<HelpFAQ[]>([]);
  const [loading, setLoading] = useState(true);

  // Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{
    articles: HelpArticle[];
    faqs: HelpFAQ[];
  } | null>(null);

  // Filter & Modals
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [activeArticle, setActiveArticle] = useState<HelpArticle | null>(null);
  const [expandedFaqs, setExpandedFaqs] = useState<Record<string, boolean>>({});

  // Tickets State
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicketData, setSelectedTicketData] = useState<{
    ticket: SupportTicket;
    messages: TicketMessage[];
  } | null>(null);
  const [ticketDetailLoading, setTicketDetailLoading] = useState(false);

  // Reply State
  const [replyMessage, setReplyMessage] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // New Ticket Form Drawer
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newPriority, setNewPriority] = useState<TicketPriority>("NORMAL");
  const [newDescription, setNewDescription] = useState("");
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketError, setTicketError] = useState("");

  const loadHelpData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getUserHelpData(role);
      setCategories(data.categories);
      setArticles(data.articles);
      setFaqs(data.faqs);
    } catch (err) {
      console.error("Failed to load user help data:", err);
    } finally {
      setLoading(false);
    }
  }, [role]);

  const loadUserTickets = useCallback(async () => {
    try {
      setTicketsLoading(true);
      const list = await getUserTickets();
      setTickets(list);
    } catch (err) {
      console.error("Failed to load user tickets:", err);
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHelpData();
    loadUserTickets();
  }, [loadHelpData, loadUserTickets]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const res = await searchHelpContent(searchQuery, role);
    setSearchResults(res);
  };

  const handleSelectTicket = async (ticketId: string) => {
    try {
      setSelectedTicketId(ticketId);
      setTicketDetailLoading(true);
      const data = await getTicketDetails(ticketId);
      setSelectedTicketData({ ticket: data.ticket, messages: data.messages });
    } catch (err) {
      console.error("Failed to load ticket detail:", err);
    } finally {
      setTicketDetailLoading(false);
    }
  };

  const handleSendReply = async () => {
    if (!selectedTicketId || !replyMessage.trim() || sendingReply) return;
    try {
      setSendingReply(true);
      await addTicketMessage({
        ticketId: selectedTicketId,
        message: replyMessage,
      });
      setReplyMessage("");
      // Refresh ticket detail
      const data = await getTicketDetails(selectedTicketId);
      setSelectedTicketData({ ticket: data.ticket, messages: data.messages });
      loadUserTickets();
    } catch (err) {
      console.error("Failed to send reply:", err);
    } finally {
      setSendingReply(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newDescription.trim()) {
      setTicketError("Please fill in both subject and description.");
      return;
    }

    try {
      setSubmittingTicket(true);
      setTicketError("");

      const catObj = categories.find((c) => c.id === newCategory);

      const ticket = await createSupportTicket({
        category_id: newCategory || undefined,
        category_name: catObj?.name || "General Support",
        subject: newSubject,
        description: newDescription,
        priority: newPriority,
      });

      setShowCreateModal(false);
      setNewSubject("");
      setNewDescription("");
      setNewCategory("");
      setNewPriority("NORMAL");

      await loadUserTickets();
      setActiveTab("my_tickets");
      handleSelectTicket(ticket.id);
    } catch (err: any) {
      setTicketError(err.message || "Failed to create support ticket.");
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleCloseTicket = async () => {
    if (!selectedTicketId) return;
    try {
      await closeUserTicket(selectedTicketId);
      const data = await getTicketDetails(selectedTicketId);
      setSelectedTicketData({ ticket: data.ticket, messages: data.messages });
      loadUserTickets();
    } catch (err) {
      console.error("Failed to close ticket:", err);
    }
  };

  const toggleFaq = (id: string) => {
    setExpandedFaqs((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredArticles = selectedCategory
    ? articles.filter((a) => a.category_id === selectedCategory)
    : articles;

  const filteredFaqs = selectedCategory
    ? faqs.filter((f) => f.category_id === selectedCategory)
    : faqs;

  return (
    <div className="space-y-6">
      {/* Upper Navigation & Action Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border/40 pb-4">
        <div>
          <h1 className="text-xl font-extrabold text-foreground capitalize tracking-tight">
            {role} Help & Support Ecosystem
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Knowledge base, documentation, FAQs, and ticket support system.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center bg-card border border-border rounded-xl p-1 text-xs">
            <button
              onClick={() => setActiveTab("help_center")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                activeTab === "help_center"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Help Center
            </button>
            <button
              onClick={() => setActiveTab("my_tickets")}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer relative ${
                activeTab === "my_tickets"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              My Tickets
              {tickets.filter((t) => t.status !== "CLOSED" && t.status !== "RESOLVED").length >
                0 && (
                <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[10px] font-bold">
                  {
                    tickets.filter(
                      (t) => t.status !== "CLOSED" && t.status !== "RESOLVED"
                    ).length
                  }
                </span>
              )}
            </button>
          </div>

          <button
            onClick={() => setShowCreateModal(true)}
            className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-900/20 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Ticket</span>
          </button>
        </div>
      </div>

      {/* TAB 1: HELP CENTER */}
      {activeTab === "help_center" && (
        <div className="space-y-8">
          {/* Search Hero */}
          <div className="p-6 lg:p-8 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-slate-950 border border-border shadow-xl text-center">
            <h2 className="text-lg font-extrabold text-white mb-2">How can we help you?</h2>
            <p className="text-xs text-slate-400 max-w-lg mx-auto mb-6">
              Search answers tailored for {role} accounts, mock exams, question banks, or platform features.
            </p>

            <form onSubmit={handleSearch} className="max-w-xl mx-auto relative">
              <Search className="w-4.5 h-4.5 text-slate-400 absolute left-4 top-3.5 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search help articles, FAQs, exam guide..."
                className="w-full pl-11 pr-24 py-2.5 rounded-xl bg-slate-950 border border-slate-700/80 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1.5 px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
              >
                Search
              </button>
            </form>
          </div>

          {/* Search Results */}
          {searchResults && (
            <div className="p-5 rounded-2xl bg-card border border-border">
              <div className="flex items-center justify-between mb-4 border-b border-border pb-2">
                <span className="text-xs font-bold text-foreground">
                  Search Results ({searchResults.articles.length + searchResults.faqs.length})
                </span>
                <button
                  onClick={() => setSearchResults(null)}
                  className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Clear
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {searchResults.articles.map((art) => (
                  <button
                    key={art.id}
                    onClick={async () => {
                      const fullArt = await getHelpArticleBySlug(art.slug);
                      if (fullArt) setActiveArticle(fullArt);
                    }}
                    className="text-left p-3 rounded-xl bg-slate-900/50 hover:bg-slate-900 border border-border hover:border-sky-500/50 transition-all cursor-pointer"
                  >
                    <div className="text-xs font-bold text-sky-400 mb-1">{art.title}</div>
                    <div className="text-[11px] text-muted-foreground line-clamp-2">
                      {art.summary || art.content.slice(0, 100)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Categories Grid */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-400" />
                Help Categories
              </h3>
              {selectedCategory && (
                <button
                  onClick={() => setSelectedCategory(null)}
                  className="text-xs text-sky-400 hover:underline cursor-pointer"
                >
                  Clear Selection
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {categories.map((cat) => {
                const IconComp = ICON_MAP[cat.icon] || HelpCircle;
                const isSelected = selectedCategory === cat.id;

                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(isSelected ? null : cat.id)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-sky-950/50 border-sky-500"
                        : "bg-card hover:bg-card/80 border-border"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-400 mb-2.5">
                      <IconComp className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-bold text-foreground mb-1">{cat.name}</div>
                    <div className="text-[11px] text-muted-foreground line-clamp-2">
                      {cat.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Popular Articles */}
          <div>
            <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-400" />
              Help Articles
            </h3>

            {loading ? (
              <div className="text-xs text-muted-foreground py-6 text-center">Loading...</div>
            ) : filteredArticles.length === 0 ? (
              <div className="p-6 rounded-xl bg-card border border-border text-xs text-muted-foreground text-center">
                No articles found for this selection.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {filteredArticles.map((art) => (
                  <button
                    key={art.id}
                    onClick={async () => {
                      const fullArt = await getHelpArticleBySlug(art.slug);
                      if (fullArt) setActiveArticle(fullArt);
                    }}
                    className="text-left p-4 rounded-xl bg-card hover:bg-card/80 border border-border hover:border-sky-500/40 transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 mb-2 inline-block">
                        {art.category?.name || "General"}
                      </span>
                      <h4 className="text-xs font-bold text-foreground group-hover:text-sky-400 transition-colors mb-1.5">
                        {art.title}
                      </h4>
                      <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-3">
                        {art.summary || art.content.slice(0, 100)}
                      </p>
                    </div>
                    <div className="mt-3 pt-2 border-t border-border/50 text-[11px] font-semibold text-sky-400">
                      Read Guide →
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* FAQs */}
          <div>
            <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-sky-400" />
              Frequently Asked Questions
            </h3>

            <div className="space-y-2">
              {filteredFaqs.map((faq) => {
                const isExpanded = !!expandedFaqs[faq.id];
                return (
                  <div
                    key={faq.id}
                    className="rounded-xl bg-card border border-border overflow-hidden"
                  >
                    <button
                      onClick={() => toggleFaq(faq.id)}
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between text-xs font-bold text-foreground hover:bg-card/80 cursor-pointer"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${
                          isExpanded ? "rotate-180 text-sky-400" : ""
                        }`}
                      />
                    </button>
                    {isExpanded && (
                      <div className="px-4 pb-3 text-xs text-muted-foreground leading-relaxed border-t border-border/50 pt-2 bg-slate-950/20">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MY TICKETS & CONVERSATION */}
      {activeTab === "my_tickets" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Ticket List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                Support History ({tickets.length})
              </span>
              <button
                onClick={loadUserTickets}
                className="text-[11px] text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Refresh
              </button>
            </div>

            {ticketsLoading ? (
              <div className="p-8 text-center text-xs text-muted-foreground bg-card rounded-2xl border border-border">
                Loading support tickets...
              </div>
            ) : tickets.length === 0 ? (
              <div className="p-8 text-center bg-card rounded-2xl border border-border">
                <MessageSquare className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                <div className="text-xs font-bold text-foreground mb-1">No Support Tickets</div>
                <div className="text-[11px] text-muted-foreground mb-4">
                  You have not submitted any support tickets yet.
                </div>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                >
                  Create Your First Ticket
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {tickets.map((t) => {
                  const statusInfo = STATUS_CONFIG[t.status] || STATUS_CONFIG.OPEN;
                  const isSelected = selectedTicketId === t.id;

                  return (
                    <button
                      key={t.id}
                      onClick={() => handleSelectTicket(t.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-slate-900 border-sky-500 shadow-lg shadow-sky-950/40"
                          : "bg-card hover:bg-card/80 border-border"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-mono font-bold text-sky-400">
                          {t.ticket_number}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusInfo.bg} ${statusInfo.text} ${statusInfo.border}`}
                        >
                          {statusInfo.label}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-foreground line-clamp-1 mb-1">
                        {t.subject}
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                        <span>{t.category_name || "General"}</span>
                        <span>{new Date(t.updated_at).toLocaleDateString()}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Ticket Conversation Details */}
          <div className="lg:col-span-7">
            {!selectedTicketId ? (
              <div className="p-12 text-center bg-card rounded-2xl border border-border">
                <FileText className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                <div className="text-sm font-bold text-foreground mb-1">Select a Support Ticket</div>
                <div className="text-xs text-muted-foreground">
                  Choose a ticket from the left panel to view status and messages.
                </div>
              </div>
            ) : ticketDetailLoading || !selectedTicketData ? (
              <div className="p-12 text-center bg-card rounded-2xl border border-border text-xs text-muted-foreground">
                Loading ticket thread...
              </div>
            ) : (
              <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xl flex flex-col h-[650px]">
                {/* Header */}
                <div className="p-4 bg-slate-900/80 border-b border-border flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-mono font-bold text-sky-400">
                        {selectedTicketData.ticket.ticket_number}
                      </span>
                      <span className="text-[10px] text-muted-foreground">•</span>
                      <span className="text-xs font-semibold text-foreground">
                        {selectedTicketData.ticket.category_name}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white">
                      {selectedTicketData.ticket.subject}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedTicketData.ticket.status !== "CLOSED" && (
                      <button
                        onClick={handleCloseTicket}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                      >
                        Close Ticket
                      </button>
                    )}
                  </div>
                </div>

                {/* Messages Thread */}
                <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-slate-950/40">
                  {selectedTicketData.messages.map((msg) => {
                    const isUser = msg.sender_id === selectedTicketData.ticket.user_id;

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                      >
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground mb-1 px-1">
                          <span className="font-semibold text-slate-300">
                            {isUser ? "You" : "Support Team Agent"}
                          </span>
                          <span>•</span>
                          <span>{new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>

                        <div
                          className={`max-w-[85%] p-3.5 rounded-2xl text-xs leading-relaxed ${
                            isUser
                              ? "bg-sky-600 text-white rounded-tr-none shadow-md shadow-sky-950/50"
                              : "bg-slate-800 border border-slate-700 text-slate-100 rounded-tl-none shadow-md"
                          }`}
                        >
                          <p className="whitespace-pre-line">{msg.message}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Reply Footer */}
                {selectedTicketData.ticket.status === "CLOSED" ? (
                  <div className="p-4 bg-slate-900/60 border-t border-border text-center text-xs text-muted-foreground">
                    This support ticket has been closed. Reply will automatically re-open it.
                  </div>
                ) : (
                  <div className="p-3 bg-slate-900 border-t border-border">
                    <div className="flex gap-2">
                      <textarea
                        value={replyMessage}
                        onChange={(e) => setReplyMessage(e.target.value)}
                        placeholder="Write your message reply..."
                        rows={2}
                        className="flex-1 p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-sky-500 resize-none"
                      />
                      <button
                        onClick={handleSendReply}
                        disabled={sendingReply || !replyMessage.trim()}
                        className="px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-all shrink-0"
                      >
                        <Send className="w-4 h-4" />
                        <span>Send</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE TICKET MODAL */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative"
            >
              <button
                onClick={() => setShowCreateModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <h3 className="text-base font-bold text-white mb-1">Create Support Request</h3>
              <p className="text-xs text-slate-400 mb-4">
                Submit a new ticket to our enterprise support team.
              </p>

              {ticketError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs mb-4">
                  {ticketError}
                </div>
              )}

              <form onSubmit={handleCreateTicket} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Help Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500"
                  >
                    <option value="">Select a Category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Subject / Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="e.g. Unable to join today's Live Mock"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TicketPriority)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500"
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Detailed Description *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Describe your issue or request in detail..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingTicket}
                    className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer transition-all"
                  >
                    {submittingTicket ? "Submitting..." : "Submit Ticket"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ARTICLE VIEW MODAL */}
      <AnimatePresence>
        {activeArticle && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-2xl max-h-[85vh] bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl overflow-y-auto relative"
            >
              <button
                onClick={() => setActiveArticle(null)}
                className="absolute top-5 right-5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-xs font-semibold text-sky-400 mb-1">
                {activeArticle.category?.name || "Article"}
              </div>

              <h2 className="text-lg font-bold text-white mb-4">{activeArticle.title}</h2>

              <div className="prose prose-invert prose-xs text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                {activeArticle.content}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
