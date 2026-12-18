# Phase 6B Database & API Mapping — Alai Amman Chit Fund

**Database:** Supabase PostgreSQL `17.12` (`dxbthtswkzqzekgwyyqx`, `public` schema, `24` tables)  
**Comparison Baseline:** SQLite `server/db/database.ts` (`23` tables) + Migrations `001`–`005` (`24` tables)

---

## 1. 24-Table SQLite-to-PostgreSQL Compatibility Matrix

| # | Table Name | SQLite Baseline | PostgreSQL Schema Status (`dxbthtswkzqzekgwyyqx`) | Key Compatibility Notes & Query Adjustments |
|---|---|---|---|---|
| 1 | `user_roles` | Present | Present (`2` seed rows, RLS enabled) | `permissions_json` is `JSONB` in Postgres vs JSON text in SQLite; stringify when returning role rows to preserve `AdminPages.tsx:547` `JSON.parse()` compatibility. |
| 2 | `users` | Present | Present (RLS enabled) | `is_active` is `BOOLEAN` in Postgres vs `0/1` in SQLite; `datetime('now')` -> `NOW()`; `scrypt` `salt:derived` format unchanged. |
| 3 | `customers` | Present | Present (RLS enabled) | Case-insensitive search (`LOWER`/`ILIKE` instead of `COLLATE NOCASE`); suffix mobile lookup (`RIGHT(phone, 10)`); `CUST-XXXX` code via sequence `RETURNING id`; `kyc_consent_given` boolean. |
| 4 | `customer_documents` | Present | Present (RLS enabled) | `is_current` boolean; `storage_path` maps to private bucket `kyc-documents` object key; `file_size_bytes` integer/bigint <= `5242880`. |
| 5 | `kyc_document_categories` | Present | Present (`8` seed rows, RLS enabled) | `is_mandatory_by_default`, `is_alternative_id`, `is_active` booleans; replace `= 1` with `= TRUE`. |
| 6 | `kyc_audit_logs` | Present | Present (RLS enabled) | `details_json` `JSONB`; parameterize safely via `JSON.stringify(...)` cast as `::jsonb`. |
| 7 | `fixed_series` | Present | Present (`4` seed rows: A, B, C, D, RLS enabled) | Preserves 20-month duration, 96% payout, 4% company commission; integer/bigint numeric casts for paise fields. |
| 8 | `fixed_schedule` | Present | Present (`80` seed rows, RLS enabled) | 4 series x 20 months verified; `pg` `int8` parser ensures JS numbers. |
| 9 | `fixed_groups` | Present | Present (RLS enabled + `original_group_name` via `004`) | `original_group_name` aligned in Migration `004`; `is_demo` boolean; `FOR UPDATE` lock on group capacity checks during enrollment. |
| 10 | `fixed_customers` | Present | Present (RLS enabled) | Uniqueness & `FOR UPDATE` locking on payout/enrollment; `consent_recorded` boolean. |
| 11 | `fixed_dues` | Present | Present (RLS enabled) | `snapshot_json` `JSONB` (normalize `int8` paise and `DATE` string formatting `'YYYY-MM-DD'`). |
| 12 | `bid_scheme` | Present | Present (`4` seed rows: `BID_1L`, `BID_3L`, `BID_4L`, `BID_4_8L`, RLS enabled) | `reserved_months_json` `JSONB`; `enforce_unique_withdrawal_month`, `winner_receives_dividend`, `allow_duplicate_winners` booleans. |
| 13 | `bid_standard_schedule` | Present | Present (`10` seed rows, RLS enabled) | Preserves `BID_1L` standardized bid calculation table. |
| 14 | `bid_group` | Present | Present (RLS enabled + `original_group_name` via `004`) | `original_group_name` aligned in Migration `004`; sequence-safe `nextBidGroupName` under concurrency. |
| 15 | `bid_members` | Present | Present (RLS enabled) | `has_won`, `consent_recorded` booleans; `FOR UPDATE` lock when assigning winners or preventing duplicate winners. |
| 16 | `bid_month` | Present | Present (RLS enabled + `auction_time` via `004`) | `auction_time` aligned in Migration `004`; `is_reserved` boolean; `client_confirmations_json` `JSONB`; `FOR UPDATE` during auction finalization/reversal/payout. |
| 17 | `member_dues` | Present | Present (RLS enabled) | `snapshot_json` `JSONB`; replace `json_extract` with `->>` operator; numeric casts on `SUM(...)`. |
| 18 | `payments` | Present | Present (RLS enabled) | Partial/unique indexes aligned in Migration `004`; `GREATEST(0, ...)` instead of SQLite 2-arg `MAX(0, ...)`; `FOR UPDATE` on verification/reversal. |
| 19 | `receipts` | Present | Present (RLS enabled) | `snapshot_json` `JSONB`; generated inside the same PostgreSQL transaction as payment capture using sequence-backed `RCPT-*` numbering. |
| 20 | `payouts` | Present | Present (RLS enabled) | Created atomically inside `runPgTransaction` during Fixed payout or Bid auction payout with duplicate payout guards. |
| 21 | `notifications` | Present | Present (RLS enabled) | `is_read` boolean; `STRING_AGG` if grouping reminders; date queries using PostgreSQL date expressions. |
| 22 | `audit_logs` | Present | Present (RLS enabled) | `details_json` `JSONB`; written inside or alongside security/financial handlers via async `recordAuditLog`. |
| 23 | `company_settings` | Present | Present (`1` seed row, RLS enabled) | `gst_enabled`, `late_fee_enabled` booleans; singleton settings update parameterized with `NOW()`. |
| 24 | `enrollment_idempotency_keys` | **Not in SQLite** (was in-memory `Map`) | **Present** (created in Migration `004`, RLS enabled) | Replaces volatile `recentEnrollmentKeys` `Map` in `customerEnrollmentService.ts` for durable replay protection across cold starts. |

