"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Inbox,
  Search,
  Filter,
  Layers,
  BookOpen,
  HelpCircle,
  Clock,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Plus,
  Edit2,
  Trash2,
  Eye,
  UserCheck,
  Shield,
  MessageSquare,
  Lock,
  Send,
  X,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  SupportTicket,
  TicketMessage,
  SupportKPIs,
  AdminTicketFilters,
  TicketStatus,
  TicketPriority,
  HelpArticle,
  HelpFAQ,
  HelpCategory,
  HelpAudience,
} from "@/types/support";
import {
  getAdminSupportDashboardKPIs,
  getAdminTickets,
  getTicketDetails,
  replyAdminTicket,
  updateTicketStatus,
  updateTicketPriority,
  assignTicket,
  getAdminArticles,
  createArticle,
  updateArticle,
  deleteArticle,
  getAdminFAQs,
  createFAQ,
  updateFAQ,
  deleteFAQ,
  getPublicHelpData,
} from "@/lib/actions/support";

const STATUS_CONFIG: Record<
  TicketStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  OPEN: {
    label: "Open",
    bg: "bg-emerald-500/10",
    text: "text-emerald-400",
    border: "border-emerald-500/30",
  },
  IN_PROGRESS: {
    label: "In Progress",
    bg: "bg-sky-500/10",
    text: "text-sky-400",
    border: "border-sky-500/30",
  },
  WAITING_FOR_USER: {
    label: "Waiting User",
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    border: "border-amber-500/30",
  },
  ESCALATED: {
    label: "Escalated",
    bg: "bg-purple-500/10",
    text: "text-purple-400",
    border: "border-purple-500/30",
  },
  RESOLVED: {
    label: "Resolved",
    bg: "bg-blue-500/10",
    text: "text-blue-400",
    border: "border-blue-500/30",
  },
  CLOSED: {
    label: "Closed",
    bg: "bg-slate-800",
    text: "text-slate-400",
    border: "border-slate-700",
  },
};

const PRIORITY_CONFIG: Record<TicketPriority, { label: string; text: string; bg: string }> = {
  LOW: { label: "Low", text: "text-slate-400", bg: "bg-slate-800" },
  NORMAL: { label: "Normal", text: "text-sky-400", bg: "bg-sky-950/40" },
  HIGH: { label: "High", text: "text-amber-400", bg: "bg-amber-950/40" },
  URGENT: { label: "Urgent", text: "text-rose-400", bg: "bg-rose-950/40" },
};

