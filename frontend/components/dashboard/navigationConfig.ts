import {
  LayoutDashboard,
  BookOpen,
  BarChart3,
  Bookmark,
  User,
  Calendar,
  CreditCard,
  PlusCircle,
  FolderKanban,
  Users,
  GraduationCap,
  TrendingUp,
  Settings,
  FileText,
  Trophy,
  Megaphone,
  MoreHorizontal,
  Library,
  HelpCircle,
  Layers,
  Compass,
  Briefcase,
  Handshake,
  Share2,
  Ticket,
  UserCheck,
  ReceiptText,
  Wallet,
  Coins,
} from "lucide-react";

export type UserRole = "student" | "aspirant" | "expert" | "admin";
export type DashboardNavigationRole = UserRole | "partner";

export interface DashboardNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<any>;
  roles?: DashboardNavigationRole[];
  section?: "main" | "secondary" | string;
  badge?: string;
  animateClass?: string;
}

export const dashboardNavigation: DashboardNavItem[] = [
  // Student items
  {
    label: "Overview",
    href: "/student/dashboard",
    icon: LayoutDashboard,
    roles: ["student"],
    section: "main"
  },
  {
    label: "Test Hub / Mocks",
    href: "/student/mocks",
    icon: BookOpen,
    roles: ["student"],
    section: "main",
    badge: "New"
  },
  {
    label: "Leaderboard",
    href: "/student/leaderboard",
    icon: Trophy,
    roles: ["student"],
    section: "main"
  },
  {
    label: "Performance",
    href: "/student/performance",
    icon: BarChart3,
    roles: ["student"],
    section: "main"
  },
  {
    label: "Bookmarks",
    href: "/student/bookmarks",
    icon: Bookmark,
    roles: ["student"],
    section: "main"
  },
  {
    label: "Announcements",
    href: "/student/announcements",
    icon: Megaphone,
    roles: ["student"],
    section: "main"
  },
  {
    label: "Opportunities",
    href: "/student/opportunities",
    icon: Briefcase,
    roles: ["student"],
    section: "main",
    badge: "New"
  },
  {
    label: "Library",
    href: "/student/library",
    icon: Library,
    roles: ["student"],
    section: "main"
  },
  {
    label: "Profile Settings",
    href: "/student/profile",
    icon: User,
    roles: ["student"],
    section: "secondary"
  },
  {
    label: "Subscriptions",
    href: "/student/billing",
    icon: CreditCard,
    roles: ["student"],
    section: "secondary"
  },


  // Aspirant items
  {
    label: "Overview",
    href: "/aspirant/dashboard",
    icon: LayoutDashboard,
    roles: ["aspirant"],
    section: "main"
  },
  {
    label: "Test Hub / Mocks",
    href: "/aspirant/mocks",
    icon: BookOpen,
    roles: ["aspirant"],
    section: "main",
    badge: "Live"
  },
  {
    label: "Study Roadmaps",
    href: "/aspirant/roadmaps",
    icon: Compass,
    roles: ["aspirant"],
    section: "main"
  },
  {
    label: "Mock Calendar",
    href: "/aspirant/calendar",
    icon: Calendar,
    roles: ["aspirant"],
    section: "main"
  },
  {
    label: "Leaderboard",
    href: "/aspirant/leaderboard",
    icon: Trophy,
    roles: ["aspirant"],
    section: "main"
  },
  {
    label: "Performance",
    href: "/aspirant/performance",
    icon: BarChart3,
    roles: ["aspirant"],
    section: "main"
  },
  {
    label: "Announcements",
    href: "/aspirant/announcements",
    icon: Megaphone,
    roles: ["aspirant"],
    section: "main"
  },
  {
    label: "Opportunities",
    href: "/aspirant/opportunities",
    icon: Briefcase,
    roles: ["aspirant"],
    section: "main",
    badge: "New"
  },
  {
    label: "Subscriptions",
    href: "/aspirant/billing",
    icon: CreditCard,
    roles: ["aspirant"],
    section: "secondary"
  },
  {
    label: "Library",
    href: "/aspirant/library",
    icon: Library,
    roles: ["aspirant"],
    section: "main"
  },
  {
    label: "Profile Settings",
    href: "/aspirant/profile",
    icon: User,
    roles: ["aspirant"],
    section: "secondary"
  },

  // Expert items
  {
    label: "Overview",
    href: "/expert/dashboard",
    icon: LayoutDashboard,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Live Session Studio",
    href: "/expert/mocks",
    icon: BookOpen,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Question Builder",
    href: "/expert/question-builder",
    icon: PlusCircle,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Mock Scheduler",
    href: "/expert/scheduler",
    icon: Calendar,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Question Bank",
    href: "/expert/questions",
    icon: HelpCircle,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Mock Submission Buckets",
    href: "/expert/mock-buckets",
    icon: Layers,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Analytics",
    href: "/expert/analytics",
    icon: BarChart3,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Announcements",
    href: "/expert/announcements",
    icon: Megaphone,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Library",
    href: "/expert/library",
    icon: Library,
    roles: ["expert"],
    section: "main"
  },
  {
    label: "Profile Settings",
    href: "/expert/profile",
    icon: User,
    roles: ["expert"],
    section: "secondary"
  },
  {
    label: "Subscriptions",
    href: "/expert/billing",
    icon: CreditCard,
    roles: ["expert"],
    section: "secondary"
  },

  // Admin items
  {
    label: "Dashboard",
    href: "/admin/dashboard",
    icon: LayoutDashboard,
    roles: ["admin"],
    section: "main",
    animateClass: "group-hover:animate-kpi-float"
  },
  {
    label: "User Management",
    href: "/admin/users",
    icon: Users,
    roles: ["admin"],
    section: "main",
    animateClass: "group-hover:animate-kpi-pulse"
  },
  {
    label: "Question Bank",
    href: "/admin/questions",
    icon: BookOpen,
    roles: ["admin"],
    section: "main",
    animateClass: "group-hover:animate-kpi-float"
  },
  {
    label: "Leaderboard",
    href: "/admin/leaderboard",
    icon: Trophy,
    roles: ["admin"],
    section: "main",
    animateClass: "group-hover:animate-kpi-pulse"
  },
  {
    label: "Live Session Analytics",
    href: "/admin/mocks",
    icon: BarChart3,
    roles: ["admin"],
    section: "main",
    animateClass: "group-hover:animate-kpi-heartbeat"
  },
  {
    label: "Library",
    href: "/admin/library",
    icon: Library,
    roles: ["admin"],
    section: "main",
    animateClass: "group-hover:animate-kpi-float"
  },
  {
    label: "Announcement",
    href: "/admin/announcements",
    icon: Megaphone,
    roles: ["admin"],
    section: "main",
    animateClass: "group-hover:animate-kpi-pulse"
  },
  {
    label: "More",
    href: "/admin/more",
    icon: MoreHorizontal,
    roles: ["admin"],
    section: "main",
    animateClass: "group-hover:animate-kpi-pulse"
  },
  {
    label: "System Settings",
    href: "/admin/system",
    icon: Settings,
    roles: ["admin"],
    section: "secondary",
    animateClass: "group-hover:animate-[spin_4s_linear_infinite]"
  },
  {
    label: "Profile Settings",
    href: "/admin/profile",
    icon: User,
    roles: ["admin"],
    section: "secondary",
    animateClass: "group-hover:animate-kpi-pulse"
  },

  // Partner Workspace items
  {
    label: "Overview",
    href: "/partner",
    icon: LayoutDashboard,
    roles: ["partner"],
    section: "main",
  },
  {
    label: "Referrals",
    href: "/partner?tab=referrals",
    icon: Share2,
    roles: ["partner"],
    section: "main",
  },
  {
    label: "Coupons",
    href: "/partner?tab=coupons",
    icon: Ticket,
    roles: ["partner"],
    section: "main",
  },
  {
    label: "Performance",
    href: "/partner?tab=performance",
    icon: BarChart3,
    roles: ["partner"],
    section: "main",
  },
  {
    label: "Earnings Ledger",
    href: "/partner?tab=earnings",
    icon: ReceiptText,
    roles: ["partner"],
    section: "main",
  },
  {
    label: "Profile & Security",
    href: "/partner?tab=profile",
    icon: UserCheck,
    roles: ["partner"],
    section: "secondary",
  },
];

