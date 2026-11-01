"use client";

import { Toaster } from "react-hot-toast";

export default function ToastProvider() {
  return (
    <Toaster
      position="bottom-right"
      gutter={12}
      containerStyle={{
        bottom: 20,
        right: 20,
      }}
      toastOptions={{
        duration: 4000,
        style: {
          background: "var(--card)",
          color: "var(--card-foreground)",
          border: "1px solid var(--border)",
          fontSize: "13px",
          fontWeight: "600",
          borderRadius: "12px",
          padding: "12px 16px",
          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.15), 0 0 0 1px rgba(255,255,255,0.04) inset",
          backdropFilter: "blur(16px)",
          maxWidth: "360px",
        },
        success: {
          style: {
            borderColor: "rgba(34, 197, 94, 0.25)",
          },
          iconTheme: {
            primary: "oklch(0.72 0.18 145)",
            secondary: "var(--card)",
          },
        },
        error: {
          style: {
            borderColor: "rgba(239, 68, 68, 0.25)",
          },
          iconTheme: {
            primary: "oklch(0.62 0.22 25)",
            secondary: "var(--card)",
          },
        },
        loading: {
          style: {
            borderColor: "rgba(99, 102, 241, 0.30)",
          },
          iconTheme: {
            primary: "oklch(0.55 0.22 260)",
            secondary: "var(--card)",
          },
        },
      }}
    />
  );
}
