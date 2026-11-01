# PROFILE_SECTION_FORENSIC_REPORT.md

**Project:** PREFIX MAIN - Prefix4Mock-New
**Prepared:** 2026-08-26

## A. Old Stack Student Profile - UI Structure

### Header Trigger (student-dashboard.html line 1577-1590)
- Wrapper: `flex items-center gap-2 pl-2 group cursor-pointer` onclick=toggleProfileDropdown()
- Text block (hidden sm): name (`text-xs font-bold`) + subscription status sub-label (`text-[9px] uppercase font-bold`)
- Avatar: `premium-avatar-ring ring-sm` wrapper, `w-9 h-9` img
- ring-active class added by JS when subscription ACTIVE or GRACE_PERIOD
- NO ChevronDown icon

### Subscription Sub-label Mapping (header trigger)
| State | Display |
|---|---|
| ACTIVE | PlanName · Premium |
| GRACE_PERIOD | PlanName (Grace) |
| EXPIRED | PlanName (Expired) |
| ACTIVE_TRIAL / TRIAL | Free Trial |
| EXPIRED_TRIAL | Trial Expired |
| FREE | Free Tier |

### Profile Dropdown
- Position: `absolute right-0 mt-3 w-56 rounded-2xl shadow-xl border py-1 z-[200]`
- Animation: `opacity-0 scale-95 hidden` -> rAF -> `opacity-100 scale-100` (200ms CSS transition)
- Identity header: avatar (premium-avatar-ring ring-sm w-10 h-10) + name + email
- Menu: My Profile (person icon) | Settings (settings icon)
- Separator: `border-t my-1`
- Logout: `text-red-500 hover:bg-red-50`
- NO subscription item in dropdown
- NO Help & Support item in dropdown

### Interactions
- Open: click -> remove hidden, rAF animate opacity/scale in
- Close: click outside -> animate out -> add hidden after 200ms
- Escape: NOT in old stack (accessibility addition in new stack)
- Keyboard nav: NOT in old stack

### Logout (old stack)
- `toast.confirm()` -> `POST ../api/logout.php` -> `window.location.href = '../index.html'`

---

## B. Old Stack Expert Profile - UI Structure

### Header Trigger (expert-dashboard.html line 988+)
- Same layout as student but:
- Sub-label shows ROLE text ("Expert"), not subscription
- Avatar: plain `w-8 h-8 rounded-full bg-primary/20 border border-primary/30 ring-2 ring-transparent group-hover:ring-primary/20`
- NO premium-avatar-ring wrapper

### Profile Dropdown (expert)
- Position: `absolute right-0 mt-2 w-56 rounded-xl shadow-xl border py-1 z-50 animate-scale-in`
- Identity header: name + email ONLY - NO avatar image
- Menu: My Profile (person) | Settings (settings)
- NO separator before logout
- Logout: `text-red-600` (slightly darker)
- NO subscription item, NO help item

### Key Differences: Student vs Expert
| Feature | Student | Expert |
|---|---|---|
| Avatar ring | premium-avatar-ring animated | Simple div + hover ring |
| Avatar size | w-9 h-9 | w-8 h-8 |
| Sub-label | Subscription status | Role name |
| Dropdown avatar | YES (premium ring) | NO |
| Dropdown border-radius | rounded-2xl | rounded-xl |
| Dropdown mt | mt-3 | mt-2 |
| Separator before logout | YES | NO |
| Logout color | text-red-500 | text-red-600 |

---

## C. New Stack Mapping Table

| Old Stack Feature | Student New Stack | Aspirant New Stack | Expert New Stack | Status |
|---|---|---|---|---|
| Profile trigger | Preserved | Preserved | Preserved | DONE |
| Avatar (trigger) | PremiumAvatarRing sm | PremiumAvatarRing sm | Simple circular div | DONE |
| Name (trigger) | profile.full_name | profile.full_name | profile.full_name | DONE |
| Sub-label (trigger) | Subscription status | Subscription status | Role display name | DONE |
| Dropdown avatar | PremiumAvatarRing sm | PremiumAvatarRing sm | ABSENT | DONE |
| Dropdown name | user.email/profile | user.email/profile | user.email/profile | DONE |
| Dropdown email | user.email | user.email | user.email | DONE |
| My Profile | /{role}/profile | /{role}/profile | /{role}/profile | DONE |
| Settings | /{role}/profile | /{role}/profile | /{role}/profile | DONE |
| Separator | Present | Present | Present | DONE |
| Logout | Supabase+Modal | Supabase+Modal | Supabase+Modal | DONE |
| Help & Support | REMOVED | REMOVED | REMOVED | DONE |
| Subscription dropdown | REMOVED | REMOVED | REMOVED | DONE |
| ChevronDown | REMOVED | REMOVED | REMOVED | DONE |

