import type { Metadata } from "next";
import BulkEntryClient from "./BulkEntryClient";

export const metadata: Metadata = {
  title: "Question Builder Tool — Prefix",
  description: "Bulk authoring workspace for rapid question creation with live preview.",
};

export default function BulkEntryPage() {
  return <BulkEntryClient role="expert" />;
}
