# Phase 6B Testing & Verification Plan — Alai Amman Chit Fund

**Target Environment:** Local Express + Vitest + TypeScript connected to Supabase PostgreSQL `dxbthtswkzqzekgwyyqx` (`eu-west-1`) & private bucket `kyc-documents`  
**Strict Data Rule:** Use **synthetic test data only**. Never use real customer Aadhaar, PAN, banking, or payment records during automated or manual testing.

---

## 1. Vitest Suite Cutover Strategy (`5` Integration Test Files)

Currently `5` Vitest files configure `process.env.SQLITE_DB_PATH` (`NODE_ENV=test`) and import `server/index.ts`:
1. `tests/apiWorkflows.test.ts`
2. `tests/customerModule.test.ts`
3. `tests/groupPaymentWorkflow.test.tsx`
4. `tests/inlineEnrollment.test.ts`
5. `tests/kycWorkflows.test.ts`

Since operational code will completely decommission SQLite (no runtime SQLite fallback allowed in dev/prod/Vercel):
- **Option A (Recommended — Isolated Synthetic Test Schema or Transaction/Cleanup Harness):** Configure test suite runs against a dedicated isolated PostgreSQL test database/schema or clean synthetic test prefix on a test-authorized target with automatic synthetic cleanup before/after each suite (preserving Migration `005` reference seed tables untouched).
- **Option B (Two-Layer Verification):** Run fast unit/mocked repository tests in CI + live integration tests against dedicated test Supabase/PostgreSQL instance.
- **Requires User Approval:** Confirm the preferred test-database isolation strategy before modifying the `5` test files so synthetic tests never risk polluting or colliding with live client data on `dxbthtswkzqzekgwyyqx`.

---

## 2. Verification Matrix (Covering All Acceptance Criteria)

| # | Test Area | Verification Scope & Expected Outcome |
|---|---|---|
| 1 | **Static & Bundle Checks** | `npm run typecheck` (exit `0`), `npm run build` (no server secrets or `server/db/*` bundled into `dist/` frontend), `.env` ignored by Git. |
| 2 | **PostgreSQL & Storage Startup** | Lazy `ensureInitialized()` succeeds via Vite (`vite.config.ts`), `server/start.ts`, and `api/index.ts`; pool survives repeated API calls and shuts down cleanly. |
| 3 | **Authentication & RBAC** | `POST /api/auth/setup` creates initial Super Admin cleanly; `scrypt` login issues `chitflow_session`; wrong password rejected (`401`); `/me`, `/change-password`, `/reset-user-password`, `/logout` verified; unauthorized endpoints return `401`/`403`; fail-closed when `SESSION_SECRET` missing in production mode. |
| 4 | **Customer CRUD & Search** | Synthetic customer creation generates collision-free `CUST-XXXX`; listing, lookup by 10-digit phone, edit, profile payload, global `/api/search`, and export work cleanly. |
| 5 | **Customer KYC & Private Storage** | Upload synthetic JPEG/PNG/PDF (`<= 5 MB`) to `kyc-documents`; reject disguised MIME magic-bytes or `> 5 MB`; delete pending doc removes both DB row and Storage object; review (`VERIFIED`/`REJECTED`) recalculates customer KYC status & logs `kyc_audit_logs`; authorized `signed-url` / `file` succeeds; unauthenticated/unauthorized download returns `401`/`403`; bucket remains `public = false`. |
| 6 | **Fixed Chit Workflows & Rules** | Series `A–D`, 20-month schedules, 96% payout, and 4% commission verified unchanged; group creation (`POST /api/fixed-chit/groups`) & enrollment (`POST /api/fixed-chit/memberships`) generate 20 monthly `fixed_dues`; duplicate customer/capacity rejected; payout endpoint records payout and blocks double payout. |
| 7 | **Bid Chit Workflows & Rules** | Schemes `BID_1L`, `BID_3L`, `BID_4L`, `BID_4_8L` verified unchanged; `nextBidGroupName` avoids naming conflicts; enrollment creates dues; auction schedule/calendar/preview work; `POST /auctions/finalize` (and `/months/process` alias) sets winner & calculates dues atomically; `PATCH /months/:monthId/winner`, `POST /auctions/:bidMonthId/reverse`, and `POST /auctions/:bidMonthId/payout` work cleanly and enforce winner/payout guards. |
| 8 | **Payments, Receipts & Concurrency** | `POST /api/payments` creates `payments` + `receipts` atomically (`PAY-*`/`RCPT-*`); concurrent payment attempts against the same open due allow exactly one and reject duplicates cleanly; `PATCH /:id/verify` and `POST /:id/reverse` restore/update due status accurately; `GET /receipts`, `GET /receipts/:id`, and `GET /bills/:category/:id` (`GREATEST(0, ...)`) preserve response contracts. |
| 9 | **Enrollment Idempotency** | Duplicate concurrent/retried enrollment requests carrying the same idempotency key persist in `enrollment_idempotency_keys` and replay safely without double enrollment across server restarts. |
| 10 | **Dashboard, Reports & Admin** | `/api/dashboard/summary` and all `10` modes of `/api/reports` return accurate numeric (non-string) PostgreSQL totals matching synthetic test entries; notifications, role permission edits, audit logs, and `company_settings` persist across server restarts. |
| 11 | **Persistence Across Restart** | Restart local Node/Express server and confirm users, synthetic customers, enrollments, payments, receipts, and KYC storage objects remain persisted from PostgreSQL and Supabase Storage (`0` SQLite usage). |
| 12 | **Security Verification** | Confirm RLS stays enabled on all `24` public tables, `anon`/`authenticated` remain locked out of direct table access, no credentials/PII appear in logs, and `VILVAH` is untouched. |
