# Legacy Reference Guide — PREFIX MOCK TEST

This guide outlines the structure, files, and core patterns that can be read from the read-only sibling project `Prefix-Mock Test` for rebuilding the modern platform inside `Prefix 4 Mock New`.

---

## 1. Safety Boundary (Absolute Rule)
> [!IMPORTANT]
> The legacy project `Prefix-Mock Test` is **READ-ONLY**.
> Under no circumstances should you edit, rename, move, delete, or commit files in `Prefix-Mock Test`.

---

## 2. Key Pages & Refactored Views (Legacy Path Reference)

### 2.1 Public Landing Page
* **Legacy file**: `Prefix-Mock Test/index.html` (along with `Prefix-Mock Test/assets/` files)
* **Key Features**:
  * Navigation bar (Sticky, dark overlay, logo links, login modal trigger).
  * Hero Section (Welcome slogan, primary gold button CTA, background image overlays).
  * Exam Explorer / Cards (Lists exam categories and mock test statistics).
  * Feature grids & pricing plans.
  * Register / Login Popup modals.

### 2.2 Student Dashboard
* **Legacy files**:
  * `Prefix-Mock Test/student_dashboard/student-dashboard.html`
  * `Prefix-Mock Test/student_dashboard/performance-dashboard.html`
  * `Prefix-Mock Test/student_dashboard/mock-test.html`
* **Key Features**:
  * Left sidebar navigation (Dashboard, Test Hub, Bookmark, Analytics, Profile).
  * Performance charts (visualizing scores per subject, progress trend lines).
  * Exam runner interface (question card, timer, options select, flag for review, submit flow).

### 2.3 Aspirant Dashboard
* **Legacy files**:
  * Linked to legacy student endpoints but with distinct payment/subscription limits.
  * Checked by subscription rules in database configurations.

### 2.4 Expert Dashboard
* **Legacy files**:
  * `Prefix-Mock Test/expert_dashboard/expert-dashboard.html`
  * `Prefix-Mock Test/assets/js/mock-builder-engine.js` (Mock Scheduler UI logic)
  * `Prefix-Mock Test/assets/js/universal-qbank.js` (Question bank browser)
  * `Prefix-Mock Test/assets/js/question-content-engine.js` (Question authoring builder)
* **Key Features**:
  * Dashboard summaries (total questions written, review approvals, active mocks scheduled).
  * Question Builder (Form for title, description, category, four options, correct answer, explanation).
  * Mock Scheduler (Wizard/Form specifying mock name, date/time window, negative marks configuration, security switches).

### 2.5 Admin Control Room
* **Legacy files**:
  * `Prefix-Mock Test/admin_dashboard/admin-dashboard.html`
  * `Prefix-Mock Test/admin_dashboard/control-room.html`
  * `Prefix-Mock Test/admin_dashboard/coupon-management.html`
  * `Prefix-Mock Test/admin_dashboard/subscription-control.html`
* **Key Features**:
  * User Management: Datatables of Students, Aspirants, and Experts with status actions (pencil/trash icons, active status toggle switches).
  * Taxonomy Management: Hierarchical category tree builder (Boards -> Classes -> Subjects -> Chapters).
  * Mocks Review Queue: Approval/rejection workflows for Expert submitted tests.
  * System Control & Infrastructure Health monitoring logs.

---

## 3. Database & API Endpoints Reference
Although database work is deferred during this UI foundation phase, refer to:
* **Relational Schema**: `Prefix-Mock Test/sql/complete_schema.sql` (specifies tables, columns, indexes, and constraints).
* **PHP Services**: `Prefix-Mock Test/includes/` and `Prefix-Mock Test/api/` for reference of how actions map to server requests.

---

## 4. Visual Comparison Method
* Compare layouts by running local servers of both (port alignment) and checking responsiveness:
  * **Legacy**: `http://localhost/Prefix-MockTest/index.html`
  * **New Project**: `http://localhost:3000` (Next.js local server)
* Run responsive audits at: 320px, 375px, 768px, 1024px, 1440px.
* Verify typography and transitions match the **Liquid Glass** guidelines (400-600ms transitions, glass background blurs, etc.) with consistent Lucide icons.
