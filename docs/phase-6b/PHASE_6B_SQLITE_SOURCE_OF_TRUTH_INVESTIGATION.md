# Phase 6B.1 — SQLite Source-of-Truth & WAL Investigation Report

**Project:** Alai Amman Chit Fund (`alaiammanchitfund`)  
**Target Supabase Project:** `dxbthtswkzqzekgwyyqx` (`eu-west-1`, PostgreSQL `17.12`)  
**Investigation Method:** Strictly read-only inspection performed on temporary scratch copies (`node:sqlite` + binary WAL frame parser); all original files in `data/` remained completely untouched, uncheckpointed, and verified bit-for-bit identical by SHA-256 checksums before and after inspection. Zero personal identifiable information (names, Aadhaar, PAN, phones, addresses) was printed or recorded.

---

## 1. Database File Sizes, Timestamps & Integrity Hashes (`data/`)

| File Name | Size (Bytes) | Creation Time | Last Write Time | SHA-256 (Verified Unchanged) |
|---|---:|---|---|---|
| `chitfund.db` | `4,096` | `18-12-2026 2.45.18 PM` | `18-12-2026 2.45.18 PM` | `40CF07C52BFAA52B334EF341456F970787F6DC701FFE18AD3C572CB5056DBD70` |
| `chitfund.db-wal` | `885,832` | `18-12-2026 2.45.19 PM` | `18-12-2026 2.45.19 PM` | `5180C5DC7D00966141346FD100408EEFB2AD76803FE00C7E0DF00992B1DCBEC8` |
| `chitfund.db-shm` | `32,768` | `18-12-2026 2.45.19 PM` | `18-12-2026 5.38.19 PM` | `253A3CA3036B7C3915240DDD15C3738E8D92F6BAB50143CB53FDECBB55CA6DB9` |
| `before-demo-cleanup-1797583667178.db` | `372,736` | `18-12-2026 2.17.46 PM` | `18-12-2026 2.43.22 PM` | `4493BA87447CAEDA5835F4B134D8F75EC00AA1BCACD5683F8D4939CF32B0E5F8` |
| `before-demo-cleanup-1797583667178.db-wal` | `0` | `18-12-2026 5.38.19 PM` | `18-12-2026 5.38.19 PM` | `E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855` |
| `before-demo-cleanup-1797583667178.db-shm` | `32,768` | `18-12-2026 5.38.19 PM` | `18-12-2026 5.38.19 PM` | `FD4C9FDA9CD3F9AE7C962B0DDF37232294D55580E1AA165AA06129B8549389EB` |
| `before-nov-import-1797583214767.db` | `323,584` | `18-12-2026 2.10.14 PM` | `18-12-2026 2.43.22 PM` | `04460F9F3FF3484AA58DA9C042581F463BA6DC0359E88F9B07B30197B6703DB3` |
| `before-nov-import-1797583214767.db-wal` | `0` | `18-12-2026 5.38.19 PM` | `18-12-2026 5.38.19 PM` | `E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855` |
| `before-nov-import-1797583214767.db-shm` | `32,768` | `18-12-2026 5.38.19 PM` | `18-12-2026 5.38.19 PM` | `FD4C9FDA9CD3F9AE7C962B0DDF37232294D55580E1AA165AA06129B8549389EB` |
| `nov26-import.mjs` | `4,108` | `18-12-2026 2.12.36 PM` | `18-12-2026 2.43.22 PM` | `081E08DFAEDFE412AF9C49AB19150AD28A232EA707C1E955B5E99C3156E5E408` |
| `nov26-source.txt` | `2,228` | `18-12-2026 2.11.34 PM` | `18-12-2026 2.43.22 PM` | `EBC5EBD0F37D4B72E63703F849EE794C9275D7B4DA9B563D176261B1AEA8EAC1` |

*(Note: The `5.38.19 PM` timestamps on `-shm` / `0`-byte `-wal` files reflect the earlier Stage 1 directory read-only check before this investigation; during this investigation all operations ran strictly against copies.)*

---

## 2. Database Integrity Results

| Database Copy Inspected | `PRAGMA integrity_check` | `PRAGMA quick_check` | `PRAGMA foreign_key_check` | Journal Mode | Page Size / Count |
|---|---|---|---|---|---|
| `chitfund.db` (+ `-wal`) | `ok` | `ok` | `0` violations (`[]`) | `wal` | `4096` B / `68` pages |
| `before-demo-cleanup-1797583667178.db` | `ok` | `ok` | `0` violations (`[]`) | `wal` | `4096` B / `91` pages |
| `before-nov-import-1797583214767.db` | `ok` | `ok` | `0` violations (`[]`) | `wal` | `4096` B / `79` pages |

