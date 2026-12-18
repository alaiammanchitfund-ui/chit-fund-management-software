# CONTROLLED VERCEL PREVIEW READINESS REPORT — ALAI AMMAN CHIT FUND

**Project:** `alaiammanchitfund`  
**Audit Date:** 2026-12-18  
**Current Branch:** `phase-6b-postgresql-migration` (based on `69d677b`)  
**Target Client Repository (`origin`):** `https://github.com/alaiammanchitfund-ui/chit-fund-management-software.git`  
**Production Supabase Reference (Protected & Untouched):** `dxbthtswkzqzekgwyyqx` (`https://dxbthtswkzqzekgwyyqx.supabase.co`, `eu-west-1`, PostgreSQL `17.12`)  

---

## 1. Executive Summary
- **Overall Local Codebase & Regression Baseline:** **PASS** (`npm run typecheck` exit `0`, `vite build` `2.37s`, `npm test` `20/20` files / `114/114` tests, `168/168` Chrome & Edge responsive checks).
- **Controlled Preview Cloud Readiness Score:** **`19 / 28` Verified Preview Criteria (`67.9%` strictly verified locally/statically; `5` WARNINGs + `4` NOT VERIFIED cloud/preview prerequisites; `0` FAILs)**.
- **Gate Status:** **HOLD FOR APPROVAL** — Local repository, tests, and responsive UI are verified, but three concrete technical items require explicit approval and setup before any Preview commit, push, or Vercel Preview deploy:
  1. Provisioning an isolated Preview Supabase database/branch (`dxbthtswkzqzekgwyyqx` currently has `0` branches) and adding environment-scoped `PREVIEW_SUPABASE_PROJECT_REF` support to `supabaseClient.ts` / `postgres.ts`.
  2. Applying approved PostgreSQL TLS CA certificate remediation (`resolvePgSslConfig()` + `DATABASE_CA_CERT` / `NODE_EXTRA_CA_CERTS` using `Supabase Root 2021 CA`) in `server/db/postgres.ts`.
  3. Addressing Vercel's `4.5 MB` serverless payload limit vs the `5 MB` KYC document policy and staging only intended release files from `phase-6b-postgresql-migration`.

---

## 2. Git Branch and Remote Audit (`PASS` — Isolation Verified, `WARNING` — Uncommitted Tree)
- **Active Branch:** `phase-6b-postgresql-migration` (`69d677b`, aligned with local `main`, `feature/supabase-backend-integration`, and `upstream-personal/main`).
- **Configured Remotes:**
  - `origin`: `https://github.com/alaiammanchitfund-ui/chit-fund-management-software.git` (client target)
  - `upstream-personal`: `https://github.com/blesstonjeffrin/chit-fund-management-software.git` (must **never** receive client pushes)
- **Tracking Status:** `.env` and `private_storage/` are confirmed ignored by `.gitignore` (`git ls-files ".env*"` returns `.env.example` only).
- **Status Classification:**
  - Remote isolation & secret exclusion: **PASS**
  - Branch hygiene (uncommitted local modifications + `main` tracking `upstream-personal/main`): **WARNING**

---

## 3. Local Changes Review (Release Scope Inventory)
Working tree on `phase-6b-postgresql-migration` contains `42` modified files (`+12,883 / -6,943`), `1` deleted SQLite module (`server/db/database.ts`), and untracked files:
- **Core Backend & Migrations (Include in Release Commit):**
  - `package.json`, `package-lock.json`, `.env.example`, `.gitignore`, `vitest.config.ts`, `vite.config.ts`, `api/index.ts`, `vercel.json`
  - `supabase/migrations/003_customer_profile_enhancements.sql`, `004_schema_alignment_and_security.sql`, `005_reference_seed_data.sql`
  - `server/db/{constants,postgres,supabaseClient}.ts`, `server/index.ts`, `server/start.ts`, `server/security/auth.ts`, `server/whatsapp.ts`
  - `server/routes/*.ts` (`admin`, `auth`, `bidChit`, `customer`, `dashboard`, `fixedChit`, `kyc`, `payment`, `report`)
  - `server/services/{customerEnrollmentService,demoResetService,demoSeedService,kycService,kycStorageService}.ts`
- **Shared Engines, Frontend & Tests (Include in Release Commit):**
  - `shared/*` (`types.ts`, `kycEngine.ts`, `bidMemberPayment.ts`, `billing.ts`, `businessDate.ts`, `fixedGroups.ts`, `reminders.ts`)
  - `src/*` (React components, pages, hooks, language JSON, PDF/receipt builders, responsive CSS updates)
  - `tests/*` (`20` test files + `tests/helpers/pgTestHelper.ts`)
