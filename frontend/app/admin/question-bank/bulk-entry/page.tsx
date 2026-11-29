import type { Metadata } from "next";
import BulkEntryClient from "@/app/expert/question-bank/bulk-entry/BulkEntryClient";

export const metadata: Metadata = {
  title: "Question Builder Tool — Prefix Admin",
  description: "Bulk authoring workspace for rapid question creation with live preview.",
};

export default function AdminBulkEntryPage() {
  return <BulkEntryClient role="admin" />;
}
