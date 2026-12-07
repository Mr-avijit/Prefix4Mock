# PREFIX4MOCK — SCHOOL MANAGEMENT DATA FETCH AUDIT

**Audit Date:** 2026-12-07  
**Staging Table Audited:** `public.schools` (`73,377` rows verified read-only)

---

## Root Causes Found

1. **API Envelope Contract Mismatch (`CRITICAL` — broke 100% of loads/saves):**
   - Backend `sendSuccess()` in [backend/src/utils/response.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/utils/response.ts) returns `{ success: true, data, message }`.
   - Frontend [ContentManagementClient.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/content/ContentManagementClient.tsx) checked `if (json.status === "success")` at lines 92, 116, 151, 331, and 362 (`json.status` is always `undefined`), causing every school list, metadata, block, create, update, and toggle request to be ignored or report failure despite valid DB data.
2. **HTTP Method Mismatch (`PUT` vs `PATCH` -> HTTP 405):**
   - `ContentManagementClient.tsx` sent `method: "PATCH"` for edit & status toggle, whereas `/api/admin/content/schools/[id]/route.ts` only exported `GET`/`PUT` and `admin.routes.ts` only mounted `PUT /content/schools/:id`.
3. **Dropped Query Parameters & Restricted Search/Sort:**
   - `AdminController.getSchools` (`admin.controller.ts`) failed to extract `category`, `pin_code`, `sortBy`, and `sortOrder`.
   - `SchoolService.getSchoolsList` (`school.service.ts`) omitted `pin_code` from `where.OR` text search and omitted `pin_code`, `status`, `category`, `management` from `allowedSortFields`.
4. **Unbounded 73,377-Row Memory Scan for Dropdown Metadata:**
   - `SchoolService.getDistinctMetadata` and `SchoolService.getDistinctBlocks` fetched every row in `public.schools` into Node memory and deduplicated with `Set`.

---

## Fixes Applied & Live Verification

| File | Fix |
|---|---|
| [ContentManagementClient.tsx](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/components/admin/content/ContentManagementClient.tsx) | Updated all 5 response checks to `res.ok && (json.success || json.status === "success")` and switched update/status toggle requests to `PUT`. |
| [frontend/app/api/admin/content/schools/[id]/route.ts](file:///Users/apple/Desktop/Prefix4Mock-New/frontend/app/api/admin/content/schools/%5Bid%5D/route.ts) | Exported `PATCH` alongside `GET` and `PUT`. |
| [backend/src/routes/admin.routes.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/routes/admin.routes.ts) | Mounted `PATCH /content/schools/:id` alongside `PUT /content/schools/:id`. |
| [backend/src/controllers/admin.controller.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/controllers/admin.controller.ts) | Forwarded `category`, `pin_code`, `sortBy`, and `sortOrder` to `SchoolService.getSchoolsList`. |
| [backend/src/services/school.service.ts](file:///Users/apple/Desktop/Prefix4Mock-New/backend/src/services/school.service.ts) | Added `pin_code` partial match + `OR` search, expanded `allowedSortFields`, and replaced full-table scans with `prisma.schools.findMany({ distinct: [...] })`. |

**Live Staging Read-Only Verification Output:**
- `SchoolService.getSchoolsList({ page: 1, limit: 5 })` returned `totalRecords = 73,377`, `schoolsPageCount = 5` (first row: `(NAMOTALA) FIELDPARA SSK`, `MALDAH`, `active`).
- `SchoolService.getDistinctMetadata()` returned `22` districts, `8` categories, and `14` managements via SQL `DISTINCT` queries.
- Automated `deep-internal-integration-audit.test.ts` verified parameter forwarding, sorting, `DISTINCT` queries, and both `PUT` & `PATCH` through Express `createApp()`.
