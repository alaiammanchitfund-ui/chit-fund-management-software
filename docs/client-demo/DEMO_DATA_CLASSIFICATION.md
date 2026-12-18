# DEMO DATA CLASSIFICATION — ALAI AMMAN CHIT FUND

> [!IMPORTANT]
> **PRIVACY & ISOLATION NOTICE:** This classification document contains **zero** real customer names, real phone numbers, addresses, Aadhaar/PAN numbers, or production credentials. Every source PDF row has been anonymized (`Demo Customer A12-01` .. `Demo Customer D2-20`) and seeded exclusively inside the isolated local PostgreSQL demonstration database (`alaiammanchitfund_demo` on `127.0.0.1:55432`). Production Supabase `dxbthtswkzqzekgwyyqx` remains untouched at `0` operational rows.

---

## 1. Classification Summary

| Category | Code Tag | Scope in Demo Database (`alaiammanchitfund_demo`) | Authority |
|---|---|---|---|
| **A. SOURCE-VERIFIED STRUCTURE & AMOUNTS** | `SOURCE_VERIFIED` | Exact PDF group names (`A-12`, `B-11`, `C-7`, `D-2`), exact source row counts (`25`, `22`, `23`, `20` = `90`), Series `A–D` (`1-LAKH`..`10-LAKH`), Nov-2026 installment amounts (`4,890`, `9,780`, `24,450`, `12,225`, `24,150`, `48,900` INR; total `₹18,65,235.00`), `Aug-2026`/`Sep-2026` labels, and `D-2` explicit `PAID = 0` / `PENDING = 48,900`. | `Screenshot_2026-12-18_181325.pdf` |
| **B. GENERATED DEMONSTRATION DATA** | `DEMO_GENERATED` | Anonymized names (`Demo Customer A12-01`..`D2-20`, `Demo Showcase Member 091`..`096`), non-contactable demo phone IDs (`0000010001`..`0000020096`), sample Chennai demo addresses, synthetic `withdrawal_month` (`4..20`), sample `fixed_dues` schedules, interactive Fixed showcase groups (`A1`, `B1`), Bid showcase groups (`BID1`, `BID2`), `32` sample payments, `32` receipts, `3` payouts, and `8` placeholder PDF KYC documents. | Generated deterministically by `scripts/demo/demoShowcase.ts` |
| **C. UNRESOLVED SOURCE INFORMATION** | `UNRESOLVED_SOURCE` | `66` missing PDF phones, `5` obscured/blurry phones, `1` shared phone (`P1-R24`/`P1-R25`), `90` missing addresses, `90` blank `TAKEN MONTH` cells, `3` struck-through rows (`P1-R04`, `P1-R17`, `P1-R21`), `9` checkmarked rows, `1` circled row (`P1-R16`), `4` handwritten ink notes, `10` top-left paper-occluded rows, `P3-R02` half amount (`₹12,225.00`), `P3-R06` (`Aug-2026` Month 4 inside `C-7`), and `13` repeated customer names. | Preserved verbatim in private [CLIENT_CLARIFICATION_REGISTER.md](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/docs/client-migration/CLIENT_CLARIFICATION_REGISTER.md) |

---

## 2. Field-by-Field Data Classification Table