---

## 3. WAL Investigation Findings (`data/chitfund.db` & `data/chitfund.db-wal`)

- **Main Database File Header (`chitfund.db`):** `4,096` bytes (`dbSizePages = 1`, `fileChangeCounter = 1`, `schemaCookie = 0`, `formatWriteVersion = 2`, `formatReadVersion = 2`, `sqliteVersionNumber = 3053000`).
- **WAL Binary Header (`chitfund.db-wal`):**
  - Magic: `0x377f0682` (little-endian checksums), `formatVersion = 3007000`, `pageSize = 4096`, `checkpointSeq = 0`, `salt1 = b0e85ec8`, `salt2 = f503dcca`.
  - File length: `885,832` bytes = `32`-byte WAL header + exactly `215` frames (`4,120` bytes per frame, `0` trailing remainder bytes).
- **WAL Frame Integrity:**
  - **215 of 215 frames** share the exact active header salt pair `b0e85ec8:f503dcca` (`0` mismatched/stale frames from earlier sessions).
  - `60` commit frames (`dbSizeAfterCommit > 0`), culminating at frame `214` (`pgno = 53`, `dbSizeAfterCommit = 68` pages — matching `PRAGMA page_count = 68`).
- **Replayed Database Contents (`chitfund.db` + `chitfund.db-wal`):**
  - Contains **ONLY** fresh schema DDL (`23` tables) and baseline reference seeds (`user_roles: 2`, `fixed_series: 4`, `fixed_schedule: 80`, `bid_scheme: 4`, `bid_standard_schedule: 10`, `kyc_document_categories: 8`, `company_settings: 1`).
  - Contains **0 operational records**: `0` users, `0` customers, `0` groups, `0` memberships, `0` payments, `0` receipts, `0` payouts, `0` audit logs.
- **Verified Conclusion:** `data/chitfund.db-wal` does **not** hold hidden, uncheckpointed, or lost customer/payment records. It was created cleanly by `initializeDatabase()` at `2.45.18 PM`. Meanwhile, both backup `.db` snapshots have `0`-byte `-wal` files (already cleanly checkpointed before copying).

---

## 4. Complete Table-by-Table Record Counts Across All Three Sources

| Table Name | `chitfund.db` (+WAL) | `before-nov-import-1797583214767.db` | `before-demo-cleanup-1797583667178.db` | Notes (`demo` vs non-demo breakdown) |
|---|---:|---:|---:|---|
| `user_roles` | `2` | `2` | `2` | Matches Migration `005` (`2` roles) |
| `users` | `0` | `2` (`1 ADMIN`, `1 SUPER_ADMIN`) | `2` (`1 ADMIN`, `1 SUPER_ADMIN`) | Active admin accounts in backups |
| `customers` | `0` | `9` (`3` real, `6` demo) | `74` (`68` real, `6` demo) | `+65` imported from `nov26-source.txt` in `before-demo-cleanup` |
| `customer_documents` | `0` | `0` | `0` | Zero KYC documents uploaded in all 3 DBs |
| `kyc_document_categories` | `8` | `8` | `8` | Matches Migration `005` (`8` categories) |
| `kyc_audit_logs` | `0` | `2` | `2` | Recorded on Dec 11–18 baseline |
| `fixed_series` | `4` | `4` | `4` | Series `A, B, C, D` |
| `fixed_schedule` | `80` | `80` | `80` | 4 series × 20 months |
| `fixed_groups` | `0` | `5` (`3` real empty, `2` demo) | `9` (`7` real, `2` demo) | Added `A-12`, `B-11`, `C-7`, `D-2` |
| `fixed_customers` | `0` | `5` (`2` non-demo flag, `3` demo) | `87` (`85` non-demo flag, `2` demo) | `before-demo-cleanup` = `83` nov26 + `4` demo-group slots (`CUS-0002`, `CUS-0003`) |
| `fixed_dues` | `0` | `100` | `62` (`6` PAID, `56` PENDING) | `before-demo-cleanup` has `19` nov26 `D-2` dues + surviving dues |
| `bid_scheme` | `4` | `4` | `4` | `BID_1L`, `BID_3L`, `BID_4L`, `BID_4_8L` |
| `bid_standard_schedule` | `10` | `10` | `10` | Standardized 1L schedule |
| `bid_group` | `0` | `3` (`2` real, `1` demo `BD-3L-001`) | `3` (`2` real, `1` demo `BD-3L-001`) | Real groups: `BD-4L-002` (`1` member), `BD-4L-003` (`0` members) |
| `bid_members` | `0` | `7` (`6` demo, `1` real) | `7` (`6` demo, `1` real) | Real member = `CUS-0008` in `BD-4L-002` |
| `bid_month` | `0` | `47` (`4` finalized) | `45` (`2` finalized) | `2` finalized demo months removed from `BD-3L-001` |
| `member_dues` | `0` | `24` (`6` PAID) | `8` (`2` PAID, `6` PENDING) | `16` demo `member_dues` removed in `before-demo-cleanup` |
| `payments` | `0` | `22` (`8` real-flag, `14` demo) | `8` (`8` real-flag `PAY-00015..22`) | **All `8` surviving payments (`₹77,500`) actually belong to `is_demo = 1` customers!** |
| `receipts` | `0` | `22` | `8` | Matches surviving `8` payments `1:1` |
| `payouts` | `0` | `2` (`₹346,000`, both `is_demo = 1`) | `0` | Both demo payouts removed in `before-demo-cleanup` |
| `notifications` | `0` | `11` | `9` | `2` demo notifications removed |
| `audit_logs` | `0` | `86` (`max id = 86`) | `87` (`max id = 87`) | `id 87`: `USER_LOGIN` at `2026-12-18 08:45:37 UTC` |
| `company_settings` | `1` | `1` | `1` | Singleton configuration |
| `november_2026_register` | *(N/A)* | *(N/A)* | `90` | Non-migration staging table created by `nov26-import.mjs` |

