-- Alai Amman Chit Fund — Migration 004: Schema Alignment, Integrity Constraints, Indexes, and Security Hardening
-- Target Project: dxbthtswkzqzekgwyyqx
-- Note: Preserves 001–003 unmodified; aligns live PostgreSQL schema with server/db/database.ts,
--       adds serverless-safe enrollment idempotency, indexes all foreign keys, and locks down
--       direct anon/authenticated PostgREST & Storage access behind Express RBAC.

-- 1. Align missing runtime columns present in server/db/database.ts
ALTER TABLE fixed_groups
  ADD COLUMN IF NOT EXISTS original_group_name VARCHAR(150);

ALTER TABLE bid_group
  ADD COLUMN IF NOT EXISTS original_group_name VARCHAR(150);

ALTER TABLE bid_month
  ADD COLUMN IF NOT EXISTS auction_time VARCHAR(16);

-- 2. Durable serverless-safe enrollment idempotency table
CREATE TABLE IF NOT EXISTS enrollment_idempotency_keys (
  idempotency_key VARCHAR(160) PRIMARY KEY,
  scope VARCHAR(20) NOT NULL CHECK (scope IN ('FIXED', 'BID')),
  response_status INTEGER NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_enrollment_idempotency_expires
  ON enrollment_idempotency_keys(expires_at);

-- 3. Group label uniqueness & concurrency-safe partial unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS fixed_group_label
  ON fixed_groups(series_code, group_name);

CREATE UNIQUE INDEX IF NOT EXISTS bid_group_label
  ON bid_group(group_name);

CREATE UNIQUE INDEX IF NOT EXISTS ux_payments_active_transaction_ref
  ON payments(transaction_ref)
  WHERE transaction_ref IS NOT NULL AND BTRIM(transaction_ref) <> '' AND payment_status <> 'REVERSED';

CREATE UNIQUE INDEX IF NOT EXISTS ux_bid_members_active_customer
  ON bid_members(bid_group_id, customer_id)
  WHERE status = 'ACTIVE';

CREATE UNIQUE INDEX IF NOT EXISTS ux_customer_documents_active_current
  ON customer_documents(customer_id, document_type)
  WHERE is_current = TRUE AND upload_status <> 'REMOVED';

-- 4. Missing Foreign Key & query-path indexes
CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_fixed_groups_series_code ON fixed_groups(series_code);
CREATE INDEX IF NOT EXISTS idx_fixed_customers_customer_id ON fixed_customers(customer_id);
CREATE INDEX IF NOT EXISTS idx_fixed_customers_group_id ON fixed_customers(group_id);
CREATE INDEX IF NOT EXISTS idx_fixed_customers_series_code ON fixed_customers(series_code);
CREATE INDEX IF NOT EXISTS idx_fixed_dues_fixed_customer_id ON fixed_dues(fixed_customer_id);
CREATE INDEX IF NOT EXISTS idx_fixed_dues_customer_id ON fixed_dues(customer_id);
CREATE INDEX IF NOT EXISTS idx_bid_group_scheme_id ON bid_group(scheme_id);
CREATE INDEX IF NOT EXISTS idx_bid_members_bid_group_id ON bid_members(bid_group_id);
CREATE INDEX IF NOT EXISTS idx_bid_members_customer_id ON bid_members(customer_id);
CREATE INDEX IF NOT EXISTS idx_bid_month_bid_group_id ON bid_month(bid_group_id);
CREATE INDEX IF NOT EXISTS idx_bid_month_winner_member_id ON bid_month(winner_member_id);
CREATE INDEX IF NOT EXISTS idx_bid_month_winner_customer_id ON bid_month(winner_customer_id);
CREATE INDEX IF NOT EXISTS idx_member_dues_bid_month_id ON member_dues(bid_month_id);
CREATE INDEX IF NOT EXISTS idx_member_dues_bid_group_id ON member_dues(bid_group_id);
CREATE INDEX IF NOT EXISTS idx_member_dues_bid_member_id ON member_dues(bid_member_id);
CREATE INDEX IF NOT EXISTS idx_member_dues_customer_id ON member_dues(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_fixed_customer_id ON payments(fixed_customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_fixed_due_id ON payments(fixed_due_id);
CREATE INDEX IF NOT EXISTS idx_payments_bid_member_id ON payments(bid_member_id);
CREATE INDEX IF NOT EXISTS idx_payments_member_due_id ON payments(member_due_id);
CREATE INDEX IF NOT EXISTS idx_receipts_customer_id ON receipts(customer_id);
CREATE INDEX IF NOT EXISTS idx_payouts_customer_id ON payouts(customer_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);

-- 5. Enforce RLS on all 24 public application tables
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE fixed_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE fixed_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE fixed_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE fixed_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE fixed_dues ENABLE ROW LEVEL SECURITY;
ALTER TABLE bid_scheme ENABLE ROW LEVEL SECURITY;
ALTER TABLE bid_group ENABLE ROW LEVEL SECURITY;
ALTER TABLE bid_standard_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE bid_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE bid_month ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_dues ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE kyc_document_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE kyc_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrollment_idempotency_keys ENABLE ROW LEVEL SECURITY;

-- 6. Remove overly permissive policies from 001 & 002 so direct PostgREST/Storage
--    clients cannot bypass Express RBAC (Express uses server-side DB & service_role).
DROP POLICY IF EXISTS "authenticated_read_all" ON customers;
DROP POLICY IF EXISTS "authenticated_read_payments" ON payments;
DROP POLICY IF EXISTS "authenticated_read_receipts" ON receipts;
DROP POLICY IF EXISTS "kyc_categories_auth_select" ON kyc_document_categories;
DROP POLICY IF EXISTS "kyc_docs_auth_select" ON customer_documents;
DROP POLICY IF EXISTS "kyc_docs_auth_insert" ON customer_documents;
DROP POLICY IF EXISTS "kyc_docs_auth_update" ON customer_documents;
DROP POLICY IF EXISTS "kyc_audit_auth_select" ON kyc_audit_logs;
DROP POLICY IF EXISTS "kyc_audit_auth_insert" ON kyc_audit_logs;
DROP POLICY IF EXISTS "private_kyc_bucket_auth_only" ON storage.objects;

-- 7. Least-privilege schema, object, and default privileges:
--    Revoke CREATE and USAGE on public schema from PUBLIC, anon, and authenticated;
--    grant USAGE strictly to postgres and service_role; and lock down all tables,
--    sequences, functions, and postgres-created default privileges.
REVOKE CREATE, USAGE ON SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO postgres, service_role;

REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- Ensure private KYC bucket remains strictly private with 5 MB limit and allowed MIME types
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'kyc-documents',
  'kyc-documents',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
