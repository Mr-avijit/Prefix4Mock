# 03_COMPLETE_DATABASE_SCHEMA.md

# Prefix Mock Test — Complete Database Schema & Data Architecture

**Document Type:** Enterprise Database Architecture / Schema Specification  
**Version:** 2.0 — New Platform Architecture  
**Status:** Design Contract / Implementation Blueprint  
**Recommended Database:** PostgreSQL  
**Cache:** Redis  
**Object Storage:** S3-compatible storage  
**Primary Backend:** NestJS  
**Frontend:** Next.js + React + TypeScript

---

# 1. PURPOSE

This document defines the target database architecture for the complete Prefix Mock Test platform.

The schema covers:

- Authentication
- Users
- Roles
- Permissions
- Profiles
- Taxonomy
- Questions
- Question options
- Question media
- Question review
- Mock tests
- Mock questions
- Mock scheduling
- Mock posters
- Test sessions
- Answers
- Results
- Performance analytics
- Leaderboards
- Bookmarks
- Notifications
- Announcements
- Expert enrollment
- Subscriptions
- Plans
- Entitlements
- Payments
- Coupons
- Reports
- Audit logs
- System configuration

The schema is designed to replace the current legacy PHP/MySQL-style architecture with a modular relational model.

---

# 2. IMPORTANT ARCHITECTURAL PRINCIPLE

The database is NOT the application's authorization layer.

The architecture must be:

```text
User
 ↓
Role
 ↓
Permission
 ↓
Entitlement
 ↓
Resource Ownership
 ↓
Business Rule
 ↓
Database Transaction
```

Frontend permission checks are for UX only.

Backend guards/services must enforce permissions.

---

# 3. DATABASE STACK

Recommended:

```text
PostgreSQL
│
├── Primary relational data
├── Transactions
├── Constraints
├── JSONB where appropriate
└── Full-text/search support where appropriate

Redis
│
├── Sessions/cache
├── Rate limits
├── Real-time state
├── Queue coordination
└── Frequently requested dashboard data

Object Storage
│
├── Question images
├── Mock posters
├── Profile avatars
├── Documents
└── Other media
```

Do NOT store large image binaries directly inside PostgreSQL unless there is a specific architectural reason.

Store object-storage keys/URLs in database records.

---

# 4. DATABASE NAMING CONVENTIONS

Use:

```text
snake_case
plural table names
uuid primary keys
timestamptz for timestamps
boolean for flags
numeric for financial values
jsonb for flexible structured metadata
```

Example:

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY,
    email VARCHAR(320) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

All timestamps must be timezone-aware.

---

# 5. COMMON BASE FIELDS

Most business tables should contain:

```text
id
created_at
updated_at
```

Where lifecycle tracking is required:

```text
created_by
updated_by
deleted_at
```

Use soft deletion only where business/audit requirements justify it.

Do NOT blindly add `deleted_at` to every table.

---

# 6. USERS

## users

Purpose:

Central identity record.

```text
id UUID PK
email VARCHAR UNIQUE
phone VARCHAR UNIQUE NULL
password_hash TEXT NULL
email_verified_at TIMESTAMPTZ NULL
phone_verified_at TIMESTAMPTZ NULL
account_status ENUM
last_login_at TIMESTAMPTZ NULL
created_at
updated_at
```

Account status:

```text
active
pending
suspended
blocked
deleted
```

Rules:

- Email must be normalized.
- Passwords must only exist as secure hashes.
- Never store plaintext passwords.
- Sensitive authentication data must never be exposed to frontend APIs.

---

# 7. ROLES

## roles

```text
id UUID PK
code VARCHAR UNIQUE
name VARCHAR
description TEXT
created_at
updated_at
```

Seed roles:

```text
student
aspirant
expert
admin
```

---

# 8. USER ROLES

## user_roles

Allows future multi-role support without changing the user table.

```text
id UUID PK
user_id UUID FK → users.id
role_id UUID FK → roles.id
is_primary BOOLEAN
created_at
```

Constraints:

```text
UNIQUE(user_id, role_id)
```

A user should normally have one primary role.

---

# 9. PERMISSIONS

## permissions

```text
id UUID PK
code VARCHAR UNIQUE
name VARCHAR
resource VARCHAR
action VARCHAR
description TEXT
created_at
```

Examples:

```text
question.create
question.read
question.update
question.delete
question.submit_review
question.review
question.approve
question.reject

mock.create
mock.update
mock.submit_review
mock.approve
mock.schedule
mock.publish
mock.archive
mock.control

user.read
user.update
user.suspend

subscription.read
subscription.manage

coupon.manage

taxonomy.read
taxonomy.manage

reports.read
audit.read

enrollment.create
enrollment.approve
```

---

# 10. ROLE PERMISSIONS

## role_permissions

```text
id UUID PK
role_id UUID FK
permission_id UUID FK
created_at
```

Constraint:

```text
UNIQUE(role_id, permission_id)
```

This creates the central RBAC registry.

---

# 11. USER-SPECIFIC PERMISSIONS

## user_permissions

Use only when exceptional grants/revocations are required.

