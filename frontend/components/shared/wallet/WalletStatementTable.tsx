"use client";

import React, { useState } from "react";
import { WalletTransaction } from "@/lib/services/wallet.service";
import { 
  ArrowDownLeft, 
  ArrowUpRight, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ChevronDown, 
  ChevronUp, 
  Filter,
  FileText
} from "lucide-react";

interface WalletStatementTableProps {
  transactions: WalletTransaction[];
  isLoading?: boolean;
  onFilterChange?: (filters: { type?: string }) => void;
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  onPageChange?: (page: number) => void;
}

export function WalletStatementTable({
  transactions,
  isLoading = false,
  onFilterChange,
  pagination,
  onPageChange,
}: WalletStatementTableProps) {
  const [selectedType, setSelectedType] = useState<string>("all");
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);

  const handleTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setSelectedType(val);
    if (onFilterChange) {
      onFilterChange({ type: val });
    }
  };

  const getTxTypeBadge = (type: string) => {
    switch (type) {
      case "library_reward":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
            Contributor Reward
          </span>
        );
      case "reward_release":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            Reward Release
          </span>
        );
      case "subscription_refund":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
            Subscription Refund
          </span>
        );
      case "admin_credit":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
            Admin Credit
          </span>
        );
      case "admin_debit":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
            Admin Debit
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
            {type.replace(/_/g, " ")}
          </span>
        );
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Table Header & Controls */}
      <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-slate-50/50">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-slate-500" />
          <h3 className="font-semibold text-slate-800">Transaction Statement</h3>
          <span className="text-xs text-slate-500 bg-slate-200/60 px-2 py-0.5 rounded-full font-mono">
            {pagination?.total || transactions.length} records
          </span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={selectedType}
            onChange={handleTypeChange}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="all">All Types</option>
            <option value="library_reward">Contributor Rewards</option>
            <option value="reward_release">Reward Releases</option>
            <option value="subscription_refund">Subscription Refunds</option>
            <option value="admin_credit">Admin Credits</option>
            <option value="admin_debit">Admin Debits</option>
          </select>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
              <th className="py-3 px-4">Date & Time</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Description</th>
              <th className="py-3 px-4 text-right">Amount</th>
              <th className="py-3 px-4 text-right">Balance After</th>
              <th className="py-3 px-4 text-center">Status</th>
              <th className="py-3 px-4 text-center">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="text-center py-10 text-slate-400">
                  Loading statement records...
                </td>
              </tr>
            ) : transactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-10 text-slate-400">
                  No transactions found for the selected criteria.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => {
                const isCredit = tx.direction === "credit";
                const isExpanded = expandedTxId === tx.id;
                const formattedDate = new Date(tx.created_at).toLocaleString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                });

                return (
                  <React.Fragment key={tx.id}>
                    <tr className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {formattedDate}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {getTxTypeBadge(tx.transaction_type)}
                      </td>
                      <td className="py-3 px-4 text-slate-800 font-medium max-w-xs truncate">
                        {tx.description}
                        {tx.reference_id && (
                          <span className="block text-[10px] text-slate-400 font-mono truncate">
                            Ref: {tx.reference_type} #{tx.reference_id}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-semibold">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            isCredit ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {isCredit ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                          {isCredit ? "+" : "-"}₹{tx.amount_inr.toFixed(2)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono text-slate-700">
                        ₹{tx.balance_after_inr.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {tx.status === "completed" && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                            <CheckCircle2 className="w-3 h-3" /> Done
                          </span>
                        )}
                        {tx.status === "pending" && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 font-medium">
                            <Clock className="w-3 h-3" /> Pending
                          </span>
                        )}
                        {tx.status === "reversed" && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-rose-600 font-medium">
                            <AlertCircle className="w-3 h-3" /> Reversed
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                          className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                          title="View metadata & idempotency"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                    </tr>

                    {/* Metadata & Audit Accordion Row */}
                    {isExpanded && (
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <td colSpan={7} className="px-6 py-3">
                          <div className="text-[11px] space-y-1 bg-white p-3 rounded border border-slate-200 font-mono text-slate-600">
                            <div>
                              <span className="font-semibold text-slate-700">Transaction ID:</span> {tx.id}
                            </div>
                            <div>
                              <span className="font-semibold text-slate-700">Idempotency Key:</span>{" "}
                              <code className="text-indigo-600">{tx.idempotency_key}</code>
                            </div>
                            {tx.metadata && Object.keys(tx.metadata).length > 0 && (
                              <div className="pt-1">
                                <span className="font-semibold text-slate-700">Metadata:</span>
                                <pre className="mt-1 p-2 bg-slate-50 rounded text-[10px] overflow-x-auto text-slate-700 border border-slate-200">
                                  {JSON.stringify(tx.metadata, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {pagination && pagination.totalPages > 1 && (
        <div className="p-3 border-t border-slate-200 flex justify-between items-center text-xs text-slate-600 bg-slate-50">
          <span>
            Showing page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={pagination.page <= 1}
              onClick={() => onPageChange && onPageChange(pagination.page - 1)}
              className="px-3 py-1 bg-white border border-slate-300 rounded text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors"
            >
              Previous
            </button>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange && onPageChange(pagination.page + 1)}
              className="px-3 py-1 bg-white border border-slate-300 rounded text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
