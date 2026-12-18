# Phase 6B Isolated PostgreSQL Test Environment Report — Alai Amman Chit Fund

**Status:** **Completed**  
**Branch:** `phase-6b-postgresql-migration`

---

## 1. Environment & Version Compatibility

- **Production Target (`dxbthtswkzqzekgwyyqx`):** Supabase PostgreSQL `17.12` (`eu-west-1`).
- **Isolated Local Test Instance (`127.0.0.1:55432`):** PostgreSQL `18.6` (`PostgreSQL 18.6 on x86_64-windows, compiled by msvc-19.44.35229, 64-bit`), database `alaiammanchitfund_test`. Selected per Option A contingency because PostgreSQL 17 and Docker Desktop were unavailable locally.
- **PG 18.6 vs PG 17.12 Compatibility:** All DDL and application queries restrict cleanly to PostgreSQL <= 17 SQL semantics; no PostgreSQL 18-only features are used.

---

## 2. Test Isolation & Production Connection Refusal Verification

- `TEST_DATABASE_URL` in `.env` points strictly to `127.0.0.1:55432/alaiammanchitfund_test`.
- `resolveActiveDatabaseUrl()` and `validateDatabaseUrl(..., { requireIsolatedTestTarget: true })` in `server/db/postgres.ts` verify:
  - Test runtime (`NODE_ENV === 'test' || VITEST`) refuses fallback to `DATABASE_URL`.
  - Any URL matching `DATABASE_URL`, `.supabase.co`, `.supabase.com`, `dxbthtswkzqzekgwyyqx`, `vilvah`, or non-loopback host throws a `Security violation` immediately.
- `tests/pgFoundation.test.ts` verified all four refusal cases cleanly (`4/4` tests passed).
- Read-only verification on production `dxbthtswkzqzekgwyyqx` after all test suites completed confirmed **`0` rows** in `customers`, `users`, `payments`, `receipts`, `payouts`, `fixed_groups`, `bid_group`, and `customer_documents` — proving zero synthetic test leakage.

---

## 3. Migrations & Synthetic Isolation Results (`alaiammanchitfund_test`)

- Migrations `001`–`005` applied verbatim: `24` public tables, `24` RLS-enabled tables, and all seed tables verified (`user_roles = 2`, `fixed_series = 4`, `fixed_schedule = 80`, `bid_scheme = 4`, `bid_standard_schedule = 10`, `kyc_document_categories = 8`, `company_settings = 1`).
- After running all `19` Vitest suites (`109` tests), `resetSyntheticTestData()` resets synthetic operational tables cleanly back to empty state while restoring `user_roles` and `company_settings` defaults.
- Private KYC binaries in test mode stay inside the isolated in-memory vault (`resetMockKycStorageForTests()`), never touching the production `kyc-documents` Supabase bucket.