```text
id UUID PK
user_id UUID FK
permission_id UUID FK
effect ENUM('allow','deny')
expires_at TIMESTAMPTZ NULL
granted_by UUID FK → users.id
created_at
```

Default policy:

```text
Role permissions
+
Explicit user grants
-
Explicit user denies
```

All protected APIs must resolve permissions through one authorization service.

---

# 12. USER PROFILES

## user_profiles

```text
id UUID PK
user_id UUID UNIQUE FK
first_name VARCHAR
last_name VARCHAR
display_name VARCHAR
avatar_url TEXT NULL
date_of_birth DATE NULL
gender VARCHAR NULL
address JSONB NULL
city VARCHAR NULL
state VARCHAR NULL
country VARCHAR
postal_code VARCHAR NULL
bio TEXT NULL
created_at
updated_at
```

Do not duplicate identity fields unnecessarily.

---

# 13. STUDENT PROFILE

## student_profiles

```text
id UUID PK
user_id UUID UNIQUE FK
school_name VARCHAR NULL
board_id UUID NULL
class_id UUID NULL
roll_number VARCHAR NULL
target_academic_year VARCHAR NULL
created_at
updated_at
```

---

# 14. ASPIRANT PROFILE

## aspirant_profiles

```text
id UUID PK
user_id UUID UNIQUE FK
target_exam_id UUID NULL
target_year INT NULL
preparation_level VARCHAR NULL
created_at
updated_at
```

Aspirant-specific fields should remain separate from Student-specific fields.

---

# 15. EXPERT PROFILE

## expert_profiles

```text
id UUID PK
user_id UUID UNIQUE FK
designation VARCHAR NULL
qualification TEXT NULL
specialization TEXT NULL
teaching_languages JSONB NULL
experience_years NUMERIC NULL
bio TEXT NULL
verification_status ENUM
verification_document_url TEXT NULL
created_at
updated_at
```

Verification status:

```text
pending
verified
rejected
```

---

# 16. ADMIN PROFILE

## admin_profiles

```text
id UUID PK
user_id UUID UNIQUE FK
admin_level VARCHAR
created_at
updated_at
```

Admin level may later support:

```text
super_admin
operations_admin
content_admin
support_admin
finance_admin
```

But all such roles must be mapped through permissions rather than frontend assumptions.

---

# 17. TAXONOMY ARCHITECTURE

The platform requires structured taxonomy for:

```text
Boards
Classes
Subjects
Exams
Categories
Topics
Languages
Difficulty
```

---

# 18. BOARDS

## boards

```text
id UUID PK
name VARCHAR
code VARCHAR UNIQUE
description TEXT NULL
status ENUM('active','inactive')
created_at
updated_at
```

---

# 19. CLASSES

## classes

```text
id UUID PK
name VARCHAR
code VARCHAR UNIQUE
sort_order INT
status ENUM
created_at
updated_at
```

---

# 20. SUBJECTS

## subjects

```text
id UUID PK
name VARCHAR
code VARCHAR UNIQUE
description TEXT NULL
status ENUM
created_at
updated_at
```

---

# 21. EXAMS

## exams

```text
id UUID PK
name VARCHAR
code VARCHAR UNIQUE
exam_type VARCHAR
description TEXT NULL
status ENUM
created_at
updated_at
```

Examples:

```text
Board Exam
Competitive Exam
Entrance Exam
Practice
```

---

# 22. EXAM CATEGORIES

## exam_categories

```text
id UUID PK
exam_id UUID FK
name VARCHAR
code VARCHAR
status ENUM
created_at
updated_at
```

---

# 23. TOPICS

## topics

```text
id UUID PK
subject_id UUID FK
parent_id UUID NULL FK → topics.id
name VARCHAR
description TEXT NULL
status ENUM
created_at
updated_at
```

Self-referencing topics allow:

```text
Geography
 ├── Physical Geography
 │    ├── Geomorphology
 │    └── Climatology
 └── Human Geography
```

---

# 24. LANGUAGES

## languages

```text
id UUID PK
code VARCHAR UNIQUE
name VARCHAR
native_name VARCHAR NULL
status ENUM
created_at
```

---

# 25. DIFFICULTIES

## difficulties

```text
id UUID PK
code VARCHAR UNIQUE
name VARCHAR
weight INT
created_at
```

Seed:

```text
easy
medium
hard
```

---

# 26. QUESTION CORE

## questions

```text
id UUID PK
question_code VARCHAR UNIQUE
created_by UUID FK → users.id
question_type ENUM
statement TEXT NULL
statement_html TEXT NULL
explanation TEXT NULL
language_id UUID FK
difficulty_id UUID FK
marks NUMERIC(8,2)
negative_marks NUMERIC(8,2)
status ENUM
version INT
is_active BOOLEAN
created_at
updated_at
```

Question types:

```text
single_choice
multiple_choice
true_false
image_based
passage
mixed
```

Question status:

```text
draft
pending_review
approved
rejected
revision_requested
archived
```

---

# 27. QUESTION OPTIONS

## question_options

```text
id UUID PK
question_id UUID FK
option_key VARCHAR
option_text TEXT NULL
option_html TEXT NULL
media_id UUID NULL
sort_order INT
is_correct BOOLEAN
created_at
updated_at
```

