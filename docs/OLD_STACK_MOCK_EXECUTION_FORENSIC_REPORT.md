# Forensic Report: Legacy Mock Execution Stack Audit

## 1. Executive Summary
This report documents the forensic analysis of the legacy ("old stack") mock-test execution workflow. The legacy system comprised a student-configured "Open Mock" flow driven by a client-side wizard, a local timer beacon, and server-side evaluation. 

Multiple severe architectural and security deficiencies were identified in the old stack, including client-side control over core properties, exposed correct options, lack of session isolation, and weak progress restoration.

---

## 2. The 6-Step Custom Mock Wizard Flow
In the legacy stack, students initiated a custom test using a wizard governed by the following state machine:

- **Step 1: Language**: Select language (English/Bengali/Hindi)
- **Step 2: Class/Category**: Select class/board or exam category
- **Step 3: Subject/Exam**: Select subject or specific competitive exam
- **Step 4: Difficulty**: Select difficulty (Easy, Medium, Hard, Adaptive, Mixed)
- **Step 5: Instructions**: Display instructions, duration, negative marking
- **Step 6: Accept Terms & Start**: Accept rules and click "Begin Mock Test"

### State Management Discrepancies
- **Client-Authoritative Steps**: In the legacy client, wizard steps were navigated purely via client-side variables (`currentStep++`). If a student refreshed the page, the entire wizard state was lost.
- **No Mid-Wizard Persistence**: Draft settings were stored only in ephemeral local memory, forcing the student to re-select options from Step 1 on error/reload.

---

## 3. Session and API Integrity Gaps
The old stack API surface suffered from major authorization and validation vulnerabilities:

### 3.1. Parameter Spoofing
- **Trusting the Browser**: The API endpoints accepted parameters like `duration_mins`, `question_count`, `marks_correct`, and `marks_negative` directly from the HTTP POST payload at test initialization.
- **Exploitation Vector**: A student could modify these properties in the browser console (e.g., setting `duration_mins: 9999` or `marks_negative: 0`), and the server would blindly accept them.

### 3.2. Leakage of Correct Answers
- **Pre-Loaded Keys**: The question-retrieval API loaded full question details—including the option flags `is_correct`—during the active test session.
- **Exploitation Vector**: By inspecting the WebSocket frames or HTTP responses, a student could view the correct options in the browser developer tools before answering.

### 3.3. Session Isolation & IDOR
- **Weak Ownership Check**: The answer-saving endpoint (`save-answer.php`) verified only the presence of a session cookie, but did not match the user ID of the session with the authenticated user ID.
- **Exploitation Vector**: An authenticated user could submit answers to another student's test session simply by guessable sequential integer session IDs (Insecure Direct Object Reference).

---

## 4. Timer Synchronization & Heartbeat Analysis
- **Timer Drift**: The countdown timer was driven entirely by client-side Javascript `setInterval`. When the tab was backgrounded, the browser throttled interval execution, causing the timer to lag behind real-world time.
- **Beacon Heartbeat**: The client transmitted periodic heartbeats to save state, but did not cross-reference the server timestamp to adjust the local timer. This allowed students to gain extra attempt time by pausing browser execution.
- **Terminal State Sync**: The test session did not auto-expire on the server at `start_time + duration`. It relied on the client sending a final `submit` action. If the client closed the tab, the session remained permanently "active" or "stuck".

---

## 5. Scoring and Evaluation Logic
- **Server Evaluation**: Scoring was executed on the server during submission by matching option keys.
- **Negative Marks Control**: Negative marking was applied using values received from the client-side configuration payload rather than database-defined difficulty levels, making scoring rules subject to tamper.

---

## 6. Recommendations Implemented in the New Stack
1. **Server-Authoritative State**: Move wizard state persistence to Supabase.
2. **Subscription/Access Verifications**: Embed subscription entitlement checks at the gateway layer of mock routes.
3. **No Answers in Payload**: Completely strip the `is_correct` field from question options returned during active sessions.
4. **Server-Side Expiry**: Force session expiry based on server-calculated `started_at + time_limit_seconds`.