| Module / Entity | Field Name | Classification | Demo Value Rule | Privacy / Accuracy Safeguard |
|---|---|---|---|---|
| **Fixed Groups** (`A-12`, `B-11`, `C-7`, `D-2`) | `group_name`, `original_group_name` | **A. Source-Verified** | Exact `'A-12'`, `'B-11'`, `'C-7'`, `'D-2'` | Never normalized (`A-12` stays `A-12`). |
| Fixed Groups (`A-12`..`D-2`) | `series_code` | **A. Source-Verified** | `'A'`, `'B'`, `'C'`, `'D'` (`20` months, `96%` payout, `4%` cut) | Matches `fixed_series` reference seed (`005`). |
| Fixed Groups (`A-12`..`D-2`) | `member_count` (row count) | **A. Source-Verified** | `A-12: 25`, `B-11: 22`, `C-7: 23`, `D-2: 20` (`90` total) | Preserved with `enforce_unique_withdrawal_month = FALSE` for `A-12`..`D-2` only; `20`-seat limit still enforced by API on live enrollment. |
| Fixed Groups (`A1`, `B1`) | Showcase operational groups | **B. `DEMO_GENERATED`** | `'A1'` (`4/20` seats) and `'B1'` (`2/20` seats) | Separated from `A-12`..`D-2` so presenter can demonstrate enrollment, payments, partial dues, receipts, and `96%` payout live. |
| **Customers** (`CUS-0001`..`CUS-0090`) | `full_name` | **B. `DEMO_GENERATED`** *(privacy-masked)* | `Demo Customer A12-01` .. `Demo Customer D2-20` | Derived from PDF page/row index (`P1-R01`..`P4-R20`); real names excluded from demo UI and shareable docs. |
| Customers (`CUS-0001`..`CUS-0096`) | `mobile` | **B. `DEMO_GENERATED`** | `0000010001`..`0000020096` (`000` prefix) | Non-contactable 10-digit IDs (`isDemoContactMobile() = true`): external `wa.me` and `tel:` dialing are disabled in UI. |
| Customers (`CUS-0001`..`CUS-0096`) | `address`, `city`, `pin_code` | **B. `DEMO_GENERATED`** | `Demo Block <Group>, Plot <N>, Demo Nagar, Chennai 600000 [DEMO_GENERATED]` | Synthetic placeholder required by `customers.address NOT NULL`. |
| Customers (`CUS-0091`..`CUS-0096`) | `aadhaar_masked_number`, `pan_masked_number` | **B. `DEMO_GENERATED`** | `XXXX-XXXX-0091`..`0095`, `DEMO-PAN-0091`..`0093` | Fake masked strings only; zero real Aadhaar/PAN numbers generated or stored. |
| Customer KYC Documents | `customer_documents` (`8` rows) | **B. `DEMO_GENERATED`** | Local placeholder PDFs in `private_storage/demo_kyc/` (`APPROVED`: 4, `PENDING`: 2, `UNDER_REVIEW`: 1, `REJECTED`: 1) | Uses local filesystem vault (`DEMO_LOCAL_KYC_STORAGE=1`), never touches production Supabase Storage `kyc-documents`. |
| **Fixed Memberships** (`A-12`..`D-2`) | `withdrawal_month`, `payout_amount_paise`, `total_payable_paise` | **B. `DEMO_GENERATED`** | Assigned from `4..20` (`5..20` for `P3-R06`) | Satisfies `NOT NULL CHECK (withdrawal_month BETWEEN 2 AND 20)` while ensuring Month 3 (`Month 4` for `P3-R06`) stays in `BEFORE` period so Nov-2026 dues match PDF totals exactly. |
| Fixed Dues (`A-12`..`D-2`) | Nov-2026 `installment_paise` | **A. Source-Verified** | `A-12`: `12,225,000` paise (`₹1,22,250.00`), `B-11`: `21,516,000` paise (`₹2,15,160.00`), `C-7`: `54,982,500` paise (`₹5,49,825.00`, incl. `P3-R02 = 12,225.00` & `P3-R06 = 24,150.00`), `D-2`: `97,800,000` paise (`₹9,78,000.00`). **Grand Total = `186,523,500` paise (`₹18,65,235.00`).** | Zero payments fabricated on `A-12`..`D-2` (`amount_paid_paise = 0`, `status = 'PENDING'`). |
| **Demo Payment Scenario** (`A1`, `B1`, `BID1`, `BID2`) | `payments` (`32`), `receipts` (`32`), `payouts` (`3`) | **B. `DEMO_GENERATED`** | Fixed payments (`22` = `13,593,000` paise), Bid payments (`10` = `11,970,000` paise); Fixed payout (`1` = `9,600,000` paise), Bid payouts (`2` = `32,000,000` paise). Includes `PAID`, `PARTIALLY_PAID` (`₹2,000`), `OVERDUE`/`UNPAID`, and `PENDING` dues. | Tagged `is_demo = TRUE` and `notes` prefixed `[DEMO_GENERATED]`. Never claimed as historical client revenue. |
| **Bid Chit Groups** (`BID1`, `BID2`) | `bid_group`, `bid_members`, `bid_month`, `member_dues` | **B. `DEMO_GENERATED`** | `BID1` (`BID_3L`, ₹3L Live Auction, `20` members, Month 1 finalized + Month 2 reserved + Months 3–15 open); `BID2` (`BID_1L`, ₹1L Standardized, `12/20` members, Months 1–2 finalized). | Follows locked `3%` commission + dividend/bid rules in `shared/bidChitEngine.ts`. |

---

## 3. Unresolved Source Ambiguities (Retained in Staging, Not Overwritten)

All **6 unresolved issue classes** remain documented by exact `P#-R##` reference in [CLIENT_CLARIFICATION_REGISTER.md](file:///C:/Users/Blesston/Desktop/CHIT%20FUND%20MANAGEMENT%20SOFTWARE/docs/client-migration/CLIENT_CLARIFICATION_REGISTER.md) without modifying source facts:
1. **Contacts:** `66` blank phones, `5` obscured/blurry phones (`P1-R02`, `P1-R03`, `P1-R07`, `P1-R22`, `P4-R02`), `1` shared phone (`P1-R24` & `P1-R25`).
2. **Addresses:** `90/90` rows lack residential addresses in the PDF.
3. **Withdrawal Months:** `90/90` `TAKEN MONTH` cells are blank; Page 1 margin note (`96000` / `Suresh`) and `P1-R16` note are retained without inferring withdrawal months.
4. **Pen Markings & Group Counts:** `3` struck-through rows (`P1-R04`, `P1-R17`, `P1-R21`), `9` checkmarked rows (`A-12`, `B-11`), `1` circled row (`P1-R16`), and group counts exceeding `20` seats (`A-12: 25`, `B-11: 22`, `C-7: 23`).
5. **Occluded Text & Financial Exceptions:** `10` top-left paper-covered rows (`P1-R01`, `P1-R02`, `P2-R01`, `P2-R02`, `P3-R01`, `P3-R02`, `P3-R03`, `P4-R01`, `P4-R02`, `P4-R03`), `1` blurry ref code (`P3-R06`), `4` handwritten notes, `P3-R02` (`12,225` INR), `P3-R06` (`Aug-2026` Month 4 / `24,150` INR), and unconfirmed payment status on Pages 1–3 (`70` rows) vs `D-2` explicit `0` paid / `48,900` pending (`20` rows).
6. **Customer vs Membership Deduplication:** `13` repeated exact names (`32` rows) and `7` related name clusters pending client merge confirmation.