export default function AdminSupportCenter() {
  const [activeMainTab, setActiveMainTab] = useState<
    "inbox" | "articles" | "faqs"
  >("inbox");

  // KPIs
  const [kpis, setKpis] = useState<SupportKPIs>({
    open: 0,
    inProgress: 0,
    waitingForUser: 0,
    escalated: 0,
    resolved: 0,
    closed: 0,
    total: 0,
  });

  // Inbox & Filter State
  const [filters, setFilters] = useState<AdminTicketFilters>({
    tab: "all",
    page: 1,
    limit: 15,
    search: "",
  });
  const [ticketsData, setTicketsData] = useState<{
    tickets: SupportTicket[];
    total: number;
    totalPages: number;
  }>({ tickets: [], total: 0, totalPages: 1 });
  const [inboxLoading, setInboxLoading] = useState(true);

  // Selected Ticket Drawer
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicketDetail, setSelectedTicketDetail] = useState<{
    ticket: SupportTicket;
    messages: TicketMessage[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Reply Form
  const [replyMessage, setReplyMessage] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  // Article CMS
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [categories, setCategories] = useState<HelpCategory[]>([]);
  const [articlesLoading, setArticlesLoading] = useState(false);
  const [showArticleModal, setShowArticleModal] = useState(false);
  const [articleEditId, setArticleEditId] = useState<string | null>(null);
  const [artTitle, setArtTitle] = useState("");
  const [artCategory, setArtCategory] = useState("");
  const [artSummary, setArtSummary] = useState("");
  const [artContent, setArtContent] = useState("");
  const [artAudience, setArtAudience] = useState<HelpAudience[]>([
    "PUBLIC",
    "STUDENT",
    "ASPIRANT",
    "EXPERT",
  ]);

  // FAQ CMS
  const [faqs, setFaqs] = useState<HelpFAQ[]>([]);
  const [faqsLoading, setFaqsLoading] = useState(false);
  const [showFaqModal, setShowFaqModal] = useState(false);
  const [faqEditId, setFaqEditId] = useState<string | null>(null);
  const [faqQuestion, setFaqQuestion] = useState("");
  const [faqAnswer, setFaqAnswer] = useState("");
  const [faqCategory, setFaqCategory] = useState("");
  const [faqAudience, setFaqAudience] = useState<HelpAudience[]>([
    "PUBLIC",
    "STUDENT",
    "ASPIRANT",
    "EXPERT",
  ]);

  const loadDashboardKPIs = useCallback(async () => {
    try {
      const data = await getAdminSupportDashboardKPIs();
      setKpis(data);
    } catch (err) {
      console.error("Failed to load KPIs:", err);
    }
  }, []);

  const loadInboxTickets = useCallback(async () => {
    try {
      setInboxLoading(true);
      const res = await getAdminTickets(filters);
      setTicketsData({
        tickets: res.tickets,
        total: res.total,
        totalPages: res.totalPages,
      });
    } catch (err) {
      console.error("Failed to load admin tickets:", err);
    } finally {
      setInboxLoading(false);
    }
  }, [filters]);

  const loadArticlesAndCategories = useCallback(async () => {
    try {
      setArticlesLoading(true);
      const [artList, pubData] = await Promise.all([
        getAdminArticles(),
        getPublicHelpData(),
      ]);
      setArticles(artList);
      setCategories(pubData.categories);
    } catch (err) {
      console.error("Failed to load articles:", err);
    } finally {
      setArticlesLoading(false);
    }
  }, []);

  const loadFAQsData = useCallback(async () => {
    try {
      setFaqsLoading(true);
      const faqList = await getAdminFAQs();
      setFaqs(faqList);
    } catch (err) {
      console.error("Failed to load FAQs:", err);
    } finally {
      setFaqsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardKPIs();
    loadInboxTickets();
  }, [loadDashboardKPIs, loadInboxTickets]);

  useEffect(() => {
    if (activeMainTab === "articles") loadArticlesAndCategories();
    if (activeMainTab === "faqs") loadFAQsData();
  }, [activeMainTab, loadArticlesAndCategories, loadFAQsData]);

  const handleOpenTicketDetail = async (ticketId: string) => {
    try {
      setSelectedTicketId(ticketId);
      setDetailLoading(true);
      const data = await getTicketDetails(ticketId);
      setSelectedTicketDetail({ ticket: data.ticket, messages: data.messages });
    } catch (err) {
      console.error("Failed to load ticket details:", err);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSendAdminReply = async () => {
    if (!selectedTicketId || !replyMessage.trim() || sendingReply) return;
    try {
      setSendingReply(true);
      await replyAdminTicket({
        ticketId: selectedTicketId,
        message: replyMessage,
        isInternal: isInternalNote,
      });
      setReplyMessage("");
      setIsInternalNote(false);
      // Reload ticket detail
      const data = await getTicketDetails(selectedTicketId);
      setSelectedTicketDetail({ ticket: data.ticket, messages: data.messages });
      loadDashboardKPIs();
      loadInboxTickets();
    } catch (err) {
      console.error("Failed to post reply:", err);
    } finally {
      setSendingReply(false);
    }
  };

  const handleStatusChange = async (newStatus: TicketStatus) => {
    if (!selectedTicketId) return;
    try {
      await updateTicketStatus({ ticketId: selectedTicketId, status: newStatus });
      const data = await getTicketDetails(selectedTicketId);
      setSelectedTicketDetail({ ticket: data.ticket, messages: data.messages });
      loadDashboardKPIs();
      loadInboxTickets();
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const handlePriorityChange = async (newPriority: TicketPriority) => {
    if (!selectedTicketId) return;
    try {
      await updateTicketPriority({ ticketId: selectedTicketId, priority: newPriority });
      const data = await getTicketDetails(selectedTicketId);
      setSelectedTicketDetail({ ticket: data.ticket, messages: data.messages });
      loadInboxTickets();
    } catch (err) {
      console.error("Failed to update priority:", err);
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (articleEditId) {
        await updateArticle(articleEditId, {
          title: artTitle,
          category_id: artCategory || undefined,
          summary: artSummary,
          content: artContent,
          audience: artAudience,
        });
      } else {
        await createArticle({
          title: artTitle,
          category_id: artCategory || undefined,
          summary: artSummary,
          content: artContent,
          audience: artAudience,
        });
      }
      setShowArticleModal(false);
      loadArticlesAndCategories();
    } catch (err) {
      console.error("Failed to save article:", err);
    }
  };

  const handleSaveFAQ = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (faqEditId) {
        await updateFAQ(faqEditId, {
          question: faqQuestion,
          answer: faqAnswer,
          category_id: faqCategory || undefined,
          audience: faqAudience,
        });
      } else {
        await createFAQ({
          question: faqQuestion,
          answer: faqAnswer,
          category_id: faqCategory || undefined,
          audience: faqAudience,
        });
      }
      setShowFaqModal(false);
      loadFAQsData();
    } catch (err) {
      console.error("Failed to save FAQ:", err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upper Navigation Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border/40 pb-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-400 text-[11px] font-semibold mb-1">
            <Shield className="w-3.5 h-3.5" />
            <span>Admin Support Management Center</span>
          </div>
          <h1 className="text-xl font-extrabold text-foreground tracking-tight">
            Enterprise Support Inbox & Knowledge Base CMS
          </h1>
        </div>

        <div className="flex items-center gap-2 bg-card border border-border p-1 rounded-xl text-xs">
          <button
            onClick={() => setActiveMainTab("inbox")}
            className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
              activeMainTab === "inbox"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Support Inbox ({kpis.open + kpis.inProgress + kpis.waitingForUser})
          </button>
          <button
            onClick={() => setActiveMainTab("articles")}
            className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
              activeMainTab === "articles"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Knowledge Base CMS
          </button>
          <button
            onClick={() => setActiveMainTab("faqs")}
            className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
              activeMainTab === "faqs"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            FAQ CMS
          </button>
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-xl bg-card border border-emerald-500/30 shadow-sm">
          <div className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
            Open Tickets
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis.open}</div>
        </div>

        <div className="p-3.5 rounded-xl bg-card border border-sky-500/30 shadow-sm">
          <div className="text-[10px] font-bold text-sky-400 uppercase tracking-wider">
            In Progress
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis.inProgress}</div>
        </div>

        <div className="p-3.5 rounded-xl bg-card border border-amber-500/30 shadow-sm">
          <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
            Waiting User
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis.waitingForUser}</div>
        </div>

        <div className="p-3.5 rounded-xl bg-card border border-purple-500/30 shadow-sm">
          <div className="text-[10px] font-bold text-purple-400 uppercase tracking-wider">
            Escalated
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis.escalated}</div>
        </div>

        <div className="p-3.5 rounded-xl bg-card border border-blue-500/30 shadow-sm">
          <div className="text-[10px] font-bold text-blue-400 uppercase tracking-wider">
            Resolved
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis.resolved}</div>
        </div>

        <div className="p-3.5 rounded-xl bg-card border border-slate-700 shadow-sm">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Total History
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis.total}</div>
        </div>
      </div>

      {/* TAB 1: SUPPORT INBOX */}
      {activeMainTab === "inbox" && (
        <div className="space-y-4">
          {/* Inbox Filter & Search Controls */}
          <div className="p-4 bg-card border border-border rounded-2xl space-y-3">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              {/* Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto text-xs">
                {[
                  { id: "all", label: "All" },
                  { id: "students", label: "Students" },
                  { id: "aspirants", label: "Aspirants" },
                  { id: "experts", label: "Experts" },
                  { id: "open", label: "Open" },
                  { id: "in_progress", label: "In Progress" },
                  { id: "waiting_for_user", label: "Waiting User" },
                  { id: "resolved", label: "Resolved" },
                  { id: "closed", label: "Closed" },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setFilters((prev) => ({ ...prev, tab: t.id as any, page: 1 }))}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer shrink-0 ${
                      filters.tab === t.id
                        ? "bg-sky-600 text-white shadow-md shadow-sky-950"
                        : "bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Search Box */}
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={filters.search || ""}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))
                  }
                  placeholder="Search Ticket ID, User, Email, Subject..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>

          {/* Ticket Table */}
          <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xl">
            {inboxLoading ? (
              <div className="p-12 text-center text-xs text-muted-foreground">
                Loading support tickets from database...
              </div>
            ) : ticketsData.tickets.length === 0 ? (
              <div className="p-12 text-center text-xs text-muted-foreground">
                No tickets match your filter criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/80 border-b border-border text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Ticket ID</th>
                      <th className="px-4 py-3">User & Role</th>
                      <th className="px-4 py-3">Subject & Category</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Updated</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {ticketsData.tickets.map((ticket) => {
                      const statusInfo = STATUS_CONFIG[ticket.status] || STATUS_CONFIG.OPEN;
                      const priorityInfo =
                        PRIORITY_CONFIG[ticket.priority] || PRIORITY_CONFIG.NORMAL;

                      return (
                        <tr
                          key={ticket.id}
                          className="hover:bg-slate-900/60 transition-colors cursor-pointer"
                          onClick={() => handleOpenTicketDetail(ticket.id)}
                        >
                          <td className="px-4 py-3.5 font-mono font-bold text-sky-400">
                            {ticket.ticket_number}
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="font-semibold text-white">
                              {ticket.user?.profile?.display_name || ticket.user?.email}
                            </div>
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 uppercase font-mono font-semibold">
                              {ticket.role}
                            </span>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="font-bold text-slate-200 line-clamp-1">
                              {ticket.subject}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {ticket.category_name || "General"}
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${priorityInfo.bg} ${priorityInfo.text}`}
                            >
                              {priorityInfo.label}
                            </span>
                          </td>

                          <td className="px-4 py-3.5">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusInfo.bg} ${statusInfo.text} ${statusInfo.border}`}
                            >
                              {statusInfo.label}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-muted-foreground text-[11px]">
                            {new Date(ticket.updated_at).toLocaleDateString()}
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenTicketDetail(ticket.id);
                              }}
                              className="px-3 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600 text-sky-400 hover:text-white border border-sky-500/30 text-xs font-semibold transition-all cursor-pointer"
                            >
                              View Thread
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: KNOWLEDGE BASE CMS */}
      {activeMainTab === "articles" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-400" />
              Published Knowledge Base Articles ({articles.length})
            </h2>
            <button
              onClick={() => {
                setArticleEditId(null);
                setArtTitle("");
                setArtCategory("");
                setArtSummary("");
                setArtContent("");
                setShowArticleModal(true);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-sky-900/20"
            >
              <Plus className="w-4 h-4" />
              <span>Create Article</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {articles.map((art) => (
              <div
                key={art.id}
                className="p-4 rounded-2xl bg-card border border-border shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-2">
                    <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                      {art.category?.name || "General"}
                    </span>
                    <span>{art.views_count} views</span>
                  </div>
                  <h3 className="text-xs font-bold text-white mb-1.5">{art.title}</h3>
                  <p className="text-[11px] text-muted-foreground line-clamp-3 mb-3">
                    {art.summary || art.content.slice(0, 100)}
                  </p>

                  <div className="flex flex-wrap gap-1 mb-4">
                    {art.audience?.map((aud) => (
                      <span
                        key={aud}
                        className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-sky-950/60 border border-sky-500/20 text-sky-400"
                      >
                        {aud}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-border/60 text-xs">
                  <button
                    onClick={() => {
                      setArticleEditId(art.id);
                      setArtTitle(art.title);
                      setArtCategory(art.category_id || "");
                      setArtSummary(art.summary || "");
                      setArtContent(art.content);
                      setArtAudience(art.audience || []);
                      setShowArticleModal(true);
                    }}
                    className="text-sky-400 hover:underline flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>

                  <button
                    onClick={async () => {
                      if (confirm("Delete this article?")) {
                        await deleteArticle(art.id);
                        loadArticlesAndCategories();
                      }
                    }}
                    className="text-rose-400 hover:underline flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: FAQ CMS */}
      {activeMainTab === "faqs" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-sky-400" />
              Frequently Asked Questions CMS ({faqs.length})
            </h2>
            <button
              onClick={() => {
                setFaqEditId(null);
                setFaqQuestion("");
                setFaqAnswer("");
                setFaqCategory("");
                setShowFaqModal(true);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-sky-900/20"
            >
              <Plus className="w-4 h-4" />
              <span>Create FAQ</span>
            </button>
          </div>

          <div className="space-y-3">
            {faqs.map((faq) => (
              <div key={faq.id} className="p-4 rounded-2xl bg-card border border-border">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold text-white mb-1">Q: {faq.question}</div>
                    <div className="text-xs text-muted-foreground mb-3">A: {faq.answer}</div>
                    <div className="flex items-center gap-1.5">
                      {faq.audience?.map((aud) => (
                        <span
                          key={aud}
                          className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-sky-950/60 border border-sky-500/20 text-sky-400"
                        >
                          {aud}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        setFaqEditId(faq.id);
                        setFaqQuestion(faq.question);
                        setFaqAnswer(faq.answer);
                        setFaqCategory(faq.category_id || "");
                        setFaqAudience(faq.audience || []);
                        setShowFaqModal(true);
                      }}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-400 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async () => {
                        if (confirm("Delete this FAQ?")) {
                          await deleteFAQ(faq.id);
                          loadFAQsData();
                        }
                      }}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADMIN TICKET DRAWER & INTERNAL NOTES MODAL */}
      <AnimatePresence>
        {selectedTicketId && selectedTicketDetail && (
          <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="w-full max-w-2xl h-full bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col relative"
            >
              {/* Header */}
              <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-mono font-bold text-sky-400">
                      {selectedTicketDetail.ticket.ticket_number}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold uppercase">
                      {selectedTicketDetail.ticket.role}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white">
                    {selectedTicketDetail.ticket.subject}
                  </h3>
                </div>

                <button
                  onClick={() => setSelectedTicketId(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Status & Priority Admin Control Bar */}
              <div className="px-5 py-3 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 font-semibold">Status:</span>
                  <select
                    value={selectedTicketDetail.ticket.status}
                    onChange={(e) => handleStatusChange(e.target.value as TicketStatus)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-white font-bold text-xs"
                  >
                    <option value="OPEN">Open</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="WAITING_FOR_USER">Waiting for User</option>
                    <option value="ESCALATED">Escalated</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-slate-400 font-semibold">Priority:</span>
                  <select
                    value={selectedTicketDetail.ticket.priority}
                    onChange={(e) => handlePriorityChange(e.target.value as TicketPriority)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-white font-bold text-xs"
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              {/* Message Thread History */}
              <div className="flex-1 p-5 overflow-y-auto space-y-4 bg-slate-950/40">
                {selectedTicketDetail.messages.map((msg) => {
                  const isInternal = msg.is_internal;
                  const isUser = msg.sender_id === selectedTicketDetail.ticket.user_id;

                  return (
                    <div
                      key={msg.id}
                      className={`p-4 rounded-2xl border text-xs leading-relaxed ${
                        isInternal
                          ? "bg-amber-950/30 border-amber-500/40 text-amber-200"
                          : isUser
                          ? "bg-slate-800 border-slate-700 text-white"
                          : "bg-sky-950/40 border-sky-500/30 text-sky-100"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">
                            {isInternal
                              ? "INTERNAL ADMIN NOTE"
                              : isUser
                              ? selectedTicketDetail.ticket.user?.profile?.display_name || "User"
                              : "Support Agent"}
                          </span>
                          {isInternal && (
                            <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 font-bold uppercase">
                              Hidden from User
                            </span>
                          )}
                        </div>
                        <span>{new Date(msg.created_at).toLocaleString()}</span>
                      </div>

                      <p className="whitespace-pre-line">{msg.message}</p>
                    </div>
                  );
                })}
              </div>

              {/* Reply Box with Internal Note Toggle */}
              <div className="p-4 bg-slate-950 border-t border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500"
                    />
                    <span
                      className={`font-bold ${
                        isInternalNote ? "text-amber-400" : "text-slate-400"
                      }`}
                    >
                      Add as Internal Admin Note (Hidden from User)
                    </span>
                  </label>
                </div>

                <div className="flex gap-2">
                  <textarea
                    value={replyMessage}
                    onChange={(e) => setReplyMessage(e.target.value)}
                    placeholder={
                      isInternalNote
                        ? "Write internal admin note..."
                        : "Write public response to user..."
                    }
                    rows={3}
                    className="flex-1 p-3 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-sky-500 resize-none"
                  />
                  <button
                    onClick={handleSendAdminReply}
                    disabled={sendingReply || !replyMessage.trim()}
                    className={`px-5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                      isInternalNote
                        ? "bg-amber-600 hover:bg-amber-500"
                        : "bg-sky-600 hover:bg-sky-500"
                    }`}
                  >
                    <Send className="w-4 h-4" />
                    <span>{isInternalNote ? "Post Note" : "Send Reply"}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ARTICLE CREATE/EDIT MODAL */}
      <AnimatePresence>
        {showArticleModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative"
            >
              <button
                onClick={() => setShowArticleModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <h3 className="text-base font-bold text-white mb-4">
                {articleEditId ? "Edit Knowledge Base Article" : "Create Knowledge Base Article"}
              </h3>

              <form onSubmit={handleSaveArticle} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={artTitle}
                    onChange={(e) => setArtTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={artCategory}
                    onChange={(e) => setArtCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500"
                  >
                    <option value="">Select Category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Summary</label>
                  <input
                    type="text"
                    value={artSummary}
                    onChange={(e) => setArtSummary(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Content</label>
                  <textarea
                    required
                    rows={6}
                    value={artContent}
                    onChange={(e) => setArtContent(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500 resize-none font-mono"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowArticleModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Save Article
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* FAQ CREATE/EDIT MODAL */}
      <AnimatePresence>
        {showFaqModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative"
            >
              <button
                onClick={() => setShowFaqModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <h3 className="text-base font-bold text-white mb-4">
                {faqEditId ? "Edit FAQ" : "Create FAQ"}
              </h3>

              <form onSubmit={handleSaveFAQ} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Question
                  </label>
                  <input
                    type="text"
                    required
                    value={faqQuestion}
                    onChange={(e) => setFaqQuestion(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Answer
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={faqAnswer}
                    onChange={(e) => setFaqAnswer(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs focus:outline-none focus:border-sky-500 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowFaqModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Save FAQ
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