*(Extra observation: `data/before-demo-cleanup-1797583667178.db` contains a historical `november_2026_register` table (`90` rows) not referenced by migrations or active runtime application routes.)*

---

## 2. Complete Express API Endpoint Mapping (`63` Route Handlers / `64` Paths + System Routes)

### 2.1 System & Search (`server/index.ts`)
| Method & Path | Auth / Permission | Tables Touched | Frontend / Caller Preservation Notes |
|---|---|---|---|
| `GET /api/health` | Public | Lightweight PostgreSQL connectivity status | Returns JSON `{ ok, status, ... }` with no secrets exposed. |
| `GET /api/search` | `requireAuth` | `customers`, `fixed_groups`, `bid_group` | Preserves 3-entity global search using `ILIKE`/`LOWER` & masked PII handling. |

### 2.2 Authentication (`server/routes/authRoutes.ts` — `/api/auth`, `7` routes)
| Method & Path | Auth / Permission | Tables Touched | Migration Action |
|---|---|---|---|
| `GET /status` | Public | `users`, `company_settings` | Async count check replacing SQLite `COUNT(*)`. |
| `POST /setup` | Public (0 users only) | `users`, `user_roles`, `audit_logs` | Atomic `runPgTransaction` setup guard preventing race when creating initial Super Admin. |
| `POST /login` | Public | `users`, `user_roles`, `audit_logs` | `scrypt` verify + `chitflow_session` HMAC cookie + `last_login_at = NOW()`. |
| `POST /logout` | `requireAuth` | `audit_logs` | Clear `chitflow_session` cookie + async audit log. |
| `GET /me` | `requireAuth` | `users`, `user_roles` | Hydrated via async `loadUserById`. |
| `POST /change-password` | `requireAuth` | `users`, `audit_logs` | Verify current `scrypt` hash, update new `scrypt` hash atomically. |
| `POST /reset-user-password` | `users.manage` | `users`, `audit_logs` | Super Admin / permitted user reset with audit entry. |

### 2.3 Dashboard (`server/routes/dashboardRoutes.ts` — `/api/dashboard`, `1` route)
| Method & Path | Auth / Permission | Tables Touched | Migration Action |
|---|---|---|---|
| `GET /summary` | `requireAuth` | `customers`, `fixed_groups`, `fixed_customers`, `fixed_dues`, `bid_group`, `bid_members`, `bid_month`, `member_dues`, `payments`, `payouts`, `notifications` | Async aggregates with explicit numeric `Number(...)` casting on `COUNT`/`SUM`. |

### 2.4 Customers (`server/routes/customerRoutes.ts` — `/api/customers`, `7` routes)
| Method & Path | Auth / Permission | Tables Touched | Migration Action |
|---|---|---|---|
| `GET /` | `customers.view` | `customers`, `fixed_customers`, `bid_members`, `customer_documents` | Parameterized filter/search; `RIGHT(phone, 10)` / `LOWER(...)`. |
| `POST /` | `customers.manage` | `customers`, `kyc_audit_logs`, `audit_logs` | Sequence-safe `CUST-XXXX` inside `runPgTransaction`. |
| `GET /available-members/:kind/:groupId` | `fixed_chit.manage` or `bid_chit.manage` | `customers`, `fixed_customers`, `bid_members` | Async exclusion query using `TRUE`/`FALSE` flags. |
| `GET /lookup` | `customers.view` / `fixed_chit.manage` / `bid_chit.manage` | `customers`, `fixed_customers`, `bid_members` | Exact 10-digit mobile / customer lookup preserving payload. |
| `GET /:id/export` | `customers.view` + `reports.export` | `customers`, `fixed_customers`, `bid_members`, `payments`, `customer_documents` | Preserves export contract without leaking raw sensitive storage keys. |
| `GET /:id` | `customers.view` | `customers`, `fixed_customers`, `fixed_dues`, `bid_members`, `member_dues`, `payments`, `receipts`, `customer_documents`, `kyc_audit_logs` | Async `loadCustomerProfilePayload`. |
| `PUT /:id` | `customers.manage` | `customers`, `audit_logs` | Parameterized update returning updated customer payload. |

