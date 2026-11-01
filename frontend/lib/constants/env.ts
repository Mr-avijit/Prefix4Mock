/**
 * Centralized environment configuration.
 *
 * Ensures all required environment variables are loaded and validated,
 * separating public/client variables from server-only secrets.
 */

// Safely get and validate a public environment variable
function validateRequiredPublicEnv(value: string | undefined, keyName: string): string {
  if (!value) {
    // Only throw server-side to prevent client-side build/render crashes
    if (typeof window === "undefined") {
      throw new Error(`[Configuration Error]: Environment variable ${keyName} is required but missing.`);
    }
    return "";
  }

  // Validate URL format for Supabase URL
  if (keyName === "NEXT_PUBLIC_SUPABASE_URL") {
    try {
      const url = new URL(value);
      if (!url.hostname.endsWith(".supabase.co") && !url.hostname.includes("localhost") && !url.hostname.includes("127.0.0.1")) {
        console.warn(`[Supabase Environment Warning]: NEXT_PUBLIC_SUPABASE_URL "${value}" does not match the standard Supabase domain (*.supabase.co).`);
      }
    } catch {
      if (typeof window === "undefined") {
        throw new Error(`[Configuration Error]: NEXT_PUBLIC_SUPABASE_URL must be a valid URL. Received: "${value}"`);
      }
    }
  }

  return value;
}

import { getCanonicalBackendOrigin } from "../api-config";

// Client-accessible environment variables (must use static literals for compile-time bundling)
export const PUBLIC_ENV = {
  SUPABASE_URL: validateRequiredPublicEnv(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    "NEXT_PUBLIC_SUPABASE_URL"
  ),
  SUPABASE_PUBLISHABLE_KEY: validateRequiredPublicEnv(
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
  ),
  APP_URL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  BACKEND_URL: getCanonicalBackendOrigin(),
  API_BASE_URL: getCanonicalBackendOrigin(),
  RAZORPAY_KEY_ID: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
};

// Server-only environment variables (Privileged backend operations are delegated to Express backend)
export const SERVER_ENV = {
  get SUPABASE_SECRET_KEY() {
    return process.env.SUPABASE_SECRET_KEY || "";
  },
  get RAZORPAY_KEY_SECRET() {
    return process.env.RAZORPAY_KEY_SECRET || "";
  },
  get RAZORPAY_WEBHOOK_SECRET() {
    return process.env.RAZORPAY_WEBHOOK_SECRET || "";
  },
  get APP_SESSION_SECRET() {
    return process.env.APP_SESSION_SECRET || "";
  },
  get JWT_ACCESS_SECRET() {
    return process.env.JWT_ACCESS_SECRET || process.env.APP_SESSION_SECRET || "";
  },
};


