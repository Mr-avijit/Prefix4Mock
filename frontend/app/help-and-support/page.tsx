import React from "react";
import PublicHelpCenter from "@/components/support/PublicHelpCenter";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Help & Support Center | Prefix4Mock-New",
  description:
    "Official Prefix4Mock-New enterprise Help Center, documentation, Knowledge Base, FAQs, and support.",
};

export default function PublicHelpPage() {
  return <PublicHelpCenter />;
}