### KYC & Financial Summary (`before-demo-cleanup-1797583667178.db`)
- **Customers by KYC Status:** `74` `NOT_SUBMITTED`, `kyc_consent_given = 0` on all `74` rows, `0` uploaded documents (`customer_documents = 0`).
- **Surviving Payments (`8` records, `PAY-00015`..`PAY-00022`, `2026-12-16` to `2026-12-18`):** All `COMPLETED`, total `7,750,000` paise (`₹77,500`: `₹40,000` Bid + `₹37,500` Fixed). Receipts match `1:1` with `0` amount mismatches.
- **Dues vs Payments Consistency (`before-demo-cleanup`):** Fixed settled dues sum = `3,750,000` paise (`== pay_fixed`); Bid settled dues sum = `4,000,000` paise (`== pay_bid`). *(In `before-nov-import`, demo Bid `member_dues` PAID sum was `11,180,000` vs `4,000,000` in `payments`, because seeded demo dues lacked `payments` rows.)*

---

## 5. Differences Between `before-nov-import` & `before-demo-cleanup`

1. **Exact Operational Timeline (Verified from File Timestamps, `audit_logs`, and `nov26-import.mjs`):**
   - **Pre-`2.10 PM` IST (`before-nov-import-1797583214767.db`):** Contained `9` customers (`CUS-0001..0006` demo; `CUS-0007..0009` non-demo with `0` Fixed memberships and `0` payments), `14` demo payments `PAY-00001..14`, `2` demo payouts, and `8` Dec 16–18 test payments `PAY-00015..22` recorded on demo customers `CUS-0001..0004`. Last audit log `id = 86` (`2026-12-18 07:28:49 UTC`).
   - **Between `2.10 PM` and `2.17 PM` IST (`before-demo-cleanup-1797583667178.db`):**
     - `nov26-import.mjs --apply` ran against SQLite (`PRAGMA foreign_keys = OFF`): relaxed `NOT NULL`/`CHECK` constraints on `customers.mobile` and `fixed_customers.(withdrawal_month, total_payable_paise, payout_amount_paise)`, added `source_installment_paise` and `source_month_number`, created `november_2026_register` (`90` sheet rows across `A-12`, `B-11`, `C-7`, `D-2`), inserted `65` customers (`id 10..74`, `is_demo = 0`), `4` Fixed groups (`A-12`, `B-11`, `C-7`, `D-2`), `83` Fixed memberships (`fixed_customers`), and `19` `'BEFORE'` dues for `D-2`.
     - Partial demo cleanup also removed `14` demo payments `PAY-00001..14`, `2` demo payouts, `FXM-A-0001`, `16` demo `member_dues`, `2` demo `bid_month` rows, `2` notifications, and old `fixed_dues` (`100 -> 62`), leaving `6` demo customers (`id 1..6`), `FX-A-001`, `FX-B-002`, `BD-3L-001`, and the `8` payments `PAY-00015..22` (which had `payments.is_demo = 0`). Last audit log `id = 87` (`2026-12-18 08:45:37 UTC`).
   - **`2.45.18 PM` IST (`data/chitfund.db`):** A clean empty database (`0` operational rows, schema + seeds only) was initialized in `data/chitfund.db`.

