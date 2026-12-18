-- Alai Amman Chit Fund — Migration 005: Approved Reference & Seed Data
-- Target Project: dxbthtswkzqzekgwyyqx
-- Idempotent seed script matching shared/fixedChitData.ts, shared/bidChitData.ts,
-- shared/kycEngine.ts, shared/billing.ts, and server/db/database.ts.
-- All monetary amounts are exact integer paise (INR * 100).

-- 1. user_roles (SUPER_ADMIN & ADMIN)
INSERT INTO user_roles (name, display_name, description, permissions_json)
VALUES
  (
    'SUPER_ADMIN',
    'Super Admin',
    'Full platform access including user management, financial reversals, audit logs, and system configuration.',
    '["customers.view","customers.manage","kyc.view","kyc.verify","fixed_chit.view","fixed_chit.manage","bid_chit.view","bid_chit.manage","bid_chit.auction","payments.view","payments.record","payments.verify","payments.reverse","payouts.manage","receipts.view","reports.view","reports.export","notifications.view","notifications.manage","users.manage","audit.view","settings.manage"]'::jsonb
  ),
  (
    'ADMIN',
    'Admin',
    'Daily operations access: customer management, payment recording, auctions, receipts, and operational reports.',
    '["customers.view","customers.manage","kyc.view","kyc.verify","fixed_chit.view","fixed_chit.manage","bid_chit.view","bid_chit.auction","payments.view","payments.record","receipts.view","reports.view","reports.export","notifications.view","notifications.manage"]'::jsonb
  )
ON CONFLICT (name) DO NOTHING;

-- 2. fixed_series (Series A–D, 20 months, 96% payout, 4% company cut)
INSERT INTO fixed_series (series_code, name, chit_value_paise, payout_paise, company_cut_paise, duration_months, multiplier_from_a)
VALUES
  ('A', 'Series A (₹1 Lakh)', 10000000, 9600000, 400000, 20, 1),
  ('B', 'Series B (₹2 Lakh)', 20000000, 19200000, 800000, 20, 2),
  ('C', 'Series C (₹5 Lakh)', 50000000, 48000000, 2000000, 20, 5),
  ('D', 'Series D (₹10 Lakh)', 100000000, 96000000, 4000000, 20, 10)
ON CONFLICT (series_code) DO NOTHING;

