"use client";

import React, { useState, useMemo } from "react";
import {
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Search,
  Filter,
  User,
  ExternalLink,
  ChevronRight,
  X,
  Plus,
  RefreshCw,
  Info,
  Loader2,
} from "lucide-react";

interface Incident {
  id: string;
  title: string;
  category: "Candidate Connectivity" | "Answer Autosave Failure" | "Submission Failure" | "Session Scheduling" | "Question Content Issue" | "API Failure";
  severity: "critical" | "high" | "medium" | "low";
  relatedEntity: string;
  createdAt: string;
  assignedTo: string;
  status: "Open" | "Acknowledged" | "Investigating" | "Resolved";
  description: string;
  resolutionNotes?: string;
}

interface IncidentsTabProps {
  candidates?: any[];
  onAction?: (action: string, payload: any) => Promise<void>;
  initialIncidents?: Incident[];
}

export default function IncidentsTab({
  candidates = [],
  onAction,
  initialIncidents,
}: IncidentsTabProps) {
  // Derive live connectivity incidents from actual candidate statuses
  const derivedLiveIncidents = useMemo<Incident[]>(() => {
    if (initialIncidents && initialIncidents.length > 0) return initialIncidents;
    return candidates
      .filter((c) => c.status === "Disconnected" || c.status === "Attention")
      .map((c, idx) => ({
        id: `INC-${c.studentCode || idx + 1001}`,
        title: c.status === "Disconnected" ? "Socket Disconnection Incident" : "Candidate Flagged For Review",
        category: "Candidate Connectivity" as const,
        severity: c.status === "Disconnected" ? ("high" as const) : ("medium" as const),
        relatedEntity: `Candidate #${c.studentCode || c.id} (${c.name})`,
        createdAt: new Date().toISOString(),
        assignedTo: "Proctoring Desk",
        status: "Open" as const,
        description: `Live candidate monitor detected abnormal status [${c.status}]. Autosave cache verification recommended.`,
      }));
  }, [initialIncidents, candidates]);

  const [incidents, setIncidents] = useState<Incident[]>([]);

  React.useEffect(() => {
    setIncidents(derivedLiveIncidents);
  }, [derivedLiveIncidents]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("all");
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [resolutionText, setResolutionText] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  // Filtered incidents
  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (selectedStatus !== "all" && inc.status.toLowerCase() !== selectedStatus.toLowerCase()) {
        return false;
      }
      if (selectedSeverity !== "all" && inc.severity.toLowerCase() !== selectedSeverity.toLowerCase()) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          inc.id.toLowerCase().includes(q) ||
          inc.title.toLowerCase().includes(q) ||
          inc.relatedEntity.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [incidents, selectedStatus, selectedSeverity, searchQuery]);

  // Aggregate stats
  const stats = useMemo(() => {
    const open = incidents.filter((i) => i.status === "Open").length;
    const critical = incidents.filter((i) => i.severity === "critical").length;
    const high = incidents.filter((i) => i.severity === "high").length;
    const acknowledged = incidents.filter((i) => i.status === "Acknowledged").length;
    const resolved = incidents.filter((i) => i.status === "Resolved").length;

    return { open, critical, high, acknowledged, resolved };
  }, [incidents]);

  // Handle status update
  const handleUpdateStatus = async (
    incidentId: string,
    newStatus: "Open" | "Acknowledged" | "Investigating" | "Resolved",
    notes?: string
  ) => {
    try {
      setIsUpdating(true);
      if (onAction) {
        if (newStatus === "Resolved") {
          await onAction("resolve_incident", {
            incident_id: incidentId,
            resolution_notes: notes || "Resolved by operator",
          });
        } else {
          await onAction("update_incident_status", {
            incident_id: incidentId,
            status: newStatus,
            resolution_notes: notes || `Status updated to ${newStatus}`,
          });
        }
      }

      setIncidents((prev) =>
        prev.map((i) =>
          i.id === incidentId
            ? { ...i, status: newStatus, resolutionNotes: notes || i.resolutionNotes }
            : i
        )
      );

      if (selectedIncident && selectedIncident.id === incidentId) {
        setSelectedIncident({
          ...selectedIncident,
          status: newStatus,
          resolutionNotes: notes || selectedIncident.resolutionNotes,
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Incident Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Open Incidents
            </span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-400 mt-2">{stats.open}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Pending remediation</p>
        </div>

        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Critical Tier
            </span>
            <ShieldAlert className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-black text-white mt-2">{stats.critical}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Session blocking issues</p>
        </div>

        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              High Priority
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-400 mt-2">{stats.high}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Autosave or candidate drops</p>
        </div>

        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Acknowledged
            </span>
            <Clock className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-blue-400 mt-2">{stats.acknowledged}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Under active triage</p>
        </div>

        <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-4 backdrop-blur-md col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Resolved
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400 mt-2">{stats.resolved}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Remediated & verified</p>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div className="p-4 rounded-2xl bg-[#0e172e]/70 border border-slate-800/80 backdrop-blur-md flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
          {[
            { id: "all", label: "All Incidents" },
            { id: "open", label: "Open" },
            { id: "acknowledged", label: "Acknowledged" },
            { id: "investigating", label: "Investigating" },
            { id: "resolved", label: "Resolved" },
          ].map((st) => (
            <button
              key={st.id}
              onClick={() => setSelectedStatus(st.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                selectedStatus === st.id
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
                  : "bg-[#070d19]/80 text-slate-400 hover:text-slate-200 border border-slate-800"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search incident ID, title, candidate..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"
          />
        </div>
      </div>

      {/* Incident Table */}
      <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 backdrop-blur-md overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800/90 bg-[#070d19]/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Incident ID</th>
                <th className="py-3 px-4">Title & Category</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Related Entity</th>
                <th className="py-3 px-4">Created At</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {filteredIncidents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <CheckCircle2 className="w-6 h-6 mx-auto mb-2 text-emerald-400" />
                    No incidents match your filter. Live session operating stably.
                  </td>
                </tr>
              ) : (
                filteredIncidents.map((inc) => {
                  return (
                    <tr
                      key={inc.id}
                      className="hover:bg-slate-800/30 transition group cursor-pointer"
                      onClick={() => setSelectedIncident(inc)}
                    >
                      <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-blue-400">
                        {inc.id}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-200">{inc.title}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{inc.category}</div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            inc.severity === "critical"
                              ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                              : inc.severity === "high"
                              ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                              : inc.severity === "medium"
                              ? "bg-blue-500/15 text-blue-400 border border-blue-500/30"
                              : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {inc.severity}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-slate-300 font-mono text-[11px]">
                        {inc.relatedEntity}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-400">
                        {new Date(inc.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            inc.status === "Open"
                              ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                              : inc.status === "Acknowledged"
                              ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                              : inc.status === "Investigating"
                              ? "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                              : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                          }`}
                        >
                          {inc.status}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIncident(inc);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold transition"
                        >
                          Manage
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

      {/* Incident Details & Workflow Modal */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-in fade-in">
          <div className="max-w-xl w-full bg-[#0d162d] border border-slate-700/80 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">
                  Incident Triage: {selectedIncident.id}
                </h3>
              </div>
              <button
                onClick={() => setSelectedIncident(null)}
                className="w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold">
                  {selectedIncident.category}
                </span>
                <span className="font-mono text-slate-400">
                  {new Date(selectedIncident.createdAt).toLocaleString()}
                </span>
              </div>
              <h4 className="text-white font-bold text-sm">{selectedIncident.title}</h4>
              <p className="text-slate-300 mt-2 leading-relaxed">{selectedIncident.description}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Related Entity</span>
                <p className="font-mono text-cyan-400 mt-1">{selectedIncident.relatedEntity}</p>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Assigned To</span>
                <p className="text-white font-semibold mt-1">{selectedIncident.assignedTo}</p>
              </div>
            </div>

            {/* Lifecycle Status Stepper */}
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold mb-1.5 block">
                Lifecycle Progression
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(["Open", "Acknowledged", "Investigating", "Resolved"] as const).map((step) => (
                  <button
                    key={step}
                    disabled={isUpdating}
                    onClick={() => handleUpdateStatus(selectedIncident.id, step, resolutionText)}
                    className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1 ${
                      selectedIncident.status === step
                        ? step === "Resolved"
                          ? "bg-emerald-600 text-white border-emerald-500 shadow-sm"
                          : "bg-blue-600 text-white border-blue-500 shadow-sm"
                        : "bg-[#070d19]/80 text-slate-400 hover:text-slate-200 border-slate-800"
                    }`}
                  >
                    {isUpdating && selectedIncident.status === step && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    <span>{step}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Resolution Notes */}
            <div>
              <label className="text-[10px] text-slate-400 uppercase font-bold mb-1 block">
                Resolution & Triage Notes
              </label>
              <textarea
                rows={3}
                defaultValue={selectedIncident.resolutionNotes || ""}
                onChange={(e) => setResolutionText(e.target.value)}
                placeholder="Document cause analysis, proctor actions, and remediation outcome..."
                className="w-full px-3 py-2 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setSelectedIncident(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition"
              >
                Close
              </button>

              <button
                disabled={isUpdating}
                onClick={() => handleUpdateStatus(selectedIncident.id, "Resolved", resolutionText || "Remediated during live session.")}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 transition flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Mark Remediated & Resolved
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

