"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Ticket,
  Search,
  CheckCircle2,
  Loader2,
  AlertCircle,
  FileText,
  Tag,
  Percent,
} from "lucide-react";
import toast from "react-hot-toast";

interface AvailableCoupon {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
  status: string;
}

interface AssignCouponModalProps {
  isOpen: boolean;
  partnerId: string;
  partnerCode: string;
  partnerDisplayName: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AssignCouponModal({
  isOpen,
  partnerId,
  partnerCode,
  partnerDisplayName,
  onClose,
  onSuccess,
}: AssignCouponModalProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [coupons, setCoupons] = useState<AvailableCoupon[]>([]);
  const [loadingCoupons, setLoadingCoupons] = useState(false);
  const [selectedCoupon, setSelectedCoupon] = useState<AvailableCoupon | null>(null);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(async () => {
      setLoadingCoupons(true);
      try {
        const queryParams = new URLSearchParams({
          limit: "20",
          ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        });
        const res = await fetch(`/api/admin/partners/available-coupons?${queryParams.toString()}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setCoupons(json.data);
        } else {
          setCoupons([]);
        }
      } catch (err: any) {
        setCoupons([]);
      } finally {
        setLoadingCoupons(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchTerm, isOpen]);

  const handleClose = () => {
    setSelectedCoupon(null);
    setSearchTerm("");
    setNotes("");
    setFormError(null);
    onClose();
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedCoupon) {
      setFormError("Please select a coupon to assign.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/partners/${partnerId}/coupons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponId: selectedCoupon.id,
          adminNotes: notes.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to assign coupon.");
      }

      toast.success(`Coupon ${selectedCoupon.code} assigned to ${partnerDisplayName}!`);
      handleClose();
      onSuccess();
    } catch (err: any) {
      setFormError(err.message || "Failed to assign coupon.");
      toast.error(err.message || "Coupon assignment failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Assign Coupon to Partner</h2>
              <p className="text-xs text-muted-foreground font-mono">
                {partnerDisplayName} ({partnerCode})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleAssign} className="flex-1 overflow-y-auto p-6 space-y-4">
          {formError && (
            <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Search Box */}
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">
              Search Available Unassigned Coupons
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by coupon code..."
                className="w-full pl-9 pr-4 py-2.5 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
              />
              {loadingCoupons && (
                <Loader2 className="w-4 h-4 absolute right-3 top-3 text-purple-500 animate-spin" />
              )}
            </div>
          </div>

          {/* Coupon List */}
          <div className="border border-border rounded-xl divide-y divide-border max-h-48 overflow-y-auto bg-muted/20">
            {coupons.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                {loadingCoupons
                  ? "Loading coupons..."
                  : "No unassigned coupons available. Create a new coupon first under Coupon Management."}
              </div>
            ) : (
              coupons.map((c) => {
                const isSelected = selectedCoupon?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCoupon(c)}
                    className={`w-full text-left p-3 transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                        : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Tag className="w-4 h-4 text-purple-500 shrink-0" />
                      <div>
                        <div className="text-xs font-bold font-mono text-foreground flex items-center gap-2">
                          <span>{c.code}</span>
                          {isSelected && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-purple-600" />
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {c.discount_type === "percentage"
                            ? `${c.discount_value}% off`
                            : `₹${(c.discount_value / 100).toFixed(2)} off`}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border">
                      {c.status || "active"}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Coupon Confirmation */}
          {selectedCoupon && (
            <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-muted-foreground block">Selected Coupon:</span>
                <span className="text-xs font-bold font-mono text-foreground">
                  {selectedCoupon.code} &bull;{" "}
                  {selectedCoupon.discount_type === "percentage"
                    ? `${selectedCoupon.discount_value}% off`
                    : `₹${(selectedCoupon.discount_value / 100).toFixed(2)} off`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCoupon(null)}
                className="text-xs text-purple-600 font-bold hover:underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">
              Assignment Notes (Optional)
            </label>
            <div className="relative">
              <FileText className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes regarding this promotional code assignment..."
                className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-all border border-border cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedCoupon}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-md cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Assigning...</span>
                </>
              ) : (
                <span>Confirm Assignment</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
