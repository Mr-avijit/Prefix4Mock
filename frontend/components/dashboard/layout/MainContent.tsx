import React from "react";

interface MainContentProps {
  children: React.ReactNode;
}

export default function MainContent({ children }: MainContentProps) {
  return (
    <main className="flex-1 flex flex-col rounded-xl border border-border bg-surface w-full focus:outline-none">
      {children}
    </main>
  );
}
