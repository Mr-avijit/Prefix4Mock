import dotenv from "dotenv";
import path from "path";

// Load backend .env file
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

export interface BackendConfig {
  PORT: number;
  NODE_ENV: string;
  FRONTEND_URL: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  DATABASE_URL?: string;
  GMAIL_SMTP_HOST: string;
  GMAIL_SMTP_PORT: number;
  GMAIL_SMTP_USER: string;
  GMAIL_SMTP_APP_PASSWORD: string;
  GMAIL_FROM_EMAIL: string;
  GMAIL_FROM_NAME: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  CRON_SECRET?: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_CALLBACK_URL: string;
  APP_SESSION_SECRET: string;
  BACKEND_URL: string;
}

export const config: BackendConfig = {
  PORT: parseInt(process.env.PORT || "4000", 10),
  NODE_ENV: process.env.NODE_ENV || "development",
  FRONTEND_URL: process.env.FRONTEND_URL || process.env.APP_BASE_URL || "http://localhost:3000",
  BACKEND_URL: process.env.BACKEND_URL || process.env.BACKEND_BASE_URL || `http://localhost:${process.env.PORT || "4000"}`,
  SUPABASE_URL: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "",
  SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
  DATABASE_URL: process.env.DATABASE_URL,
  GMAIL_SMTP_HOST: process.env.GMAIL_SMTP_HOST || process.env.SMTP_HOST || "smtp.gmail.com",
  GMAIL_SMTP_PORT: parseInt(process.env.GMAIL_SMTP_PORT || process.env.SMTP_PORT || "587", 10),
  GMAIL_SMTP_USER: process.env.GMAIL_SMTP_USER || process.env.SMTP_USER || "",
  GMAIL_SMTP_APP_PASSWORD: process.env.GMAIL_SMTP_APP_PASSWORD || process.env.SMTP_PASS || "",
  GMAIL_FROM_EMAIL: process.env.GMAIL_FROM_EMAIL || process.env.SMTP_FROM || process.env.GMAIL_SMTP_USER || "noreply@prefix.com",
  GMAIL_FROM_NAME: process.env.GMAIL_FROM_NAME || process.env.SMTP_FROM_NAME || "PREFIX 4 MOCK",
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  CRON_SECRET: process.env.CRON_SECRET,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",
  GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL || `http://localhost:${process.env.PORT || "4000"}/api/auth/google/callback`,
  APP_SESSION_SECRET: process.env.APP_SESSION_SECRET || "prefix4mock-super-secure-app-session-secret-key-32chars!",
};

export function validateEnv() {
  const missing: string[] = [];
  if (!config.SUPABASE_URL) missing.push("SUPABASE_URL");
  if (!config.SUPABASE_SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");

  if (config.NODE_ENV === "production") {
    if (!config.GOOGLE_CLIENT_ID) missing.push("GOOGLE_CLIENT_ID");
    if (!config.GOOGLE_CLIENT_SECRET) missing.push("GOOGLE_CLIENT_SECRET");
    if (!process.env.APP_SESSION_SECRET) missing.push("APP_SESSION_SECRET");
  }

  if (missing.length > 0 && config.NODE_ENV === "production") {
    console.error(`[FATAL] Missing required environment variables: ${missing.join(", ")}`);
    process.exit(1);
  } else if (missing.length > 0) {
    console.warn(`[WARNING] Missing environment variables for full operation: ${missing.join(", ")}. Running in development fallback mode.`);
  }
}
