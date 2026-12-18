# Phase 6B Data Strategy & Preservation Report — Alai Amman Chit Fund

**Status:** **Completed** (Track 1 Clean PostgreSQL Start enforced; zero legacy records imported; all SQLite backups preserved untouched)

---

## 1. Locked Track 1 Operational Baseline (`dxbthtswkzqzekgwyyqx`)

Per explicit user authorization:
- **Production PostgreSQL Operational State (`dxbthtswkzqzekgwyyqx`, verified post-implementation):**
  - `user_roles: 2`, `fixed_series: 4`, `fixed_schedule: 80`, `bid_scheme: 4`, `bid_standard_schedule: 10`, `kyc_document_categories: 8`, `company_settings: 1`.
  - `customers: 0`, `users: 0`, `payments: 0`, `receipts: 0`, `payouts: 0`, `fixed_groups: 0`, `bid_group: 0`, `customer_documents: 0`.
- Production is ready for clean client onboarding via `POST /api/auth/setup` once deployment & secrets are authorized.

---

## 2. Archived SQLite Artifacts Verification (SHA-256 Unchanged)

All local SQLite databases, WAL/SHM journals, and November 2026 legacy utilities in `data/` remained **100% untouched** throughout Phase 6B (verified via pre/post SHA-256 checksums):

| File | Verified Status | Preserved SHA-256 |
|---|---|---|
| `data/chitfund.db` | Untouched | `40CF07C52BFAA52B334EF341456F970787F6DC701FFE18AD3C572CB5056DBD70` |
| `data/chitfund.db-wal` | Untouched | `5180C5DC7D00966141346FD100408EEFB2AD76803FE00C7E0DF00992B1DCBEC8` |
| `data/chitfund.db-shm` | Untouched | `253A3CA3036B7C3915240DDD15C3738E8D92F6BAB50143CB53FDECBB55CA6DB9` |
| `data/before-demo-cleanup-1797583667178.db` | Untouched | `4493BA87447CAEDA5835F4B134D8F75EC00AA1BCACD5683F8D4939CF32B0E5F8` |
| `data/before-nov-import-1797583214767.db` | Untouched | `04460F9F3FF3484AA58DA9C042581F463BA6DC0359E88F9B07B30197B6703DB3` |
| `data/nov26-import.mjs` | Untouched | `081E08DFAEDFE412AF9C49AB19150AD28A232EA707C1E955B5E99C3156E5E408` |
| `data/nov26-source.txt` | Untouched | `EBC5EBD0F37D4B72E63703F849EE794C9275D7B4DA9B563D176261B1AEA8EAC1` |

*(No demo records or `PAY-00015..22` demo-linked payments were imported; `november_2026_register` remains archived in `before-demo-cleanup-1797583667178.db` pending a separate client-approved cleansing migration if required later.)*

---

## 3. Rollback & Recovery Procedures

1. **Application Code Rollback:** Branch `phase-6b-postgresql-migration` is cleanly isolated from `feature/supabase-backend-integration` (`69d677b`). Switching back or reverting commits restores pre-6B state without touching Supabase schema.
2. **Database Schema Preservation:** Phase 6B executed zero production migrations or writes (`001`–`005` remain the canonical applied baseline).
3. **Demo Seeding Guard:** `server/services/demoSeedService.ts` rejects execution whenever `NODE_ENV === 'production'`, `VERCEL`, or `VERCEL_ENV` is active.
