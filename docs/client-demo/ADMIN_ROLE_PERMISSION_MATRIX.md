# ADMIN ROLE & PERMISSION MATRIX — ALAI AMMAN CHIT FUND

**Project:** `alaiammanchitfund`  
**Isolated Demonstration Database:** `alaiammanchitfund_demo` (`127.0.0.1:55432`)  
**Production Supabase Reference (Untouched):** `dxbthtswkzqzekgwyyqx`  

---

## 1. Configured Administrator Identities

| Account | Email | Assigned Role | Password Provisioning | First-Login Requirement |
|---|---|---|---|---|
| **Developer** | `akshayahemraj28@gmail.com` | `developer_admin` | Initial credential provisioned securely via environment variable or random temporary hash (`TEMP!...`); never committed to Git or docs | If temporary (`TEMP!` prefix), `mustChangePassword = true` forces immediate password change via `/api/auth/change-password` |
| **Client Administrator** | `alaiammanchitfund@gmail.com` | `client_admin` | Independent temporary or configured credential; never shared with Developer account | If temporary (`TEMP!` prefix), `mustChangePassword = true` forces immediate password change via `/api/auth/change-password` |

**Security guarantees (`server/security/auth.ts`):**
- Passwords use `scrypt` salted hashing (`scrypt:<salt>:<hash>`), with temporary credentials tagged via `TEMP!scrypt:...` so the server forces password rotation before full session navigation.
- Even if a role row is manually tampered with, `loadUserById()` strips `'demo.reset'` from `effectivePermissions` unless **both** `role_name === 'developer_admin'` **and** `email === 'akshayahemraj28@gmail.com'`.
- `requireDeveloperAdmin` + `requirePermission('demo.reset')` protect developer-only API endpoints (`GET /api/admin/demo-reset/preview`, `POST /api/admin/demo-reset/execute`).
- `PUT /api/admin/roles/:id/permissions` explicitly refuses (`403`) any request attempting to assign `'demo.reset'`, or granting `'users.manage'` to `client_admin`.
- `POST /api/admin/users` refuses (`403`) creating additional `developer_admin` accounts or granting developer privileges.

---

## 2. Role Permission Matrix

| Capability / Permission Key | `developer_admin` (`akshayahemraj28@gmail.com`) | `client_admin` (`alaiammanchitfund@gmail.com`) | Notes / Integrity Rules |
|---|---|---|---|
| `customers.view` | Allowed | Allowed | Customer directory, search, multi-chit profile view |
| `customers.manage` | Allowed | Allowed | Add, edit, and individually delete unlinked customers (`DELETE /api/customers/:id`); blocks deletion (`409`) if Fixed/Bid memberships, payments, receipts, or payouts exist |
| `kyc.view` | Allowed | Allowed | View KYC summary, masked Aadhaar/PAN refs, signed previews |
| `kyc.verify` | Allowed | Allowed | Approve/reject documents, delete pending unverified documents |
| `fixed_chit.view` | Allowed | Allowed | View Series `A–D`, groups, 20-month schedules, 96% payout / 4% cut |
| `fixed_chit.manage` | Allowed | Allowed | Create/edit Fixed groups, enroll/cancel members, delete individual empty Fixed groups/memberships without payments or payouts (`409` otherwise) |
| `bid_chit.view` | Allowed | Allowed | View `BID_1L`, `BID_3L`, `BID_4L`, `BID_4_8L`, reserved months, auctions |
| `bid_chit.manage` | Allowed | Allowed | Create/manage Bid groups & members, delete individual unlinked Bid groups/members without payments, finalized auctions, or payouts (`409` otherwise) |
| `bid_chit.auction` | Allowed | Allowed | Finalize monthly auctions and allocate winners |
| `payments.view` | Allowed | Allowed | View monthly dues, collections, pending verification items |
| `payments.record` | Allowed | Allowed | Record payments; delete only non-completed unreceipted records (`COMPLETED` or receipted payments return `409` and require reversal) |
| `payments.verify` | Allowed | Allowed | Verify pending payments |
| `payments.reverse` | Allowed | Allowed | Reverse completed payments safely while preserving audit trail |
| `payouts.manage` | Allowed | Allowed | Issue Fixed & Bid winner payouts |
| `receipts.view` | Allowed | Allowed | View, print, and download receipt PDFs |
| `reports.view` | Allowed | Allowed | View all financial, outstanding, Fixed/Bid, and customer reports |
| `reports.export` | Allowed | Allowed | Download CSV & PDF exports |
| `notifications.view` / `notifications.manage` | Allowed | Allowed | View due alerts, generate reminder scans, mark read |
| `settings.manage` | Allowed | Allowed | Manage normal company/financial settings, confirmations, KYC rules |
| `audit.view` | Allowed | Allowed | View immutable audit log history |
| `users.manage` | Allowed (for non-developer accounts) | **Denied** (`403`) | Client Admin manages normal settings/operations, not developer privilege management |
| `demo.reset` (**Delete All Demo Data**) | **Allowed ONLY for verified developer** | **Denied** (`403` + UI hidden) | Never visible to Client Admin; requires Settings → Developer Tools + typed `DELETE ALL DEMO DATA` + local isolated DB guards |

---

## 3. Individual Record Deletion vs Bulk Demo Reset

| Operation | Authorized Roles | Precondition / Guard | Audit Action |
|---|---|---|---|
| Delete individual customer (`DELETE /api/customers/:id`) | `developer_admin`, `client_admin` | Blocked (`409`) if Fixed memberships, Bid memberships, payments, receipts, or payouts exist | `CUSTOMER_DELETED` |
| Delete individual Fixed group (`DELETE /api/fixed-chit/groups/:id`) | `developer_admin`, `client_admin` | Blocked (`409`) if payments or payouts exist | `FIXED_GROUP_DELETED` |
| Delete individual Fixed membership (`DELETE /api/fixed-chit/memberships/:id`) | `developer_admin`, `client_admin` | Blocked (`409`) if completed payments or payouts exist | `FIXED_MEMBERSHIP_DELETED` |
| Delete individual Bid group (`DELETE /api/bid-chit/groups/:id`) | `developer_admin`, `client_admin` | Blocked (`409`) if payments, finalized months, or payouts exist | `BID_GROUP_DELETED` |
| Delete individual Bid member (`DELETE /api/bid-chit/members/:memberId`) | `developer_admin`, `client_admin` | Blocked (`409`) if payments, auction wins, or payouts exist | `BID_MEMBER_DELETED` |
| Delete non-completed unreceipted payment (`DELETE /api/payments/:id`) | `developer_admin`, `client_admin` | Blocked (`409`) for `COMPLETED` payments or any record with a receipt (use `/reverse` instead) | `PAYMENT_RECORD_DELETED` |
| **Delete All Demo Data** (`POST /api/admin/demo-reset/execute`) | **`developer_admin` (`akshayahemraj28@gmail.com`) ONLY** | Requires local isolated non-production DB + `__demoEnvironmentMarker` + exact phrase `DELETE ALL DEMO DATA` | `DEMO_DATA_BULK_DELETED` |
