import { Request } from "express";

export type UserRole = "student" | "aspirant" | "expert" | "admin";

export interface AuthenticatedUser {
  id: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  accountStatus: string;
  onboardingCompleted: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  token?: string;
  authType?: "app_session" | "supabase";
  sessionId?: string;
}
