# Phase 6B PostgreSQL Migration Plan — Alai Amman Chit Fund

**Target Database:** Supabase PostgreSQL `17.12` (`dxbthtswkzqzekgwyyqx`, `eu-west-1`)  
**Target Storage:** Private Supabase Storage bucket `kyc-documents` (5 MB max; `image/jpeg`, `image/png`, `application/pdf`)  
**Guiding Principle:** Preserve 100% of existing Express API contracts, `scrypt` + `chitflow_session` auth/RBAC, React UI, and Fixed/Bid Chit business rules while completely decommissioning SQLite from active application runtime paths.

---

## 1. Core Driver & Type Compatibility Architecture (`server/db/postgres.ts`)

Before migrating routes, harden `server/db/postgres.ts` so PostgreSQL wire types match the JavaScript types expected by Express routes, `shared/` calculation engines, and `src/` React components:

1. **`BIGINT` (`int8`, OID `20`) Handling:**
   - `pg` defaults to returning `int8` columns (primary keys, foreign keys, `amount_paise`, `COUNT(*)`) as **strings**.
   - Parse OID `20` via `pg.types.setTypeParser(20, (val) => Number(val))` (safe for all IDs and INR paise totals well within `Number.MAX_SAFE_INTEGER`), and cast aggregate `SUM(...)` (`numeric`) with `::bigint` or explicit `Number(...)` normalization in queries.
2. **`DATE` (`date`, OID `1082`) & `TIMESTAMPTZ` Handling:**
   - `pg` defaults to converting `DATE` columns into local-timezone JS `Date` objects, which breaks `YYYY-MM-DD` comparisons in React and `businessDate.ts`.
   - Register `pg.types.setTypeParser(1082, (val) => val)` so `DATE` columns remain exact `'YYYY-MM-DD'` strings. Normalize `TIMESTAMPTZ` (`1184`) / `TIMESTAMP` (`1114`) consistently to ISO strings expected by API consumers.
3. **`JSONB` Serialization Compatibility:**
   - PostgreSQL `JSONB` columns (`user_roles.permissions_json`, `bid_scheme.reserved_months_json`, `fixed_dues`/`member_dues`/`receipts` `snapshot_json`, `audit_logs.details_json`, `bid_month.client_confirmations_json`) return parsed JS objects via `pg`, whereas SQLite returned JSON strings.
   - **Frontend Check (`AdminPages.tsx:547`):** Existing frontend code invokes `JSON.parse(...)` on permission strings (`permissions_json`) and other JSON string fields.
   - **Plan:** Preserve exact API response shapes by normalizing `JSONB` fields back to JSON strings where the API contract returns `*_json` strings (while accepting both objects and strings on server read helpers).
4. **`BOOLEAN` vs Integer Flags (`0` / `1`):**
   - Convert SQLite `= 1` / `= 0` predicates in SQL to `= TRUE` / `= FALSE`. Ensure response payloads keep booleans / `0|1` flags strictly compatible with existing frontend TypeScript interfaces (`shared/types.ts`).
5. **SQL Dialect Translation Rules:**
   - Placeholders: `?` → `$1, $2, ...`
   - Timestamps: `datetime('now')` → `NOW()` (or explicit UTC timestamp parameter)
   - String aggregation: `GROUP_CONCAT(col, ', ')` → `STRING_AGG(col::text, ', ')`
   - Case-insensitive compare/search: `COLLATE NOCASE` → `LOWER(...)` / `ILIKE`
   - Suffix match (`SUBSTR(phone, -10)`): `RIGHT(phone, 10)`
   - JSON checks (`json_valid(...) AND json_extract(...)`): `snapshot_json->>'memberCount'`
   - Two-argument clamp (`MAX(0, expr)` in `paymentRoutes.ts:782`): `GREATEST(0, expr)`
   - Inserted row IDs (`res.lastInsertRowid`): `INSERT ... RETURNING id`
   - Code generation (`CUST-XXXX`, `PAY-*`, `RCPT-*`, `PAYOUT-*`): Replace race-prone `COALESCE(MAX(id), 0) + 1` with sequence-backed `RETURNING id` or `nextval(pg_get_serial_sequence(...))` inside the transaction.

---

## 2. Serverless & App Initialization Strategy (`api/index.ts`, `server/index.ts`, `vite.config.ts`)

- **Remove Synchronous Top-Level DB Init:** `server/index.ts` currently calls `initializeDatabase()` synchronously at module evaluation time.
- **Implement Lazy Idempotent Init (`ensureInitialized()`):**
  - Export `ensureInitialized(): Promise<void>` caching a single in-flight promise (reset on transient failure so retries succeed).
  - Verify PostgreSQL connectivity & seed presence lightly (`SELECT 1` / verify `user_roles` & `company_settings` exist — **never** run DDL or alter schema at runtime).
  - Attach an Express pre-route middleware on `/api/*` (except lightweight `/api/health` diagnostics if needed) that awaits `ensureInitialized()` so both local Vite (`vite.config.ts`), `server/start.ts`, and Vercel serverless (`api/index.ts`) share one safe lifecycle.

---

## 3. Ordered Migration Execution Sub-Phases (After User Approval)

