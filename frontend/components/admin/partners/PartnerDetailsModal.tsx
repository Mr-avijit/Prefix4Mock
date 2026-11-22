"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  X,
  UserCheck,
  Percent,
  Mail,
  Phone,
  FileText,
  Calendar,
  Ticket,
  Plus,
  Trash2,
  Edit,
  ShieldAlert,
  Loader2,
  Tag,
  AlertCircle,
  Clock,
  ShieldCheck,
  PauseCircle,
  Ban,
  Building,
} from "lucide-react";
import toast from "react-hot-toast";

interface AssignedCoupon {
  id: string;
  partner_id: string;
  coupon_id: string;
  assigned_at: string;
  coupon_code?: string;
  discount_type?: string;
  discount_value?: number;
  coupon_status?: string;
}

interface PartnerDetails {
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
  created_by: string | null;
  user_email?: string;
  user?: {
    id: string;
    email: string;
    role?: string;
  };
}

interface PartnerDetailsModalProps {
  isOpen: boolean;
  partnerId: string | null;
  onClose: () => void;
  onEditProfile: (partner: PartnerDetails) => void;
  onUpdateShare: (partner: PartnerDetails) => void;
  onChangeStatus: (partner: PartnerDetails) => void;
  onAssignCoupon: (partner: PartnerDetails) => void;
  onDataChanged: () => void;
}

