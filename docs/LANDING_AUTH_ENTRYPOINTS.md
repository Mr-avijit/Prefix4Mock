# Landing Page Authentication Entry Points

This document maps all authentication entry points, CTA buttons, and interactive links on the `Prefix4Mock` landing page to their corresponding action/protection logic.

| Location | Element / CTA | Public / Protected | Action / Handler |
| :--- | :--- | :--- | :--- |
| **Navbar (Desktop)** | "Login" Button | Auth Action | Opens `AuthModal` in `"signin"` mode |
| **Navbar (Mobile)** | "Login" Button | Auth Action | Opens `AuthModal` in `"signin"` mode |
| **Hero Section** | "Begin Evaluation" | Protected Action | Routed via centralized `handleProtectedAction(dashboard)` |
| **Hero Section** | "Explore Exams" | Public | Normal anchor scroll to `#exams` section |
| **Live Mocks Section** | "Attempt Now" Cards | Protected Action | Routed via centralized `handleProtectedAction(dashboard)` |
| **How It Works Section** | "Start Free Today" | Auth Action | Opens `AuthModal` in `"signup"` mode |
| **Features Section** | "Explore All Features" | Auth Action | Opens `AuthModal` in `"signup"` mode |
| **Pricing Section** | "Start Prep" Buttons | Protected Action | Routed via centralized `handleProtectedAction(dashboard)` |
| **Final CTA Section** | "Get Started Free" | Protected Action | Routed via centralized `handleProtectedAction(dashboard, "signup")` |

---

## Centralized Routing Architecture (`useAuthGate`)

Instead of duplicating the authentication checks and redirection lifecycles in multiple components, all protected actions are routed through the `useAuthGate` hook (`hooks/useAuthGate.ts`):

1. **Unauthenticated:** Triggers the shared `AuthModal` in `"signin"` (or `"signup"`) mode.
2. **Unregistered Authenticated:** Triggers the shared `AuthModal` in `"signup"` mode to resume profile creation.
3. **Pending Approval:** Automatically triggers the "Pending Admin Approval" screen in the modal.
4. **Rejected / Suspended:** Automatically displays the corresponding blocked screen in the modal.
5. **Approved (Onboarding Incomplete):** Redirects to `/onboarding`.
6. **Approved (Active):** Proceeds to the intended `destination` dashboard.
