# Dashboard Foundation Implementation Plan

This document outlines the architecture, layout structure, security access model, state indicators, and file directory mapping for the Prefix4Mock-New Dashboard Foundation.

---

## 1. Directory Structure & Key Files

The Dashboard Foundation is structured around shared components, role-specific layouts, and page shells:

```text
Prefix4Mock-New/
├── app/
│   ├── student/
│   │   ├── layout.tsx          # Client RoleGuard + Shared Shell
│   │   └── dashboard/
│   │       └── page.tsx        # Student Dashboard Page Shell
│   ├── aspirant/
│   │   ├── layout.tsx          # Client RoleGuard + Shared Shell
│   │   └── dashboard/
│   │       └── page.tsx        # Aspirant Dashboard Page Shell
│   ├── expert/
│   │   ├── layout.tsx          # Client RoleGuard + Shared Shell
│   │   └── dashboard/
│   │       └── page.tsx        # Expert Dashboard Page Shell
│   └── admin/
│       ├── layout.tsx          # Client RoleGuard + Shared Shell
│       └── dashboard/
│           └── page.tsx        # Admin Dashboard Page Shell
├── components/
│   └── dashboard/
│       ├── navigationConfig.ts # Role menu mappings and badges
│       ├── RoleGuard.tsx       # Client-side authorization & layout skeleton
│       ├── layout/
│       │   └── DashboardShell.tsx # Layout layout with Sidebar/Header
│       ├── sidebar/
│       │   └── Sidebar.tsx     # Desktop Collapsible Sidebar
│       ├── header/
│       │   ├── Header.tsx      # Top nav bar with title & actions
│       │   ├── ThemeSwitcher.tsx # Animated Sun/Moon theme toggler
│       │   ├── ProfileMenu.tsx # Profile menu + Logout confirmation trigger
│       │   └── NotificationCenter.tsx # Bell dropdown with states
│       └── shared/
│           ├── DashboardSkeletons.tsx # Stats cards, tables, & chart shimmers
│           ├── EmptyState.tsx   # Custom visual for empty data grids
│           └── ErrorState.tsx   # Custom visual with retry buttons
```

---

## 2. Redirection & Role Authorization

Dashboard authorization relies on a dual-layer strategy:
1. **Server-Side Protection:** Managed by `middleware.ts` which intercepts all requests to `/student`, `/aspirant`, `/expert`, and `/admin`. It decodes the session, queries the user's role and onboarding status from the database, and performs redirection.
2. **Client-Side Protection:** Managed by `RoleGuard.tsx` which wraps each role-based path. If a user tries to access a path that doesn't match their role, the client-side router instantly redirects them to their correct dashboard prefix, avoiding rendering unauthorized UI.

---

## 3. Visual Identity & Theme Support

- **Dark Mode first:** Preserves the Prefix4Mock dark aesthetic (deep navy backgrounds, indigo-violet accents, glassmorphic menus).
- **Light Mode support:** Styled using `oklch` theme tokens (clean slate backgrounds, subtle card boundaries, high contrast text).
- Theme preferences are stored in `localStorage` under the key `theme`.
- **Hydration Mismatch Prevention:** Uses an inline script in `<head>` to add/remove the `.dark` class before React mounts, avoiding Flash of Unstyled Content (FOUC). `ThemeProvider` mounts with server states and resolves browser preferences afterwards.

---

## 4. UI States & Indicators

Every dashboard widget and page layout is designed to handle four critical states:
1. **Loading:** Renders animated shimmers for statistics, list views, and page layouts.
2. **Success:** Renders the populated UI with interactive actions.
3. **Empty:** Renders a clean icon, descriptive instructions, and a primary CTA.
4. **Error:** Renders a warning card, error description, and a retry action button.