const STATUS_BADGE: Record<string, { label: string; color: string; icon: any }> = {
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

export default function PartnerDetailsModal({
  isOpen,
  partnerId,
  onClose,
  onEditProfile,
  onUpdateShare,
  onChangeStatus,
  onAssignCoupon,
  onDataChanged,
}: PartnerDetailsModalProps) {
  const [partner, setPartner] = useState<PartnerDetails | null>(null);
  const [coupons, setCoupons] = useState<AssignedCoupon[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unassigningId, setUnassigningId] = useState<string | null>(null);

  const fetchDetails = useCallback(async () => {
    if (!partnerId) return;
    setLoading(true);
    setError(null);
    try {
      const [partnerRes, couponsRes] = await Promise.all([
        fetch(`/api/admin/partners/${partnerId}`),
        fetch(`/api/admin/partners/${partnerId}/coupons`),
      ]);

      const partnerJson = await partnerRes.json();
      const couponsJson = await couponsRes.json();

      if (!partnerRes.ok || !partnerJson.success) {
        throw new Error(partnerJson.error || partnerJson.message || "Failed to load partner details.");
      }

      setPartner(partnerJson.data);
      if (couponsJson.success && Array.isArray(couponsJson.data)) {
        setCoupons(couponsJson.data);
      } else {
        setCoupons([]);
      }
    } catch (err: any) {
      setError(err.message || "Error loading partner details.");
    } finally {
      setLoading(false);
    }
  }, [partnerId]);

  useEffect(() => {
    if (isOpen && partnerId) {
      fetchDetails();
    } else {
      setPartner(null);
      setCoupons([]);
      setError(null);
    }
  }, [isOpen, partnerId, fetchDetails]);

  const handleUnassignCoupon = async (couponId: string, couponCode?: string) => {
    if (!partnerId) return;
    if (
      !confirm(
        `Are you sure you want to unassign coupon "${couponCode || couponId}" from this partner? Historical order data will remain preserved.`
      )
    ) {
      return;
    }

    setUnassigningId(couponId);
    try {
      const res = await fetch(`/api/admin/partners/${partnerId}/coupons/${couponId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to unassign coupon.");
      }
      toast.success(`Coupon ${couponCode || ""} unassigned successfully.`);
      fetchDetails();
      onDataChanged();
    } catch (err: any) {
      toast.error(err.message || "Failed to unassign coupon.");
    } finally {
      setUnassigningId(null);
    }
  };

  if (!isOpen) return null;

  const statusKey = partner?.status || "active";
  const badgeConfig = STATUS_BADGE[statusKey] || STATUS_BADGE.active;
  const StatusIcon = badgeConfig.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-foreground">
                  {partner?.display_name || "Partner Details"}
                </h2>
                {partner && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${badgeConfig.color}`}
                  >
                    <StatusIcon className="w-3 h-3" />
                    <span>{badgeConfig.label}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground font-mono">
                Code: {partner?.partner_code || "..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading && (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-purple-600 animate-spin mx-auto" />
              <p className="text-xs text-muted-foreground">Loading partner information...</p>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="font-bold">Error loading partner</div>
                <div>{error}</div>
              </div>
            </div>
          )}

          {!loading && partner && (
            <>
              {/* Action Toolbar */}
              <div className="flex flex-wrap items-center gap-2 p-3 bg-muted/30 border border-border rounded-xl">
                <button
                  type="button"
                  onClick={() => onEditProfile(partner)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-foreground bg-background hover:bg-muted rounded-lg border border-border transition-all cursor-pointer shadow-xs"
                >
                  <Edit className="w-3.5 h-3.5 text-purple-600" />
                  <span>Edit Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateShare(partner)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-foreground bg-background hover:bg-muted rounded-lg border border-border transition-all cursor-pointer shadow-xs"
                >
                  <Percent className="w-3.5 h-3.5 text-purple-600" />
                  <span>Update Share %</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStatus(partner)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-foreground bg-background hover:bg-muted rounded-lg border border-border transition-all cursor-pointer shadow-xs"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-purple-600" />
                  <span>Lifecycle Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAssignCoupon(partner)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-all cursor-pointer shadow-xs ml-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Assign Coupon</span>
                </button>
              </div>

              {/* Identity & Configuration Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Identity Box */}
                <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                  <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-purple-600" />
                    Identity & Account
                  </h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between border-b border-border/50 pb-1.5">
                      <span className="text-muted-foreground">Partner Code:</span>
                      <span className="font-mono font-bold text-foreground">{partner.partner_code}</span>
                    </div>
                    <div className="flex justify-between border-b border-border/50 pb-1.5">
                      <span className="text-muted-foreground">Display Name:</span>
                      <span className="font-semibold text-foreground">{partner.display_name}</span>
                    </div>
                    <div className="flex justify-between border-b border-border/50 pb-1.5">
                      <span className="text-muted-foreground">Associated User:</span>
                      <span className="text-foreground">{partner.user_email || partner.user?.email || partner.contact_email}</span>
                    </div>
                    <div className="flex justify-between border-b border-border/50 pb-1.5">
                      <span className="text-muted-foreground">User ID:</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{partner.user_id}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Designation Date:</span>
                      <span className="text-foreground">
                        {partner.created_at ? new Date(partner.created_at).toLocaleDateString() : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Configuration Box */}
                <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                  <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                    <Percent className="w-4 h-4 text-purple-600" />
                    Configuration & Contact
                  </h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between border-b border-border/50 pb-1.5">
                      <span className="text-muted-foreground">Commission Share:</span>
                      <span className="font-bold text-purple-600 dark:text-purple-400">
                        {Number(partner.share_percentage).toFixed(2)}%
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-border/50 pb-1.5">
                      <span className="text-muted-foreground">Contact Email:</span>
                      <span className="text-foreground">{partner.contact_email}</span>
                    </div>
                    <div className="flex justify-between border-b border-border/50 pb-1.5">
                      <span className="text-muted-foreground">Contact Phone:</span>
                      <span className="text-foreground">{partner.contact_phone || "Not configured"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Coupons Assigned:</span>
                      <span className="font-bold text-foreground">{coupons.length} coupons</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Administrative Notes */}
              {partner.notes && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-1.5">
                  <span className="text-xs font-bold text-foreground uppercase tracking-wider block">
                    Administrative Notes
                  </span>
                  <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                    {partner.notes}
                  </p>
                </div>
              )}

              {/* Assigned Coupons Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-purple-600" />
                    Assigned Discount Coupons ({coupons.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => onAssignCoupon(partner)}
                    className="text-xs text-purple-600 font-bold hover:underline cursor-pointer"
                  >
                    + Assign Another Coupon
                  </button>
                </div>

                {coupons.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-border rounded-xl text-xs text-muted-foreground space-y-2">
                    <Ticket className="w-8 h-8 mx-auto text-muted-foreground/40" />
                    <p>No coupons currently assigned to this partner.</p>
                    <button
                      type="button"
                      onClick={() => onAssignCoupon(partner)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-purple-600 hover:text-purple-700 bg-purple-500/10 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Assign First Coupon</span>
                    </button>
                  </div>
                ) : (
                  <div className="border border-border rounded-xl divide-y divide-border overflow-hidden">
                    {coupons.map((c) => (
                      <div
                        key={c.id || c.coupon_id}
                        className="p-3.5 bg-card hover:bg-muted/30 transition-colors flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-purple-500/10 text-purple-600">
                            <Tag className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold font-mono text-foreground flex items-center gap-2">
                              <span>{c.coupon_code || c.coupon_id}</span>
                              <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border">
                                {c.coupon_status || "active"}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {c.discount_type === "percentage"
                                ? `${c.discount_value}% discount`
                                : c.discount_value
                                ? `₹${(c.discount_value / 100).toFixed(2)} discount`
                                : "Standard discount"}{" "}
                              &bull; Assigned on{" "}
                              {c.assigned_at ? new Date(c.assigned_at).toLocaleDateString() : "—"}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleUnassignCoupon(c.coupon_id, c.coupon_code)}
                          disabled={unassigningId === c.coupon_id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10 rounded-lg transition-colors cursor-pointer"
                        >
                          {unassigningId === c.coupon_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>Unassign</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-4 border-t border-border bg-muted/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-all border border-border cursor-pointer"
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  );
}