### 2.5 Fixed Chit (`server/routes/fixedChitRoutes.ts` — `/api/fixed-chit`, `9` routes)
| Method & Path | Auth / Permission | Tables Touched | Migration Action |
|---|---|---|---|
| `GET /series` | `fixed_chit.view` | `fixed_series`, `fixed_schedule` | Ordered series A–D + 20-month schedule rows. |
| `GET /groups` | `fixed_chit.view` | `fixed_groups`, `fixed_series`, `fixed_customers`, `fixed_dues` | Numeric aggregate casts on member count / due totals. |
| `POST /groups` | `fixed_chit.manage` | `fixed_groups`, `fixed_series`, `audit_logs` | Preserve `original_group_name`, validate series A–D. |
| `GET /groups/:id/dues` | `fixed_chit.view` | `fixed_groups`, `fixed_customers`, `fixed_dues`, `customers` | Return dues & `'YYYY-MM-DD'` dates without timezone drift. |
| `GET /preview` | `fixed_chit.view` | `fixed_series`, `fixed_schedule` | Preview calculations preserving 96% payout / 4% cut. |
| `GET /memberships` | `fixed_chit.view` | `fixed_customers`, `customers`, `fixed_groups`, `fixed_series`, `fixed_dues` | List Fixed Chit enrollments with due summary. |
| `POST /memberships` | `fixed_chit.manage` | `enrollment_idempotency_keys`, `customers`, `fixed_groups`, `fixed_customers`, `fixed_schedule`, `fixed_dues`, `audit_logs` | `runPgTransaction` + `FOR UPDATE` on `fixed_groups` + durable DB idempotency + `resolveOrCreateCustomerInTx`. |
| `GET /memberships/:id` | `fixed_chit.view` | `fixed_customers`, `customers`, `fixed_groups`, `fixed_series`, `fixed_dues`, `payments`, `payouts` | Full membership detail & schedule view. |
| `POST /memberships/:id/payout` | `payouts.manage` | `fixed_customers`, `payouts`, `audit_logs` | `FOR UPDATE` on `fixed_customers` preventing double payout. |

### 2.6 Bid Chit (`server/routes/bidChitRoutes.ts` — `/api/bid-chit`, `13` handlers / `14` paths)
| Method & Path | Auth / Permission | Tables Touched | Migration Action |
|---|---|---|---|
| `GET /schemes` | `bid_chit.view` | `bid_scheme`, `bid_standard_schedule` | Preserve `BID_1L`, `BID_3L`, `BID_4L`, `BID_4_8L` & `reserved_months_json` contract. |
| `GET /groups` | `bid_chit.view` | `bid_group`, `bid_scheme`, `bid_members`, `bid_month`, `member_dues` | Aggregates & `STRING_AGG` conversions. |
| `POST /groups` | `bid_chit.manage` | `bid_group`, `bid_scheme`, `audit_logs` | Concurrency-safe `nextBidGroupName` + `original_group_name`. |
| `GET /groups/:id` | `bid_chit.view` | `bid_group`, `bid_scheme`, `bid_members`, `bid_month`, `member_dues`, `customers`, `payouts` | Preserve full group workspace payload. |
| `GET /members/:memberId` | `bid_chit.view` | `bid_members`, `customers`, `bid_group`, `bid_scheme`, `member_dues`, `payments`, `payouts` | Member schedule & payout history. |
| `POST /groups/:id/members` | `bid_chit.manage` | `enrollment_idempotency_keys`, `customers`, `bid_group`, `bid_members`, `member_dues`, `audit_logs` | `runPgTransaction` + `FOR UPDATE` + durable DB idempotency + `resolveOrCreateCustomerInTx`. |
| `POST /auctions/preview` | `bid_chit.view` | `bid_group`, `bid_scheme`, `bid_standard_schedule`, `bid_members`, `bid_month` | Read-only auction calculation preview. |
| `POST /auctions/schedule` | `bid_chit.auction` | `bid_month`, `bid_group`, `audit_logs` | Preserves `auction_time` & scheduled `bid_month` dates. |
| `GET /auctions/calendar` | `bid_chit.view` | `bid_month`, `bid_group`, `bid_scheme`, `bid_members`, `customers` | Calendar view filtering `bid_month` dates (`YYYY-MM-DD`). |
| `POST /auctions/finalize` & `POST /months/process` | `bid_chit.auction` | `bid_group`, `bid_scheme`, `bid_standard_schedule`, `bid_members`, `bid_month`, `member_dues`, `audit_logs` | Single atomic `runPgTransaction` locking `bid_group` & `bid_month` (`FOR UPDATE`), generating `member_dues` & updating `has_won`. |
| `POST /auctions/:bidMonthId/reverse` | `payments.reverse` | `bid_month`, `bid_members`, `member_dues`, `payments`, `payouts`, `audit_logs` | `FOR UPDATE` check blocking unsafe reversal when paid/paid-out constraints fail. |
| `PATCH /months/:monthId/winner` | `bid_chit.auction` | `bid_month`, `bid_members`, `bid_group`, `audit_logs` | Atomic winner reassignment with duplicate-winner check. |
| `POST /auctions/:bidMonthId/payout` | `payouts.manage` | `bid_month`, `bid_members`, `payouts`, `audit_logs` | `FOR UPDATE` lock preventing double auction payout. |