Constraint:

```text
UNIQUE(question_id, option_key)
```

Correct-answer validation must be performed by the application according to question type.

---

# 28. QUESTION MEDIA

## question_media

```text
id UUID PK
question_id UUID FK
media_type ENUM('image','audio','video')
storage_key TEXT
public_url TEXT NULL
mime_type VARCHAR
file_size BIGINT
width INT NULL
height INT NULL
alt_text TEXT NULL
created_by UUID FK
created_at
```

---

# 29. QUESTION TAXONOMY

## question_subjects

```text
question_id UUID FK
subject_id UUID FK
PRIMARY KEY(question_id, subject_id)
```

## question_topics

```text
question_id UUID FK
topic_id UUID FK
PRIMARY KEY(question_id, topic_id)
```

## question_exams

```text
question_id UUID FK
exam_id UUID FK
PRIMARY KEY(question_id, exam_id)
```

This avoids putting arbitrary taxonomy strings inside the question table.

---

# 30. QUESTION REVIEW

## question_reviews

```text
id UUID PK
question_id UUID FK
reviewer_id UUID FK → users.id
action ENUM
comment TEXT NULL
created_at
```

Actions:

```text
submitted
approved
rejected
revision_requested
edited
```

Every moderation action must be auditable.

---

# 31. QUESTION VERSIONS

## question_versions

```text
id UUID PK
question_id UUID FK
version INT
snapshot JSONB
created_by UUID FK
created_at
```

Use snapshots for content history.

This allows Admin to inspect what changed between versions.

---

# 32. MOCK TESTS

## mocks

```text
id UUID PK
mock_code VARCHAR UNIQUE
title VARCHAR
description TEXT NULL
created_by UUID FK
owner_role VARCHAR
status ENUM
mock_type ENUM
duration_seconds INT
total_marks NUMERIC(10,2)
negative_marks NUMERIC(10,2)
poster_media_id UUID NULL
instructions TEXT NULL
scheduled_at TIMESTAMPTZ NULL
starts_at TIMESTAMPTZ NULL
ends_at TIMESTAMPTZ NULL
published_at TIMESTAMPTZ NULL
created_at
updated_at
```

Mock lifecycle:

```text
draft
pending_review
approved
scheduled
live
completed
rejected
archived
```

---

# 33. MOCK POSTERS

## mock_media

```text
id UUID PK
mock_id UUID FK
media_type ENUM('poster','thumbnail','banner')
storage_key TEXT
public_url TEXT NULL
mime_type VARCHAR
file_size BIGINT
width INT NULL
height INT NULL
alt_text TEXT NULL
created_by UUID FK
created_at
```

Upload flow:

```text
Drag & Drop
 ↓
Client validation
 ↓
Upload API
 ↓
Object storage
 ↓
Database metadata
 ↓
Preview
 ↓
Attach to mock
```

Do not store image binary in `mocks`.

---

# 34. MOCK QUESTIONS

## mock_questions

```text
id UUID PK
mock_id UUID FK
question_id UUID FK
question_order INT
marks_override NUMERIC NULL
negative_marks_override NUMERIC NULL
created_at
```

Constraint:

```text
UNIQUE(mock_id, question_id)
UNIQUE(mock_id, question_order)
```

This supports ordered mock construction.

---

# 35. MOCK REVIEW

## mock_reviews

```text
id UUID PK
mock_id UUID FK
reviewer_id UUID FK
action ENUM
comment TEXT NULL
created_at
```

Actions:

```text
submitted
approved
rejected
revision_requested
published
```

---

# 36. MOCK SCHEDULES

## mock_schedules

```text
id UUID PK
mock_id UUID UNIQUE FK
timezone VARCHAR
scheduled_start TIMESTAMPTZ
scheduled_end TIMESTAMPTZ
registration_opens_at TIMESTAMPTZ NULL
registration_closes_at TIMESTAMPTZ NULL
max_participants INT NULL
created_by UUID FK
created_at
updated_at
```

Never store ambiguous local times without timezone context.

---

# 37. MOCK AUDIENCE

## mock_audiences

```text
id UUID PK
mock_id UUID FK
audience_type ENUM
target_id UUID NULL
created_at
```

Audience types may include:

```text
all
student
aspirant
class
board
exam
batch
specific_users
```

For complex targeting, use dedicated relation tables rather than uncontrolled JSON.

---

# 38. TEST SESSIONS

## test_sessions

```text
id UUID PK
mock_id UUID FK
user_id UUID FK
status ENUM
started_at TIMESTAMPTZ NULL
submitted_at TIMESTAMPTZ NULL
expires_at TIMESTAMPTZ NULL
last_activity_at TIMESTAMPTZ NULL
score NUMERIC NULL
accuracy NUMERIC NULL
time_spent_seconds INT NULL
created_at
updated_at
```

Status:

```text
created
active
paused
submitted
expired
abandoned
force_submitted
```

Constraint:

```text
UNIQUE(mock_id, user_id)
```

if one attempt is allowed.

If multiple attempts are allowed, use an explicit attempt number.

---

# 39. TEST ANSWERS

## test_answers