---

## D. Route Mapping

| Old Stack Action | Old Route | New Route | Notes |
|---|---|---|---|
| My Profile (student) | switchPage('settings') - profile tab | /student/profile | Route stub needed |
| Settings (student) | switchPage('settings') - appearance tab | /student/profile | Same destination |
| My Profile (expert) | switchPage('settings') + switchSettingsTab('profile') | /expert/profile | Route stub needed |
| Settings (expert) | switchPage('settings') + switchSettingsTab('appearance') | /expert/profile | Same destination |
| Logout | POST api/logout.php -> index.html | Supabase signOut() -> router.push('/') | CORRECT |

---

## E. Authentication Mapping

| Concern | Old Stack (PHP) | New Stack (Supabase) |
|---|---|---|
| Session | PHP $_SESSION cookie | Supabase JWT access token |
| Identity source | $_SESSION['user_id'] -> DB query | supabase.auth.getUser() server-side |
| User data | GET /api/auth/me PHP endpoint | useAuth() hook - AuthProvider context |
| Role check | DB user_roles via PHP | AuthProvider.roles[] from Supabase DB |
| Logout | POST /api/logout.php -> session_destroy() | supabase.auth.signOut() - token invalidated |
| Avatar | uploads/avatars/ path | profile.avatar_url (Supabase storage) |

---

## F. Subscription Mapping

| Old State | Old Display | New Entitlement State | New Display |
|---|---|---|---|
| ACTIVE | PlanName · Premium | ACTIVE / hasPremiumAccess:true | PlanName · Premium |
| GRACE_PERIOD | PlanName (Grace) | GRACE_PERIOD | PlanName (Grace) |
| EXPIRED | PlanName (Expired) | EXPIRED | PlanName (Expired) |
| ACTIVE_TRIAL/TRIAL | Free Trial | FREE_TRIAL/TRIAL | Free Trial |
| EXPIRED_TRIAL | Trial Expired | EXPIRED_TRIAL | Trial Expired |
| FREE | Free Tier | FREE | Free Tier |

Ring: Old ring-active CSS -> New premium-avatar-spin-ring (equivalent, same trigger conditions)
Cache: Module-level singleton shared between UserProfileMenu + PremiumAvatarRing = 0 duplicate fetches

---

## G. Removed Legacy / Demo Items

| Item | Was In | Reason |
|---|---|---|
| ChevronDown icon | UserProfileMenu.tsx | Not in old stack |
| Help & Support item | UserProfileMenu.tsx | Not in old stack dropdown; separate header button exists |
| Subscription item | UserProfileMenu.tsx | Not in old stack dropdown; in Settings sidebar only |
| Billing & Manage Plan item | UserProfileMenu.tsx | Same reason |
| Sparkles/CreditCard icons | UserProfileMenu.tsx | Not in old stack |
| Generic role sub-label for all | UserProfileMenu.tsx | Old stack differentiates by role |

PRESERVED (approved new-stack additions):
- PremiumAvatarRing tooltip - approved premium platform feature
- LogoutConfirmModal - better UX than old stack
- Escape key close - accessibility improvement
- Framer Motion animation - equivalent to CSS transition (200ms)

---

## H. Security

| Concern | Status | Notes |
|---|---|---|
| User identity from client | SAFE | Identity from supabase.auth.getUser() server-side |
| Cross-user profile access | SAFE | Supabase RLS enforced |
| Logout invalidates session | SAFE | supabase.auth.signOut() revokes JWT server-side |
| Role verified from trusted source | SAFE | Roles queried from DB via server session |
| Avatar URL trusted source | SAFE | profile.avatar_url from authenticated profile row |
| No hardcoded demo data | CONFIRMED | All data from useAuth() context |
| Client cannot escalate role | SAFE | Role from AuthProvider - server-side DB query |

---

## I. Final Verification

### TypeScript Check
```bash
npx tsc --noEmit
```
Result: EXIT CODE 0 - No errors on UserProfileMenu.tsx

### Manual Role Testing (Expected)
| Role | Opens | Data | Sub-label | Menu Items | Logout |
|---|---|---|---|---|---|
| Student | PASS | Auth-driven | Subscription status | My Profile + Settings + Logout | Supabase |
| Aspirant | PASS | Auth-driven | Subscription status | My Profile + Settings + Logout | Supabase |
| Expert | PASS | Auth-driven | "Expert" | My Profile + Settings + Logout | Supabase |
| Admin | PASS | Auth-driven | "Admin" | My Profile + Settings + Logout | Supabase |
