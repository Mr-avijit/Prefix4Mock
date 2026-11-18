// frontend/components/admin/subscriptions/modals/AuditDetailModal.tsx
"use client";

import React, { useState } from "react";
import { FileText, X, Copy, Check, Clock, User, Shield } from "lucide-react";
import { AuditLog } from "@/types/admin-subscription";

interface AuditDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: AuditLog | null;
}

export default function AuditDetailModal({
  isOpen,
  onClose,
  log,
}: AuditDetailModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen || !log) return null;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const renderJsonPretty = (data: any, label: string) => {
    if (!data) {
      return (
        <div className="p-3 bg-muted/30 border border-border rounded-xl text-xs text-muted-foreground italic">
          No data recorded
        </div>
      );
    }
    const jsonStr = JSON.stringify(data, null, 2);
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            {label}
          </span>
          <button
            type="button"
            onClick={() => copyToClipboard(jsonStr, label)}
            className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
          >
            {copiedKey === label ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy JSON
              </>
            )}
          </button>
        </div>
        <pre className="p-3 bg-muted/40 border border-border rounded-xl text-xs font-mono text-foreground overflow-x-auto max-h-56 leading-relaxed">
          {jsonStr}
        </pre>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">
                Administrative Audit Event
              </h3>
              <p className="text-xs text-muted-foreground font-mono">
                Log ID: {log.id}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Metadata Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-muted/30 border border-border rounded-xl text-xs">
            <div>
              <span className="text-muted-foreground block mb-0.5">Actor:</span>
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-primary" />
                {log.actorEmail || log.actorUserId}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block mb-0.5">Timestamp:</span>
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary" />
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block mb-0.5">Action:</span>
              <span className="inline-block px-2 py-0.5 rounded bg-primary/10 text-primary font-mono text-[11px]">
                {log.action}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block mb-0.5">Resource:</span>
              <span className="font-mono text-foreground">
                {log.resourceType} {log.resourceId ? `(${log.resourceId.slice(0, 8)}...)` : ""}
              </span>
            </div>
          </div>

          {/* Reason */}
          {log.reason && (
            <div>
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">
                Change Reason / Summary
              </span>
              <div className="p-3 bg-muted/20 border border-border rounded-xl text-sm text-foreground">
                {log.reason}
              </div>
            </div>
          )}

          {/* Diffs */}
          <div className="space-y-4">
            {renderJsonPretty(log.beforeData, "Before State")}
            {renderJsonPretty(log.afterData, "After State")}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end p-4 border-t border-border bg-muted/20">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-foreground bg-muted hover:bg-muted/80 rounded-xl transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