```text
id UUID PK
session_id UUID FK
question_id UUID FK
selected_option_ids JSONB
is_correct BOOLEAN
marks_awarded NUMERIC
time_spent_seconds INT
answered_at TIMESTAMPTZ
```

For high-volume analytics, normalized answer selections may later be separated into another table.

---

# 40. TEST RESULTS

## test_results

```text
id UUID PK
session_id UUID UNIQUE FK
total_questions INT
attempted_questions INT
correct_answers INT
incorrect_answers INT
unanswered_questions INT
total_marks NUMERIC
score NUMERIC
percentage NUMERIC
accuracy NUMERIC
rank INT NULL
result_data JSONB NULL
created_at
updated_at
```

---

# 41. PERFORMANCE ANALYTICS

## user_performance_snapshots

```text
id UUID PK
user_id UUID FK
period_type ENUM
period_start DATE
period_end DATE
tests_taken INT
average_score NUMERIC
average_accuracy NUMERIC
average_speed NUMERIC
created_at
```

Use precomputed snapshots for dashboard speed.

---

# 42. LEADERBOARD

## leaderboard_entries

```text
id UUID PK
leaderboard_key VARCHAR
user_id UUID FK
score NUMERIC
accuracy NUMERIC
speed_score NUMERIC
rank INT
period_start DATE
period_end DATE
created_at
updated_at
```

Indexes:

```text
leaderboard_key
period_start
period_end
rank
```

---

# 43. BOOKMARKS

## bookmarks

```text
id UUID PK
user_id UUID FK
question_id UUID FK
created_at
```

Constraint:

```text
UNIQUE(user_id, question_id)
```

---

# 44. NOTIFICATIONS

## notifications

```text
id UUID PK
user_id UUID NULL
type VARCHAR
title VARCHAR
message TEXT
data JSONB NULL
priority ENUM
created_at
expires_at TIMESTAMPTZ NULL
```

A null `user_id` may represent a broadcast notification.

---

# 45. NOTIFICATION READS

## notification_reads

```text
id UUID PK
notification_id UUID FK
user_id UUID FK
read_at TIMESTAMPTZ
```

Constraint:

```text
UNIQUE(notification_id, user_id)
```

---

# 46. NOTIFICATION PREFERENCES

## notification_preferences

```text
id UUID PK
user_id UUID UNIQUE FK
email_enabled BOOLEAN
push_enabled BOOLEAN
in_app_enabled BOOLEAN
mock_alerts BOOLEAN
result_alerts BOOLEAN
subscription_alerts BOOLEAN
announcement_alerts BOOLEAN
updated_at
```

---

# 47. ANNOUNCEMENTS

## announcements

```text
id UUID PK
title VARCHAR
content TEXT
type VARCHAR
status ENUM
created_by UUID FK
published_at TIMESTAMPTZ NULL
expires_at TIMESTAMPTZ NULL
created_at
updated_at
```

Status:

```text
draft
scheduled
published
unpublished
expired
```

---

# 48. ANNOUNCEMENT TARGETING

## announcement_targets

```text
id UUID PK
announcement_id UUID FK
target_type ENUM
target_id UUID NULL
created_at
```

---

# 49. EXPERT ENROLLMENT BATCHES

## enrollment_batches

```text
id UUID PK
batch_code VARCHAR UNIQUE
created_by UUID FK
school_id UUID NULL
name VARCHAR
status ENUM
submitted_at TIMESTAMPTZ NULL
approved_at TIMESTAMPTZ NULL
approved_by UUID NULL FK
created_at
updated_at
```

Status:

```text
draft
submitted
approved
rejected
active
completed
```

---

# 50. ENROLLMENT MEMBERS

## enrollment_members

```text
id UUID PK
batch_id UUID FK
user_id UUID NULL FK
student_name VARCHAR
email VARCHAR NULL
phone VARCHAR NULL
status ENUM
created_at
updated_at
```

---

# 51. SCHOOLS

## schools

```text
id UUID PK
name VARCHAR
udise_code VARCHAR UNIQUE NULL
address JSONB NULL
status ENUM
created_at
updated_at
```

---

# 52. SUBSCRIPTION PLANS

## subscription_plans

```text
id UUID PK
name VARCHAR
code VARCHAR UNIQUE
description TEXT NULL
price NUMERIC(12,2)
currency VARCHAR
duration_days INT
status ENUM
visibility ENUM
created_at
updated_at
```

---

# 53. PLAN ENTITLEMENTS

## plan_entitlements

```text
id UUID PK
plan_id UUID FK
permission_id UUID FK
limits JSONB NULL
created_at
```

Constraint:

```text
UNIQUE(plan_id, permission_id)
```

Example limits:

```json
{
  "mock_attempts_per_month": 20,
  "analytics_history_days": 90
}
```

---

# 54. USER SUBSCRIPTIONS

## user_subscriptions

```text
id UUID PK
user_id UUID FK
plan_id UUID FK
status ENUM
starts_at TIMESTAMPTZ
ends_at TIMESTAMPTZ
auto_renew BOOLEAN
cancelled_at TIMESTAMPTZ NULL
created_at
updated_at
```

Status:

```text
active
grace_period
expired
cancelled
pending
```

