"use client";

import React, { useState, useMemo } from "react";
import {
  FileText,
  User,
  Shield,
  Server,
  AlertTriangle,
  Search,
  Filter,
  Download,
  Info,
  Clock,
  ExternalLink,
  X,
  CheckCircle2,
  AlertCircle,
  Activity,
} from "lucide-react";

interface ActivityLogsTabProps {
  logs: any[];
  adminActions: any[];
  candidates: any[];
}

export default function ActivityLogsTab({
  logs = [],
  adminActions = [],
  candidates = [],
}: ActivityLogsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("all");
  const [selectedEvent, setSelectedEvent] = useState<any | null>(null);

  // Compile unified event logs
  const unifiedEvents = useMemo(() => {
    const list: any[] = [];

    // Transform live logs
    (logs || []).forEach((log, idx) => {
      let category = "Candidate";
      if (log.event_type?.includes("system") || log.event_type?.includes("server")) {
        category = "System";
      } else if (log.event_type?.includes("admin") || log.event_type?.includes("broadcast")) {
        category = "Admin";
      } else if (log.event_type?.includes("exam") || log.event_type?.includes("time")) {
        category = "Session";
      }

      const actorEmail =
        log.user?.email ||
        (log.user_id ? `STU-${log.user_id.slice(-5).toUpperCase()}` : "System Daemon");

      list.push({
        id: log.id || `log-${idx}`,
        timestamp: log.timestamp || log.created_at || new Date().toISOString(),
        category,
        eventType: log.event_type || "telemetry_event",
        actor: actorEmail,
        actorType: log.user ? "Candidate" : "System",
        description: log.message || log.details || `Event ${log.event_type} registered`,
        target: log.user_id ? `Candidate #${log.user_id.slice(0, 8)}` : "Session Scope",
        severity: log.severity || "info",
        source: "Control Room Ingestion",
        metadata: log.payload || log.details || {},
      });
    });

    // Transform admin actions
    (adminActions || []).forEach((act, idx) => {
      list.push({
        id: act.id || `act-${idx}`,
        timestamp: act.created_at || new Date().toISOString(),
        category: "Admin",
        eventType: act.action || "admin_action",
        actor: act.admin_email || "System Admin",
        actorType: "Administrator",
        description: act.details || `Admin executed: ${act.action}`,
        target: act.target_id || "Session Control",
        severity: act.severity || "action",
        source: "Admin Audit Trail",
        metadata: act.payload || {},
      });
    });

    // Sort descending by timestamp
    return list.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [logs, adminActions]);

  // Aggregate stats
  const stats = useMemo(() => {
    const total = unifiedEvents.length;
    const candidateEvents = unifiedEvents.filter((e) => e.category === "Candidate").length;
    const systemEvents = unifiedEvents.filter((e) => e.category === "System").length;
    const adminEvents = unifiedEvents.filter((e) => e.category === "Admin").length;
    const errorEvents = unifiedEvents.filter(
      (e) => e.severity === "warning" || e.severity === "critical" || e.severity === "error"
    ).length;

    return { total, candidateEvents, systemEvents, adminEvents, errorEvents };
  }, [unifiedEvents]);

  // Filtered events
  const filteredEvents = useMemo(() => {
    return unifiedEvents.filter((item) => {
      // Category filter
      if (selectedCategory !== "all") {
        if (selectedCategory === "candidate" && item.category !== "Candidate") return false;
        if (selectedCategory === "system" && item.category !== "System") return false;
        if (selectedCategory === "admin" && item.category !== "Admin") return false;
        if (selectedCategory === "session" && item.category !== "Session") return false;
        if (
          selectedCategory === "errors" &&
          item.severity !== "warning" &&
          item.severity !== "critical" &&
          item.severity !== "error"
        ) {
          return false;
        }
      }

      // Severity filter
      if (selectedSeverity !== "all" && item.severity !== selectedSeverity) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchActor = item.actor?.toLowerCase().includes(q);
        const matchDesc = item.description?.toLowerCase().includes(q);
        const matchType = item.eventType?.toLowerCase().includes(q);
        if (!matchActor && !matchDesc && !matchType) return false;
      }

      return true;
    });
  }, [unifiedEvents, selectedCategory, selectedSeverity, searchQuery]);

  // Export logs handler
  const handleExportLogs = () => {
    const exportData = filteredEvents.map((e) => ({
      ID: e.id,
      Timestamp: e.timestamp,
      Category: e.category,
      EventType: e.eventType,
      Actor: e.actor,
      Description: e.description,
      Severity: e.severity,
      Source: e.source,
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-logs-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Events
            </span>
            <FileText className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-white mt-2">{stats.total}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Recorded timeline entries</p>
        </div>

        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Candidate Events
            </span>
            <User className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-black text-cyan-400 mt-2">{stats.candidateEvents}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Join, answer, reconnect</p>
        </div>

        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              System Events
            </span>
            <Server className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-purple-400 mt-2">{stats.systemEvents}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Autosave, sync, heartbeats</p>
        </div>

        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Admin Actions
            </span>
            <Shield className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400 mt-2">{stats.adminEvents}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Pause, extend, broadcasts</p>
        </div>

        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Warnings & Errors
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-400 mt-2">{stats.errorEvents}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Requires audit inspection</p>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div className="p-4 rounded-2xl bg-[#0e172e]/70 border border-slate-800/80 backdrop-blur-md flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
          {[
            { id: "all", label: "All Events" },
            { id: "candidate", label: "Candidate" },
            { id: "admin", label: "Admin Actions" },
            { id: "system", label: "System Daemon" },
            { id: "session", label: "Session Operations" },
            { id: "errors", label: "Errors & Warnings" },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                selectedCategory === cat.id
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
                  : "bg-[#070d19]/80 text-slate-400 hover:text-slate-200 border border-slate-800"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search & Export */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by actor, description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"
            />
          </div>

          <button
            onClick={handleExportLogs}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700/60 transition"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            Export Logs
          </button>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 backdrop-blur-md overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800/90 bg-[#070d19]/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Info className="w-6 h-6 mx-auto mb-2 text-slate-500" />
                    No audit records match the selected filter criteria.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((event) => {
                  const dateObj = new Date(event.timestamp);
                  const formattedTime = dateObj.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  });
                  const formattedDate = dateObj.toLocaleDateString([], {
                    month: "short",
                    day: "numeric",
                  });

                  return (
                    <tr
                      key={event.id}
                      className="hover:bg-slate-800/30 transition group cursor-pointer"
                      onClick={() => setSelectedEvent(event)}
                    >
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-300">
                        <div>{formattedTime}</div>
                        <div className="text-[10px] text-slate-500">{formattedDate}</div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide ${
                            event.category === "Candidate"
                              ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                              : event.category === "Admin"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : event.category === "System"
                              ? "bg-purple-500/10 text-purple-400 border border-purple-500/20"
                              : "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                          }`}
                        >
                          {event.category}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-slate-200">
                        <div className="font-semibold text-slate-200">{event.actor}</div>
                        <div className="text-[10px] text-slate-500">{event.actorType}</div>
                      </td>

                      <td className="py-3 px-4 max-w-md text-slate-300 truncate">
                        {event.description}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-slate-400 text-[11px] font-mono">
                        {event.target}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            event.severity === "critical" || event.severity === "error"
                              ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                              : event.severity === "warning"
                              ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                              : event.severity === "action"
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : "bg-blue-500/15 text-blue-400 border border-blue-500/30"
                          }`}
                        >
                          {event.severity}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEvent(event);
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Event Details Modal / Drawer */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="max-w-xl w-full bg-[#0d162d] border border-slate-700/80 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">Event Audit Inspection</h3>
              </div>
              <button
                onClick={() => setSelectedEvent(null)}
                className="w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Event ID</span>
                <p className="font-mono text-slate-200 mt-1 truncate">{selectedEvent.id}</p>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Timestamp</span>
                <p className="font-mono text-slate-200 mt-1">
                  {new Date(selectedEvent.timestamp).toLocaleString()}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Actor</span>
                <p className="text-white font-semibold mt-1">{selectedEvent.actor}</p>
                <span className="text-[10px] text-slate-500">Role: {selectedEvent.actorType}</span>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Severity & Source</span>
                <p className="font-semibold text-cyan-400 mt-1 uppercase text-xs">
                  {selectedEvent.severity}
                </p>
                <span className="text-[10px] text-slate-500">{selectedEvent.source}</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Description</span>
              <p className="text-slate-200 mt-1 leading-relaxed">{selectedEvent.description}</p>
            </div>

            <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Raw Telemetry Payload</span>
              <pre className="mt-1.5 p-2 rounded-lg bg-[#040812] text-slate-300 font-mono text-[11px] overflow-x-auto max-h-40">
                {JSON.stringify(selectedEvent.metadata, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedEvent(null)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-lg shadow-blue-600/30 transition"
              >
                Close Audit View
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

