"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Handshake,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Eye,
  Edit,
  Percent,
  ShieldAlert,
  Ticket,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  ShieldCheck,
  PauseCircle,
  Ban,
  Tag,
  Info,
  Database,
  Users,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

import DesignatePartnerModal from "./DesignatePartnerModal";
import PartnerDetailsModal from "./PartnerDetailsModal";
import EditPartnerProfileModal from "./EditPartnerProfileModal";
import UpdateSharePercentageModal from "./UpdateSharePercentageModal";
import ChangePartnerStatusModal from "./ChangePartnerStatusModal";
import AssignCouponModal from "./AssignCouponModal";

export interface PartnerItem {
  id: string;
  user_id: string;
  partner_code: string;
  display_name: string;
  contact_email: string;
  contact_phone: string | null;
  share_percentage: number | string;
  status: "active" | "paused" | "suspended" | "terminated";
  notes: string | null;
  created_at: string;
  user_email?: string;
  assigned_coupons_count?: number | string;
}

interface SchemaStatus {
  compatible: boolean;
  status: string;
  tablesExist: boolean;
  missingElements: string[];
}

interface PartnerManagementClientProps {
  onBack?: () => void;
}

const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; icon: any }
> = {
  active: {
    label: "Active",
    color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    icon: ShieldCheck,
  },
  paused: {
    label: "Paused",
    color: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    icon: PauseCircle,
  },
  suspended: {
    label: "Suspended",
    color: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    icon: ShieldAlert,
  },
  terminated: {
    label: "Terminated",
    color: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20",
    icon: Ban,
  },
};

