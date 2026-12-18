# Phase 6B Data Migration & Rollback Plan — Alai Amman Chit Fund

**Target Supabase Project:** `dxbthtswkzqzekgwyyqx`  
**Strict Rule:** Zero SQLite data will be modified, deleted, checkpointed destructively, or imported into PostgreSQL without explicit client authorization specifying which source SQLite file (if any) represents authoritative client records.

---

## 1. Local SQLite Dataset Inventory (`data/` Inspection Findings)

| File / Artifact | Size | Observed Schema & Record Summary | Status & Action Required |
|---|---|---|---|
| `data/chitfund.db` (+ `chitfund.db-wal`, `chitfund.db-shm`) | `4,096` B (`db`) + `885,832` B (`wal`) + `32,768` B (`shm`) | Main DB currently queries `0` operational rows (`customers: 0`, `users: 0`, `payments: 0`) and only reference seed rows (`user_roles: 2`, `fixed_series: 4`, `fixed_schedule: 80`, `bid_scheme: 4`, `bid_standard_schedule: 10`, `kyc_document_categories: 8`, `company_settings: 1`). **However, `chitfund.db-wal` (`885 KB`) may contain uncommitted/uncheckpointed WAL frames.** | **Requires inspection confirmation:** Read-only WAL inspection (on a copied temp snapshot only, never touching live `data/`) or client decision on whether `chitfund.db` contains real data to preserve. |
| `data/before-demo-cleanup-1797583667178.db` | `372,736` B | `customers: 74`, `fixed_groups: 9`, `fixed_customers: 87`, `fixed_dues: 62`, `bid_group: 3`, `bid_members: 7`, `bid_month: 45`, `member_dues: 8`, `payments: 8`, `receipts: 8`, `payouts: 0`, `users: 2`, `audit_logs: 87`, `notifications: 9`, `kyc_audit_logs: 2`, `customer_documents: 0`, plus extra table `november_2026_register` (`90` rows). | Appears to be a pre-demo-cleanup snapshot; **do not import** unless explicitly approved by user. |
| `data/before-nov-import-1797583214767.db` | `323,584` B | `customers: 9`, `fixed_groups: 5`, `fixed_customers: 5`, `fixed_dues: 100`, `bid_group: 3`, `bid_members: 7`, `bid_month: 47`, `member_dues: 24`, `payments: 22`, `receipts: 22`, `payouts: 2`, `users: 2`, `audit_logs: 86`, `notifications: 11`, `kyc_audit_logs: 2`, `customer_documents: 0`. | Appears to be a pre-November-import snapshot; **do not import** unless explicitly approved by user. |
| `private_storage/` | Not present | Directory does not exist on disk (`0` local KYC document blobs). | No local KYC blobs exist to upload to `kyc-documents` unless supplied later. |

---

## 2. Topological Data Migration Strategy (If Authorized Later)

Currently `dxbthtswkzqzekgwyyqx` contains only the clean Migration `005` reference seed data (`user_roles: 2`, `fixed_series: 4`, `fixed_schedule: 80`, `bid_scheme: 4`, `bid_standard_schedule: 10`, `kyc_document_categories: 8`, `company_settings: 1`) and `0` operational customer/financial rows.

If the client authorizes importing records from a specific validated SQLite snapshot:
1. **Dry-Run Pre-Validation:** Verify foreign-key integrity, unique constraints (`customer_code`, `receipt_number`, group names, `phone`), boolean conversions (`0/1 -> FALSE/TRUE`), JSONB validity, and paise balance sums before touching Postgres.
2. **Single-Transaction Topological Import Order (preserving primary IDs where needed):**
   1. Reference adjustments (verify `user_roles`, `fixed_series`, `fixed_schedule`, `bid_scheme`, `bid_standard_schedule`, `kyc_document_categories`, `company_settings` against Migration `005` instead of overwriting)
   2. `users`
   3. `customers`
   4. `customer_documents` (+ upload any verified files to `kyc-documents` first or atomically with cleanup)
   5. `fixed_groups` → `fixed_customers` → `fixed_dues`
   6. `bid_group` → `bid_members` → `bid_month` → `member_dues`
   7. `payments` → `receipts` → `payouts`
   8. `notifications`, `kyc_audit_logs`, `audit_logs`
3. **Sequence Synchronization (`setval`):**
   - After explicit-ID inserts, run `SELECT setval(pg_get_serial_sequence('<table_name>', 'id'), COALESCE((SELECT MAX(id) FROM <table_name>), 1), true);` across all migrated tables with identity/serial `id` columns so future inserts never collide with imported IDs.
4. **Post-Import Checksums:**
   - Compare row counts, total paid `payments.amount_paise`, total `payouts`, total unpaid dues, and active member counts per table against the source SQLite snapshot.

If starting fresh on Supabase (clean client onboarding via `/api/auth/setup`):
- Zero operational import is needed; initial Super Admin is created via `POST /api/auth/setup` directly in PostgreSQL `users`.

---

## 3. Rollback & Preservation Strategy

1. **Preserve SQLite Artifacts Read-Only:**
   - Do **not** delete `data/*.db`, `data/*.db-wal`, `data/*.db-shm`, or `data/nov26-import.mjs` during Stage 2 code migration. Keep them untouched on disk as fallback/archive artifacts until post-cutover sign-off.
2. **Git Branching & Code Rollback (Pending User Approval):**
   - Once authorized, perform Phase 6B code changes cleanly on an approved commit/branch so `git revert` or checking out the pre-6B Phase 6A commit immediately restores the working Phase 6A codebase without touching Supabase migrations `001`–`005`.
3. **Database Rollback Boundary:**
   - Phase 6B application code changes do **not** alter migrations `001`–`005`.
   - If synthetic E2E testing writes rows into `dxbthtswkzqzekgwyyqx` (only after explicit authorization), delete only explicitly tagged synthetic test records (never `TRUNCATE` or drop tables containing reference/client rows), or test against a dedicated non-production schema/branch approved in advance.
4. **Deployment Safety (Vercel):**
   - Until Phase 6B backend migration is verified and deployed with `DATABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` + `SESSION_SECRET` + `KYC_SIGNING_SECRET` configured in Vercel environment settings, do **not** deploy partial changes.
