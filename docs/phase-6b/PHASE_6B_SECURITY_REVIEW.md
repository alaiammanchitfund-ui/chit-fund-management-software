# Phase 6B Security Review — Alai Amman Chit Fund

**Target Project:** `dxbthtswkzqzekgwyyqx` (`Alai Amman Chit Fund`, `eu-west-1`)  
**Security Boundary Model:** Server-side Express `scrypt` + `chitflow_session` authentication and RBAC, backed by locked-down PostgreSQL privileges/RLS and private Supabase Storage (`kyc-documents`).

---

## 1. Authentication & Session Security Review (`server/security/auth.ts`, `authRoutes.ts`)

1. **Password Hashing (`scrypt`):**
   - Preserve existing `salt:derived` hex `scrypt` hashing and timing-safe verification. Never log password hashes or plaintext passwords.
2. **Session Cookie (`chitflow_session`):**
   - Preserve HMAC-SHA256 signed HTTP-only cookie (`12`-hour expiry), `SameSite` policy, and `Secure` flag in production.
   - **Risk Found:** `server/security/auth.ts` falls back to `EPHEMERAL_SECRET` if `SESSION_SECRET` is unset, and contains `loadDevPreviewUser` for `X-Dev-Preview: 1`.
   - **Required Phase 6B Control:** Keep `SESSION_SECRET` mandatory and fail closed in production (`NODE_ENV === 'production'` or Vercel environment) if `SESSION_SECRET` is missing; strictly restrict `X-Dev-Preview: 1` to non-production local development only (already guarded, verify no bypass exists in production).
3. **RBAC Preservation (`user_roles` & `users`):**
   - Enforce `requireAuth` and `requirePermission(...)` server-side across all protected routes (`22` Super Admin permissions, `15` default Admin permissions).
   - Never trust frontend-supplied role names or permission lists; always load current active user & role from PostgreSQL (`loadUserById`) per authenticated request.

---

## 2. Database Privileges, RLS & Credential Isolation

1. **PostgreSQL Access Model (`dxbthtswkzqzekgwyyqx`):**
   - Migrations `004` and `005` already:
     - Enabled RLS on all `24` public tables (`rowsecurity = true`).
     - Dropped blanket `001`/`002` permissive policies.
     - Revoked `PUBLIC`, `anon`, and `authenticated` privileges on `public` schema, tables, sequences, and functions.
     - Hardened default privileges for `postgres` and object-creating roles.
   - **Phase 6B Verification Requirement:** Do **not** disable RLS or add broad `anon`/`authenticated` policies during backend migration. Express connects exclusively server-side via `DATABASE_URL` (`server/db/postgres.ts`) and `SUPABASE_SERVICE_ROLE_KEY` (`server/db/supabaseClient.ts`).
2. **Secret Isolation:**
   - Never prefix `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `SESSION_SECRET`, or `KYC_SIGNING_SECRET` with `VITE_`.
   - Retain browser runtime guards in `server/db/postgres.ts` and `server/db/supabaseClient.ts` so frontend bundles fail immediately if a server DB module is ever imported.
   - Maintain strict `dxbthtswkzqzekgwyyqx` project identity validation before connecting. Never access or connect to the separate VILVAH project.

---

## 3. Private KYC Storage & PII Protection (`kycRoutes.ts`, `kycService.ts`, `kycStorageService.ts`)

1. **Private Supabase Storage Bucket (`kyc-documents`):**
   - Verified configuration: `public = false`, `file_size_limit = 5242880` (`5 MB`), allowed MIME types `image/jpeg`, `image/png`, `application/pdf`.
   - **Upload Controls:**
     - Retain `multer` upload bounds + `detectVerifiedMimeType` magic-byte inspection so renamed executables or mismatched Content-Types are rejected before upload to Supabase Storage.
     - Construct deterministic server-side object keys (`customers/{customerId}/{uuid}-{sanitizedExt}` or existing naming convention) without trusting user-supplied file paths or path-traversal sequences.
     - Clean up uploaded Storage object if the enclosing PostgreSQL transaction fails to insert `customer_documents` / `kyc_audit_logs`.
2. **Download & Signed-URL Security:**
   - Preserve `POST /api/kyc/documents/:documentId/signed-url` (`kyc.view`) and `GET /api/kyc/documents/:documentId/file` (`kyc.view`).
   - Fail closed in production if `KYC_SIGNING_SECRET` (separate from `SESSION_SECRET`) is missing — remove `EPHEMERAL_SIGNING_KEY` fallback in production.
   - Never return public bucket URLs or long-lived Supabase Storage URLs. Either proxy verified bytes via `GET /api/kyc/documents/:documentId/file` after validating the short-lived HMAC token + RBAC session, or issue short-expiry (`<= 120s`) signed download only after verifying `kyc.view` authorization and document ownership.
3. **Aadhaar / PAN & Customer PII Protection:**
   - Never log raw Aadhaar/PAN numbers, uploaded KYC file contents, session cookies, or credentials in application logs, audit JSON (`kyc_audit_logs`/`audit_logs`), or generic search results.
   - Verify `/api/customers`, `/api/customers/:id/export`, `/api/search`, and `/api/reports` follow existing masking/permission rules (`customers.view`, `kyc.view`, `reports.export`).

---

## 4. Financial Integrity & Concurrency Risks

| Risk Area | Current SQLite Behaviour | Required Phase 6B PostgreSQL Mitigation |
|---|---|---|
| **Duplicate Concurrent Enrollments** | SQLite serialized writer + volatile in-memory `recentEnrollmentKeys` `Map` (lost across restarts / Vercel cold starts). | `runPgTransaction` + `SELECT ... FOR UPDATE` on group row + persistent `enrollment_idempotency_keys` lookup/insert + unique constraints. |
| **Double Payment / Over-Collection** | Single-writer SQLite lock prevents concurrent transactions locally; absent across serverless Node instances. | `runPgTransaction` + `SELECT ... FOR UPDATE` on `fixed_dues` / `member_dues` row, verify unpaid balance, insert `payments` + `receipts` atomically. |
| **Concurrent Payment / Auction Reversal** | Status check inside `runInTransaction`. | Lock `payments` / `bid_month` row (`FOR UPDATE`), re-check reversal eligibility inside transaction before updating dues/payout state. |
| **Sequential Code Collisions** | `COALESCE(MAX(id), 0) + 1` formatting (`CUST-*`, `PAY-*`, `RCPT-*`). | Use PostgreSQL sequence (`RETURNING id` or `nextval(pg_get_serial_sequence(...))`) so concurrent serverless requests cannot collide. |
| **Numeric Precision & Type Drift** | SQLite integers natively JS numbers. | Parse PostgreSQL `int8` safely and never use floating-point arithmetic for paise totals or 96%/4% commission calculations. |
| **Top-level Startup Failure on Vercel** | `initializeDatabase()` runs at import time. | Replace with lazy `ensureInitialized()` so failed transient DB handshakes do not permanently poison a serverless instance. |