---

## 6. Duplicates, Inconsistencies & PostgreSQL Compatibility Gaps

Verified non-PII anomaly counts in `before-demo-cleanup-1797583667178.db`:
1. **Zero Internal SQLite Key Errors:** `0` duplicate `customer_code`, `0` duplicate `receipt_number`, `0` duplicate active payments on same `fixed_due_id`/`member_due_id`, `0` payments missing receipts, `0` payment-vs-receipt amount mismatches, `0` broken SQLite foreign keys (`PRAGMA foreign_key_check = []` and all `LEFT JOIN` orphan checks = `0`).
2. **Demo vs Non-Demo Flag Mismatch (`Critical`):** All `8` remaining `payments` (`PAY-00015..22`, flagged `payments.is_demo = 0`) belong to **`customers.is_demo = 1`** (`CUS-0001..0004`) and demo groups (`FX-A-001`, `FX-B-002`, `BD-3L-001`). Treating `before-demo-cleanup` as containing "real production payments" would be a **false assumption** — those `8` payments are test entries against demo customers/groups.
3. **PostgreSQL Schema Constraint Conflicts (`Critical` if migrating `before-demo-cleanup` raw):**
   - **`43` of `74` customers have `NULL` or blank `mobile`**, whereas live PostgreSQL `001_initial_schema.sql` enforces `customers.mobile VARCHAR(20) NOT NULL UNIQUE`.
   - **`83` `fixed_customers` rows have `NULL` `withdrawal_month`, `payout_amount_paise`, and `total_payable_paise`**, whereas live PostgreSQL `001_initial_schema.sql` enforces `withdrawal_month INTEGER NOT NULL CHECK (withdrawal_month BETWEEN 2 AND 20)`, `payout_amount_paise BIGINT NOT NULL`, and `total_payable_paise BIGINT NOT NULL`.
   - **Extra Non-Migrated Columns/Tables:** `fixed_customers.source_installment_paise`, `fixed_customers.source_month_number`, and `november_2026_register` (`90` rows) do **not** exist in PostgreSQL migrations `001`–`005`.
   - **Fixed Chit 20-Member Count Exceeded (`2` groups):** `A-12` (`22` linked memberships across `25` sheet rows) and `B-11` (`22` linked memberships across `22` sheet rows) exceed `20` memberships in `fixed_customers`, and only `D-2` (`19` rows) has November `BEFORE` dues (`62` total `fixed_dues` instead of full `20`-month schedules).
   - **Historical Note on `before-nov-import`:** `FXM-A-0004` and `FXM-A-0005` (`fixed_customers.is_demo = 0`) belonged to demo `CUS-0003` inside demo group `FX-A-001`.

---

## 7. Authoritative Source & Data Recovery Strategy

### 7.1 Verified Facts vs Assumptions
- **Verified Fact:** `data/chitfund.db` + `data/chitfund.db-wal` has `0` customer, payment, user, or group rows.
- **Verified Fact:** All `8` surviving payments in `before-demo-cleanup-1797583667178.db` (`PAY-00015..22`) belong to demo customers (`CUS-0001..0006`) and demo groups (`FX-A-001`, `FX-B-002`, `BD-3L-001`). There are **zero real client financial payment/payout transactions** across all three SQLite files.
- **Verified Fact:** The **only genuine non-demo client records** on disk exist in `data/before-demo-cleanup-1797583667178.db`:
  - `2` admin `users` (`ADMIN`, `SUPER_ADMIN`),
  - `3` manually entered non-demo customers (`CUS-0007..0009`), empty Fixed shells (`C1`, `D1`, `A2`), and `BD-4L-002` / `BD-4L-003` (`1` non-demo Bid member `CUS-0008`), plus
  - The November 2026 legacy register import (`65` non-demo customers, `A-12`, `B-11`, `C-7`, `D-2`, `83` memberships, `19` `BEFORE` dues, `90` `november_2026_register` rows) which requires missing mobile numbers and Fixed chit schedule completion (`withdrawal_month`, `20`-month `fixed_dues`) to satisfy PostgreSQL `001` constraints.