### 2.7 Payments & Receipts (`server/routes/paymentRoutes.ts` — `/api/payments`, `9` routes)
| Method & Path | Auth / Permission | Tables Touched | Migration Action |
|---|---|---|---|
| `GET /` | `payments.view` | `payments`, `customers`, `receipts`, `fixed_dues`, `member_dues` | Filtered payment ledger + numeric casts. |
| `GET /dues/open` | `payments.view` | `fixed_dues`, `member_dues`, `customers`, `fixed_groups`, `bid_group` | Open dues query across Fixed and Bid modules. |
| `POST /reminders` | `payments.record` | `notifications`, `fixed_dues`, `member_dues`, `customers`, `audit_logs` | Creates notifications / triggers WhatsApp helper without SQLite. |
| `POST /` | `payments.record` | `payments`, `receipts`, `fixed_dues`, `member_dues`, `customers`, `audit_logs` | `runPgTransaction` + `FOR UPDATE` on target due row + sequence-safe `PAY-*` & `RCPT-*` + `GREATEST(0, ...)`. |
| `PATCH /:id/verify` | `payments.verify` | `payments`, `audit_logs` | Atomic status update with `FOR UPDATE`. |
| `POST /:id/reverse` | `payments.reverse` | `payments`, `receipts`, `fixed_dues`, `member_dues`, `audit_logs` | `runPgTransaction` + `FOR UPDATE`, restores unpaid due state atomically. |
| `GET /receipts` | `receipts.view` | `receipts`, `payments`, `customers` | Receipt registry preserving `snapshot_json` structure. |
| `GET /bills/:category/:id` | `receipts.view` | `fixed_dues` / `member_dues`, `customers`, `company_settings`, `payments` | Uses `GREATEST(0, ...)` replacing SQLite `MAX(0, ...)`. |
| `GET /receipts/:id` | `receipts.view` | `receipts`, `payments`, `customers`, `company_settings` | Single receipt retrieval preserving exact JSON shape. |

### 2.8 Reports, Admin & KYC (`reportRoutes.ts`: `1`, `adminRoutes.ts`: `11`, `kycRoutes.ts`: `12`)
- `GET /api/reports` (`reports.view`): Migrates all 10 `reportType` queries to async PostgreSQL over `customers`, `fixed_*`, `bid_*`, `member_dues`, `payments`, `receipts`, `payouts`, enforcing numeric casts and PII protection.
- `/api/admin/*` (`11` endpoints): Migrates notifications (`GET /notifications`, `POST /notifications/generate-reminders`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`), users/roles (`GET /users`, `POST /users`, `PATCH /users/:id/status`, `PUT /roles/:id/permissions`), `GET /audit-logs`, `GET /settings`, `PUT /settings`. *(Note: `GET /settings` requires `requireAuth`; `PUT /settings` requires `settings.manage`; `AdminPages.tsx` consumes `permissions_json` cleanly.)*
- `/api/kyc/*` (`12` endpoints): Migrates `kyc_document_categories`, `customers`, `customer_documents`, `kyc_audit_logs`, plus `kyc-documents` Supabase Storage bucket upload/delete/authorized retrieval.