-- 3. fixed_schedule (80 exact rows: 4 series x 20 months)
INSERT INTO fixed_schedule (series_code, month_number, before_amount_paise, after_amount_paise)
VALUES
  -- Series A (x1)
  ('A', 1, 500000, 500000),
  ('A', 2, 495000, 600000),
  ('A', 3, 489000, 600000),
  ('A', 4, 483000, 600000),
  ('A', 5, 475000, 600000),
  ('A', 6, 467000, 600000),
  ('A', 7, 458000, 600000),
  ('A', 8, 446500, 600000),
  ('A', 9, 433500, 600000),
  ('A', 10, 418000, 600000),
  ('A', 11, 400000, 600000),
  ('A', 12, 390000, 590000),
  ('A', 13, 377000, 582000),
  ('A', 14, 357000, 577000),
  ('A', 15, 344000, 567000),
  ('A', 16, 332000, 556000),
  ('A', 17, 316000, 546000),
  ('A', 18, 275000, 540000),
  ('A', 19, 230000, 530000),
  ('A', 20, 215000, 515000),
  -- Series B (x2)
  ('B', 1, 1000000, 1000000),
  ('B', 2, 990000, 1200000),
  ('B', 3, 978000, 1200000),
  ('B', 4, 966000, 1200000),
  ('B', 5, 950000, 1200000),
  ('B', 6, 934000, 1200000),
  ('B', 7, 916000, 1200000),
  ('B', 8, 893000, 1200000),
  ('B', 9, 867000, 1200000),
  ('B', 10, 836000, 1200000),
  ('B', 11, 800000, 1200000),
  ('B', 12, 780000, 1180000),
  ('B', 13, 754000, 1164000),
  ('B', 14, 714000, 1154000),
  ('B', 15, 688000, 1134000),
  ('B', 16, 664000, 1112000),
  ('B', 17, 632000, 1092000),
  ('B', 18, 550000, 1080000),
  ('B', 19, 460000, 1060000),
  ('B', 20, 430000, 1030000),
  -- Series C (x5)
  ('C', 1, 2500000, 2500000),
  ('C', 2, 2475000, 3000000),
  ('C', 3, 2445000, 3000000),
  ('C', 4, 2415000, 3000000),
  ('C', 5, 2375000, 3000000),
  ('C', 6, 2335000, 3000000),
  ('C', 7, 2290000, 3000000),
  ('C', 8, 2232500, 3000000),
  ('C', 9, 2167500, 3000000),
  ('C', 10, 2090000, 3000000),
  ('C', 11, 2000000, 3000000),
  ('C', 12, 1950000, 2950000),
  ('C', 13, 1885000, 2910000),
  ('C', 14, 1785000, 2885000),
  ('C', 15, 1720000, 2835000),
  ('C', 16, 1660000, 2780000),
  ('C', 17, 1580000, 2730000),
  ('C', 18, 1375000, 2700000),
  ('C', 19, 1150000, 2650000),
  ('C', 20, 1075000, 2575000),
  -- Series D (x10)
  ('D', 1, 5000000, 5000000),
  ('D', 2, 4950000, 6000000),
  ('D', 3, 4890000, 6000000),
  ('D', 4, 4830000, 6000000),
  ('D', 5, 4750000, 6000000),
  ('D', 6, 4670000, 6000000),
  ('D', 7, 4580000, 6000000),
  ('D', 8, 4465000, 6000000),
  ('D', 9, 4335000, 6000000),
  ('D', 10, 4180000, 6000000),
  ('D', 11, 4000000, 6000000),
  ('D', 12, 3900000, 5900000),
  ('D', 13, 3770000, 5820000),
  ('D', 14, 3570000, 5770000),
  ('D', 15, 3440000, 5670000),
  ('D', 16, 3320000, 5560000),
  ('D', 17, 3160000, 5460000),
  ('D', 18, 2750000, 5400000),
  ('D', 19, 2300000, 5300000),
  ('D', 20, 2150000, 5150000)
ON CONFLICT (series_code, month_number) DO NOTHING;

-- 4. bid_scheme (4 approved schemes)
INSERT INTO bid_scheme (scheme_code, name, chit_value_paise, duration_months, base_installment_paise, bid_method, commission_bps, reserved_months_json)
VALUES
  ('BID_1L', '₹1,00,000 Standardized Bid Chit', 10000000, 10, 1000000, 'STANDARDIZED', 300, '[2, 10]'::jsonb),
  ('BID_3L', '₹3,00,000 Live Auction Chit', 30000000, 15, 2000000, 'LIVE_AUCTION', 300, '[2, 15]'::jsonb),
  ('BID_4L', '₹4,00,000 Live Auction Chit', 40000000, 16, 2500000, 'LIVE_AUCTION', 300, '[2, 16]'::jsonb),
  ('BID_4_8L', '₹4,80,000 Live Auction Chit', 48000000, 16, 3000000, 'LIVE_AUCTION', 300, '[2, 16]'::jsonb)
ON CONFLICT (scheme_code) DO NOTHING;

-- 5. bid_standard_schedule (10 rows for BID_1L)
INSERT INTO bid_standard_schedule (scheme_id, month_number, standard_bid_paise, is_reserved, notes)
SELECT bs.id, v.month_number, v.standard_bid_paise, v.is_reserved, v.notes
FROM bid_scheme bs
CROSS JOIN (
  VALUES
    (1, 3000000::bigint, FALSE, 'Standard calculation'),
    (2, NULL::bigint, TRUE, 'Company reserved / full installment'),
    (3, 2500000::bigint, FALSE, 'Standard calculation'),
    (4, 2000000::bigint, FALSE, 'Standard calculation'),
    (5, 1500000::bigint, FALSE, 'Standard calculation'),
    (6, 1200000::bigint, FALSE, 'Standard calculation'),
    (7, 1000000::bigint, FALSE, 'Standard calculation'),
    (8, 800000::bigint, FALSE, 'Standard calculation'),
    (9, 500000::bigint, FALSE, 'Standard calculation'),
    (10, 400000::bigint, TRUE, 'Company reserved / reference bid ₹4,000 ignored for installment reduction')
) AS v(month_number, standard_bid_paise, is_reserved, notes)
WHERE bs.scheme_code = 'BID_1L'
ON CONFLICT (scheme_id, month_number) DO NOTHING;