---

# 55. SUBSCRIPTION EVENTS

## subscription_events

```text
id UUID PK
subscription_id UUID FK
event_type VARCHAR
payload JSONB
created_at
```

Examples:

```text
created
renewed
upgraded
downgraded
cancelled
expired
grace_started
```

---

# 56. PAYMENTS

## payments

```text
id UUID PK
user_id UUID FK
subscription_id UUID NULL FK
gateway VARCHAR
gateway_order_id VARCHAR NULL
gateway_payment_id VARCHAR NULL
amount NUMERIC(12,2)
currency VARCHAR
status ENUM
paid_at TIMESTAMPTZ NULL
metadata JSONB NULL
created_at
updated_at
```

Payment status:

```text
created
pending
paid
failed
refunded
partially_refunded
```

---

# 57. PAYMENT EVENTS / WEBHOOKS

## payment_events

```text
id UUID PK
gateway VARCHAR
event_id VARCHAR UNIQUE
event_type VARCHAR
payload JSONB
processed_at TIMESTAMPTZ NULL
created_at
```

This prevents duplicate webhook processing.

---

# 58. COUPONS

## coupons

```text
id UUID PK
code VARCHAR UNIQUE
discount_type ENUM
discount_value NUMERIC
max_discount NUMERIC NULL
minimum_order_value NUMERIC NULL
usage_limit INT NULL
per_user_limit INT NULL
starts_at TIMESTAMPTZ
ends_at TIMESTAMPTZ
status ENUM
created_by UUID FK
created_at
updated_at
```

---

# 59. COUPON USAGE

## coupon_usages

```text
id UUID PK
coupon_id UUID FK
user_id UUID FK
payment_id UUID FK
discount_amount NUMERIC
used_at TIMESTAMPTZ
```

---

# 60. AUDIT LOGS

## audit_logs

```text
id UUID PK
actor_user_id UUID NULL FK
actor_role VARCHAR NULL
action VARCHAR
resource_type VARCHAR
resource_id UUID NULL
before_data JSONB NULL
after_data JSONB NULL
reason TEXT NULL
ip_address INET NULL
user_agent TEXT NULL
created_at TIMESTAMPTZ
```

Important actions:

```text
USER_SUSPENDED
QUESTION_APPROVED
QUESTION_REJECTED
MOCK_APPROVED
MOCK_PUBLISHED
MOCK_SCHEDULED
SUBSCRIPTION_CHANGED
PAYMENT_REFUNDED
ADMIN_PERMISSION_CHANGED
```

---

# 61. SECURITY / LOGIN EVENTS

## security_events

```text
id UUID PK
user_id UUID NULL FK
event_type VARCHAR
ip_address INET NULL
user_agent TEXT NULL
metadata JSONB NULL
created_at
```

Examples:

```text
login_success
login_failed
logout
password_changed
session_revoked
account_suspended
suspicious_activity
```

---

# 62. USER SESSIONS

## user_sessions

```text
id UUID PK
user_id UUID FK
session_token_hash TEXT
device_id VARCHAR NULL
ip_address INET NULL
user_agent TEXT NULL
expires_at TIMESTAMPTZ
revoked_at TIMESTAMPTZ NULL
created_at
last_seen_at TIMESTAMPTZ
```

Never store raw session tokens if the architecture can safely store hashes instead.

---

# 63. FILE / MEDIA ASSET REGISTRY

## media_assets

```text
id UUID PK
owner_user_id UUID NULL FK
storage_provider VARCHAR
storage_key TEXT UNIQUE
original_name VARCHAR
mime_type VARCHAR
size_bytes BIGINT
width INT NULL
height INT NULL
checksum VARCHAR NULL
created_at
```

Domain-specific media tables may reference this registry.

---

# 64. SYSTEM SETTINGS

## system_settings

```text
id UUID PK
key VARCHAR UNIQUE
value JSONB
is_public BOOLEAN
updated_by UUID NULL FK
updated_at
```

Never store secrets in public settings.

Secrets belong in environment/secret-management infrastructure.

---

# 65. BACKGROUND JOBS

## background_jobs

```text
id UUID PK
job_type VARCHAR
status ENUM
payload JSONB
attempts INT
max_attempts INT
scheduled_at TIMESTAMPTZ
started_at TIMESTAMPTZ NULL
completed_at TIMESTAMPTZ NULL
last_error TEXT NULL
created_at
updated_at
```

Use a real queue system for execution; this table is for durable job metadata where required.

---

# 66. RELATIONSHIP OVERVIEW

Core identity:

```text
users
 ├── user_roles
 │    └── roles
 │         └── role_permissions
 │              └── permissions
 │
 ├── user_profiles
 ├── student_profiles
 ├── aspirant_profiles
 └── expert_profiles
```

Content:

```text
users
 └── questions
      ├── question_options
      ├── question_media
      ├── question_subjects
      ├── question_topics
      ├── question_exams
      ├── question_reviews
      └── question_versions
```

Mocks:

```text
users
 └── mocks
      ├── mock_questions
      ├── mock_media
      ├── mock_reviews
      ├── mock_schedules
      └── mock_audiences
```

Testing:

```text
mocks
 └── test_sessions
      ├── test_answers
      └── test_results
```

Subscriptions:

```text
subscription_plans
 └── plan_entitlements
       └── permissions

users
 └── user_subscriptions
      ├── subscription_events
      └── payments
```

Notifications:

```text
users
 ├── notifications
 ├── notification_reads
 └── notification_preferences
```

---

# 67. CRITICAL FOREIGN KEY RULES

Recommended:

### User deletion

Do NOT blindly cascade-delete all business history.

Historical:

```text
payments
audit_logs
test_results
subscription_events
```

must survive account deletion/anonymization where legally/business-wise required.

### Question deletion

Prefer:

```text
archived
```

rather than hard deletion when the question has been used in tests.

### Mock deletion

A published/completed mock should normally be archived, not physically deleted.

### Subscription plans

Plans with active subscribers should not be physically deleted.

---

# 68. INDEXING STRATEGY

Required high-value indexes:

```text
users(email)
users(phone)
users(account_status)

questions(created_by)
questions(status)
questions(difficulty_id)
questions(language_id)

question_reviews(question_id)
question_reviews(reviewer_id)

mocks(created_by)
mocks(status)
mocks(scheduled_at)

mock_questions(mock_id, question_order)

test_sessions(user_id)
test_sessions(mock_id)
test_sessions(status)

test_answers(session_id, question_id)

notifications(user_id, created_at)
notification_reads(user_id)

payments(user_id)
payments(status)
payments(gateway_payment_id)

user_subscriptions(user_id, status)

audit_logs(actor_user_id, created_at)
audit_logs(resource_type, resource_id)

security_events(user_id, created_at)
```

Use composite indexes based on real query patterns after profiling.

---

# 69. SEARCH STRATEGY

Question Bank search should NOT use:

```text
SELECT *
FROM questions
WHERE statement LIKE '%term%'
```

for production-scale search.

Recommended PostgreSQL approach:

```text
Full-text search
+
trigram indexes
+
structured filters
```

Search dimensions:

```text
question text
question code
subject
topic
exam
difficulty
language
status
creator
```

For very large datasets, introduce a dedicated search engine only when justified by scale.

---

# 70. TRANSACTION REQUIREMENTS

The following must be transactional:

### Mock publish

```text
Validate mock
 ↓
Validate questions
 ↓
Validate schedule
 ↓
Update mock status
 ↓
Create schedule
 ↓
Create audit log
 ↓
Commit
```

### Payment

```text
Create order
 ↓
Gateway confirmation
 ↓
Verify signature
 ↓
Create payment
 ↓
Create/activate subscription
 ↓
Create entitlement state
 ↓
Audit
 ↓
Commit
```

### Question approval

```text
Validate reviewer permission
 ↓
Update question
 ↓
Create review record
 ↓
Create version/audit
 ↓
Commit
```

---

# 71. CONCURRENCY CONTROL

Use database transactions and appropriate locking for:

```text
Mock publishing
Subscription activation
Coupon usage
Test submission
Leaderboard updates
Inventory/usage limits
```

Prevent double-submit and duplicate payment processing.

---

# 72. IDEMPOTENCY

Idempotency is required for:

```text
Payment callbacks
Webhooks
Mock publish
Test submit
Subscription activation
Coupon redemption
Notification delivery
```

Use idempotency keys or unique business constraints.

---

# 73. DATA INTEGRITY

Never trust:

```text
frontend role
frontend user_id
frontend price
frontend permission
frontend score
frontend marks
frontend subscription status
```

The backend must derive authoritative values.

---

# 74. ANALYTICS ARCHITECTURE

Do not run expensive analytics directly against transactional tables on every dashboard load.

Recommended:

```text
Transactional DB
      ↓
Events / Jobs
      ↓
Aggregation
      ↓
Analytics tables / cache
      ↓
Dashboard
```

Examples:

```text
daily_user_metrics
mock_performance_metrics
question_quality_metrics
subscription_metrics
```

These may be introduced as the platform scales.

---

# 75. REAL-TIME DATA

Use WebSocket/realtime infrastructure for:

```text
Live mock participants
Live session status
Admin control actions
Broadcast alerts
Mock status
```

Redis may support:

```text
presence
pub/sub
short-lived state
rate limiting
```

Do not use database polling every few seconds as the default real-time architecture.

---

# 76. FILE UPLOAD SECURITY

Every upload must validate:

```text
MIME type
extension
file size
dimensions
content type
ownership
authorization
```

Recommended flow:

```text
Client
 ↓
Signed upload / upload API
 ↓
Object Storage
 ↓
Virus/content validation where required
 ↓
Media Registry
 ↓
Domain relation
```

For mock posters:

```text
JPEG
PNG
WebP
```

may be allowed according to product policy.

---

# 77. DATABASE MIGRATION RULES

Use a migration tool.

Recommended:

```text
Prisma Migrate
```

or an equivalent migration framework.

Never manually modify production schema without a tracked migration.

Migration workflow:

```text
Schema change
 ↓
Migration
 ↓
Review
 ↓
Test DB
 ↓
Integration tests
 ↓
Production migration
```

---

# 78. SEED DATA

Required seeds:

```text
Roles
Permissions
Role-Permission mappings
Difficulty levels
Languages
Initial taxonomy where applicable
Admin bootstrap configuration
```

Seed scripts must be idempotent.

Running seed twice must not create duplicates.

---

# 79. BACKUP & RECOVERY

Production PostgreSQL must have:

```text
Automated backups
Point-in-time recovery
Retention policy
Restore testing
Monitoring
```

A backup that has never been restored/tested must not be considered verified.

---

# 80. DATABASE SECURITY

Required:

- Least-privilege DB users
- Separate development/staging/production credentials
- SSL/TLS database connections where applicable
- Secret manager/environment variables
- No credentials committed to Git
- No database credentials in frontend
- Audit privileged operations

---

# 81. MULTI-TENANCY

The initial architecture is assumed to be single-platform / single-tenant.

If multi-tenant support becomes necessary later, introduce:

```text
organization_id
```

systematically across domain tables.

Do NOT partially introduce tenant IDs without a complete authorization strategy.

---

# 82. DATA RETENTION

Retention rules should be defined for:

```text
security events
audit logs
notifications
test sessions
test answers
payment events
webhooks
temporary uploads
background jobs
```

Never delete data solely to make tables smaller without a retention policy.

---

# 83. LEGACY DATABASE MIGRATION

The existing platform contains a legacy PHP/MySQL-style data architecture.

Migration must NOT be:

```text
old DB → blindly copy everything → new DB
```

Instead:

```text
Legacy Audit
 ↓
Field Mapping
 ↓
Data Cleaning
 ↓
Transformation
 ↓
Validation
 ↓
Import
 ↓
Reconciliation
 ↓
Read-only legacy fallback
 ↓
Cutover
```

Every migrated entity must have a reconciliation report.

---

# 84. LEGACY ID MAPPING

If legacy IDs must be preserved for migration traceability:

## migration_id_map

```text
id UUID PK
entity_type VARCHAR
legacy_id VARCHAR
new_id UUID
migrated_at TIMESTAMPTZ
```

Constraint:

```text
UNIQUE(entity_type, legacy_id)
```

Do not use legacy numeric IDs as the permanent architectural identity if the new system uses UUIDs.

---

# 85. RECOMMENDED ENTITY RELATIONSHIP

```text
                         ┌─────────────┐
                         │    USERS    │
                         └──────┬──────┘
                                │
                 ┌──────────────┼──────────────┐
                 │              │              │
             PROFILES         ROLES       SUBSCRIPTIONS
                 │              │              │
                 │        PERMISSIONS       PLANS
                 │                             │
                 │                        ENTITLEMENTS
                 │
                 ▼
           ┌─────────────┐
           │  QUESTIONS  │
           └──────┬──────┘
                  │
        ┌─────────┼─────────┐
        ▼         ▼         ▼
     OPTIONS    MEDIA    REVIEWS
                  │
                  ▼
              ┌─────────┐
              │  MOCKS  │
              └────┬────┘
                   │
          ┌────────┼─────────┐
          ▼        ▼         ▼
       QUESTIONS SCHEDULE  REVIEWS
          │
          ▼
      TEST SESSIONS
          │
      ┌───┴────┐
      ▼        ▼
   ANSWERS   RESULTS
```

---

# 86. DATABASE → APPLICATION BOUNDARY

The frontend must NEVER:

```text
query PostgreSQL
write PostgreSQL
calculate authoritative score
approve questions locally
publish mocks locally
activate subscriptions locally
```

Instead:

```text
Next.js
   ↓
NestJS API
   ↓
Domain Service
   ↓
Repository / ORM
   ↓
PostgreSQL
```

---

# 87. ORM RECOMMENDATION

Recommended:

```text
Prisma
```

Use:

```text
schema.prisma
migrations/
seed/
```

Repositories/services should encapsulate business operations.

Do not put complex business rules directly inside React components.

---

# 88. DOMAIN SERVICE EXAMPLES

Recommended services:

```text
AuthService
PermissionService
QuestionService
QuestionReviewService
MockService
MockScheduleService
MockPublishService
TestSessionService
ResultService
PerformanceService
LeaderboardService
SubscriptionService
PaymentService
CouponService
NotificationService
AnnouncementService
EnrollmentService
AuditService
```

---

# 89. DATABASE TRANSACTION EXAMPLE — MOCK PUBLISH

```text
POST /api/v1/mocks/:id/publish

Auth Guard
    ↓
Permission Guard
    ↓
Mock Service
    ↓
Transaction
    ├── verify ownership / admin authority
    ├── verify approval status
    ├── verify question availability
    ├── verify poster/media
    ├── verify schedule
    ├── update mock
    ├── create audit event
    └── commit
    ↓
Emit MockPublished event
    ↓
Invalidate mock cache
    ↓
Notify eligible users
```

---

# 90. DATABASE TRANSACTION EXAMPLE — TEST SUBMISSION

```text
Submit
 ↓
Idempotency check
 ↓
Lock session
 ↓
Validate session state
 ↓
Persist final answers
 ↓
Calculate result
 ↓
Persist result
 ↓
Update performance aggregates
 ↓
Queue leaderboard update
 ↓
Audit
 ↓
Commit
```