- **Review Before Staging (Operational / Local Helper Files):**
  - `docs/` (`docs/phase-6b/`, `docs/client-migration/`, `docs/client-demo/`) — confirm whether internal audit docs stay in repo or separate branch.
  - `scripts/demo/` (`demoShowcase.ts`) — safe (contains zero hardcoded passwords; refuses non-local DBs), confirm inclusion.
  - `.agents/` (workspace-scoped MCP config, `${ALAIAMMAN_SUPABASE_PAT}` env var placeholder only — zero secrets), `Start-Preview.cmd`, `start-preview.mjs` — confirm whether local launcher shortcuts belong in Git or `.gitignore`.

---

## 4. PostgreSQL TLS Assessment (`WARNING` — Proposed Remediation Pending Approval)
- **Observed Handshake (`aws-0-eu-west-1.pooler.supabase.com:5432` via PostgreSQL `SSLRequest`):**
  - Negotiated protocol: **`TLSv1.3`** (`TLS_AES_256_GCM_SHA384`).
  - Certificate chain (`3` certificates): `CN=*.pooler.supabase.com` (`Mar 12 2025`–`Mar 11 2030`) → `CN=Supabase Intermediate 2021 CA` (`Oct 24 2023`–`Oct 21 2033`) → `CN=Supabase Root 2021 CA` (`Apr 28 2021`–`Apr 26 2031`).
  - Node default CA result: `authorizedWithDefaultNodeCAs: false` (`SELF_SIGNED_CERT_IN_CHAIN`), because `Supabase Root 2021 CA` is not in Mozilla/Node default root CAs.
