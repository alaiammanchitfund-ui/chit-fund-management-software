# DEVELOPER DATA RESET GUIDE — ALAI AMMAN CHIT FUND

**Feature:** **Admin Settings → Developer Tools → `Delete All Demo Data`**  
**Exclusive Authorized Account:** `akshayahemraj28@gmail.com` (`roleName = developer_admin`, permission `demo.reset`)  
**Production Supabase Target (`dxbthtswkzqzekgwyyqx`):** Permanently blocked by fail-closed guards.

---

## 1. Access & Security Boundaries

1. **Identity & Role Enforcement:**
   - The **Developer Tools** tab in `SettingsPage.tsx` renders **only** when the signed-in user matches:
     - `email === 'akshayahemraj28@gmail.com'`
     - `roleName === 'developer_admin'`
     - `permissions.includes('demo.reset')`
   - Both backend endpoints (`GET /api/admin/demo-reset/preview` and `POST /api/admin/demo-reset/execute`) enforce:
     - `requireAuth` (`401` when unauthenticated)
     - `requireDeveloperAdmin` (`403` for `client_admin` or any other account)
     - `requirePermission('demo.reset')` (`403` if permission absent)

2. **Environment & Database Isolation Guards (`assertSafeDemoResetContext`):**
   Bulk reset aborts (`403 DemoResetGuardError`) if **any** check fails:
   - `NODE_ENV === 'production'`, `VERCEL`, or `VERCEL_ENV` is set.
   - Database host is not `127.0.0.1` or `localhost`.
   - Host or identifier references `supabase`, `dxbthtswkzqzekgwyyqx`, or `vilvah`.
   - Connected `current_database()` does not equal `alaiammanchitfund_demo` (or `alaiammanchitfund_test` during isolated Vitest execution).
   - `__demoEnvironmentMarker` (`ALAIAMMAN_ISOLATED_DEMO_DB`) is missing from `company_settings.client_confirmations_json` (meaning even a real local client database without the demo marker cannot be bulk-wiped).

---

## 2. Step-by-Step Reset Workflow (UI)

1. Sign in as `akshayahemraj28@gmail.com` (complete the forced password change screen if using a fresh temporary credential).
2. Navigate to **Settings** → **Developer Tools** (tab visible only to verified developer).
3. Click **`Delete All Demo Data`**.
4. Review the confirmation modal **"Delete all demonstration data?"** showing **live counts queried from the database**:
   - Customers (`is_demo = TRUE`)
   - Fixed Chit groups & memberships
   - Bid Chit groups & memberships
   - Payments, receipts, and payouts
   - Demo KYC database metadata & files in `private_storage/demo_kyc/`
5. Type the exact confirmation phrase:
   `DELETE ALL DEMO DATA`
6. Click **`Delete All Demo Data`** to execute.

---

## 3. Transactional Deletion Scope & Preserved Data

Executed inside a single PostgreSQL transaction (`executeDemoDataReset` in `server/services/demoResetService.ts`):

- **Deleted (strictly `is_demo = TRUE` and FK-linked demo descendants):**
  - `receipts`, `payments`, `payouts`
  - `member_dues`, `bid_month`, `bid_members`, `bid_group`
  - `fixed_dues`, `fixed_customers`, `fixed_groups`
  - `enrollment_idempotency_keys`, `notifications` (demo-linked), `kyc_audit_logs`, `customer_documents`, `customers` (`WHERE is_demo = TRUE`)
  - Local demonstration KYC files inside `private_storage/demo_kyc/` (after DB transaction commits)
- **Preserved Intact:**
  - `users` (`akshayahemraj28@gmail.com`, `alaiammanchitfund@gmail.com`, and any active admin profiles)
  - `user_roles` (`developer_admin`, `client_admin`, `SUPER_ADMIN`, `ADMIN`)
  - `company_settings` (including `__demoEnvironmentMarker`)
  - Reference seed tables (`fixed_series`, `fixed_schedule`, `bid_scheme`, `bid_standard_schedule`, `kyc_document_categories`)
  - Any non-demo (`is_demo = FALSE`) client records
  - `audit_logs` (records `DEMO_DATA_BULK_DELETED` or `DEMO_DATA_BULK_RESET_SKIPPED_EMPTY` for repeat runs)
- **No Auto-Reseed:** After bulk deletion, demonstration rows stay empty (`0`) until a developer intentionally runs the demo seeder again.

---

## 4. Re-Seeding Showcase Data (Optional CLI)

To restore the 96-customer isolated showcase for another client walkthrough:

```powershell
$env:DATABASE_URL="postgres://postgres@127.0.0.1:55432/alaiammanchitfund_demo"
$env:DEMO_LOCAL_KYC_STORAGE="1"
$env:NODE_ENV="development"
Remove-Item Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
npx tsx scripts/demo/demoShowcase.ts
```

Note: Never hardcode passwords in `scripts/demo/` or Git-tracked files; supply temporary or configured passwords only via ephemeral environment variables (`DEV_ADMIN_PASSWORD`, `CLIENT_ADMIN_PASSWORD`) if custom initial values are desired, otherwise the provisioning helper generates fresh one-time credentials securely at runtime.
