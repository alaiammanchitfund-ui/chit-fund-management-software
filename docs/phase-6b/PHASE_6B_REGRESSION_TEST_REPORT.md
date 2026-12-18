# Phase 6B Regression Test Report — Alai Amman Chit Fund

**Status:** **Completed** — All checks executed after the final backend & SQLite-decommissioning edit.  
**Branch:** `phase-6b-postgresql-migration`

---

## 1. Static Build & Bundle Verification

| Check | Command | Exit Code | Result Summary |
|---|---|---:|---|
| TypeScript check | `npm run typecheck` | `0` | Passed with `0` errors across `src/`, `server/`, `shared/`, `api/`, `tests/`. |
| Production Vite bundle | `npm run build` | `0` | Built `dist/` (`2447` modules, `958ms`). |
| Frontend bundle secret scan | PowerShell `Select-String` on `dist/` | `0` | `0` matches for `sb_secret_`, `SERVICE_ROLE_KEY`, `DATABASE_URL`, `TEST_DATABASE_URL`, `SESSION_SECRET`, `KYC_SIGNING_SECRET`, `55432`, or `pooler.supabase`. |
| Active code SQLite scan | `Select-String` on `server/`, `api/`, `src/`, `tests/` | `0` | `0` references to `node:sqlite`, `DatabaseSync`, `SQLITE_DB_PATH`, or `db/database`. |

---

## 2. Full Vitest Regression & PostgreSQL Integration Results (`npm test`)

Executed after final edit (`vitest.config.ts` with `fileParallelism: false` against `TEST_DATABASE_URL` = `127.0.0.1:55432/alaiammanchitfund_test`):

- **Test Files:** **`19 passed (19)`**, `0` failed, `0` skipped
- **Tests:** **`109 passed (109)`**, `0` failed, `0` skipped
- **Exit Code:** `0` (`Duration: 34.53s`)

### Suite Breakdown
1. `tests/pgFoundation.test.ts` (`4/4` passed): DB identity, production/Supabase/VILVAH refusal, `BIGINT`/`NUMERIC`/`DATE`/`TIMESTAMPTZ`/`UUID`/`JSONB` parsing, atomic commit & constraint rollback.
2. `tests/pgAuthAdmin.test.ts` (`3/3` passed): Production `SESSION_SECRET` fail-closed, `X-Dev-Preview` blocked in test/prod, setup, `scrypt` login, session expiry, logout, RBAC, users/roles `permissions_json`, `details_json`, `client_confirmations_json`, settings.
3. `tests/pgCustomersKyc.test.ts` (`3/3` passed): Production `KYC_SIGNING_SECRET` fail-closed, path traversal & magic-byte MIME spoofing checks, customer CRUD/lookup, durable `enrollment_idempotency_keys`, multipart KYC upload/masking, user-bound signed download, review & pending delete.
4. `tests/pgConcurrencyFinancials.test.ts` (`2/2` passed): Concurrent Bid group naming (`BID1`/`BID2`/`BID3`), idempotent replay surviving pool reset (`resetPgStateForTests`), concurrent double-payment prevention (`FOR UPDATE`), concurrent double-payout prevention (`409`), Dashboard & Report totals (`MONTHLY_COLLECTION`, `FIXED_CHIT`, `OUTSTANDING_DUES`), Global `/api/search`.
5. `tests/apiWorkflows.test.ts` (`6/6` passed): Full API security, RBAC, Fixed Chit + Payment + Receipt + Payout, Bid ₹3L, scheduling/rescheduling/locking, standard/company months on PostgreSQL.
6. `tests/customerModule.test.ts` (`7/7` passed): Customer filters, completed groups, lookup, export, profile calculations.
7. `tests/groupPaymentWorkflow.test.tsx` (`9/9` passed): Fixed & Bid workflows, overdue calculation, winner selection/reassignment (`has_won` `0`/`1`), partial payments, receipts, React UI rendering.
8. `tests/inlineEnrollment.test.ts` (`12/12` passed): Inline Fixed/Bid customer creation, mobile matching, capacity/idempotency rules.
9. `tests/kycWorkflows.test.ts` (`6/6` passed): KYC engine & full upload/versioning/review/queue API workflows on PostgreSQL.
10–19. All `10` unit/UI component suites (`tests/chitCalculations.test.ts` `14`, `tests/bidCalculator.test.ts` `13`, `tests/paymentStatusFilter.test.tsx` `9`, `tests/bidSchemeGroups.test.tsx` `5`, `tests/paymentDues.test.ts` `4`, `tests/receiptView.test.tsx` `3`, `tests/reminders.test.ts` `3`, `tests/customerProfileUi.test.tsx` `3`, `tests/sidebarNavigation.test.tsx` `2`, `tests/customerBill.test.tsx` `1`) passed (`57/57`).
