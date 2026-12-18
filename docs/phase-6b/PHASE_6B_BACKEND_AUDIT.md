# Phase 6B Backend Audit — Alai Amman Chit Fund

**Project:** Alai Amman Chit Fund (`alaiammanchitfund`)  
**Target Supabase Project:** `dxbthtswkzqzekgwyyqx` (`https://dxbthtswkzqzekgwyyqx.supabase.co`, `eu-west-1`, PostgreSQL `17.12`)  
**Active Git Branch:** `feature/supabase-backend-integration`  
**Audit Scope:** Stage 1 Read-Only Audit & Planning (no application code, database schema, or `.env` secrets modified in this stage).

---

## 1. Status Overview

| Area | Status | Notes |
|---|---|---|
| PostgreSQL migrations (`001`–`005`) on `dxbthtswkzqzekgwyyqx` | **Completed** | All 5 migrations applied (`001_initial_schema` through `005_reference_seed_data`); 24 public tables verified with RLS enabled and reference seed counts verified. |
| Phase 6A server DB & Storage clients (`postgres.ts`, `supabaseClient.ts`) | **Completed** | Centralized pool (`pg`), `supabase-js` admin client, TLSv1.3 connectivity, private `kyc-documents` bucket check, `typecheck`, and `97` Vitest tests verified passing. |
| Local `.env` & Git isolation | **Completed** | `.env` exists locally, is gitignored (`.gitignore` line 13), and `git ls-files ".env*"` tracks `.env.example` only. |
| Express backend & services SQLite audit | **Completed** | All backend, entry-point, service, data, and test dependencies on SQLite and local storage have been inventoried. |
| PostgreSQL route, auth, service & storage migration (`server/`) | **Not started** / **Requires approval** | Express backend still runs on synchronous `node:sqlite` (`server/db/database.ts`) and local disk KYC storage (`server/services/kycStorageService.ts`). |
| Historical SQLite `.db` inspection vs operational cutover decision | **Partially completed** / **Blocked** | Three SQLite `.db` files exist under `data/` (including an 885,832-byte `chitfund.db-wal` and two historical backups); requires user confirmation on which dataset (if any) must be imported or archived. |
| Live PostgreSQL end-to-end test suite execution | **Not started** / **Requires approval** | 5 Vitest API integration test files currently rely on `SQLITE_DB_PATH` and `node:sqlite`. |

---

## 2. Current Application Architecture & Runtime Entry Points

### 2.1 Technology Stack
- **Frontend:** React `19.3.1`, TypeScript, Vite `8.4.2` (`src/`).
- **Backend:** Express `5.3.0` (`server/index.ts`) running on Node `24.x`.
- **Database Drivers Present:**
  - Active operational DB: `node:sqlite` (`DatabaseSync` in `server/db/database.ts`).
  - Phase 6A provisioned PostgreSQL & Supabase SDKs: `pg` (`^8.23.1`), `@types/pg` (`^8.23.1`), `@supabase/supabase-js` (`^2.120.1`).
- **Validation & Uploads:** `zod` (`^4.6.7`), `multer` (`^2.5.0`).
- **Testing:** `vitest` (`^5.1.2`).

### 2.2 Server Mounting Across Environments
1. **Local Vite Development (`vite.config.ts`):** Custom plugin `chitflow-local-api` dynamically imports `./server/index.ts` and mounts the Express `app` on `/api/*`.
2. **Standalone Node Server (`server/start.ts`):** Imports `server/index.ts` and starts HTTP listening.
3. **Vercel Serverless (`vercel.json` + `api/index.ts`):** Routes `/api/(.*)` to `/api` (`api/index.ts`), which exports the Express `app` from `server/index.ts`.
   - **Critical Finding:** `server/index.ts` currently executes synchronous `initializeDatabase()` at top-level module import. On Vercel serverless, this currently falls back to `os.tmpdir()` for SQLite (ephemeral storage) and blocks module initialization if translated naively to async PostgreSQL without lazy startup handling (`ensureInitialized()`).