### Sub-Phase 6B.1 — Foundation, Type Parsers & Startup Guard
- Update `server/db/postgres.ts` with `int8` & `date` type parsers and health/reference checks.
- Export permission constants (`SUPER_ADMIN_PERMISSIONS`, `ADMIN_DEFAULT_PERMISSIONS`) and shared async DB helpers without instantiating SQLite in runtime modules.
- Update `server/index.ts` (`ensureInitialized()` + async `GET /api/search`).

### Sub-Phase 6B.2 — Authentication, RBAC & Admin Settings
- Migrate `server/security/auth.ts` (`loadUserById`, `loadDevPreviewUser`, `recordAuditLog`, production `SESSION_SECRET` fail-closed guard).
- Migrate `server/routes/authRoutes.ts` (`setup`, `login`, `logout`, `me`, `change-password`, `reset-user-password`).
- Migrate `server/routes/adminRoutes.ts` (`notifications`, `users`, `roles/permissions`, `audit-logs`, `company_settings`).

### Sub-Phase 6B.3 — Customer Management & Enrollment Idempotency
- Migrate `server/services/customerEnrollmentService.ts`:
  - `findCustomersByMobile` & `resolveOrCreateCustomerInTx(client, ...)` using `PoolClient`.
  - Replace volatile in-memory `recentEnrollmentKeys` `Map` with durable `enrollment_idempotency_keys` PostgreSQL persistence (`ON CONFLICT` handling + payload replay).
- Migrate `server/routes/customerRoutes.ts` (including `loadCustomerProfilePayload`, `lookup`, `available-members`, `export`).

### Sub-Phase 6B.4 — KYC Metadata & Private Supabase Storage
- Migrate `server/services/kycStorageService.ts` from local disk (`PRIVATE_KYC_ROOT`) to private Supabase Storage bucket `kyc-documents` (`getSupabaseAdminClient().storage.from('kyc-documents')`), retaining magic-byte MIME verification (`detectVerifiedMimeType`) and 5 MB enforcement, plus fail-closed `KYC_SIGNING_SECRET` validation.
- Migrate `server/services/kycService.ts` (37 SQLite queries → async `pgQuery`/`runPgTransaction`, `FOR UPDATE` on review/recalculation, storage cleanup on rolled-back upload or pending delete).
- Migrate `server/routes/kycRoutes.ts` (stream or short-lived signed access strictly gated behind Express `requireAuth` + `requirePermission('kyc.view')`).

### Sub-Phase 6B.5 — Fixed Chit & Bid Chit Core Modules
- Migrate `server/routes/fixedChitRoutes.ts` (9 handlers): Series A–D, 20-month schedules, 96%/4% payout math, transactional enrollment + 20 monthly dues creation with `FOR UPDATE` locking.
- Migrate `server/routes/bidChitRoutes.ts` (13 route handlers): Schemes `BID_1L`, `BID_3L`, `BID_4L`, `BID_4_8L`; `nextBidGroupName` concurrency-safe group naming; auction schedule, preview, live finalization, `BID_1L` standardized reserve checks, winner updates, reversals, and payouts with `FOR UPDATE` row locks.

### Sub-Phase 6B.6 — Payments, Receipts, Dashboard & Reports
- Migrate `server/routes/paymentRoutes.ts` (9 handlers): Atomic payment capture + receipt creation inside `runPgTransaction` with `SELECT ... FOR UPDATE` on dues/payments, `GREATEST(0, ...)`, verification, and atomic reversal.
- Migrate `server/routes/dashboardRoutes.ts` (`/summary`).
- Migrate `server/routes/reportRoutes.ts` (all 10 `reportType` modes).
- Handle `server/services/demoSeedService.ts` (convert to async Postgres or explicitly restrict to non-production synthetic testing).

### Sub-Phase 6B.7 — SQLite Decommissioning & Test Suite Cutover
- Remove `node:sqlite` imports and SQLite fallbacks from `server/` runtime code so PostgreSQL is the sole operational database.
- Cut over the 5 Vitest integration test files from `SQLITE_DB_PATH` to the approved isolated PostgreSQL test harness (using synthetic test data only).
- Execute full `npm run typecheck`, `npm test`, and live E2E synthetic verification across all endpoints.

---

## 4. Concurrency & Transaction Boundaries

Operations requiring explicit `runPgTransaction` + `SELECT ... FOR UPDATE`:
- **Fixed & Bid Enrollment:** Lock target group (`fixed_groups` / `bid_group`), check capacity and duplicate customer enrollment, check `enrollment_idempotency_keys`, insert membership + monthly dues, store idempotency response.
- **Payment Recording & Verification:** Lock target due (`fixed_dues` / `member_dues`) or payment (`payments`), verify remaining unpaid balance (`amount_paise`), insert payment & receipt with unique constraint enforcement, update due settled totals.
- **Payment & Auction Reversal:** Lock payment / `bid_month`, validate reversible state (not already reversed/settled improperly), reverse atomically, write audit log.
- **Auction Finalization & Payouts:** Lock `bid_group` / `bid_month` / `fixed_customers`, enforce unique winner / payout guards, update status, write `payouts` + `audit_logs`.
