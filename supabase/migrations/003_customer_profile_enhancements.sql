-- ChitPro — Customer Profile Extended Fields & Simple Aadhaar/PAN KYC Tracking
-- Safe, backward-compatible migration adding optional personal address/identity fields
-- and per-document Aadhaar/PAN KYC status tracking columns.

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS father_husband_name VARCHAR(160),
  ADD COLUMN IF NOT EXISTS gender VARCHAR(30),
  ADD COLUMN IF NOT EXISTS alternate_mobile VARCHAR(20),
  ADD COLUMN IF NOT EXISTS city VARCHAR(100),
  ADD COLUMN IF NOT EXISTS district VARCHAR(100),
  ADD COLUMN IF NOT EXISTS state VARCHAR(100),
  ADD COLUMN IF NOT EXISTS pin_code VARCHAR(12),
  ADD COLUMN IF NOT EXISTS aadhaar_kyc_status VARCHAR(30) NOT NULL DEFAULT 'NOT_SUBMITTED'
    CHECK (aadhaar_kyc_status IN ('NOT_SUBMITTED','PENDING_VERIFICATION','VERIFIED','REJECTED')),
  ADD COLUMN IF NOT EXISTS aadhaar_masked_number VARCHAR(40),
  ADD COLUMN IF NOT EXISTS aadhaar_rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS aadhaar_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS aadhaar_verified_by BIGINT REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS pan_kyc_status VARCHAR(30) NOT NULL DEFAULT 'NOT_SUBMITTED'
    CHECK (pan_kyc_status IN ('NOT_SUBMITTED','PENDING_VERIFICATION','VERIFIED','REJECTED')),
  ADD COLUMN IF NOT EXISTS pan_masked_number VARCHAR(40),
  ADD COLUMN IF NOT EXISTS pan_rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS pan_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pan_verified_by BIGINT REFERENCES users(id);
