"use client";

import React from "react";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BulkQueueModalProps {
  onClose: () => void;
}

export default function BulkQueueModal({ onClose }: BulkQueueModalProps) {
  return (
    <div className="flex flex-col h-full items-center justify-center p-6 text-center select-none min-h-[220px]">
      {/* Centered Graphic Icon for clean empty state */}
      <div className="w-16 h-16 rounded-full bg-slate-50 dark:bg-slate-900 border border-border dark:border-slate-800 text-slate-400 dark:text-slate-600 flex items-center justify-center mb-4">
        <Inbox className="w-8 h-8" />
      </div>

      <h3 className="text-sm font-bold text-text-primary dark:text-white">
        No Bulk Operations
      </h3>
      <p className="text-xs text-text-secondary dark:text-slate-400 mt-1 max-w-[280px]">
        The queue is currently empty. There are no pending bulk user imports or sync tasks running.
      </p>

      <div className="pt-8 w-full mt-auto flex items-center justify-end">
        <Button
          onClick={onClose}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer px-5"
        >
          Close
        </Button>
      </div>
    </div>
  );
}
