# Functional Security Report: Mock Test System

## 1. Security Architecture Goals
The redesigned Mock Assessment system guarantees high-integrity exams through state isolation, server-authoritative timers, and row-level access controls.

---

## 2. Threat Vector Mitigations

### 2.1. Insecure Direct Object Reference (IDOR) & Session Isolation
- **Threat**: A student intercepts request payloads and switches the `sessionId` to copy, view, or write answers to another student's exam session.
- **Mitigation**: All endpoints (`session/[id]`, `save-answer`, `heartbeat`, `submit`, `history/[sessionId]`) fetch the authenticated user ID via Supabase JWT verification (`supabase.auth.getUser()`) and verify that it matches `test_sessions.user_id` before processing reads or writes.

```javascript
if (session.user_id !== user.id) {
  return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
}
```

---

## 2.2. Unauthorized Answer Access / Client Cheats
- **Threat**: Students view the correct option key (`is_correct`) in JSON payloads by inspecting network frames during active tests.
- **Mitigation**: 
  - `GET /api/student/mocks/session/[id]` and `POST /api/student/mocks/open/start` query only option keys and display text:
    `select("id, question_id, option_key, option_text, sort_order")`
  - The correctness attribute `is_correct` is completely omitted from active-session payloads.
  - Correct options are only queried server-side during grading inside the `submit` route.

---

## 2.3. Parameter Spoofing & Client Trust Bypass
- **Threat**: Students submit custom question count, duration, subject, or grading settings via POST payloads.
- **Mitigation**:
  - All configurations (question count, marks, negative marks, duration) are resolved server-side from `system_settings` (`open_mock_config`) or the `questions` and `mocks` database tables.
  - The client is never trusted to specify scoring coefficients or exam lengths.

---

## 2.4. Timer Overrides & Infinite Attempt Exploits
- **Threat**: Students freeze client-side timers, block network requests, or modify local clocks to extend their duration.
- **Mitigation**:
  - The client timer is purely for visual display.
  - The server calculates remaining time dynamically:
    `server_time_remaining = max(0, time_limit_seconds - (now - started_at))`
  - The 90-second heartbeat and the answer-saving endpoint sync local clocks to this server-authoritative value.
  - If `server_time_remaining <= 0`, the session status is set to `'expired'` in the database, blocking any further answer submissions.

---

## 2.5. Duplicate Concurrent Sessions
- **Threat**: Students open multiple tabs to solve different parts of the exam concurrently or retake the same exam simultaneously.
- **Mitigation**:
  - Prior to starting or creating a session, the system queries the database for existing active attempts (`status IN ('created', 'active', 'paused')`).
  - If a session exists, the system blocks the creation of a new session and redirects the user to resume the active attempt.
