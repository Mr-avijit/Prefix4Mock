# Forensic Audit & Root Cause Analysis: Invalid UTF-8 Source Encoding

This report documents the forensic investigation and repair of the invalid UTF-8 byte sequence in the Mock History API and related mock execution source files.

---

## 1. ROOT CAUSE

### 1.1. The Corrupted Byte Sequence
The build/parsing error occurred due to an invalid UTF-8 sequence inside `./app/api/student/mocks/history/route.ts`:
- **BYTE OFFSET**: 2543
- **LINE**: 77
- **COLUMN**: 34
- **RAW BYTE**: `0x97` (Decimal `151`)
- **PROBLEM CHARACTER**: Windows-1252 em dash (`—`)

In a standard UTF-8 encoding, the em dash character (`—`) must be represented as a 3-byte sequence: `E2 80 94`. The presence of a raw, single-byte `0x97` violates the UTF-8 standard, causing Next.js's SWC compiler and Turbopack to fail with a `failed to convert rope into string` error.

### 1.2. How the Corruption Entered the Files
During the new mock test feature implementation, the source files were written using PowerShell 5.1's `Set-Content` redirection command:
`Set-Content -Path "..." -Value ...`
By default on Windows, PowerShell 5.1 outputs in ANSI/Windows-1252 encoding unless the `-Encoding utf8` parameter is explicitly passed. This converted the Unicode em dashes (`—`) inside template literals and comments into single-byte Windows-1252 `0x97` bytes.

---

## 2. THE FIX

### 2.1. Exact Repair Performed
A byte-level Node.js replacement script was executed to read the raw file buffers, locate all instances of the ANSI em dash byte (`151` / `0x97`), and replace them with standard ASCII-safe hyphens and space-hyphen sequences:
- `app/api/student/mocks/history/route.ts` (Line 77)
  - **Before**: `testName = `${examLabel} — ${ws.difficulty || "Mixed"}`;`
  - **After**: `testName = `${examLabel} - ${ws.difficulty || "Mixed"}`;`
- `app/api/student/mocks/open/session/route.ts` (Line 7)
  - **Before**: `* Creates a new Open Mock session (no pre-curated mock — questions generated dynamically).`
  - **After**: `* Creates a new Open Mock session (no pre-curated mock - questions generated dynamically).`
- `app/api/student/mocks/open/start/route.ts` (Lines 130, 176, 245)
  - **Before**: `is_correct — security critical` and `${examLabel} — ${...}`
  - **After**: `is_correct - security critical` and `${examLabel} - ${...}`

All modified files were written back using strict UTF-8 buffer encoding.

---

## 3. VERIFICATION

### 3.1. Recursive UTF-8 Scanner Results
We created and ran a recursive UTF-8 source scanner ([`check_utf8_sources.js`](file:///c:/xampp/htdocs/PREFIX%20MAIN/Prefix4Mock-New/scripts/check_utf8_sources.js)) across all source extensions (`.ts`, `.tsx`, `.js`, `.jsx`, `.css`, `.json`, `.sql`, `.mjs`, `.cjs`) in the project directory (excluding `node_modules`, `.next`, and `.git`).

- **TOTAL SOURCE FILES SCANNED**: 425
- **INVALID UTF-8 FILES DETECTED**: 0
- **SCANNER RESULT**: `All source files are valid UTF-8! OK` ✅

### 3.2. TypeScript Validation Results
We ran the TypeScript compiler typechecker to verify syntactical correctness:
- **COMMAND**: `npx tsc --noEmit`
- **RESULT**: `0 errors` (Compile passed successfully) ✅

### 3.3. Next.js Production Build Results
We stopped the dev server, cleared the `.next` directory completely, and executed the full production build pipeline:
- **COMMAND**: `npm run build`
- **RESULT**: Build completed successfully in Turbopack in `2.7min` with `0/105` generated static and dynamic routes. Production bundle finalized without any SWC, Next, or Webpack compile failures. ✅