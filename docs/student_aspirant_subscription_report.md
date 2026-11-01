# NEW STACK PLATFORM: STUDENT & ASPIRANT SUBSCRIPTION ECOSYSTEM REPORT

This report provides a detailed breakdown of the UI design, interactive features, front-end modules, and underlying backend services that power the subscription and billing lifecycle for Student and Aspirant dashboards in the new Next.js platform.

---

## 1. USER INTERFACE (UI) & VISUAL DESIGN

The Student and Aspirant dashboards share a premium, highly responsive billing center located at `/student/billing` and `/aspirant/billing` respectively.

### 1.1 Page Structure & Layout
* **Dashboard Container Wrapping**: Wrapped inside Next.js `<PageContainer>` to align with the core header search bars and side navigation. The UI expands smoothly, adapting to the sidebar’s collapsed or expanded states.
* **Responsive 2-Column Grid Layout**:
  * **Left Column (Current Plan Overview)**: Displays the active subscription’s key details: badge (Free vs Premium), plan name, expiry date, days remaining counter (using a dynamic progress bar), equivalent monthly cost, and auto-renewal mandates.
  * **Right Column (Tenure Pricing Glider & Plan Selection)**: Displays plan options and a premium slider to choose subscription periods.
* **Billing History Ledger**: Tab-separated panel displaying past transactions, gateway names, receipt details, tax inclusive percentages, and download sheets for invoice PDFs.

### 1.2 Premium Micro-Animations & Interactivity
* **Glider Tenure Switcher**: A segmented control representing 5 durations (`1m`, `3m`, `6m`, `12m`, `lifetime`). Moving selection triggers a smooth transition slide animation:
  `transition-all duration-300 ease-in-out`
  The glider capsule calculates its left alignment offset dynamically matching the 5 buttons (20% each) to avoid offsets.
* **GST Breakdown Drawer**: Displays the breakdown details of inclusive taxes (18% pre-tax base cost and GST share) dynamically computed relative to selected plan prices.
* **Interactive Modal Popups**: Three custom floating panels are built with glassmorphic styles:
  1. **Update Payment Modal**: Supports switching between Credit Card fields and UPI Auto-pay VPA inputs with secure trust marks.
  2. **Renew Early Modal**: Displays current expiration metrics and renewal packages.
  3. **Auto-Pay Toggle Preference**: Toggle switch that displays success messages (when active) or disable warnings (when turned off).

---

## 2. FUNCTIONAL CLIENT MECHANISMS

The billing UI links directly with backend APIs to ensure real-time updates and checkout processing:

### 2.1 Active Sandbox State Switcher
For developers and testing purposes, a sandbox selector toggles states dynamically:
* **Free Profile Mock**: Simulates basic user status showing "Free Plan" name, 0 remaining days, inactive auto-renewal, and ₹0 base values.
* **Premium Profile Mock**: Simulates paid active license displaying plan names, 245 remaining days, auto-renewal status, and Visa card details.

### 2.2 Dynamic Checkout Pipeline
When clicking the "Buy Now" or "Extend Plan" actions:
1. Client requests coupon verification (`POST /api/subscription/validate-coupon`).
2. Computes the base values, discount offsets, and proration credit parameters.
3. Server enforces plan duration checks.
4. Triggers order creation request (`POST /api/subscription/create-order`).
5. Opens Razorpay's checkout modal if payment is required (net amount > ₹0).
6. Calls verification API (`POST /api/subscription/verify-payment`) with HMAC signature headers to validate transactions and activate mock access permissions.

---

## 3. BACKEND SERVICES & SERVER-SIDE RULES

The underlying architecture relies on Supabase PostgreSQL tables and secure Next.js route layers.

### 3.1 Strict Security Rules
* **Downgrade Gate Enforcements**: The server checks the `tier_rank` and `duration_type` properties. Upgrading to higher tiers (e.g. standard to premium) is permitted, but downgrading to shorter durations or lower ranks is blocked with structured error response codes.
* **Early Renewal Constraint**: Early subscription extensions are allowed only if the active license has $\le 30$ days of validity left. The new ends_at timestamp is pushed forward starting from the previous ends_at date.
* **Proration Cash-Credit Calculations**: Computes the unused validity days and offsets their value against upgrade order costs. 

### 3.2 Webhook verification & Idempotency
* **Raw Body HMAC Check**: Webhook handler (`/api/webhooks/razorpay`) verifies payload signatures against `RAZORPAY_WEBHOOK_SECRET` using raw request bytes.
* **Webhook Event Log**: Events are logged in `razorpay_webhook_events` to block duplicated payment captures, double invoice logs, and double duration extensions.

### 3.3 Database Indexing & Access Isolation (RLS)
* Compound indexes are applied on user IDs, status fields, and payment references.
* Row-Level Security ensures normal users can query only their own invoices and payment records.

### 3.4 Scheduled Cron Routines
Executed daily by Supabase `pg_cron` jobs:
* **Daily Expiration Checker**: Transitions expired status to pending.
* **Grace Period Resolver**: Converts status to expired after 3 grace days and revokes permissions.
* **Expiration alerts**: Sends renewal emails through NodeMailer templates.
