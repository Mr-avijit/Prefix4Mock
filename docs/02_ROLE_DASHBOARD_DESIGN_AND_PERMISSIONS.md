# PREFIX4MOCK
# ROLE DASHBOARD DESIGN & PERMISSIONS SPECIFICATION

Version: 1.0
Status: Architecture Specification
Project: Prefix4Mock
Frontend: Next.js + React + TypeScript
Backend/Data Platform: Supabase
Database: PostgreSQL
Primary Roles: STUDENT, ASPIRANT, EXPERT, ADMIN

---

# 1. DOCUMENT PURPOSE

This document defines the complete role-based dashboard architecture,
dashboard modules, navigation structure, permissions, authorization rules,
and user-access boundaries for the Prefix4Mock platform.

This document is a CORE ARCHITECTURE CONTRACT.

The following must be derived from this document:

- Dashboard structure
- Sidebar navigation
- Role-based visibility
- Feature access
- API authorization
- Database RLS strategy
- Route protection
- User permissions
- Expert content ownership
- Admin control boundaries

The platform contains four primary user roles:

1. STUDENT
2. ASPIRANT
3. EXPERT
4. ADMIN

---

# 2. CORE ARCHITECTURE PRINCIPLE

Prefix4Mock must use:

RBAC + Ownership + Supabase RLS

Authorization must NOT depend only on frontend UI visibility.

The security model must have three layers:

Frontend Permission
        +
Server/API Authorization
        +
Database Row Level Security

Example:

A button hidden from a Student is NOT considered security.

The API must also reject unauthorized requests.

The database RLS policy must also prevent unauthorized data access.

---

# 3. PRIMARY USER ROLES

## 3.1 STUDENT

A Student is a learner primarily preparing through:

- school-level education
- board examinations
- academic subjects
- structured mock tests
- performance tracking

Student access is primarily learning and test oriented.

---

## 3.2 ASPIRANT

An Aspirant is a competitive-exam preparation user.

Aspirants may prepare for:

- Government examinations
- Entrance examinations
- Job examinations
- Competitive examinations
- Professional examinations

Aspirant functionality is broader than Student functionality and may include
multiple exam categories and preparation targets.

---

## 3.3 EXPERT

An Expert is a verified content creator / educator / subject specialist.

Experts can:

- create questions
- manage question banks
- build mock tests
- schedule mocks
- publish approved content
- review performance analytics
- manage their own educational content

Experts must NOT automatically have administrative privileges.

---

## 3.4 ADMIN

Admin is the platform-level management role.

Admin controls:

- users
- experts
- taxonomy
- questions
- mocks
- platform content
- subscriptions
- payments
- announcements
- reports
- system configuration
- security/audit information

Admin access must still respect destructive-action safeguards.

---

# 4. ROLE HIERARCHY

The roles are NOT inheritance-based.

Meaning:

ADMIN is not simply an enhanced EXPERT.

Instead:

STUDENT
ASPIRANT
EXPERT
ADMIN

are independent authorization roles.

Permissions are explicitly assigned through:

roles
user_roles
permissions
role_permissions
user_permissions

---

# 5. DASHBOARD SHELL ARCHITECTURE

All authenticated dashboards use a common application shell.

Desktop:

------------------------------------------------
| Sidebar | Header                             |
|         |------------------------------------|
|         | Main Dashboard Content              |
|         |                                    |
------------------------------------------------

Mobile:

--------------------------------
| Header                       |
--------------------------------
| Main Content                 |
--------------------------------
| Mobile Navigation            |
--------------------------------

Shared shell components:

- DashboardSidebar
- DashboardHeader
- MobileNavigation
- Breadcrumbs
- NotificationCenter
- ProfileMenu
- Search
- ThemeControl
- PageContainer
- Command/Search interface where appropriate

---

# 6. DESIGN SYSTEM

The dashboard UI must preserve the Prefix4Mock visual identity.

Primary visual direction:

- Premium
- Modern EdTech
- Dark-first
- Glassmorphism
- Deep navy backgrounds
- Indigo / violet accents
- Soft gradients
- Subtle borders
- Smooth micro-interactions
- Clear typography
- Responsive layouts

