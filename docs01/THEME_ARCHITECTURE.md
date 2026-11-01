# Theme Architecture Documentation

This document describes the unified Theme Architecture for the Prefix4Mock-New application, detailing the hydration strategy, single source of truth context, cross-tab synchronization, and theme compliance inside form components and modals.

---

## 1. Theme Source of Truth

The theme preference is driven by a single React context: the `ThemeContext`. This ensures that all components consume the identical, shared theme state rather than managing separate, duplicate state instances.

## 2. Theme Provider

The `ThemeProvider` component (defined in [ThemeProvider.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/shared/ThemeProvider.tsx)) is the wrapper that exposes the theme context to the application tree. It provides the following properties:
* `theme`: Current active theme value (`"light"` or `"dark"`).
* `setTheme(theme)`: Sets the theme to a specific value.
* `toggleTheme()`: Toggles between light and dark modes.

## 3. Theme State

* **Default Server State:** `"dark"` (matches the server rendering fallback to prevent hydration mismatch).
* **Resolved State:** Determined after mounting on the client using a standard React lifecycle (`useEffect`), falling back to local storage preferences or browser media query matches.

## 4. Persistence Mechanism

* Preferred theme selections are persisted in the browser's local storage (`localStorage`).
* Reading from `localStorage` is deferred to `componentDidMount` (via `useEffect`) to prevent any Next.js Server Side Rendering (SSR) crashes or runtime evaluation errors on the server.

## 5. LocalStorage Key

* The established persistent key is **`theme`**.
* Persisted values are limited to: `"dark"` and `"light"`.

## 6. Root `<html>` Strategy

* The `RootLayout` in [layout.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/app/layout.tsx) renders the `<html>` element.
* It uses the `suppressHydrationWarning` attribute. This is necessary because we run a synchronous inline script inside `<head>` to toggle the `.dark` class before React hydration executes, causing the real DOM attributes to mismatch React's static VDOM expectations temporarily during hydration.

## 7. Hydration Strategy (FOUC Prevention)

1. **Inline script in `<head>`:**
   ```javascript
   (function() {
     try {
       const savedTheme = localStorage.getItem('theme');
       const isDark = savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches);
       if (isDark) {
         document.documentElement.classList.add('dark');
       } else {
         document.documentElement.classList.remove('dark');
       }
     } catch (_) {}
   })();
   ```
   This script runs blockingly in the document head before the page body loads, eliminating any Flash of Unstyled Content (FOUC).
2. **Delayed React State Sync:**
   The `ThemeProvider` mounts with a default state matching the server render, preventing React hydration mismatch, and then resolves the theme setting after hydration.

## 8. Navbar Integration

* The `Navbar` (in [Navbar.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/Navbar.tsx)) calls the global `useTheme()` hook to retrieve and toggle the theme.
* All redundant local storage calls, direct `document.documentElement` manipulation, and theme synchronization event listeners have been removed from the Navbar.

## 9. AuthModal Integration

* The `AuthModal` (in [AuthModal.tsx](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/components/landing/AuthModal.tsx)) dynamically responds to Tailwind's dark utility classes (e.g. `dark:bg-slate-900 border-border dark:border-slate-800`).
* The modal contains zero custom JavaScript state listeners or inline storage queries for styling. It adapts instantly to the class change on the `<html>` tag whenever the user toggles the theme in the Navbar.

## 10. Light Theme Aesthetics

* **Surface Backgrounds:** Clean, premium light white and soft gray gradients (`bg-card`, `bg-background`).
* **Borders:** Premium subtle borders (`border-border/90` and `border-indigo-100`).
* **Text Contrast:** High contrast text labels (`text-slate-900` or `text-foreground`).
* **Form Inputs:** Input backgrounds use a slightly translucent white/gray (`bg-background/60` or `bg-slate-50`) with slate boundaries.

## 11. Dark Theme Aesthetics

* Fully preserves the established, high-fidelity Prefix4Mock dark aesthetic with neon overlays, deep purple-blue backdrops, and translucent slate inputs.

## 12. Responsive Behavior

* On mobile breakpoints (`< 768px`), the AuthModal spans `100dvh` (full page experience).
* Spacing, header, and input fields scale dynamically with Tailwind responsive breakpoints (`sm:`, `md:`, `lg:`).

## 13. Verification & Compliance

* Validated type-safe with `npx tsc --noEmit`.
* Next.js production build (`npm run build`) completed successfully with zero hydration or route warnings.