- **Current Implementation ([`server/db/postgres.ts`](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/server/db/postgres.ts#L170)):** `ssl: isLocal ? false : { rejectUnauthorized: false }` — encrypts traffic over TLSv1.3 but skips server certificate verification.
- **Proposed Implementation (Not Yet Applied — Awaiting Approval):**
  1. Add `resolvePgSslConfig(isLocal: boolean)` in `server/db/postgres.ts`:
     - If `isLocal`, return `false`.
     - Load CA certificate PEM from `process.env.DATABASE_CA_CERT` (normalizing `\n` escapes) or `process.env.DATABASE_CA_CERT_PATH` (verified readable file path) or rely on Node's `process.env.NODE_EXTRA_CA_CERTS`.
     - Return `{ rejectUnauthorized: true, ca }` when `ca` is loaded, or `{ rejectUnauthorized: true }` when `NODE_EXTRA_CA_CERTS` is configured.
     - In `isProductionRuntime()` (or when strict TLS is enabled), fail closed with a clear configuration error rather than setting `rejectUnauthorized: false` if no Supabase CA trust source is configured.
  2. Ignore `*.crt` in `.gitignore` if local CA `.crt` files are kept for local non-test pooler runs.
- **Risks & Mitigations:**
  - *Cold-start outage risk:* Enabling `rejectUnauthorized: true` before configuring `DATABASE_CA_CERT` / `NODE_EXTRA_CA_CERTS` in Vercel Preview/Production causes immediate `SELF_SIGNED_CERT_IN_CHAIN` errors. *Mitigation:* Provision `Supabase Root 2021 CA` in Vercel Env Vars **before** deploying the TLS change.
  - *CA rotation risk:* `Supabase Root 2021 CA` expires `Apr 26, 2031`; update `DATABASE_CA_CERT` if Supabase issues a newer root CA.
- **Status:** **WARNING** (TLS remediation designed; awaiting explicit approval to edit `server/db/postgres.ts`).

---

## 5. Preview Database Isolation (`WARNING` — Dedicated Preview Cloud DB Required)
- **Production Status (`dxbthtswkzqzekgwyyqx`):** Confirmed untouched read-only (`customers = 0`, `fixed_groups = 0`, `payments = 0`, `receipts = 0`, `payouts = 0`, `24/24` RLS enabled, `5` migrations applied).
- **Supabase Branch Check (`list_branches`):** **`branches: []`** (`0` Supabase Preview branches currently exist under `dxbthtswkzqzekgwyyqx`).
- **Local Showcase DB:** `alaiammanchitfund_demo` (`127.0.0.1:55432`) holds `96` synthetic customers (`is_demo = TRUE`) and is **unreachable from Vercel cloud**.
- **Target Guard Risk:** [`server/db/supabaseClient.ts`](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/server/db/supabaseClient.ts#L3-L29) and [`server/db/postgres.ts`](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/server/db/postgres.ts#L95-L108) currently reject any Supabase project ref other than `'dxbthtswkzqzekgwyyqx'`.
- **Recommendation (Awaiting Approval):**
  - Provision either a dedicated **Supabase Database Branch** (`dxbthtswkzqzekgwyyqx` Preview branch) or a separate **Preview Supabase Project** (with migrations `001`–`005`, private `kyc-documents` bucket, and isolated test/demo data only).
  - Add preview-scoped allowlist support (`VERCEL_ENV === 'preview'` + `PREVIEW_SUPABASE_PROJECT_REF`) while keeping Production hard-locked to `dxbthtswkzqzekgwyyqx` and blocking VILVAH unconditionally.
- **Status:** **WARNING** (No Preview cloud DB/branch provisioned yet).

---

## 6. Environment Variable Checklist (Preview vs Production Separation)
*Never commit `.env`, never print secret values, and never configure `VITE_SUPABASE_*` secrets.*

| Variable Name | Preview Scope Requirement | Production Scope | Local `.env` Present | Preview Status |
|---|---|---|---|---|
| `SUPABASE_URL` | Separate Preview Supabase/branch HTTPS URL | Production `https://dxbthtswkzqzekgwyyqx.supabase.co` | Present (Prod ref) | **NOT VERIFIED** (in Vercel) |
| `SUPABASE_SERVICE_ROLE_KEY` | Separate Preview `sb_secret_...` (server-only) | Production `sb_secret_...` (server-only) | Present | **NOT VERIFIED** (in Vercel) |
| `DATABASE_URL` | Separate Preview Session Pooler URI (with separate DB password) | Production Session Pooler URI | Present (Prod ref) | **NOT VERIFIED** (in Vercel) |
| `DATABASE_CA_CERT` / `NODE_EXTRA_CA_CERTS` | `Supabase Root 2021 CA` PEM certificate | Same Supabase CA root certificate | Missing locally (uses `rejectUnauthorized: false` currently) | **WARNING** (Required for Phase 2 TLS fix) |
| `PREVIEW_SUPABASE_PROJECT_REF` *(proposed)* | Exact Preview project/branch ref (Preview env only) | Unset (locked to `dxbthtswkzqzekgwyyqx`) | Missing (proposed) | **WARNING** |
| `SESSION_SECRET` | Independent random >=32-char hex string (Preview only) | Separate random >=32-char production secret | Present (64 chars) | **NOT VERIFIED** (in Vercel) |
| `KYC_SIGNING_SECRET` | Independent random >=32-char hex string (Preview only) | Separate random >=32-char production secret | Present (64 chars) | **NOT VERIFIED** (in Vercel) |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Leave **unset** (Express BFF handles DB & KYC) | Leave **unset** | Unset (`false`) | **PASS** |
| `DEMO_LOCAL_KYC_STORAGE` | Leave **unset** on Vercel (`vercel.json` / `VERCEL=1` uses private Supabase Storage) | Leave **unset** | Unset locally unless showcase script | **PASS** |
| `WHATSAPP_*` | Leave **unset** in Preview (prevents accidental live messaging) | Production-approved values only | Unset | **PASS** |

---

## 7. Vercel Configuration Assessment
- **Static Configuration Inspected:**
  - [`vercel.json`](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/vercel.json): `buildCommand: "npm run build"`, `outputDirectory: "dist"`, rewrites `/api/(.*) -> /api` and `/(.*) -> /index.html`.
  - [`api/index.ts`](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/api/index.ts): exports Express `app` from `../server/index` (`server/index.ts` skips static `dist` serving when `process.env.VERCEL` is set).
  - [`package.json`](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/package.json): Node `24.x`, `"type": "module"`, Express `^5.3.0`, `pg ^8.23.1`, `@supabase/supabase-js ^2.120.1`, `multer ^2.5.0`.
- **Status:** Static build (`vite build`, `2447` modules) **PASS**; Live Vercel serverless runtime **NOT VERIFIED**.

---

## 8. Serverless Runtime Risks
1. **ESM Extensionless Imports (`WARNING`):** `"type": "module"` is set in `package.json`, while `api/index.ts` (`../server/index`) and `server/` files use extensionless TypeScript imports under `"moduleResolution": "bundler"`. Vercel's serverless TypeScript/NFT packager must be verified in a live Preview build to confirm clean cold-start module resolution without `ERR_MODULE_NOT_FOUND`.
2. **Database Pool & Cold Starts (`PASS` design / `NOT VERIFIED` live):** `server/db/postgres.ts` caps `max: 5` connections on `process.env.VERCEL`, sets `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis: 10_000`, and lazily validates `user_roles` & `company_settings` via `ensurePgInitialized()`.
3. **Authentication & Cookie Security (`PASS`):** `setSessionCookie()` sets `httpOnly: true`, `sameSite: 'lax'`, `secure: isProductionRuntime()`, and `requireAuth` rejects `X-Dev-Preview` whenever `NODE_ENV=production` or `VERCEL` is set.
4. **Error Handling (`PASS`):** Express global error handler logs internally and returns generic `{ error: 'Internal server error' }` (`500`) without leaking stack traces or DB credentials.

---

## 9. KYC Upload Compatibility (`WARNING` — Vercel 4.5 MB Limit vs 5 MB Policy)
- **Finding:** `company_settings.kyc_max_file_size_bytes = 5242880` (`5 MB`) and Supabase `kyc-documents` bucket `file_size_limit = 5242880` (`JPEG`, `PNG`, `PDF`). However, [`server/routes/kycRoutes.ts`](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/server/routes/kycRoutes.ts) uses `multer.memoryStorage()` behind Vercel's `/api/kyc/customers/:id/documents` route.
- **Limitation:** Vercel Serverless Functions enforce a hard **4.5 MB** HTTP request body limit (`413 FUNCTION_PAYLOAD_TOO_LARGE`) before requests even reach `multer`. Files between `4.5 MB` and `5.0 MB` (or `~4.3–5.0 MB` with multipart boundaries) will fail at Vercel's edge proxy, whereas files `<= 4 MB` succeed.
- **Secure Recommendation (Without Weakening Security):**
  - Short-term safe Preview rule: surface clear client/server validation guidance keeping proxied uploads `<= 4 MB` (`4,194,304` bytes) while keeping the `5 MB` bucket/DB limit intact, **or**
  - Full 5 MB cloud support (separate approved enhancement): issue an authenticated short-lived signed upload URL directly to private `kyc-documents`, followed by server-side download + magic-byte signature verification (`detectVerifiedMimeType`) before recording `customer_documents`.

---

## 10. Authentication and RBAC Test Plan (Preview Smoke Checklist)
- **A. Auth & Sessions:**
  1. Provision synthetic/demo Preview accounts (`akshayahemraj28@gmail.com` as `developer_admin`, `alaiammanchitfund@gmail.com` as `client_admin`) with `TEMP!` credentials inside the **isolated Preview DB only**.
  2. Verify unauthenticated `GET /api/customers` & `GET /api/admin/demo-reset/preview` return `401`.
  3. Verify `X-Dev-Preview: 1` header is ignored (`401`) on Vercel Preview (`VERCEL` set).
  4. Verify invalid credentials return `401`, valid `TEMP!` login triggers `mustChangePassword = true`, password rotation clears it, `chitflow_session` cookie carries `HttpOnly; SameSite=Lax; Secure`, and `/logout` clears session.
- **B. Role Separation & Delete Guards:**
  1. `client_admin`: `POST /api/customers`, edit, unlinked `DELETE /api/customers/:id` (`200`), linked `DELETE` blocked (`409`); confirm `Settings -> Developer Tools` hidden and direct calls to `/api/admin/demo-reset/*` return `403`.
  2. `developer_admin`: confirm `POST /api/admin/demo-reset/execute` fails closed (`403` — production/Vercel runtime guard) even for `developer_admin` on Vercel Preview, verifying server protection of persistent DBs.

---

## 11. Financial Integrity Verification (`PASS`)
- **Fixed Chit:** Series `A–D`, `20` months, `96%` payout / `4%` commission (`tests/chitCalculations.test.ts` `14/14`, `tests/inlineEnrollment.test.ts` `12/12`, Nov-2026 PDF sums verified).
- **Bid Chit:** `BID_1L` standardized (`10` mo), `BID_3L`/`BID_4L`/`BID_4_8L` live auction (`15`/`16` mo), `3%` commission, reserved months (`tests/bidCalculator.test.ts` `13/13`, `tests/bidSchemeGroups.test.tsx` `5/5`).
- **Concurrency & Precision:** `BIGINT` integer-paise storage, `FOR UPDATE` row locking on payments/payouts/group slots (`tests/pgConcurrencyFinancials.test.ts` `2/2`), durable `enrollment_idempotency_keys` & `payments.idempotency_key`, and immutable payment reversals (`tests/paymentDues.test.ts` `4/4`).

---

## 12. PDF and Reporting Verification (`PASS` locally / `NOT VERIFIED` in Preview Cloud)
- Local verified endpoints & exports: `/api/reports?type=DAILY_COLLECTION`, `/api/customers/:id/export`, `/api/payments/receipts`, `tests/receiptView.test.tsx` (`3/3`), `tests/customerBill.test.tsx` (`1/1`), `vite build` PDF bundling (`jspdf`, `jspdf-autotable`).
- Preview smoke step: download 1 customer PDF, 1 payment receipt PDF, and 1 CSV/PDF report from the live Preview URL after deployment.

---

## 13. Responsive Verification (`PASS` — Chrome & Edge)
- `168 / 168` automated CDP checks across **Google Chrome** (`84/84`) and **Microsoft Edge** (`84/84`) covering `320x640`, `375x812`, `390x844`, `430x932`, `600x960`, `768x1024`, `900x700`, `1024x768`, `1120x800`, `1280x800`, `1440x900`, `1920x1080`: `0` overflow, `0` clipped controls/dropdowns/modals, `0` undersized mobile touch targets, `28` screenshots captured.
- **Note:** Firefox and Safari/WebKit were not automatically tested on Windows CLI; manual spot-check recommended on Preview URL.

---

## 14. Regression Test Results (Observed Current Session)
- `npm run typecheck`: **PASS** (`tsc --noEmit`, exit `0`)
- `npm run build`: **PASS** (`vite build`, `2447` modules built in `2.37s`)
- `npm test`: **PASS** — **`20 / 20` files, `114 / 114` tests passed** against isolated `alaiammanchitfund_test`
- Production Supabase Isolation (`dxbthtswkzqzekgwyyqx`, read-only): **PASS** (`customers = 0`, `fixed_groups = 0`, `payments = 0`, `receipts = 0`, `payouts = 0`, `customer_documents = 0`, `24/24` RLS enabled, `kyc-documents` private bucket intact)

---

## 15. Remaining Blockers Before Vercel Preview Deployment
1. **No Isolated Preview Supabase DB / Branch Provisioned (`WARNING`):** `dxbthtswkzqzekgwyyqx` currently has `0` Supabase branches, and `supabaseClient.ts` / `postgres.ts` hardcode `'dxbthtswkzqzekgwyyqx'`.
2. **PostgreSQL TLS Remediation Awaiting Approval (`WARNING`):** `server/db/postgres.ts` currently uses `{ rejectUnauthorized: false }` for remote connections until approved CA validation is merged + `DATABASE_CA_CERT` / `NODE_EXTRA_CA_CERTS` is configured.
3. **Vercel 4.5 MB Serverless Upload Cap vs 5 MB Bucket Policy (`WARNING`):** Multipart uploads `> 4.5 MB` through `/api/kyc` would hit Vercel's serverless body limit unless handled cleanly.
4. **Git Commit & Preview Environment Variables (`NOT VERIFIED` / Approval Required):** All work sits uncommitted on `phase-6b-postgresql-migration`, and Vercel Preview environment variables + serverless cold-start ESM resolution (`api/index.ts`) remain unverified until Preview deployment is approved.

---

## 16. Recommended Next Actions (Awaiting Explicit Approval)
1. **Approve Phase 2 TLS & Preview Ref Isolation Code Changes:** Update `server/db/postgres.ts` (`resolvePgSslConfig()` requiring verified `Supabase Root 2021 CA` via `DATABASE_CA_CERT` / `NODE_EXTRA_CA_CERTS`) and `server/db/supabaseClient.ts` (allowing `PREVIEW_SUPABASE_PROJECT_REF` only when `VERCEL_ENV === 'preview'`), plus test both locally.
2. **Provision Isolated Preview Supabase Target:** Create a dedicated Preview Supabase branch or separate non-production Preview project (`001`–`005` migrations + private `kyc-documents` bucket + isolated demo/test accounts only).
3. **Configure Vercel Preview Environment Variables:** Set isolated Preview `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DATABASE_CA_CERT`, `PREVIEW_SUPABASE_PROJECT_REF`, `SESSION_SECRET`, and `KYC_SIGNING_SECRET` scoped strictly to **Preview** (leaving Production untouched).
4. **Approve Clean Git Commit & Push to `origin`:** Review file list, commit to `origin` (`alaiammanchitfund-ui/chit-fund-management-software.git` only — never `upstream-personal`), deploy **Vercel Preview**, and run Section 10 Smoke Tests A–H.

**STOPPED HERE** — awaiting your explicit approval for each implementation, Git, and Vercel Preview step.
