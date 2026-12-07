import { Request } from "express";

export type UserRole = "student" | "aspirant" | "expert" | "admin";

export interface AuthenticatedUser {
  id: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  accountStatus: string;
  onboardingCompleted: boolean;
  isPartnerOnly?: boolean;
  isAdminVerified?: boolean;
  adminProfile?: { id: string; admin_level: string } | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  token?: string;
  authType?: "app_session" | "supabase";
  authTransport?: "bearer" | "cookie";
  sessionId?: string;
}

export interface PartnerContext {
  id: string;
  userId: string;
  partnerCode: string;
  displayName: string;
  contactEmail: string;
  contactPhone: string | null;
  sharePercentage: number;
  status: "active" | "paused" | "suspended" | "terminated";
  createdAt: Date | string;
}

export interface PartnerAuthenticatedRequest extends AuthenticatedRequest {
  partner?: PartnerContext;
}
