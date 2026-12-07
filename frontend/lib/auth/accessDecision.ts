export interface AccessDecisionParams {
  isAuthenticated: boolean;
  isRegistered: boolean;
  accountStatus: string | null;
  onboardingCompleted: boolean;
  role: string | null;
  pathname: string;
  isPartner?: boolean;
  defaultDashboard?: string;
}

export type AccessAction =
  | { action: "ALLOW" }
  | { action: "REDIRECT"; destination: string };

/**
 * Enforces the strict 9-point account lifecycle & onboarding access decision matrix.
 */
export function resolveAccountAccess({
  isAuthenticated,
  isRegistered,
  accountStatus,
  onboardingCompleted,
  role,
  pathname,
  isPartner,
  defaultDashboard,
}: AccessDecisionParams): AccessAction {
  // Redirect old full-screen status routes to landing page modal triggers
  if (
    pathname === "/auth/pending" ||
    pathname === "/auth/rejected" ||
    pathname === "/auth/suspended"
  ) {
    const statusParam = pathname.split("/").pop();
    return { action: "REDIRECT", destination: `/?auth=${statusParam}` };
  }

  if (!isAuthenticated) {
    const protectedPrefixes = ["/student", "/aspirant", "/expert", "/admin", "/partner", "/onboarding"];
    const isProtected = protectedPrefixes.some((prefix) => pathname.startsWith(prefix));
    if (isProtected) {
      return { action: "REDIRECT", destination: "/" };
    }
    return { action: "ALLOW" };
  }

  // Exempt auth callbacks, static assets, and dev endpoints
  if (
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/dev") ||
    pathname.includes(".")
  ) {
    return { action: "ALLOW" };
  }

  // Identity Verified but Registration Incomplete
  if (!isRegistered) {
    if (pathname === "/") {
      return { action: "ALLOW" };
    }
    return { action: "REDIRECT", destination: "/" };
  }

  // Status-based Routing Logic
  if (accountStatus === "pending") {
    if (pathname === "/") {
      return { action: "ALLOW" };
    }
    return { action: "REDIRECT", destination: "/?auth=pending" };
  }

  if (accountStatus === "rejected") {
    if (pathname === "/") {
      return { action: "ALLOW" };
    }
    return { action: "REDIRECT", destination: "/?auth=rejected" };
  }

  if (accountStatus === "suspended" || accountStatus === "blocked") {
    if (pathname === "/") {
      return { action: "ALLOW" };
    }
    return { action: "REDIRECT", destination: "/?auth=suspended" };
  }

  if (accountStatus === "deleted") {
    return { action: "REDIRECT", destination: "/" };
  }

  // Approved or Active Account Routing
  if (accountStatus === "approved" || accountStatus === "active") {
    // If role is temporarily unresolved (transparent refresh underway in SSR),
    // allow the request to proceed so server components / client can hydrate deterministically.
    // DO NOT trigger an arbitrary student fallback!
    if (!role) {
      return { action: "ALLOW" };
    }

    const activeRole = role;
    const activeFallbackDestination =
      activeRole === "partner" || (defaultDashboard === "partner" && activeRole === "partner")
        ? "/partner"
        : `/${activeRole}/dashboard`;

    // Admins bypass onboarding requirements completely
    if (activeRole !== "admin" && !onboardingCompleted) {
      if (pathname !== "/onboarding") {
        return { action: "REDIRECT", destination: "/onboarding" };
      }
      return { action: "ALLOW" };
    }

    // If onboarding is completed and user attempts to visit onboarding or status screens
    if (
      pathname === "/onboarding" ||
      pathname.startsWith("/auth/pending") ||
      pathname.startsWith("/auth/rejected") ||
      pathname.startsWith("/auth/suspended")
    ) {
      return { action: "REDIRECT", destination: activeFallbackDestination };
    }

    // Enforce role-based prefix check:
    // Only redirect if the user is visiting a dashboard prefix of another role
    const rolePrefixes = ["/student", "/aspirant", "/expert", "/admin"];
    const targetRolePrefix = rolePrefixes.find((prefix) => pathname.startsWith(prefix));
    if (targetRolePrefix && !pathname.startsWith(`/${activeRole}`)) {
      return { action: "REDIRECT", destination: activeFallbackDestination };
    }

    // Enforce partner prefix check: non-partners (or inactive partners) cannot access /partner routes
    if (pathname.startsWith("/partner") && !isPartner) {
      if (activeRole === "partner") {
        return { action: "REDIRECT", destination: "/" };
      }
      return { action: "REDIRECT", destination: `/${activeRole}/dashboard` };
    }
  }

  return { action: "ALLOW" };
}

