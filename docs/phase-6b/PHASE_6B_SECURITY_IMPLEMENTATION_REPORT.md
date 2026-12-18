# Phase 6B Security Implementation Report — Alai Amman Chit Fund

**Status:** **Completed**  
**Production Target:** `dxbthtswkzqzekgwyyqx` (`eu-west-1`)

---

## 1. Authentication & Session Boundary Controls

- **Custom Auth Preserved (`server/security/auth.ts`, `authRoutes.ts`):** Retained `scrypt` (`salt:derived` with `crypto.timingSafeEqual`), HMAC-SHA256 `chitflow_session` HTTP-only cookies (12h TTL), `requireAuth`, and `requirePermission` RBAC.
- **Production Secret Fail-Closed Guard:** `getSessionSecret()` throws immediately in production/Vercel (`NODE_ENV === 'production' || VERCEL || VERCEL_ENV`) if `SESSION_SECRET` is missing — removing the `EPHEMERAL_SECRET` production fallback risk.
- **Dev Preview Bypass Isolation:** `isLocalDevPreviewAllowed()` strictly blocks `X-Dev-Preview: 1` whenever `NODE_ENV === 'production'`, `NODE_ENV === 'test'`, `VITEST`, `VERCEL`, or `VERCEL_ENV` is set.
- **Initial Setup Locking:** `POST /api/auth/setup` locks `user_roles` (`FOR UPDATE`) inside `runPgTransaction` to block race conditions on concurrent initial administrator setup.

---

## 2. Database Privileges, RLS & Credential Isolation

- **Supabase RLS & Least Privilege Preserved:** All `24` public tables on `dxbthtswkzqzekgwyyqx` keep RLS enabled (`rowsecurity = TRUE`) with blanket `anon`/`authenticated` PostgREST & Storage access locked out (verified post-migration).
- **Project & Target Isolation (`server/db/postgres.ts`, `supabaseClient.ts`):**
  - Runtime connections enforce `dxbthtswkzqzekgwyyqx` identity and reject unrelated projects (`VILVAH`).
  - Test connections strictly use `TEST_DATABASE_URL` (`127.0.0.1` only) and fail closed on any production or Supabase URL.
- **Bundle & Git Protection Verified:**
  - `.env` is ignored by `.gitignore:13` (`git check-ignore -v .env`); `git ls-files ".env*"` lists `.env.example` only.
  - `dist/` frontend bundle contains zero server credentials or `server/db/` modules.

---

## 3. Private KYC Storage & PII Controls

- **Private Bucket (`kyc-documents`, `public = false`, `5 MB`, JPEG/PNG/PDF):**
  - Binary uploads use `getSupabaseAdminClient().storage.from('kyc-documents')` in dev/prod and an isolated in-memory vault in test runtime.
  - Retained magic-byte verification (`detectVerifiedMimeType`) and `validateSafeStoragePath` traversal rejection.
  - **Compensating Cleanup:** On upload (`POST /api/kyc/customers/:customerId/documents`), if metadata insertion fails inside `saveUploadedCustomerDocument`, only the newly uploaded UUID object key is deleted without affecting pre-existing document versions.
- **Signed Access & Authorization:**
  - `getKycSigningKey()` enforces independent `KYC_SIGNING_SECRET` fail-closed in production (no `EPHEMERAL_SIGNING_KEY` in prod).
  - Document download (`GET /api/kyc/documents/:documentId/file`) validates `requireAuth`, `requirePermission('kyc.view')`, short-lived HMAC signature (`120s`), and exact requesting `userId` match (`Cache-Control: private, no-store`).
- **PII Masking & Financial Concurrency:**
  - Aadhaar/PAN remain masked (`XXXX-XXXX-9012`, `ABXXX1234F`) with zero raw numbers written to `audit_logs` or `kyc_audit_logs`.
  - Financial mutations (`payments`, `payouts`, `fixed_customers`, `bid_members`, `bid_month`) use explicit `runPgTransaction` + `SELECT ... FOR UPDATE` + PostgreSQL sequence IDs.