### 2.3 Express App Middleware & Route Structure
- `server/index.ts` mounts:
  - Global JSON response replacer (`OVERDUE` → `UNPAID`, `OVERDUE_ALERT` → `DUE_REMINDER`).
  - `GET /api/health` (public).
  - `GET /api/search` (`requireAuth`, executes 3 direct SQLite queries on `customers`, `fixed_groups`, `bid_group`, plus 1 helper/query total = 4 `db.prepare` calls).
  - 9 route modules under `/api/*`:
    1. `server/routes/authRoutes.ts` (`/api/auth`, 7 endpoints)
    2. `server/routes/dashboardRoutes.ts` (`/api/dashboard`, 1 endpoint)
    3. `server/routes/customerRoutes.ts` (`/api/customers`, 7 endpoints)
    4. `server/routes/fixedChitRoutes.ts` (`/api/fixed-chit`, 9 endpoints)
    5. `server/routes/bidChitRoutes.ts` (`/api/bid-chit`, 13 route handlers covering `/auctions/finalize` & `/months/process` alias)
    6. `server/routes/paymentRoutes.ts` (`/api/payments`, 9 endpoints)
    7. `server/routes/reportRoutes.ts` (`/api/reports`, 1 endpoint covering 10 `reportType` modes)
    8. `server/routes/adminRoutes.ts` (`/api/admin`, 11 endpoints)
    9. `server/routes/kycRoutes.ts` (`/api/kyc`, 12 endpoints)
- **Total API Surface:** `63` Express route handlers across 10 server files (or `64` counting the `['/auctions/finalize', '/months/process']` route alias separately), plus `GET /api/health` and the SPA fallback `GET /{*splat}`.

---

## 3. Authentication, Authorization & Security Boundary Audit

- **Password Hashing:** Custom `scrypt` (`salt:derived` hex format) in `server/security/auth.ts`.
- **Session Mechanism:** Signed HMAC-SHA256 `chitflow_session` HTTP-only cookie with 12-hour TTL (`loadUserById` queries `users` joined with `user_roles`).
- **RBAC:** Role permissions stored in `user_roles.permissions_json` (`SUPER_ADMIN_PERMISSIONS` = 22 permissions, `ADMIN_DEFAULT_PERMISSIONS` = 15 permissions), enforced via `requireAuth` and `requirePermission`.
- **Audit Findings in `auth.ts` & `kycStorageService.ts`:**
  - `server/security/auth.ts` falls back to an `EPHEMERAL_SECRET` if `SESSION_SECRET` is unset, and supports an `X-Dev-Preview: 1` local bypass (`loadDevPreviewUser`). Both must remain strictly disabled/fail-closed in production.
  - `server/services/kycStorageService.ts` falls back to `EPHEMERAL_SIGNING_KEY` if both `KYC_SIGNING_SECRET` and `SESSION_SECRET` are unset.
  - `.env` already has rotated `SESSION_SECRET` and `KYC_SIGNING_SECRET`, while strict runtime guards should reject ephemeral secrets outside dev/test.

---

## 4. Services, Business Logic & Frontend Preservation Audit

### 4.1 Business Logic Preservation (`shared/` & Routes)
- Pure domain calculations in `shared/fixedChitData.ts`, `shared/fixedChitEngine.ts`, `shared/bidChitData.ts`, `shared/kycEngine.ts`, `shared/billing.ts`, and `shared/businessDate.ts` have **zero SQLite dependencies** and preserve:
  - **Fixed Chit:** Series `A`, `B`, `C`, `D`; 20-month duration; 96% payout; 4% company commission.
  - **Bid Chit:** `BID_1L` (₹1,00,000 Standardized Bid), `BID_3L` (₹3,00,000 Live Auction), `BID_4L` (₹4,00,000 Live Auction), `BID_4_8L` (₹4,80,000 Live Auction).