- **Assumption (requires client confirmation):** Whether the client wants the November 2026 register (`A-12`/`B-11`/`C-7`/`D-2` + `CUS-0007..0009`) cleansed and imported into Supabase PostgreSQL, or prefers starting clean in Supabase (`POST /api/auth/setup`) and onboarding verified customer records cleanly through the UI/cleansed import.

### 7.2 Recommended Migration & Recovery Strategy
1. **Recommended Authoritative Source (If Importing Legacy Data):** **`data/before-demo-cleanup-1797583667178.db`** (filtered strictly to `is_demo = 0` entities and **excluding** `CUS-0001..0006`, `FX-A-001`, `FX-B-002`, `BD-3L-001`, and the `8` demo-customer payments `PAY-00015..22`). Do **not** use `before-nov-import` (stale) or `chitfund.db` (empty).
2. **Recommended Phase 6B Cutover Path:**
   - **Track 1 (Immediate — Clean Production Backend Cutover):** Complete Phase 6B Express backend migration onto clean `dxbthtswkzqzekgwyyqx` PostgreSQL (preserving all `005` reference seeds), without importing dirty/incomplete SQLite rows blindly. Keep all `data/*.db*` files archived read-only on disk.
   - **Track 2 (Separate Approved Data Cleansing Import, if desired):** Before importing any `before-demo-cleanup` records, require client confirmation on: (a) migrating `users` (`2` accounts) + `CUS-0007..0009` + `BD-4L-002`/`003`, and (b) supplying verified unique mobile numbers (`43` customers) and `withdrawal_month`/legacy slot rules for `A-12`, `B-11`, `C-7`, `D-2` (or approving a dedicated legacy-register compatibility migration). Sync all PostgreSQL identity sequences via `setval(...)` after any explicit-ID import.

---

## 8. Separate Recommendation: Isolated PostgreSQL Integration Testing (Synthetic Data Only)

To convert all `5` Vitest API integration test files (`tests/apiWorkflows.test.ts`, `tests/customerModule.test.ts`, `tests/groupPaymentWorkflow.test.tsx`, `tests/inlineEnrollment.test.ts`, `tests/kycWorkflows.test.ts`) away from `SQLITE_DB_PATH` **without ever inserting synthetic test data into production `public` tables on `dxbthtswkzqzekgwyyqx`**:

- **Recommended Option 1 (Preferred — Dedicated Isolated PostgreSQL Test Schema / Branch):**
  - **Option 1A (Supabase Branching or Separate Test Project/Local Postgres):** Run Vitest integration tests against either an isolated **Supabase Database Branch** (`TEST_DATABASE_URL`) or a **local/Docker PostgreSQL 17 instance** bootstrapped cleanly from `supabase/migrations/001`–`005` (`CREATE SCHEMA` + all 24 tables + reference seeds). Production `public` tables on `dxbthtswkzqzekgwyyqx` remain 100% untouched, and local/CI tests execute safely and deterministically with synthetic test data and mocked/isolated Storage adapters.
  - **Option 1B (Dedicated Test Schema on Non-Production Target with `search_path`):** If running against a dedicated test PostgreSQL instance without Supabase branching, create a dedicated schema (e.g., `test_run`) initialized from migrations `001`–`005` per Vitest suite with `SET search_path TO test_run` and tear down after completion — keeping `public` strictly untouched.
- **Rejected Approach:** Never write Vitest synthetic customers, fake payments, or `TRUNCATE` cleanup scripts directly against production `public` tables in `dxbthtswkzqzekgwyyqx`.

---

**STOPPED:** Investigation complete. No SQLite files, WAL files, PostgreSQL schemas, application code, or Git state were modified. Awaiting your explicit approval for:
1. Proceeding with **Phase 6B Backend Implementation** (`server/`, `api/`, `tests/`),
2. Confirming **Track 1 (clean Supabase start) vs Track 2 (cleansed non-demo import from `before-demo-cleanup-1797583667178.db`)**, and
3. Approving the **isolated PostgreSQL Vitest environment** (`Option 1A` local PostgreSQL 17 / Supabase Test Branch vs `Option 1B`) using synthetic data only.
