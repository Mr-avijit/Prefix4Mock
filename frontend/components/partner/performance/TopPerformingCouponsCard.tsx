"use client";

import React, { useMemo, useState } from "react";
import { Ticket, ArrowRight, ArrowUpDown } from "lucide-react";
import type { PartnerAnalyticsCouponItem } from "../dashboard/types";
import { formatAnalyticsCouponDiscount } from "./performanceUtils";

interface TopPerformingCouponsCardProps {
  items: PartnerAnalyticsCouponItem[];
  onNavigateCoupons?: () => void;
}

type CouponSortField = "redemptions" | "code" | "status";

export default function TopPerformingCouponsCard({
  items,
  onNavigateCoupons,
}: TopPerformingCouponsCardProps) {
  const [sortBy, setSortBy] = useState<CouponSortField>("redemptions");
  const [sortDesc, setSortDesc] = useState(true);

  const sortedItems = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      if (sortBy === "code") {
        const cmp = a.couponCode.localeCompare(b.couponCode);
        return sortDesc ? -cmp : cmp;
      }
      if (sortBy === "status") {
        const cmp = a.status.localeCompare(b.status);
        return sortDesc ? -cmp : cmp;
      }
      const diff = a.timesRedeemedLifetime - b.timesRedeemedLifetime;
      return sortDesc ? -diff : diff;
    });
    return copy;
  }, [items, sortBy, sortDesc]);

  const toggleSort = (field: CouponSortField) => {
    if (sortBy === field) {
      setSortDesc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortDesc(field === "redemptions");
    }
  };

  return (
    <section
      aria-label="Top Performing Coupons"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] overflow-hidden flex flex-col justify-between shadow-xs dark:shadow-none min-h-[260px]"
    >
      {/* Card Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[rgba(148,163,184,0.1)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <Ticket
            className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
              Top Performing Coupons
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              Your assigned coupons and verified redemption activity.
            </p>
          </div>
        </div>

        {onNavigateCoupons && (
          <button
            type="button"
            onClick={onNavigateCoupons}
            className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 hover:text-purple-700 dark:text-[#B66BFF] dark:hover:text-[#D19BFF] transition-colors cursor-pointer shrink-0"
          >
            <span>View All Coupons</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {sortedItems.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-slate-600 dark:text-[#9AA6BF]">
          No coupons assigned to your Partner account.
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Table */}
          <div className="hidden sm:block overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#0B101D] border-b border-slate-200 dark:border-[rgba(148,163,184,0.12)] text-[11px] font-bold text-slate-500 dark:text-[#68758F] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("code")}
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-[#F4F5FA] cursor-pointer"
                    >
                      <span>Coupon Code</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("redemptions")}
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-[#F4F5FA] cursor-pointer"
                    >
                      <span>Redemptions</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("status")}
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-[#F4F5FA] cursor-pointer ml-auto"
                    >
                      <span>Status</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[rgba(148,163,184,0.1)]">
                {sortedItems.map((item) => {
                  const statusLower = (item.status || "active").toLowerCase();
                  const statusBadgeCls =
                    statusLower === "active"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-[rgba(16,201,151,0.12)] dark:border-[rgba(16,201,151,0.3)] dark:text-[#10C997]"
                      : statusLower === "expired"
                      ? "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400"
                      : "bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-500/10 dark:border-slate-500/30 dark:text-[#9AA6BF]";

                  return (
                    <tr
                      key={item.couponId}
                      className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 dark:bg-[#0D1322] dark:border-[rgba(148,163,184,0.16)] font-mono font-bold text-slate-900 dark:text-[#F4F5FA]">
                          {item.couponCode}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-sky-200 bg-sky-50 text-sky-700 dark:border-[rgba(56,189,248,0.28)] dark:bg-[rgba(56,189,248,0.12)] dark:text-[#38BDF8] text-[10px] font-bold">
                          {formatAnalyticsCouponDiscount(item)}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-[#F4F5FA] tabular-nums">
                        <div>
                          {item.timesRedeemedLifetime}
                          {item.usageLimit ? ` / ${item.usageLimit}` : " / ∞"}
                          {item.utilizationPercent !== null
                            ? ` (${item.utilizationPercent}%)`
                            : ""}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-[#68758F]">
                          Period paid: {item.periodConfirmedPaidRedemptions}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${statusBadgeCls}`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards (<640px) */}
          <div className="sm:hidden divide-y divide-slate-200 dark:divide-[rgba(148,163,184,0.1)]">
            {sortedItems.map((item) => (
              <div key={item.couponId} className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900 dark:text-[#F4F5FA]">
                    {item.couponCode}
                  </span>
                  <span className="px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-[rgba(16,201,151,0.3)] dark:bg-[rgba(16,201,151,0.12)] dark:text-[#10C997] text-[10px] font-bold uppercase">
                    {item.status}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-[#9AA6BF]">
                  <span className="font-semibold text-sky-700 dark:text-[#38BDF8]">
                    {formatAnalyticsCouponDiscount(item)}
                  </span>
                  <span className="tabular-nums font-medium text-slate-900 dark:text-[#F4F5FA]">
                    {item.timesRedeemedLifetime}
                    {item.usageLimit ? ` / ${item.usageLimit}` : " / ∞"}
                    {item.utilizationPercent !== null ? ` (${item.utilizationPercent}%)` : ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