### 4.2 Unmounted Frontend Pages vs Active Backend Routes
- Per earlier approved architectural decisions, `src/pages/ReportsPage.tsx` and `src/pages/PaymentsAndReceiptsPage.tsx` remain unmounted/unchanged in frontend navigation (`src/App.tsx` / `src/components/layout/AppShell.tsx`) for now.
- Their corresponding backend endpoints (`/api/reports` and `/api/payments`) **will** be migrated to PostgreSQL so existing admin and API workflows remain functional and consistent.

### 4.3 Service-Layer Findings
- `server/services/customerEnrollmentService.ts`: Uses synchronous `db` transaction calls and stores idempotency keys only in an **in-memory** `recentEnrollmentKeys` `Map` (`getCachedIdempotentResponse`, `storeIdempotentResponse`), which is lost on serverless cold starts or restarts. Migration `004` already created the `enrollment_idempotency_keys` PostgreSQL table so this can become durable.
- `server/services/kycService.ts` & `server/services/kycStorageService.ts`: `kycService.ts` executes 37 SQLite statements; `kycStorageService.ts` verifies file magic bytes (`detectVerifiedMimeType`) and stores files on local disk (`PRIVATE_KYC_ROOT` = `private_storage/kyc` or `os.tmpdir()` on Vercel), issuing 120-second HMAC-SHA256 tokens. `private_storage/` does not currently exist on disk. Migrating storage to Supabase's private `kyc-documents` bucket eliminates ephemeral file loss on Vercel.
- `server/services/demoSeedService.ts`: Contains `seedDemoData` / `clearDemoData` (48 SQLite operations), currently not wired to any Express route, and uses SQLite statements that must be converted or explicitly deprecated/disabled safely.
- `server/whatsapp.ts`: Uses `fetch` against Meta Graph API v25.0 (`WHATSAPP_TOKEN`, `WHATSAPP_TEMPLATE`, `WHATSAPP_PHONE_ID`) and has **zero SQLite dependency**.

---

## 5. SQLite Data & Workspace Artifacts Audit

Read-only inspection of `data/` revealed:
1. `data/chitfund.db` (`4,096` B) + `data/chitfund.db-wal` (`885,832` B) + `data/chitfund.db-shm` (`32,768` B): Opening the database currently reports `0` operational rows (`customers: 0`, `users: 0`, `payments: 0`) and only reference seed rows (`user_roles: 2`, `fixed_series: 4`, `fixed_schedule: 80`, `bid_scheme: 4`, `bid_standard_schedule: 10`, `kyc_document_categories: 8`, `company_settings: 1`). However, the `885 KB` WAL file may hold uncommitted/uncheckpointed operational frames and requires careful read-only inspection or user clarification before archival.
2. `data/before-demo-cleanup-1797583667178.db` (`372,736` B): Contains `74` customers, `9` fixed groups, `87` fixed customers, `62` fixed dues, `3` bid groups, `7` bid members, `45` bid months, `8` member dues, `8` payments, `8` receipts, `2` users, `87` audit logs, `9` notifications, `2` KYC audit logs, plus an extra non-migration table `november_2026_register` (`90` rows).
3. `data/before-nov-import-1797583214767.db` (`323,584` B): Contains `9` customers, `5` fixed groups, `5` fixed customers, `100` fixed dues, `3` bid groups, `7` bid members, `47` bid months, `24` member dues, `22` payments, `22` receipts, `2` payouts, `2` users, `86` audit logs, `11` notifications, `2` KYC audit logs.
4. `data/nov26-import.mjs` (`4,108` B) and `data/nov26-source.txt` (`2,228` B): Utility import script using `node:sqlite`.

---

## 6. Readiness & Next Step

- **Migration Readiness (Infrastructure & Schema):** Ready for Stage 2 code migration once plan approvals are granted (`dxbthtswkzqzekgwyyqx` schema, grants, RLS, private bucket, and Phase 6A connection modules are already live and verified).
- **Recommended Next Step:** Review all seven Phase 6B planning reports and provide explicit approval for Stage 2 implementation, test-database strategy, and historical SQLite data handling (`chitfund.db-wal` / backup `.db` files).