export default function PartnerManagementClient({ onBack }: PartnerManagementClientProps) {
  const router = useRouter();

  // Data States
  const [partners, setPartners] = useState<PartnerItem[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Schema Readiness State
  const [schemaStatus, setSchemaStatus] = useState<SchemaStatus | null>(null);
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);

  // Filters & Search State
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [limit] = useState(10);

  // Modal States
  const [showDesignateModal, setShowDesignateModal] = useState(false);
  const [detailsPartnerId, setDetailsPartnerId] = useState<string | null>(null);
  const [editingPartner, setEditingPartner] = useState<PartnerItem | null>(null);
  const [updatingSharePartner, setUpdatingSharePartner] = useState<PartnerItem | null>(null);
  const [changingStatusPartner, setChangingStatusPartner] = useState<PartnerItem | null>(null);
  const [assigningCouponPartner, setAssigningCouponPartner] = useState<PartnerItem | null>(null);

  // 1. Check Schema Readiness
  const checkSchema = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/partners/schema-status");
      const json = await res.json();
      if (res.status === 503 || !json.data?.compatible) {
        setSchemaStatus(json.data || { compatible: false, status: "incompatible", tablesExist: false, missingElements: [] });
        setSchemaWarning(
          "Migration 0063 Required: The Partner database schema has not yet been applied to the live database. The management console is running in schema-safe mode."
        );
      } else {
        setSchemaStatus(json.data);
        setSchemaWarning(null);
      }
    } catch (err: any) {
      setSchemaWarning("Unable to verify schema compatibility. Operational status check timed out.");
    }
  }, []);

  // 2. Fetch Partners
  const fetchPartners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const queryParams = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      });

      const res = await fetch(`/api/admin/partners?${queryParams.toString()}`);
      const json = await res.json();

      if (res.status === 503) {
        setSchemaWarning(json.error || "Partner database tables are not migrated (Migration 0063).");
        setPartners([]);
        setTotalRecords(0);
        setTotalPages(1);
        return;
      }

      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to load partners.");
      }

      const payload = json.data;
      setPartners(payload.items || []);
      setTotalRecords(payload.total || 0);
      setTotalPages(payload.totalPages || 1);
    } catch (err: any) {
      setError(err.message || "Error retrieving partners.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchTerm, statusFilter]);

  // Initial Load
  useEffect(() => {
    checkSchema();
  }, [checkSchema]);

  useEffect(() => {
    fetchPartners();
  }, [fetchPartners]);

  // Handle Search Input Submit or Debounce
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchPartners();
  };

  // KPIs
  const totalCount = totalRecords;
  const activeCount = partners.filter((p) => p.status === "active").length;
  const pausedCount = partners.filter((p) => p.status === "paused" || p.status === "suspended").length;
  const totalCouponsAssigned = partners.reduce(
    (sum, p) => sum + (parseInt(String(p.assigned_coupons_count || 0), 10) || 0),
    0
  );

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      {/* Navigation Breadcrumb & Back Action */}
      <div className="flex items-center justify-between pb-4 border-b border-border">
        <button
          type="button"
          onClick={() => (onBack ? onBack() : router.push("/admin/more"))}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer shadow-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>← Back to More Modules</span>
        </button>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2.5 py-1 rounded-full border border-purple-500/20">
            Partner Revenue Sharing Architecture
          </span>
        </div>
      </div>

      {/* Schema Migration Status Banner (Graceful Safe Mode) */}
      {schemaWarning && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3.5 text-amber-900 dark:text-amber-200">
          <Database className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs">
            <div className="font-bold uppercase tracking-wider">
              Database Migration 0063 Status: Unapplied
            </div>
            <p className="mt-1 leading-relaxed opacity-90">
              {schemaWarning} The Partner Management UI is functioning in schema-readiness safety mode. Live mutations will be committed to the database once Migration 0063 is explicitly executed.
            </p>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-purple-500/10 via-indigo-500/5 to-transparent border border-purple-500/20">
        <div className="flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
            <Handshake className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-xl font-black text-foreground tracking-tight">
              Partner Management & Revenue Sharing
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Designate authorized partners, configure commission share rates, oversee assigned coupons, and manage lifecycle status.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowDesignateModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all shadow-md hover:shadow-purple-500/20 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create / Designate Partner</span>
        </button>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Total Partners
            </span>
            <Users className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-black text-foreground mt-2">{totalCount}</div>
          <span className="text-[10px] text-muted-foreground">Configured in registry</span>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Active Partners
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2">
            {activeCount}
          </div>
          <span className="text-[10px] text-muted-foreground">Eligible for workspace</span>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Paused / Suspended
            </span>
            <PauseCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-2">
            {pausedCount}
          </div>
          <span className="text-[10px] text-muted-foreground">Access restricted</span>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Assigned Coupons
            </span>
            <Tag className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-foreground mt-2">
            {totalCouponsAssigned}
          </div>
          <span className="text-[10px] text-muted-foreground">Coupons actively linked</span>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="p-4 rounded-xl border border-border bg-card flex flex-col md:flex-row items-center justify-between gap-3 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="flex-1 w-full md:w-auto relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by partner code, display name, or email..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
          />
        </form>

        <div className="flex items-center gap-2 w-full md:w-auto justify-end">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 text-foreground cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="suspended">Suspended</option>
              <option value="terminated">Terminated</option>
            </select>
          </div>

          {/* Refresh */}
          <button
            type="button"
            onClick={() => fetchPartners()}
            disabled={loading}
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
            title="Refresh Partners"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-purple-600" : ""}`} />
          </button>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-20 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-purple-600 animate-spin mx-auto" />
            <p className="text-xs text-muted-foreground">Loading registered partners...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
            <div className="text-xs font-bold text-destructive">{error}</div>
            <button
              type="button"
              onClick={() => fetchPartners()}
              className="px-3.5 py-1.5 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-lg border border-border cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : partners.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <Handshake className="w-10 h-10 text-muted-foreground/40 mx-auto" />
            <h3 className="text-sm font-bold text-foreground">No partners found</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {searchTerm || statusFilter !== "all"
                ? "No partner records matched your search query or status filter."
                : "No partners have been designated yet. Designate your first partner to configure revenue sharing."}
            </p>
            <button
              type="button"
              onClick={() => setShowDesignateModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Designate Partner</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 border-b border-border text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Partner / Code</th>
                  <th className="px-4 py-3">Associated User</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Share %</th>
                  <th className="px-4 py-3">Coupons</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {partners.map((partner) => {
                  const statusInfo = STATUS_CONFIG[partner.status] || STATUS_CONFIG.active;
                  const StatusIcon = statusInfo.icon;
                  return (
                    <tr
                      key={partner.id}
                      className="hover:bg-muted/30 transition-colors group"
                    >
                      {/* Partner Name & Code */}
                      <td className="px-4 py-3">
                        <div className="font-bold text-foreground group-hover:text-purple-600 transition-colors">
                          {partner.display_name}
                        </div>
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {partner.partner_code}
                        </div>
                      </td>

                      {/* Associated User Email */}
                      <td className="px-4 py-3">
                        <div className="text-foreground">
                          {partner.user_email || partner.contact_email}
                        </div>
                        {partner.contact_phone && (
                          <div className="text-[10px] text-muted-foreground">
                            {partner.contact_phone}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${statusInfo.color}`}
                        >
                          <StatusIcon className="w-3 h-3" />
                          <span>{statusInfo.label}</span>
                        </span>
                      </td>

                      {/* Share % */}
                      <td className="px-4 py-3">
                        <span className="font-bold text-purple-600 dark:text-purple-400">
                          {Number(partner.share_percentage).toFixed(2)}%
                        </span>
                      </td>

                      {/* Coupons */}
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                          <Tag className="w-3 h-3 text-purple-500" />
                          <span>{partner.assigned_coupons_count || 0}</span>
                        </span>
                      </td>

                      {/* Created */}
                      <td className="px-4 py-3 text-muted-foreground">
                        {partner.created_at ? new Date(partner.created_at).toLocaleDateString() : "—"}
                      </td>

                      {/* Actions Toolbar */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View Details */}
                          <button
                            type="button"
                            onClick={() => setDetailsPartnerId(partner.id)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
                            title="View Partner Details"
                          >
                            <Eye className="w-3.5 h-3.5 text-purple-600" />
                          </button>

                          {/* Edit Profile */}
                          <button
                            type="button"
                            onClick={() => setEditingPartner(partner)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
                            title="Edit Profile"
                          >
                            <Edit className="w-3.5 h-3.5 text-blue-600" />
                          </button>

                          {/* Update Share % */}
                          <button
                            type="button"
                            onClick={() => setUpdatingSharePartner(partner)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
                            title="Configure Share %"
                          >
                            <Percent className="w-3.5 h-3.5 text-emerald-600" />
                          </button>

                          {/* Change Status */}
                          <button
                            type="button"
                            onClick={() => setChangingStatusPartner(partner)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
                            title="Change Lifecycle Status"
                          >
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                          </button>

                          {/* Assign Coupon */}
                          <button
                            type="button"
                            onClick={() => setAssigningCouponPartner(partner)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
                            title="Assign Coupon"
                          >
                            <Ticket className="w-3.5 h-3.5 text-indigo-600" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {!loading && partners.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/20 text-xs">
            <span className="text-muted-foreground">
              Showing page <strong className="text-foreground">{page}</strong> of{" "}
              <strong className="text-foreground">{totalPages}</strong> ({totalRecords} Total Partners)
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal 1: Designate Partner Modal */}
      <DesignatePartnerModal
        isOpen={showDesignateModal}
        onClose={() => setShowDesignateModal(false)}
        onSuccess={() => fetchPartners()}
      />

      {/* Modal 2: Partner Details Modal */}
      <PartnerDetailsModal
        isOpen={!!detailsPartnerId}
        partnerId={detailsPartnerId}
        onClose={() => setDetailsPartnerId(null)}
        onEditProfile={(p) => {
          setDetailsPartnerId(null);
          setEditingPartner(p as any);
        }}
        onUpdateShare={(p) => {
          setDetailsPartnerId(null);
          setUpdatingSharePartner(p as any);
        }}
        onChangeStatus={(p) => {
          setDetailsPartnerId(null);
          setChangingStatusPartner(p as any);
        }}
        onAssignCoupon={(p) => {
          setDetailsPartnerId(null);
          setAssigningCouponPartner(p as any);
        }}
        onDataChanged={() => fetchPartners()}
      />

      {/* Modal 3: Edit Profile Modal */}
      <EditPartnerProfileModal
        isOpen={!!editingPartner}
        partner={editingPartner}
        onClose={() => setEditingPartner(null)}
        onSuccess={() => fetchPartners()}
      />

      {/* Modal 4: Update Share % Modal */}
      <UpdateSharePercentageModal
        isOpen={!!updatingSharePartner}
        partner={updatingSharePartner}
        onClose={() => setUpdatingSharePartner(null)}
        onSuccess={() => fetchPartners()}
      />

      {/* Modal 5: Change Status Modal */}
      <ChangePartnerStatusModal
        isOpen={!!changingStatusPartner}
        partner={changingStatusPartner}
        onClose={() => setChangingStatusPartner(null)}
        onSuccess={() => fetchPartners()}
      />

      {/* Modal 6: Assign Coupon Modal */}
      <AssignCouponModal
        isOpen={!!assigningCouponPartner}
        partnerId={assigningCouponPartner?.id || ""}
        partnerCode={assigningCouponPartner?.partner_code || ""}
        partnerDisplayName={assigningCouponPartner?.display_name || ""}
        onClose={() => setAssigningCouponPartner(null)}
        onSuccess={() => fetchPartners()}
      />
    </div>
  );
}
