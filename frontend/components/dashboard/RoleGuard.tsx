"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/shared/AuthProvider";
import { FullPageSkeleton } from "./shared/DashboardSkeletons";

interface RoleGuardProps {
  allowedRole: "student" | "aspirant" | "expert" | "admin";
  children: React.ReactNode;
}

export function RoleGuard({ allowedRole, children }: RoleGuardProps) {
  const {
    isAuthenticated,
    isRegistered,
    accountStatus,
    onboardingCompleted,
    isAdmin,
    isExpert,
    isStudent,
    isAspirant,
    activeRole,
    isLoading,
    isInitializing,
    roles
  } = useAuth();
  const router = useRouter();

  const isRoleMatching = {
    admin: isAdmin,
    expert: isExpert,
    aspirant: isAspirant,
    student: isStudent,
  }[allowedRole];

  // Resolve what the user's primary/actual dashboard path should be if they are on the wrong one
  const getCorrectDashboardPath = (): string => {
    if (activeRole) return `/${activeRole}/dashboard`;
    if (isAdmin) return "/admin/dashboard";
    if (isExpert) return "/expert/dashboard";
    if (isAspirant) return "/aspirant/dashboard";
    if (isStudent) return "/student/dashboard";
    return "/";
  };

  useEffect(() => {
    // Only redirect once initializing completes and we're sure of the auth state
    if (isInitializing || isLoading) return;

    if (!isAuthenticated || !isRegistered) {
      router.push("/?auth=required");
      return;
    }

    // Handle account statuses
    if (accountStatus === "pending") {
      router.push("/?auth=pending");
      return;
    }
    if (accountStatus === "rejected") {
      router.push("/?auth=rejected");
      return;
    }
    if (accountStatus === "suspended" || accountStatus === "blocked") {
      router.push("/?auth=suspended");
      return;
    }
    if (accountStatus === "deleted") {
      router.push("/?auth=required");
      return;
    }

    // Handle onboarding completion (admins bypass onboarding)
    if (!isAdmin && !onboardingCompleted) {
      router.push("/onboarding");
      return;
    }

    // Handle role prefix mismatch
    if (!isRoleMatching) {
      const correctPath = getCorrectDashboardPath();
      router.push(correctPath);
    }
  }, [
    isInitializing,
    isLoading,
    isAuthenticated,
    isRegistered,
    accountStatus,
    onboardingCompleted,
    isRoleMatching,
    router
  ]);

  // Show a premium shimmering dashboard layout skeleton while checking/loading
  if (isInitializing || isLoading) {
    return <FullPageSkeleton />;
  }

  // Double check authorization states before rendering children
  if (
    !isAuthenticated ||
    !isRegistered ||
    (accountStatus !== "approved" && accountStatus !== "active") ||
    (!isAdmin && !onboardingCompleted) ||
    !isRoleMatching
  ) {
    return <FullPageSkeleton />;
  }

  return <>{children}</>;
}