export const getNavigationConfig = (role: string): DashboardNavItem[] => {
  const normRole = role.toLowerCase() as DashboardNavigationRole;
  return dashboardNavigation.filter((item) =>
    !item.roles || item.roles.includes(normRole)
  );
};

const ADMIN_MORE_SUBROUTE_PREFIXES = [
  "/admin/more",
  "/admin/coupons",
  "/admin/subscriptions",
  "/admin/content",
  "/admin/wallet",
  "/admin/partners",
  "/admin/roadmaps",
  "/admin/taxonomy",
  "/admin/drivers",
  "/admin/financial-operations",
];

export interface AdminMoreSubNavItem {
  label: string;
  href: string;
  icon: any;
}

export const ADMIN_MORE_SUBNAV_ITEMS: AdminMoreSubNavItem[] = [
  { label: "Coupon Management", href: "/admin/coupons", icon: Ticket },
  { label: "Subscriptions", href: "/admin/more?tab=subscriptions", icon: CreditCard },
  { label: "School Management", href: "/admin/content", icon: FileText },
  { label: "Wallet", href: "/admin/wallet", icon: Wallet },
  { label: "Study Roadmaps", href: "/admin/roadmaps", icon: Compass },
  { label: "Partner Management", href: "/admin/partners", icon: Handshake },
  { label: "Financial Controls", href: "/admin/more?tab=financial-controls", icon: Coins },
];

export function isDashboardNavItemActive(
  pathname: string,
  searchQueryString: string,
  href: string
): boolean {
  const [hrefPath, hrefQuery] = href.split("?");
  if (hrefQuery) {
    if (pathname !== hrefPath) return false;
    const currentParams = new URLSearchParams(searchQueryString);
    const targetParams = new URLSearchParams(hrefQuery);
    for (const [key, val] of targetParams.entries()) {
      if (currentParams.get(key) !== val) return false;
    }
    return true;
  }

  if (hrefPath === "/partner") {
    if (pathname !== "/partner") return false;
    const currentTab = new URLSearchParams(searchQueryString).get("tab");
    return !currentTab || currentTab === "overview";
  }

  if (hrefPath === "/admin/more") {
    return ADMIN_MORE_SUBROUTE_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
    );
  }

  return pathname === hrefPath || pathname.startsWith(hrefPath + "/");
}