---

# 91. FINAL TABLE INVENTORY

Core identity:

```text
users
roles
user_roles
permissions
role_permissions
user_permissions
user_profiles
student_profiles
aspirant_profiles
expert_profiles
admin_profiles
user_sessions
security_events
```

Taxonomy:

```text
boards
classes
subjects
exams
exam_categories
topics
languages
difficulties
```

Questions:

```text
questions
question_options
question_media
question_subjects
question_topics
question_exams
question_reviews
question_versions
```

Mocks:

```text
mocks
mock_media
mock_questions
mock_reviews
mock_schedules
mock_audiences
```

Tests:

```text
test_sessions
test_answers
test_results
user_performance_snapshots
leaderboard_entries
bookmarks
```

Notifications:

```text
notifications
notification_reads
notification_preferences
announcements
announcement_targets
```

Enrollment:

```text
schools
enrollment_batches
enrollment_members
```

Subscriptions:

```text
subscription_plans
plan_entitlements
user_subscriptions
subscription_events
payments
payment_events
coupons
coupon_usages
```

Security/operations:

```text
audit_logs
media_assets
system_settings
background_jobs
migration_id_map
```

---

# 92. FINAL ACCEPTANCE CRITERIA

## Identity

- [ ] Users
- [ ] Roles
- [ ] Permissions
- [ ] Profiles
- [ ] Sessions

## Content

- [ ] Questions
- [ ] Options
- [ ] Media
- [ ] Taxonomy
- [ ] Review
- [ ] Versions

## Mock

- [ ] Mock
- [ ] Mock questions
- [ ] Poster/media
- [ ] Review
- [ ] Schedule
- [ ] Audience

## Exam

- [ ] Sessions
- [ ] Answers
- [ ] Results
- [ ] Performance
- [ ] Leaderboards
- [ ] Bookmarks

## Platform

- [ ] Notifications
- [ ] Announcements
- [ ] Enrollment
- [ ] Subscriptions
- [ ] Payments
- [ ] Coupons

## Security

- [ ] RBAC
- [ ] Server-side authorization
- [ ] Audit
- [ ] Security events
- [ ] Sessions
- [ ] Idempotency

## Infrastructure

- [ ] Redis
- [ ] Object storage
- [ ] Queue
- [ ] Backups
- [ ] Migrations
- [ ] Monitoring

---

# 93. ANTIGRAVITY DATABASE IMPLEMENTATION CONTRACT

When implementing the new database:

1. Read `01_INDEX_PAGE_DESIGN_SPEC.md`.
2. Read `02_ROLE_DASHBOARD_DESIGN_AND_PERMISSIONS.md`.
3. Treat this file as the database contract.
4. Inspect the legacy schema before migration.
5. Never delete or overwrite the legacy database during development.
6. Create a completely tracked migration history.
7. Use UUIDs for new primary keys.
8. Use PostgreSQL constraints aggressively for data integrity.
9. Use transactions for multi-table business operations.
10. Implement RBAC centrally.
11. Implement subscription entitlements centrally.
12. Never trust frontend permissions.
13. Never store image binaries inside relational tables without explicit justification.
14. Use object storage for posters, avatars, question images, and documents.
15. Add indexes based on expected query patterns.
16. Add unique constraints for idempotency.
17. Make seed scripts idempotent.
18. Generate ERD/documentation from the actual schema after implementation.
19. Run migration tests against a clean database.
20. Run rollback/recovery tests where supported.
21. Compare implemented schema against this specification before declaring completion.
22. Report every deviation from this document.
23. Do not perform Git reset, force checkout, destructive diff, or destructive repository replacement.
24. Do not modify unrelated legacy modules during database foundation work.
25. Preserve legacy data until migration verification is complete.

---

# 94. FINAL ARCHITECTURE

```text
                    ┌───────────────────────┐
                    │       Next.js         │
                    │  Student/Aspirant     │
                    │  Expert/Admin         │
                    └───────────┬───────────┘
                                │
                         REST / WebSocket
                                │
                    ┌───────────▼───────────┐
                    │       NestJS API      │
                    ├───────────────────────┤
                    │ Auth                  │
                    │ RBAC                  │
                    │ Questions             │
                    │ Mocks                 │
                    │ Tests                 │
                    │ Results               │
                    │ Subscriptions         │
                    │ Payments               │
                    │ Notifications         │
                    │ Reports               │
                    └───────┬───────┬───────┘
                            │       │
                    ┌───────▼──┐ ┌──▼────────┐
                    │PostgreSQL│ │   Redis   │
                    │  Source  │ │ Cache/RT  │
                    │  of Truth│ │ Queue     │
                    └──────────┘ └───────────┘
                            │
                    ┌───────▼────────┐
                    │ Object Storage  │
                    │ Images/Posters  │
                    │ Avatars/Files   │
                    └─────────────────┘
```

**Core rule:**

> PostgreSQL is the authoritative transactional data store. Redis accelerates and coordinates. Object storage handles files. NestJS owns business logic and authorization. Next.js owns presentation and user experience.

This schema is the database architecture contract for the new Prefix Mock Test platform.