-- 6. kyc_document_categories (8 default categories)
INSERT INTO kyc_document_categories (code, label, description, is_mandatory_by_default, is_alternative_id, is_active, sort_order)
VALUES
  ('AADHAAR_FRONT', 'Aadhaar Card Front', 'Clear front image or PDF of Aadhaar card (or use an accepted alternative ID below).', TRUE, FALSE, TRUE, 1),
  ('AADHAAR_BACK', 'Aadhaar Card – Back', 'Clear back image or PDF showing residential address.', FALSE, FALSE, TRUE, 2),
  ('PAN_CARD', 'PAN Card', 'Clear copy of Permanent Account Number (PAN) card.', TRUE, FALSE, TRUE, 3),
  ('PASSPORT', 'Passport (Alternative ID)', 'Accepted statutory identity & address document when Aadhaar is not provided.', FALSE, TRUE, TRUE, 4),
  ('VOTER_ID', 'Voter ID / EPIC (Alternative ID)', 'Accepted government identity document when Aadhaar is not provided.', FALSE, TRUE, TRUE, 5),
  ('DRIVING_LICENSE', 'Driving License (Alternative ID)', 'Accepted government photo ID when Aadhaar is not provided.', FALSE, TRUE, TRUE, 6),
  ('ADDRESS_PROOF', 'Utility Bill / Address Proof', 'Optional supplementary proof of current residence.', FALSE, FALSE, TRUE, 7),
  ('BANK_PASSBOOK', 'Bank Passbook / Cancelled Cheque', 'Optional bank account verification for payouts.', FALSE, FALSE, TRUE, 8)
ON CONFLICT (code) DO NOTHING;

-- 7. company_settings (singleton initial row if empty)
INSERT INTO company_settings (
  company_name, address, phone, email, currency_code, date_format,
  receipt_prefix, receipt_footer_note, default_member_count, default_rounding_policy,
  default_commission_bps, default_max_bid_bps, enforce_unique_fixed_withdrawal_month,
  winner_receives_dividend, allow_duplicate_bid_winners, allow_withdrawal_month_changes,
  gst_enabled, gst_rate_bps, late_fee_enabled, late_fee_description, client_confirmations_json,
  kyc_require_before_chit_enrollment, kyc_require_before_payout, kyc_max_file_size_bytes
)
SELECT
  'ALAIAMMAN CHIT FUND',
  '52/59. Varatharajapuram, Teynampet, Chennai 18',
  '9566085667',
  'accounts@chitflow.in',
  'INR',
  'DD/MM/YYYY',
  'RCP',
  'Thank you for your timely installment payment. Subject to realization of cheque/UPI reference.',
  20,
  'FLOOR',
  300,
  4500,
  TRUE,
  TRUE,
  FALSE,
  FALSE,
  FALSE,
  0,
  FALSE,
  'Awaiting client confirmation on late payment penalty structure.',
  '{"memberCountPerScheme":{"confirmed":false,"note":"Defaulted to 20 members as supplied in V1.1 examples; configurable per group."},"dividendRoundingPolicy":{"confirmed":false,"note":"Defaulted to FLOOR to integer paise; configurable."},"winnerReceivesDividend":{"confirmed":false,"note":"Configurable per group (default enabled)."},"standardized1LRecipientRule":{"confirmed":false,"note":"Manual selection or draw pending client confirmation."},"month1PayoutRecipient":{"confirmed":false,"note":"Company-reserved Month 1."},"companyReservedPayoutRecording":{"confirmed":false,"note":"Recorded as company-reserved without customer payout."},"gstAndTaxTreatment":{"confirmed":false,"note":"GST disabled pending professional tax advice."},"bidAndCommissionLimits":{"confirmed":false,"note":"Commission 3% as specified; max bid default 45%."},"missedAndLatePaymentRules":{"confirmed":false,"note":"Manual unpaid installment tracking; penalty rules pending client confirmation."},"withdrawalMonthChanges":{"confirmed":false,"note":"Locked after registration unless enabled by Super Admin."}}'::jsonb,
  FALSE,
  FALSE,
  5242880
WHERE NOT EXISTS (SELECT 1 FROM company_settings);
