"use client";

import React, { useState } from "react";
import {
  Ticket,
  Search,
  Filter,
  Copy,
  Check,
  Share2,
  Eye,
  Tag,
  Percent,
  Calendar,
  Grid,
  List,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import { PartnerCouponData } from "./types";

interface PartnerCouponsTabProps {
  coupons: PartnerCouponData[];
  onCopyCode: (code: string) => void;
  onCopyMessage: (coupon: PartnerCouponData) => void;
  onNativeShare: (coupon: PartnerCouponData) => void;
  onViewDetails: (coupon: PartnerCouponData) => void;
  copiedCode: string | null;
}

export default function PartnerCouponsTab({
  coupons,
  onCopyCode,
  onCopyMessage,
  onNativeShare,
  onViewDetails,
  copiedCode,
}: PartnerCouponsTabProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  // Filtering
  const filteredCoupons = coupons.filter((coupon) => {
    const q = searchTerm.trim().toLowerCase();
    const code = (coupon.coupon_code || coupon.coupon_id || "").toLowerCase();
    const title = (coupon.display_title || coupon.campaign_name || "").toLowerCase();
    const matchesSearch = !q || code.includes(q) || title.includes(q);
    const status = (coupon.coupon_status || "active").toLowerCase();
    const matchesStatus = statusFilter === "all" || status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const formatValidity = (startsAt?: string | null, endsAt?: string | null) => {
    if (!startsAt && !endsAt) return "No expiry set";
    const startLabel = startsAt ? new Date(startsAt).toLocaleDateString() : "Active";
    const endLabel = endsAt ? new Date(endsAt).toLocaleDateString() : "No end date";
    return `${startLabel} – ${endLabel}`;
  };

  const formatUsage = (timesRedeemed?: number, usageLimit?: number | null) => {
    const used = typeof timesRedeemed === "number" ? timesRedeemed : 0;
    return usageLimit ? `${used} / ${usageLimit} used` : `${used} redeemed`;
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <div className="p-4 rounded-xl border border-border bg-card flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by coupon code..."
            className="w-full pl-9 pr-3.5 py-1.5 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 text-foreground cursor-pointer"
            >
              <option value="all">All Statuses ({coupons.length})</option>
              <option value="active">Active Only</option>
              <option value="paused">Paused Only</option>
              <option value="expired">Expired Only</option>
            </select>
          </div>

          {/* View Toggle */}
          <div className="flex items-center border border-border rounded-xl p-0.5 bg-muted/40">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === "grid"
                  ? "bg-background text-purple-600 shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Table view"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === "table"
                  ? "bg-background text-purple-600 shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredCoupons.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-border rounded-2xl bg-card space-y-3">
          <Ticket className="w-10 h-10 text-muted-foreground/40 mx-auto" />
          <h3 className="text-sm font-bold text-foreground">No coupons found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {searchTerm || statusFilter !== "all"
              ? "No coupons match your filter criteria. Try resetting the search query or status filter."
              : "No promotional discount coupons have been assigned to your partner account yet."}
          </p>
          {(searchTerm || statusFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setStatusFilter("all");
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-purple-600 bg-purple-500/10 hover:bg-purple-500/20 rounded-xl transition-colors cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : viewMode === "grid" ? (
        /* Grid Layout */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCoupons.map((coupon) => {
            const code = coupon.coupon_code || coupon.coupon_id;
            const isCopied = copiedCode === code;
            const discountLabel =
              coupon.discount_type === "percentage"
                ? `${coupon.discount_value}% OFF`
                : coupon.discount_value
                ? `₹${(coupon.discount_value / 100).toFixed(2)} OFF`
                : "SPECIAL DISCOUNT";
            const status = coupon.coupon_status || "active";

            return (
              <div
                key={coupon.id || coupon.coupon_id}
                className="p-5 rounded-2xl border border-border bg-card shadow-xs hover:border-purple-500/40 transition-all flex flex-col justify-between space-y-4 group"
              >
                {/* Card Top */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                      {discountLabel}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        status === "active"
                          ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                          : "bg-muted text-muted-foreground border-border"
                      }`}
                    >
                      {status}
                    </span>
                  </div>

                  {/* Monospace Code with Copy Pill */}
                  <div className="p-3 rounded-xl bg-muted/40 border border-border flex items-center justify-between">
                    <span className="font-mono text-sm font-black text-foreground">
                      {code}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyCode(code)}
                      className="p-1 rounded-md text-muted-foreground hover:text-purple-600 transition-colors cursor-pointer"
                      title="Copy Coupon Code"
                    >
                      {isCopied ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {(coupon.display_title || coupon.campaign_name) && (
                    <p className="text-xs font-semibold text-foreground truncate">
                      {coupon.display_title || coupon.campaign_name}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {formatValidity(coupon.starts_at, coupon.ends_at)}
                    </span>
                    <span className="font-medium text-foreground">
                      {formatUsage(coupon.times_redeemed, coupon.usage_limit)}
                    </span>
                  </div>

                  <p className="text-[11px] text-muted-foreground">
                    Students apply this code at checkout to receive discount benefits.
                  </p>
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onViewDetails(coupon)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Details</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onCopyMessage(coupon)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-foreground bg-secondary hover:bg-muted rounded-lg border border-border transition-colors cursor-pointer"
                      title="Copy promo message"
                    >
                      <Copy className="w-3 h-3 text-purple-600" />
                      <span>Message</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNativeShare(coupon)}
                      className="p-1.5 rounded-lg text-purple-600 hover:bg-purple-500/10 border border-purple-500/20 transition-colors cursor-pointer"
                      title="Share coupon"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Table Layout */
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 border-b border-border text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Coupon Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Validity</th>
                  <th className="px-4 py-3">Redemptions</th>
                  <th className="px-4 py-3">Assigned Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredCoupons.map((coupon) => {
                  const code = coupon.coupon_code || coupon.coupon_id;
                  const isCopied = copiedCode === code;
                  const discountLabel =
                    coupon.discount_type === "percentage"
                      ? `${coupon.discount_value}% Discount`
                      : coupon.discount_value
                      ? `₹${(coupon.discount_value / 100).toFixed(2)} Off`
                      : "Special Promo";
                  const status = coupon.coupon_status || "active";

                  return (
                    <tr
                      key={coupon.id || coupon.coupon_id}
                      className="hover:bg-muted/20 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-foreground">
                        {code}
                      </td>
                      <td className="px-4 py-3 font-semibold text-purple-600 dark:text-purple-400">
                        {discountLabel}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            status === "active"
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                              : "bg-muted text-muted-foreground border-border"
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatValidity(coupon.starts_at, coupon.ends_at)}
                      </td>
                      <td className="px-4 py-3 text-foreground font-medium">
                        {formatUsage(coupon.times_redeemed, coupon.usage_limit)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {coupon.assigned_at
                          ? new Date(coupon.assigned_at).toLocaleDateString()
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onCopyCode(code)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
                            title="Copy Code"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onCopyMessage(coupon)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
                            title="Copy Promo Message"
                          >
                            <Share2 className="w-3.5 h-3.5 text-purple-600" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewDetails(coupon)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted border border-border transition-colors cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-3.5 h-3.5 text-blue-600" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