The dashboard must NOT look like a generic admin template.

---

# 7. SHARED AUTHENTICATED FEATURES

Common features available to authenticated users where applicable:

- Profile
- Account settings
- Notifications
- Theme settings
- Password/security
- Logout
- Help/FAQ
- Support
- Session management

Role-specific modules are controlled through permissions.

---

# 8. STUDENT DASHBOARD

Route:

/student/dashboard

## 8.1 Student Navigation

Primary navigation:

- Dashboard
- My Tests
- Explore Mocks
- Test History
- Performance
- Results
- Bookmarks
- Notifications
- Profile
- Settings

---

# 9. STUDENT DASHBOARD HOME

The Student dashboard should contain:

### Welcome Section

Display:

- Student name
- Current preparation status
- Target/exam
- Quick action

---

### Performance Summary

Display:

- Tests attempted
- Average score
- Accuracy
- Completion rate
- Rank where applicable

---

### Continue Preparation

Show:

- Recent mock
- Continue test
- Recommended test
- Pending test

---

### Recent Test Activity

Display:

- Test name
- Date
- Score
- Accuracy
- Time
- Result

---

### Performance Snapshot

Display:

- Subject performance
- Topic performance
- Accuracy trends
- Speed trends

---

# 10. STUDENT MY TESTS

Capabilities:

- View available tests
- Start eligible tests
- Continue interrupted tests
- View completed tests
- View upcoming tests
- Filter tests

Student cannot:

- modify questions
- edit mock configuration
- publish mocks
- modify other users' tests

---

# 11. STUDENT TEST HISTORY

Display:

- Test
- Attempt date
- Score
- Accuracy
- Time
- Rank
- Result

Access:

SELECT own test history only.

---

# 12. STUDENT PERFORMANCE

Performance sections:

- Overall performance
- Subject analysis
- Topic analysis
- Accuracy
- Speed
- Strengths
- Weaknesses
- Progress trends

Student may view only their own performance data.

---

# 13. ASPIRANT DASHBOARD

Route:

/aspirant/dashboard

The Aspirant dashboard shares the core learning architecture with Student
but supports competitive-exam preparation.

Navigation:

- Dashboard
- My Exams
- Explore Mocks
- Live Mocks
- My Tests
- Test History
- Performance
- Bookmarks
- Study/Preparation
- Notifications
- Profile
- Settings

---

# 14. ASPIRANT DASHBOARD HOME

Sections:

- Preparation overview
- Target exam
- Upcoming mocks
- Live mocks
- Recent performance
- Recommended tests
- Weak topic alerts
- Milestone progress

---

# 15. ASPIRANT EXAM TARGET

An Aspirant may maintain:

- Target examination
- Preparation category
- Preferred subjects
- Preparation progress

These preferences must belong to the authenticated user.

---

# 16. ASPIRANT PERFORMANCE

Performance may include:

- Overall score
- Accuracy
- Speed
- Topic mastery
- Subject mastery
- Mock consistency
- Rank trends
- Progress timeline

Only own performance is accessible.

---

# 17. EXPERT DASHBOARD

Route:

/expert/dashboard

Expert is a content-authoring role.

Navigation:

- Dashboard
- Question Bank
- Live Mock Question Builder
- My Mocks
- Enterprise Mock Scheduler
- Scheduled Mocks
- Performance / Analytics
- Reviews
- Notifications
- Profile
- Settings

---

# 18. EXPERT DASHBOARD HOME

Sections:

### Overview

- Total questions
- Published questions
- Draft questions
- Total mocks
- Published mocks
- Scheduled mocks
- Student participation

---

### Content Performance

Display:

- Question usage
- Question accuracy
- Mock participation
- Average mock score
- Student engagement

---

### Recent Activity

Show:

- Recently created questions
- Recently updated questions
- Recently published mocks
- Review status

---

# 19. EXPERT QUESTION BANK

Experts can:

- Create questions
- Edit their questions
- Save drafts
- Upload question media
- Add options
- Set correct answer
- Add explanations
- Assign subject
- Assign topic
- Assign exam
- Set difficulty
- Set language
- Submit for review

Experts cannot:

- modify another Expert's private questions
- bypass required review workflows
- access Admin-only taxonomy management

---

# 20. LIVE MOCK QUESTION BUILDER

Primary expert feature.

Route concept:

/expert/mock-builder

Capabilities:

- Search Question Bank
- Load question
- Edit question
- Add question to mock
- Remove question
- Reorder questions
- Configure marks
- Configure duration
- Configure difficulty
- Configure language
- Configure exam
- Preview mock
- Save draft
- Submit/publish according to workflow

Question ownership must be enforced.

---

# 21. ENTERPRISE MOCK SCHEDULER

Experts with the required permission can:

- Create mock schedule
- Select mock
- Set start time
- Set end time
- Configure audience
- Upload mock poster
- Preview poster
- Publish schedule
- Edit schedule before lock
- Cancel schedule where permitted

Mock poster/media must use the platform's media storage system.

---

# 22. EXPERT MOCK OWNERSHIP

An Expert can access:

- mocks they created
- questions they own
- schedules belonging to their mocks
- analytics related to their content

An Expert cannot automatically access another Expert's private content.

---

# 23. EXPERT ANALYTICS

Expert analytics may include:

- Total participants
- Average score
- Question accuracy
- Difficult questions
- Easy questions
- Completion rate
- Average completion time
- Mock engagement
- Question performance

Expert analytics must be scoped to authorized content.

---

# 24. ADMIN DASHBOARD

Route:

/admin/dashboard

Admin is the platform control center.

Navigation:

### Overview

- Dashboard
- Platform Analytics
- Growth

### Users

- All Users
- Students
- Aspirants
- Experts
- Admins

### Content

- Question Bank
- Questions Review
- Exams
- Subjects
- Topics
- Taxonomy

### Mock Management

- Live Mock Question Builder
- Mock Tests
- Enterprise Mock Scheduler
- Published Mocks
- Scheduled Mocks

### Platform

- Announcements
- What's New
- Notifications
- Testimonials
- FAQs

### Monetization

- Subscription Plans
- Entitlements
- Subscriptions
- Payments
- Coupons

### Operations

- Reports
- Audit Logs
- Security Events
- System Settings
- Background Jobs

---

# 25. ADMIN OVERVIEW

Admin dashboard home may contain:

- Total Users
- Active Users
- Experts
- Students
- Aspirants
- Total Questions
- Published Mocks
- Live Mocks
- Revenue
- Subscriptions
- Platform Growth
- Recent Activity

---

# 26. ADMIN USER MANAGEMENT

Admin can:

- Search users
- Filter users
- View profiles
- Change permitted account states
- Verify experts
- Manage roles according to policy
- Suspend accounts where authorized
- View security activity

Admin must not expose sensitive credentials.

---

# 27. ADMIN EXPERT MANAGEMENT

Admin can:

- View experts
- Verify experts
- Review expert profiles
- Manage expert status
- Review submitted content
- Monitor expert activity

---

# 28. ADMIN TAXONOMY MANAGEMENT

Admin controls platform taxonomy:

- Boards
- Classes
- Subjects
- Exams
- Exam categories
- Topics
- Languages
- Difficulties

Taxonomy modifications must be restricted to authorized Admin permissions.

---

# 29. ADMIN QUESTION MANAGEMENT

Admin may:

- Search questions
- Review questions
- Approve questions
- Reject questions
- Edit where policy allows
- Archive questions
- View versions
- View review history

---

# 30. ADMIN MOCK MANAGEMENT

Admin may:

- View all mocks
- Review mocks
- Approve/publish mocks where permitted
- Schedule mocks
- Cancel mocks
- Archive mocks
- View mock analytics

---

# 31. ADMIN ANNOUNCEMENTS

Admin can:

- Create announcements
- Edit announcements
- Publish announcements
- Schedule announcements
- Target specific audiences
- Archive announcements

Targets may include:

- Student
- Aspirant
- Expert
- All users

---

# 32. ADMIN NOTIFICATION MANAGEMENT

Admin may:

- Create platform notifications
- Target audiences
- View delivery status
- Manage notification campaigns

---

# 33. ADMIN SUBSCRIPTIONS

Admin can manage:

- Subscription plans
- Plan entitlements
- Pricing
- Status
- Availability
- Coupon configuration

Financial actions must be protected carefully.

---

# 34. ADMIN PAYMENTS

Admin may view:

- Payments
- Payment status
- Subscription events
- Payment events
- Transaction references

Sensitive payment credentials must never be exposed.

---

# 35. ADMIN AUDIT LOG

Audit logs are read-only operational records.

Admin may view:

- actor
- action
- entity
- entity ID
- timestamp
- metadata
- IP/device metadata where legally appropriate

Audit logs should not be casually deleted.

---

# 36. ADMIN SECURITY EVENTS

Security events may include:

- Login failures
- Suspicious activity
- Session events
- Account changes
- Permission changes

Access must be restricted.

---

# 37. ROLE PERMISSION MODEL

Permissions must be granular.

Example permission naming:

dashboard.view
profile.view
profile.update

question.view
question.create
question.update
question.delete
question.publish
question.review

mock.view
mock.create
mock.update
mock.delete
mock.publish
mock.schedule

exam.view
exam.create
exam.update
exam.delete

taxonomy.view
taxonomy.manage

users.view
users.manage

experts.view
experts.verify

subscriptions.view
subscriptions.manage

payments.view
payments.manage

announcements.view
announcements.create
announcements.update
announcements.publish

audit_logs.view
security_events.view

settings.view
settings.manage

---

# 38. PERMISSION MATRIX

| Capability | Student | Aspirant | Expert | Admin |
|---|---:|---:|---:|---:|
| Dashboard View | YES | YES | YES | YES |
| Own Profile View | YES | YES | YES | YES |
| Own Profile Update | YES | YES | YES | YES |
| Explore Public Exams | YES | YES | YES | YES |
| Take Mock | YES | YES | NO | NO |
| View Own Results | YES | YES | NO | NO |
| View Own Performance | YES | YES | NO | NO |
| Create Question | NO | NO | YES | YES |
| Edit Own Question | NO | NO | YES | YES |
| Delete Own Question | NO | NO | POLICY | YES |
| Review Questions | NO | NO | LIMITED | YES |
| Create Mock | NO | NO | YES | YES |
| Edit Own Mock | NO | NO | YES | YES |
| Publish Mock | NO | NO | POLICY | YES |
| Schedule Mock | NO | NO | YES | YES |
| View Own Mock Analytics | NO | NO | YES | YES |
| Manage Taxonomy | NO | NO | NO | YES |
| Manage Users | NO | NO | NO | YES |
| Verify Expert | NO | NO | NO | YES |
| Manage Announcements | NO | NO | NO | YES |
| Manage Subscriptions | NO | NO | NO | YES |
| View Payments | NO | NO | NO | YES |
| View Audit Logs | NO | NO | NO | YES |
| Manage System Settings | NO | NO | NO | YES |

`POLICY` means the exact permission must be controlled by the configured
permission system and workflow rather than by the role alone.

---

# 39. OWNERSHIP RULE

Ownership must always be evaluated before granting access.

Example:

Expert A owns Question A.

Expert B requests Question A.

Result:

DENY

unless an explicit permission allows the access.

Similarly:

Student A's performance data

must NOT be accessible to:

Student B
Expert
other Student

unless a specific authorized analytics workflow permits aggregate access.

---

# 40. API AUTHORIZATION

Every protected API operation must validate:

1. Authentication
2. User identity
3. Role
4. Permission
5. Ownership where applicable
6. Resource state

Example:

POST /api/v1/questions

must verify:

authenticated
+
expert/admin role
+
question.create permission

---

# 41. DATABASE RLS

Supabase RLS is the final database security layer.

Private user-owned tables should generally use:

auth.uid()

for ownership.

Example concept:

user_id = auth.uid()

However, not every table should use the same policy.

Policies must be table-specific.

---

# 42. PUBLIC DATA

Only explicitly public information may be accessible anonymously.

Examples:

- Public exam catalog
- Public subjects
- Public classes
- Public plans
- Published mock metadata
- Public FAQ
- Public testimonials

Private data must remain protected.

---

# 43. AUTHENTICATION ROUTES

Public routes:

/
 /auth/login
 /auth/register
 /auth/verify

Protected routes:

/student/*
/aspirant/*
/expert/*
/admin/*

Route protection must happen server-side where appropriate.

---

# 44. ROLE REDIRECTION

After successful authentication:

STUDENT
→ /student/dashboard

ASPIRANT
→ /aspirant/dashboard

EXPERT
→ /expert/dashboard

ADMIN
→ /admin/dashboard

If a user has multiple valid roles:

use an explicit role-selection or default-role mechanism.

Do not make unpredictable redirects.

---

# 45. MULTI-ROLE USERS

The database architecture may support multiple roles through:

user_roles

A user's role must NOT be inferred solely from a frontend variable.

Role identity must come from the authenticated server/database state.

---

# 46. SESSION SECURITY

Authenticated sessions must support:

- secure cookies
- server-side validation
- session expiration
- logout
- session invalidation where required
- suspicious session detection

Never store sensitive authentication tokens in unsafe browser storage.

---

# 47. NOTIFICATIONS

Notification system is shared across roles.

Users can:

- view their notifications
- mark notifications as read
- manage notification preferences

Admins can create authorized platform notifications.

Experts may receive:

- question review notifications
- mock approval notifications
- schedule notifications
- performance alerts

Students/Aspirants may receive:

- mock reminders
- result notifications
- announcements
- preparation alerts

---

# 48. TOAST SYSTEM

Application notifications/toasts should use:

react-hot-toast

Toast placement:

bottom-right

Toasts must remain:

- short
- readable
- non-blocking
- responsive

---

# 49. RESPONSIVE DASHBOARD

Supported viewport classes:

320px
375px
390px
430px
768px
1024px
1280px
1440px
1920px+

Desktop:

Sidebar visible.

Mobile:

Sidebar transforms into mobile navigation/drawer.

Tables must become:

- horizontally scrollable
OR
- responsive cards

Do not allow accidental page-level horizontal overflow.

---

# 50. DASHBOARD PERFORMANCE

Dashboard architecture should avoid unnecessary API requests.

Use:

- server-side data fetching where appropriate
- caching
- pagination
- lazy loading
- skeleton states
- optimistic updates where safe

Never load thousands of database rows just to display a small dashboard card.

---

# 51. LOADING STATES

Every data-heavy dashboard module should have:

- Skeleton
- Loading indicator
- Empty state
- Error state
- Retry action where appropriate

Avoid blank screens during API calls.

---

# 52. ERROR HANDLING

Errors must be user-friendly.

Do not display:

SQL errors
database credentials
stack traces
internal paths
server secrets

to users.

Developers may receive detailed logs server-side.

---

# 53. EMPTY STATES

Every major list should have a meaningful empty state.

Examples:

"No mock tests found."

"No questions available."

"No notifications yet."

"No performance data available."

Do not leave blank white/dark containers.

---

# 54. ACCESSIBILITY

Dashboard interfaces must support:

- keyboard navigation
- visible focus
- aria labels
- semantic buttons
- accessible dialogs
- readable contrast
- reduced motion

Touch targets should generally be at least 44px.

---

# 55. DESIGN CONSISTENCY

All dashboards must use the same:

- Navbar/header language
- typography
- spacing scale
- cards
- buttons
- inputs
- modals
- toast system
- loading states
- responsive behavior

Role-specific differences should come primarily from:

content
navigation
permissions
workflow

not from completely unrelated visual systems.

---

# 56. LEGACY PLATFORM REFERENCE

The old:

Prefix-Mock Test

platform is a REFERENCE implementation.

Its:

- business concepts
- workflows
- UX patterns
- existing dashboard ideas
- question bank concepts
- mock builder concepts

may be studied.

However:

The old PHP/MySQL implementation must NOT be copied directly.

The new Prefix4Mock architecture uses:

Next.js
React
TypeScript
Supabase
PostgreSQL
RLS

as the new implementation foundation.

---

# 57. AUTHORIZATION PRINCIPLE

Never trust:

- frontend role values
- hidden buttons
- query parameters
- localStorage role values
- client-side permission flags

Security decisions must be validated server-side and at the database layer.

---

# 58. AUDITABILITY

Important administrative/security actions should produce audit records.

Examples:

- role change
- permission change
- user suspension
- expert verification
- question approval
- mock publication
- subscription modification
- payment-related administrative action
- system configuration change

---

# 59. FUTURE MODULES

The architecture is designed to support future modules such as:

- Live Mock Engine
- Question Review Workflow
- Advanced Analytics
- Leaderboards
- Subscription Entitlements
- Payment Processing
- Coupon System
- Notification Campaigns
- Realtime Updates
- Expert Content Marketplace
- Institutional/Enterprise Mock Tests

These modules must follow the same authorization architecture.

---

# 60. NON-NEGOTIABLE SECURITY RULES

1. Never trust frontend permissions.
2. Never expose service/secret keys to browser code.
3. Never disable RLS for convenience.
4. Never use unrestricted public policies for private data.
5. Never allow cross-user private data access.
6. Never allow Experts to automatically become Admins.
7. Never expose payment/security data to normal users.
8. Never store authentication secrets in localStorage.
9. Never bypass ownership checks.
10. Never copy legacy authentication/security code blindly.

---

# 61. IMPLEMENTATION ORDER

The recommended implementation order is:

PHASE 1
Landing Page

PHASE 2
Supabase Foundation

PHASE 3
Database Schema + RLS

PHASE 3.5
Database Security & Integrity Audit

PHASE 4
Authentication

PHASE 5
User Profile + Role Assignment

PHASE 6
RBAC + Route Protection

PHASE 7
Dashboard Shell

PHASE 8
Student Dashboard

PHASE 9
Aspirant Dashboard

PHASE 10
Expert Dashboard

PHASE 11
Admin Dashboard

PHASE 12
Question Bank

PHASE 13
Live Mock Question Builder

PHASE 14
Enterprise Mock Scheduler

PHASE 15
Mock Publishing + Live Test Engine

PHASE 16
Results + Performance Analytics

PHASE 17
Subscriptions + Payments

PHASE 18
Notifications + Realtime

PHASE 19
Security Audit

PHASE 20
Performance + Production Deployment

---

# 62. CURRENT PROJECT STATUS

At the time this specification is restored:

Landing Page:
COMPLETE

Supabase Connection:
COMPLETE

Database Foundation:
IMPLEMENTED

Database Final Security Audit:
PENDING

Authentication:
NOT STARTED

RBAC:
NOT STARTED

Student Dashboard:
NOT STARTED

Aspirant Dashboard:
NOT STARTED

Expert Dashboard:
NOT STARTED

Admin Dashboard:
NOT STARTED

Mock Engine:
NOT STARTED

Payments:
NOT STARTED

Realtime:
NOT STARTED

Production Deployment:
NOT STARTED

---

# 63. FINAL ARCHITECTURE

The final platform architecture is:

                    PREFIX4MOCK
                         │
              ┌──────────┴──────────┐
              │                     │
           PUBLIC              AUTHENTICATED
              │                     │
         Landing Page        Authentication
                                    │
                              User / Profile
                                    │
                                  Role
                                    │
                              Permissions
                                    │
                    ┌───────────────┼───────────────┐
                    │               │               │
                 STUDENT         ASPIRANT         EXPERT
                    │               │               │
                    └───────────────┼───────────────┘
                                    │
                                  ADMIN
                                    │
                              Authorization
                                    │
                            Supabase PostgreSQL
                                    │
                                  RLS
                                    │
                              Protected Data


The frontend, server authorization, and database security layers must
always remain aligned.

END OF SPECIFICATION