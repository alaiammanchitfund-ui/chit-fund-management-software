import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  closePgPool,
  getPgTargetInfo,
  nextPgSequenceId,
  parseJsonValue,
  pgExecute,
  pgQueryOne,
  runPgTransaction,
} from '../../server/db/postgres';
import {
  ADMIN_DEFAULT_PERMISSIONS,
  CLIENT_ADMIN_EMAIL,
  CLIENT_ADMIN_PERMISSIONS,
  DEVELOPER_ADMIN_EMAIL,
  DEVELOPER_ADMIN_PERMISSIONS,
  SUPER_ADMIN_PERMISSIONS,
} from '../../server/db/constants';
import { hashPassword, hashTemporaryPassword } from '../../server/security/auth';
import { DEMO_ENVIRONMENT_MARKER, EXPECTED_DEMO_DB_NAME } from '../../server/services/demoResetService';
import { addMonthsIsoDate, generateFixedRegistrationPreview } from '../../shared/fixedChitEngine';
import { calculateBidMonth, getBidSchemeByCode } from '../../shared/bidChitEngine';
import { FIXED_SCHEDULE_DATA } from '../../shared/fixedChitData';
import { BID_1L_STANDARD_SCHEDULE } from '../../shared/bidChitData';

const LOCAL_DEMO_KYC_DIR = path.resolve(process.cwd(), 'private_storage', 'demo_kyc');

function assertIsolatedDemoDatabase(): void {
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL || process.env.VERCEL_ENV) {
    throw new Error('Demo script is strictly prohibited in production or Vercel environments.');
  }
  const info = getPgTargetInfo();
  if (!info.isLocal || !['127.0.0.1', 'localhost'].includes(info.host)) {
    throw new Error(`Security violation: Demo DB must be local (127.0.0.1/localhost), got ${info.host}`);
  }
  if (info.database !== EXPECTED_DEMO_DB_NAME) {
    throw new Error(
      `Security violation: Expected database "${EXPECTED_DEMO_DB_NAME}", got "${info.database}". Refusing to touch other databases.`,
    );
  }
}

export async function ensureAdminRolesAndAccounts(): Promise<{
  developerEmail: string;
  clientEmail: string;
  generatedTempPasswords: { developer?: string; client?: string };
}> {
  assertIsolatedDemoDatabase();

  const devEnvPass = process.env.DEV_ADMIN_PASSWORD?.trim();
  const clientEnvPass = process.env.CLIENT_ADMIN_PASSWORD?.trim();
  const devTemp = devEnvPass || crypto.randomBytes(12).toString('base64url');
  const clientTemp = clientEnvPass || crypto.randomBytes(12).toString('base64url');

  const generatedTempPasswords: { developer?: string; client?: string } = {};

  await runPgTransaction(async (client) => {
    await pgExecute(
      `INSERT INTO user_roles (name, display_name, description, permissions_json)
       VALUES
         ('developer_admin', 'Developer Admin', 'Full system administration plus exclusive developer demo reset controls.', $1::jsonb),
         ('client_admin', 'Client Administrator', 'Full operational administration for customers, Fixed/Bid Chit groups, payments, receipts, reports, and settings.', $2::jsonb)
       ON CONFLICT (name) DO UPDATE
       SET display_name = EXCLUDED.display_name,
           description = EXCLUDED.description,
           permissions_json = EXCLUDED.permissions_json,
           updated_at = NOW()`,
      [JSON.stringify(DEVELOPER_ADMIN_PERMISSIONS), JSON.stringify(CLIENT_ADMIN_PERMISSIONS)],
      client,
    );

    const devRole = await pgQueryOne<{ id: number }>(
      `SELECT id FROM user_roles WHERE name = 'developer_admin'`,
      [],
      client,
    );
    const clientRole = await pgQueryOne<{ id: number }>(
      `SELECT id FROM user_roles WHERE name = 'client_admin'`,
      [],
      client,
    );

    const existingDev = await pgQueryOne<{ id: number }>(
      `SELECT id FROM users WHERE LOWER(email) = $1`,
      [DEVELOPER_ADMIN_EMAIL.toLowerCase()],
      client,
    );
    if (!existingDev) {
      const hash = devEnvPass ? hashPassword(devEnvPass) : hashTemporaryPassword(devTemp);
      if (!devEnvPass) generatedTempPasswords.developer = devTemp;
      await pgExecute(
        `INSERT INTO users (username, full_name, email, password_hash, role_id, is_active)
         VALUES ('developer_admin', 'Akshaya (Developer)', $1, $2, $3, TRUE)`,
        [DEVELOPER_ADMIN_EMAIL.toLowerCase(), hash, devRole!.id],
        client,
      );
    } else {
      await pgExecute(`UPDATE users SET role_id = $1, is_active = TRUE, updated_at = NOW() WHERE id = $2`, [
        devRole!.id,
        existingDev.id,
      ]);
    }

    const existingClient = await pgQueryOne<{ id: number }>(
      `SELECT id FROM users WHERE LOWER(email) = $1`,
      [CLIENT_ADMIN_EMAIL.toLowerCase()],
      client,
    );
    if (!existingClient) {
      const hash = clientEnvPass ? hashPassword(clientEnvPass) : hashTemporaryPassword(clientTemp);
      if (!clientEnvPass) generatedTempPasswords.client = clientTemp;
      await pgExecute(
        `INSERT INTO users (username, full_name, email, password_hash, role_id, is_active)
         VALUES ('alaiamman_client', 'Alai Amman Administrator', $1, $2, $3, TRUE)`,
        [CLIENT_ADMIN_EMAIL.toLowerCase(), hash, clientRole!.id],
        client,
      );
    } else {
      await pgExecute(`UPDATE users SET role_id = $1, is_active = TRUE, updated_at = NOW() WHERE id = $2`, [
        clientRole!.id,
        existingClient.id,
      ]);
    }
  });

  return {
    developerEmail: DEVELOPER_ADMIN_EMAIL,
    clientEmail: CLIENT_ADMIN_EMAIL,
    generatedTempPasswords,
  };
}

export async function resetDemoDatabase(): Promise<void> {
  assertIsolatedDemoDatabase();

  await pgExecute(`
    TRUNCATE TABLE
      enrollment_idempotency_keys,
      audit_logs,
      notifications,
      payouts,
      receipts,
      payments,
      member_dues,
      bid_month,
      bid_members,
      bid_group,
      fixed_dues,
      fixed_customers,
      fixed_groups,
      kyc_audit_logs,
      customer_documents,
      customers,
      users
    RESTART IDENTITY CASCADE
  `);

  await pgExecute(
    `UPDATE user_roles SET permissions_json = $1::jsonb, updated_at = NOW() WHERE name = 'SUPER_ADMIN'`,
    [JSON.stringify(SUPER_ADMIN_PERMISSIONS)],
  );
  await pgExecute(
    `UPDATE user_roles SET permissions_json = $1::jsonb, updated_at = NOW() WHERE name = 'ADMIN'`,
    [JSON.stringify(ADMIN_DEFAULT_PERMISSIONS)],
  );

  const settingsRow = await pgQueryOne<{ client_confirmations_json: unknown }>(
    'SELECT client_confirmations_json FROM company_settings ORDER BY id LIMIT 1',
  );
  const existingConf = parseJsonValue<Record<string, unknown>>(
    settingsRow?.client_confirmations_json,
    {},
  );
  const updatedConf = {
    ...existingConf,
    __demoEnvironmentMarker: DEMO_ENVIRONMENT_MARKER,
  };

  await pgExecute(
    `UPDATE company_settings
     SET company_name = 'Alai Amman Chit Fund',
         receipt_prefix = 'RCP',
         default_member_count = 20,
         default_rounding_policy = 'FLOOR',
         default_commission_bps = 300,
         default_max_bid_bps = 4500,
         kyc_require_before_chit_enrollment = FALSE,
         kyc_require_before_payout = FALSE,
         kyc_max_file_size_bytes = 5242880,
         client_confirmations_json = $1::jsonb,
         updated_at = NOW()
     WHERE id = (SELECT id FROM company_settings ORDER BY id LIMIT 1)`,
    [JSON.stringify(updatedConf)],
  );

  if (fs.existsSync(LOCAL_DEMO_KYC_DIR)) {
    fs.rmSync(LOCAL_DEMO_KYC_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(LOCAL_DEMO_KYC_DIR, { recursive: true });
}

interface SourceRowSpec {
  pdfRef: string;
  groupName: 'A-12' | 'B-11' | 'C-7' | 'D-2';
  seriesCode: 'A' | 'B' | 'C' | 'D';
  indexInGroup: number;
  noteTag: string;
  month3PaiseOverride?: number;
  startDateOverride?: string;
}

const PDF_MARKS: Record<string, string> = {
  'P1-R01': 'Nov-2026 ledger reference (prefix obscured in scan).',
  'P1-R02': 'Nov-2026 ledger reference (marked entry).',
  'P1-R04': 'Nov-2026 ledger reference (struck entry preserved for count reconciliation).',
  'P1-R07': 'Nov-2026 ledger reference (marked entry).',
  'P1-R09': 'Nov-2026 ledger reference (marked entry).',
  'P1-R12': 'Nov-2026 ledger reference (handwritten margin note).',
  'P1-R13': 'Nov-2026 ledger reference (handwritten margin note).',
  'P1-R16': 'Nov-2026 ledger reference (circled entry & margin note).',
  'P1-R17': 'Nov-2026 ledger reference (struck entry preserved for count reconciliation).',
  'P1-R18': 'Nov-2026 ledger reference (marked entry).',
  'P1-R21': 'Nov-2026 ledger reference (struck entry preserved for count reconciliation).',
  'P1-R22': 'Nov-2026 ledger reference (marked entry).',
  'P1-R23': 'Nov-2026 ledger reference (marked entry).',
  'P1-R24': 'Nov-2026 ledger reference (paired contact seat 1 of 2).',
  'P1-R25': 'Nov-2026 ledger reference (paired contact seat 2 of 2).',
  'P2-R01': 'Nov-2026 ledger reference (marked entry).',
  'P2-R02': 'Nov-2026 ledger reference (marked entry).',
  'P2-R04': 'Nov-2026 ledger reference (marked entry).',
  'P3-R01': 'Nov-2026 ledger reference (prefix obscured in scan).',
  'P3-R02': 'Nov-2026 half-installment amount 12,225 INR (50% of 24,450) preserved.',
  'P3-R06': 'Nov-2026 entry with Aug-2026 start date, Month 4, Amount 24,150 INR.',
  'P4-R01': 'Nov-2026 register entry (Paid = 0, Pending = 48,900).',
};

export const FICTIONAL_DEMO_CUSTOMER_NAMES: readonly string[] = [
  // CUS-0001..CUS-0025
  'S. Karthikeyan',
  'M. Kavitha',
  'R. Senthil Kumar',
  'K. Revathi',
  'V. Balasubramanian',
  'P. Mahalakshmi',
  'N. Aravindhan',
  'T. Deepika',
  'A. Muruganandham',
  'L. Anitha',
  'G. Prabhakaran',
  'R. Vijayalakshmi',
  'S. Vigneshwaran',
  'C. Nithya',
  'D. Saravanan',
  'K. Meenakshi',
  'M. Selvakumar',
  'B. Gayathri',
  'P. Natarajan',
  'S. Bhuvaneshwari',
  'R. Thirumoorthy',
  'V. Priyadharshini',
  'J. Ramesh Babu',
  'E. Suganya',
  'K. Loganathan',
  // CUS-0026..CUS-0047
  'A. Kalaiselvi',
  'M. Parthiban',
  'S. Tamilarasi',
  'R. Dineshkumar',
  'N. Gomathi',
  'T. Shanmugavel',
  'P. Divya Bharathi',
  'K. Veeramani',
  'V. Hemalatha',
  'S. Ashok Kumar',
  'L. Sumathi',
  'G. Manikandan',
  'R. Kanimozhi',
  'D. Rajendran',
  'C. Pavithra',
  'M. Muthukumar',
  'B. Sharmila',
  'P. Hariharan',
  'S. Umamaheswari',
  'A. Sivakumar',
  'K. Nandhini',
  'N. Prakash',
  // CUS-0048..CUS-0070
  'R. Lavanya',
  'V. Subramanian',
  'T. Janaki',
  'S. Naveen Kumar',
  'M. Padmavathi',
  'K. Raghuraman',
  'G. Malathy',
  'P. Venkatachalam',
  'E. Keerthana',
  'R. Baskaran',
  'A. Valliappan',
  'L. Renuka Devi',
  'D. Kumaresan',
  'S. Karpagam',
  'J. Premkumar',
  'C. Vasanthi',
  'N. Rajasekar',
  'K. Soundarya',
  'M. Elangovan',
  'T. Poornima',
  'V. Thangavelu',
  'B. Chithra',
  'P. Krishnamoorthy',
  // CUS-0071..CUS-0090
  'S. Banumathi',
  'R. Palanisamy',
  'A. Saraswathi',
  'K. Mahendran',
  'M. Geethanjali',
  'G. Ramasamy',
  'N. Indhumathi',
  'D. Sathish Kumar',
  'L. Kokila',
  'T. Chandrasekaran',
  'P. Abirami',
  'V. Velmurugan',
  'S. Mythili',
  'R. Kannappan',
  'C. Menaka',
  'E. Gunasekaran',
  'K. Yamuna',
  'J. Balaji',
  'M. Vasuki',
  'R. Arunachalam',
  // CUS-0091..CUS-0096
  'S. Arumugam',
  'K. Brindha',
  'M. Sivaraman',
  'V. Ilavarasi',
  'R. Prakashraj',
  'P. Nirmala Devi',
];

function buildPdfReferenceSpecs(): SourceRowSpec[] {
  const specs: SourceRowSpec[] = [];
  const counts: Array<{ group: 'A-12' | 'B-11' | 'C-7' | 'D-2'; series: 'A' | 'B' | 'C' | 'D'; page: number; count: number }> = [
    { group: 'A-12', series: 'A', page: 1, count: 25 },
    { group: 'B-11', series: 'B', page: 2, count: 22 },
    { group: 'C-7', series: 'C', page: 3, count: 23 },
    { group: 'D-2', series: 'D', page: 4, count: 20 },
  ];
  for (const c of counts) {
    for (let i = 1; i <= c.count; i++) {
      const pdfRef = `P${c.page}-R${String(i).padStart(2, '0')}`;
      const spec: SourceRowSpec = {
        pdfRef,
        groupName: c.group,
        seriesCode: c.series,
        indexInGroup: i,
        noteTag: PDF_MARKS[pdfRef] || 'Nov-2026 Fixed Chit register entry.',
      };
      if (pdfRef === 'P3-R02') {
        spec.month3PaiseOverride = 1222500;
      }
      if (pdfRef === 'P3-R06') {
        spec.startDateOverride = '2026-08-01';
      }
      specs.push(spec);
    }
  }
  return specs;
}

export async function seedClientDemoShowcase(): Promise<{
  summary: Record<string, number | string>;
  accounts: {
    developerEmail: string;
    clientEmail: string;
    generatedTempPasswords: { developer?: string; client?: string };
  };
}> {
  assertIsolatedDemoDatabase();

  const existing = await pgQueryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM customers');
  if ((existing?.cnt ?? 0) > 0) {
    await resetDemoDatabase();
  } else {
    // Still ensure clean role matrix and __demoEnvironmentMarker exist on fresh DB
    await resetDemoDatabase();
  }

  const accounts = await ensureAdminRolesAndAccounts();

  const summary = await runPgTransaction(async (client) => {
    const devUser = await pgQueryOne<{ id: number }>(
      `SELECT id FROM users WHERE LOWER(email) = $1`,
      [DEVELOPER_ADMIN_EMAIL.toLowerCase()],
      client,
    );
    const actorUserId = devUser!.id;

    // 2. Fixed Chit Source-Reference Groups (A-12: 25, B-11: 22, C-7: 23, D-2: 20) — Client-ready anonymized labels, is_demo = TRUE preserved internally
    const refGroupDefs: Array<{
      groupName: 'A-12' | 'B-11' | 'C-7' | 'D-2';
      groupCode: string;
      seriesCode: 'A' | 'B' | 'C' | 'D';
    }> = [
      { groupName: 'A-12', groupCode: 'FX-A-012', seriesCode: 'A' },
      { groupName: 'B-11', groupCode: 'FX-B-011', seriesCode: 'B' },
      { groupName: 'C-7', groupCode: 'FX-C-007', seriesCode: 'C' },
      { groupName: 'D-2', groupCode: 'FX-D-002', seriesCode: 'D' },
    ];
    const refGroupIds = new Map<string, number>();

    for (const g of refGroupDefs) {
      const gid = await nextPgSequenceId('fixed_groups', 'id', client);
      await pgExecute(
        `INSERT INTO fixed_groups (id, group_code, group_name, original_group_name, series_code, start_date, enforce_unique_withdrawal_month, status, is_demo)
         VALUES ($1, $2, $3, $4, $5, '2026-09-01', FALSE, 'ACTIVE', TRUE)`,
        [gid, g.groupCode, g.groupName, g.groupName, g.seriesCode],
        client,
      );
      refGroupIds.set(g.groupName, gid);
    }

    const specs = buildPdfReferenceSpecs();
    const refCustomerIds: number[] = [];

    for (let idx = 0; idx < specs.length; idx++) {
      const spec = specs[idx];
      const seqNum = idx + 1;
      const cid = await nextPgSequenceId('customers', 'id', client);
      const cusCode = `CUS-${String(cid).padStart(4, '0')}`;
      const labelGroup = spec.groupName.replace('-', '');
      const fullName = FICTIONAL_DEMO_CUSTOMER_NAMES[idx] ?? `Subscriber ${String(seqNum).padStart(3, '0')}`;
      const contactId = `000001${String(seqNum).padStart(4, '0')}`; // Non-contactable 00000... placeholder
      const addr = `Plot ${spec.indexInGroup}, Block ${spec.groupName}, Varatharajapuram, Chennai 600018`;
      const regDate = spec.startDateOverride || '2026-09-01';
      const note = `Source Ref ${spec.pdfRef} (${spec.groupName}). ${spec.noteTag}`;

      await pgExecute(
        `INSERT INTO customers (id, customer_code, full_name, mobile, email, address, city, district, state, pin_code, registration_date, status, notes, kyc_status, is_demo)
         VALUES ($1, $2, $3, $4, NULL, $5, 'Chennai', 'Chennai', 'Tamil Nadu', '600018', $6, 'ACTIVE', $7, 'NOT_SUBMITTED', TRUE)`,
        [cid, cusCode, fullName, contactId, addr, regDate, note],
        client,
      );
      refCustomerIds.push(cid);

      const groupId = refGroupIds.get(spec.groupName)!;
      // DEMO_GENERATED withdrawalMonth >= 4 (or >= 5 for Aug-2026 P3-R06) so Nov-2026 dues match PDF BEFORE amounts exactly
      const withdrawalMonth = spec.startDateOverride
        ? ((spec.indexInGroup - 1) % 16) + 5
        : ((spec.indexInGroup - 1) % 17) + 4;
      const preview = generateFixedRegistrationPreview(spec.seriesCode, withdrawalMonth, FIXED_SCHEDULE_DATA);
      const fcId = await nextPgSequenceId('fixed_customers', 'id', client);
      const mCode = `FXM-${labelGroup}-${String(spec.indexInGroup).padStart(3, '0')}`;

      await pgExecute(
        `INSERT INTO fixed_customers (id, membership_code, customer_id, group_id, series_code, withdrawal_month, registration_date, payout_amount_paise, total_payable_paise, payout_status, membership_status, is_demo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'PENDING', 'ACTIVE', TRUE)`,
        [
          fcId,
          mCode,
          cid,
          groupId,
          spec.seriesCode,
          withdrawalMonth,
          regDate,
          preview.payoutPaise,
          preview.totalPayablePaise,
        ],
        client,
      );

      for (const row of preview.schedule) {
        const dueDate = addMonthsIsoDate(regDate, row.monthNumber - 1);
        let instPaise = row.installmentPaise;
        if (spec.month3PaiseOverride !== undefined && row.monthNumber === 3) {
          instPaise = spec.month3PaiseOverride;
        }
        await pgExecute(
          `INSERT INTO fixed_dues (fixed_customer_id, customer_id, series_code, month_number, due_date, installment_type, installment_paise, amount_paid_paise, status, is_withdrawal_month)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 'PENDING', $8)`,
          [
            fcId,
            cid,
            spec.seriesCode,
            row.monthNumber,
            dueDate,
            row.installmentType,
            instPaise,
            Boolean(row.isWithdrawalMonth),
          ],
          client,
        );
      }
    }

    // 3. Interactive Customers (CUS-0091..CUS-0096) — clean UI presentation, is_demo = TRUE internally
    const interactivePeople = [
      {
        name: FICTIONAL_DEMO_CUSTOMER_NAMES[90],
        phone: '0000020091',
        addr: '101 Anna Salai, Teynampet, Chennai 600018',
        reg: '2026-06-15',
        kyc: 'VERIFIED',
        aadhaar: 'XXXX-XXXX-0091',
        pan: 'XXPXX0091A',
      },
      {
        name: FICTIONAL_DEMO_CUSTOMER_NAMES[91],
        phone: '0000020092',
        addr: '102 Lattice Bridge Rd, Adyar, Chennai 600020',
        reg: '2026-06-18',
        kyc: 'VERIFIED',
        aadhaar: 'XXXX-XXXX-0092',
        pan: 'XXPXX0092B',
      },
      {
        name: FICTIONAL_DEMO_CUSTOMER_NAMES[92],
        phone: '0000020093',
        addr: '103 Kutchery Rd, Mylapore, Chennai 600004',
        reg: '2026-06-20',
        kyc: 'UNDER_REVIEW',
        aadhaar: 'XXXX-XXXX-0093',
        pan: 'XXPXX0093C',
      },
      {
        name: FICTIONAL_DEMO_CUSTOMER_NAMES[93],
        phone: '0000020094',
        addr: '104 Bypass Rd, Velachery, Chennai 600042',
        reg: '2026-06-22',
        kyc: 'PENDING_VERIFICATION',
        aadhaar: 'XXXX-XXXX-0094',
        pan: null,
      },
      {
        name: FICTIONAL_DEMO_CUSTOMER_NAMES[94],
        phone: '0000020095',
        addr: '105 2nd Avenue, Anna Nagar, Chennai 600040',
        reg: '2026-06-25',
        kyc: 'REJECTED',
        aadhaar: null,
        pan: null,
      },
      {
        name: FICTIONAL_DEMO_CUSTOMER_NAMES[95],
        phone: '0000020096',
        addr: '106 Mount Poonamallee Rd, Porur, Chennai 600116',
        reg: '2026-06-28',
        kyc: 'NOT_SUBMITTED',
        aadhaar: null,
        pan: null,
      },
    ];

    const interactiveIds: number[] = [];
    for (let i = 0; i < interactivePeople.length; i++) {
      const p = interactivePeople[i];
      const cid = await nextPgSequenceId('customers', 'id', client);
      const cusCode = `CUS-${String(cid).padStart(4, '0')}`;
      await pgExecute(
        `INSERT INTO customers (id, customer_code, full_name, mobile, email, address, city, district, state, pin_code, registration_date, status, notes, kyc_status, aadhaar_kyc_status, aadhaar_masked_number, pan_kyc_status, pan_masked_number, kyc_consent_given, is_demo)
         VALUES ($1, $2, $3, $4, NULL, $5, 'Chennai', 'Chennai', 'Tamil Nadu', '600018', $6, 'ACTIVE', 'Active chit subscriber profile.', $7, $8, $9, $10, $11, TRUE, TRUE)`,
        [
          cid,
          cusCode,
          p.name,
          p.phone,
          p.addr,
          p.reg,
          p.kyc,
          p.aadhaar ? (p.kyc === 'VERIFIED' ? 'VERIFIED' : 'PENDING_VERIFICATION') : p.kyc === 'REJECTED' ? 'REJECTED' : 'NOT_SUBMITTED',
          p.aadhaar,
          p.pan ? (p.kyc === 'VERIFIED' ? 'VERIFIED' : 'PENDING_VERIFICATION') : 'NOT_SUBMITTED',
          p.pan,
        ],
        client,
      );
      interactiveIds.push(cid);
    }

    const samplePdfBytes = Buffer.from(
      '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%% KYC DOCUMENT PLACEHOLDER\n%%EOF\n',
      'utf8',
    );
    const kycDocsToSeed: Array<{
      custIdx: number;
      docType: string;
      status: 'APPROVED' | 'UNDER_REVIEW' | 'PENDING' | 'REJECTED';
      masked: string | null;
      rejectionReason: string | null;
    }> = [
      { custIdx: 0, docType: 'AADHAAR_FRONT', status: 'APPROVED', masked: 'XXXX-XXXX-0091', rejectionReason: null },
      { custIdx: 0, docType: 'PAN_CARD', status: 'APPROVED', masked: 'XXPXX0091A', rejectionReason: null },
      { custIdx: 1, docType: 'AADHAAR_FRONT', status: 'APPROVED', masked: 'XXXX-XXXX-0092', rejectionReason: null },
      { custIdx: 1, docType: 'PAN_CARD', status: 'APPROVED', masked: 'XXPXX0092B', rejectionReason: null },
      { custIdx: 2, docType: 'AADHAAR_FRONT', status: 'UNDER_REVIEW', masked: 'XXXX-XXXX-0093', rejectionReason: null },
      { custIdx: 2, docType: 'PAN_CARD', status: 'PENDING', masked: 'XXPXX0093C', rejectionReason: null },
      { custIdx: 3, docType: 'AADHAAR_FRONT', status: 'PENDING', masked: 'XXXX-XXXX-0094', rejectionReason: null },
      { custIdx: 4, docType: 'AADHAAR_FRONT', status: 'REJECTED', masked: 'XXXX-XXXX-0095', rejectionReason: 'Image unclear — please re-upload clear copy' },
    ];
    for (const d of kycDocsToSeed) {
      const customerId = interactiveIds[d.custIdx];
      const relKey = `cust_${customerId}/${d.docType.toLowerCase()}_doc.pdf`;
      const absPath = path.resolve(LOCAL_DEMO_KYC_DIR, relKey);
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, samplePdfBytes);
      await pgExecute(
        `INSERT INTO customer_documents (customer_id, document_type, storage_path, file_name, file_type, file_size, upload_status, verification_status, rejection_reason, masked_id_number, consent_recorded, uploaded_by, verified_by, verified_at)
         VALUES ($1, $2, $3, $4, 'application/pdf', $5, 'SUBMITTED', $6, $7, $8, TRUE, $9, $10, ${d.status === 'APPROVED' || d.status === 'REJECTED' ? 'NOW()' : 'NULL'})`,
        [
          customerId,
          d.docType,
          relKey,
          `${d.docType.toLowerCase()}_0${91 + d.custIdx}.pdf`,
          samplePdfBytes.length,
          d.status,
          d.rejectionReason,
          d.masked,
          actorUserId,
          d.status === 'APPROVED' || d.status === 'REJECTED' ? actorUserId : null,
        ],
        client,
      );
    }

    // 4. Open Fixed Groups A1 & B1
    const fgA1Id = await nextPgSequenceId('fixed_groups', 'id', client);
    await pgExecute(
      `INSERT INTO fixed_groups (id, group_code, group_name, original_group_name, series_code, start_date, enforce_unique_withdrawal_month, status, is_demo)
       VALUES ($1, 'FX-A-001', 'A1', 'A1', 'A', '2026-07-01', TRUE, 'ACTIVE', TRUE)`,
      [fgA1Id],
      client,
    );
    const fgB1Id = await nextPgSequenceId('fixed_groups', 'id', client);
    await pgExecute(
      `INSERT INTO fixed_groups (id, group_code, group_name, original_group_name, series_code, start_date, enforce_unique_withdrawal_month, status, is_demo)
       VALUES ($1, 'FX-B-001', 'B1', 'B1', 'B', '2026-08-01', TRUE, 'ACTIVE', TRUE)`,
      [fgB1Id],
      client,
    );

    const recordFixedPay = async (params: {
      customerId: number;
      fcId: number;
      dueId: number;
      groupName: string;
      monthNumber: number;
      amountPaise: number;
      remainingPaise: number;
      method: 'UPI' | 'CASH' | 'BANK_TRANSFER';
      payDate: string;
    }) => {
      const payId = await nextPgSequenceId('payments', 'id', client);
      const pCode = `PAY-${String(payId).padStart(5, '0')}`;
      const txnRef = `TXN-${params.method}-${pCode}`;
      await pgExecute(
        `INSERT INTO payments (id, payment_code, customer_id, chit_category, fixed_customer_id, fixed_due_id, month_number, amount_paise, payment_method, payment_status, payment_date, transaction_ref, notes, recorded_by, verified_by, is_demo)
         VALUES ($1, $2, $3, 'FIXED', $4, $5, $6, $7, $8, 'COMPLETED', $9, $10, 'Monthly installment collection', $11, $12, TRUE)`,
        [
          payId,
          pCode,
          params.customerId,
          params.fcId,
          params.dueId,
          params.monthNumber,
          params.amountPaise,
          params.method,
          params.payDate,
          txnRef,
          actorUserId,
          actorUserId,
        ],
        client,
      );
      const rcpId = await nextPgSequenceId('receipts', 'id', client);
      await pgExecute(
        `INSERT INTO receipts (id, receipt_number, payment_id, customer_id, chit_category, group_name, month_number, amount_paise, remaining_outstanding_paise, payment_method, transaction_ref, issued_date, issued_by)
         VALUES ($1, $2, $3, $4, 'FIXED', $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          rcpId,
          `RCP-2026-${String(rcpId).padStart(5, '0')}`,
          payId,
          params.customerId,
          params.groupName,
          params.monthNumber,
          params.amountPaise,
          params.remainingPaise,
          params.method,
          txnRef,
          params.payDate,
          actorUserId,
        ],
        client,
      );
    };

    const seedShowcaseFixed = async (opts: {
      customerId: number;
      groupId: number;
      groupName: string;
      seriesCode: 'A' | 'B';
      startDate: string;
      withdrawalMonth: number;
      paidFullUpTo: number;
      partialMonth?: { month: number; paidPaise: number };
      overdueMonth?: number;
      completedPayout?: boolean;
    }) => {
      const preview = generateFixedRegistrationPreview(opts.seriesCode, opts.withdrawalMonth, FIXED_SCHEDULE_DATA);
      const fcId = await nextPgSequenceId('fixed_customers', 'id', client);
      const mCode = `FXM-${opts.seriesCode}-${String(fcId).padStart(4, '0')}`;
      await pgExecute(
        `INSERT INTO fixed_customers (id, membership_code, customer_id, group_id, series_code, withdrawal_month, registration_date, payout_amount_paise, total_payable_paise, payout_status, payout_paid_date, membership_status, is_demo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'ACTIVE', TRUE)`,
        [
          fcId,
          mCode,
          opts.customerId,
          opts.groupId,
          opts.seriesCode,
          opts.withdrawalMonth,
          opts.startDate,
          preview.payoutPaise,
          preview.totalPayablePaise,
          opts.completedPayout ? 'PAID' : 'PENDING',
          opts.completedPayout ? addMonthsIsoDate(opts.startDate, opts.withdrawalMonth - 1) : null,
        ],
        client,
      );

      for (const row of preview.schedule) {
        const dueDate = addMonthsIsoDate(opts.startDate, row.monthNumber - 1);
        let paidPaise = 0;
        let status: 'PAID' | 'PARTIALLY_PAID' | 'OVERDUE' | 'PENDING' = 'PENDING';
        if (row.monthNumber <= opts.paidFullUpTo) {
          paidPaise = row.installmentPaise;
          status = 'PAID';
        } else if (opts.partialMonth && row.monthNumber === opts.partialMonth.month) {
          paidPaise = opts.partialMonth.paidPaise;
          status = 'PARTIALLY_PAID';
        } else if (opts.overdueMonth && row.monthNumber === opts.overdueMonth) {
          status = 'OVERDUE';
        }
        const dueRow = await pgQueryOne<{ id: number }>(
          `INSERT INTO fixed_dues (fixed_customer_id, customer_id, series_code, month_number, due_date, installment_type, installment_paise, amount_paid_paise, status, is_withdrawal_month)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING id`,
          [
            fcId,
            opts.customerId,
            opts.seriesCode,
            row.monthNumber,
            dueDate,
            row.installmentType,
            row.installmentPaise,
            paidPaise,
            status,
            Boolean(row.isWithdrawalMonth),
          ],
          client,
        );
        if (paidPaise > 0 && dueRow) {
          await recordFixedPay({
            customerId: opts.customerId,
            fcId,
            dueId: dueRow.id,
            groupName: opts.groupName,
            monthNumber: row.monthNumber,
            amountPaise: paidPaise,
            remainingPaise: Math.max(0, row.installmentPaise - paidPaise),
            method: row.monthNumber % 2 === 1 ? 'UPI' : 'CASH',
            payDate: dueDate,
          });
        }
      }

      if (opts.completedPayout) {
        const poId = await nextPgSequenceId('payouts', 'id', client);
        const payDate = addMonthsIsoDate(opts.startDate, opts.withdrawalMonth - 1);
        await pgExecute(
          `INSERT INTO payouts (id, payout_code, chit_category, customer_id, fixed_customer_id, month_number, payout_amount_paise, payout_date, payment_method, transaction_ref, status, notes, recorded_by, is_demo)
           VALUES ($1, $2, 'FIXED', $3, $4, $5, $6, $7, 'BANK_TRANSFER', $8, 'PAID', 'Month 2 Fixed Chit Payout (96%)', $9, TRUE)`,
          [
            poId,
            `PAYOUT-FX-${String(poId).padStart(5, '0')}`,
            opts.customerId,
            fcId,
            opts.withdrawalMonth,
            preview.payoutPaise,
            payDate,
            `TXN-NEFT-FX${poId}`,
            actorUserId,
          ],
          client,
        );
      }
    };

    await seedShowcaseFixed({
      customerId: interactiveIds[0],
      groupId: fgA1Id,
      groupName: 'A1',
      seriesCode: 'A',
      startDate: '2026-07-01',
      withdrawalMonth: 7,
      paidFullUpTo: 4,
      partialMonth: { month: 5, paidPaise: 200000 },
      overdueMonth: 6,
    });
    await seedShowcaseFixed({
      customerId: interactiveIds[1],
      groupId: fgA1Id,
      groupName: 'A1',
      seriesCode: 'A',
      startDate: '2026-07-01',
      withdrawalMonth: 2,
      paidFullUpTo: 5,
      completedPayout: true,
    });
    await seedShowcaseFixed({
      customerId: interactiveIds[2],
      groupId: fgA1Id,
      groupName: 'A1',
      seriesCode: 'A',
      startDate: '2026-07-01',
      withdrawalMonth: 4,
      paidFullUpTo: 4,
      completedPayout: false,
    });
    await seedShowcaseFixed({
      customerId: interactiveIds[3],
      groupId: fgA1Id,
      groupName: 'A1',
      seriesCode: 'A',
      startDate: '2026-07-01',
      withdrawalMonth: 10,
      paidFullUpTo: 3,
    });
    await seedShowcaseFixed({
      customerId: interactiveIds[4],
      groupId: fgB1Id,
      groupName: 'B1',
      seriesCode: 'B',
      startDate: '2026-08-01',
      withdrawalMonth: 5,
      paidFullUpTo: 3,
    });
    await seedShowcaseFixed({
      customerId: interactiveIds[5],
      groupId: fgB1Id,
      groupName: 'B1',
      seriesCode: 'B',
      startDate: '2026-08-01',
      withdrawalMonth: 12,
      paidFullUpTo: 2,
    });

    // 5. Bid Chit Groups: BID1 (BID_3L, 20 members) & BID2 (BID_1L, 12 of 20)
    const bidPool = [...interactiveIds, ...refCustomerIds.slice(0, 14)];
    const seedBidGroup = async (opts: {
      schemeCode: 'BID_3L' | 'BID_1L';
      groupCode: string;
      groupName: string;
      startDate: string;
      enrollCount: number;
      month1BidPaise: number;
    }) => {
      const scheme = getBidSchemeByCode(opts.schemeCode);
      const schemeDb = await pgQueryOne<{ id: number }>(
        `SELECT id FROM bid_scheme WHERE scheme_code = $1`,
        [opts.schemeCode],
        client,
      );
      const bgId = await nextPgSequenceId('bid_group', 'id', client);
      await pgExecute(
        `INSERT INTO bid_group (id, group_code, group_name, scheme_id, member_count, rounding_policy, winner_receives_dividend, allow_duplicate_winners, max_bid_bps, start_date, status, is_demo)
         VALUES ($1, $2, $3, $4, 20, 'FLOOR', TRUE, FALSE, 4500, $5, 'ACTIVE', TRUE)`,
        [bgId, opts.groupCode, opts.groupName, schemeDb!.id, opts.startDate],
        client,
      );

      const bmIds: number[] = [];
      for (let i = 0; i < opts.enrollCount; i++) {
        const bmId = await nextPgSequenceId('bid_members', 'id', client);
        await pgExecute(
          `INSERT INTO bid_members (id, membership_code, bid_group_id, customer_id, slot_number, joined_date, status, is_demo)
           VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE', TRUE)`,
          [bmId, `BDM-${bgId}-${String(i + 1).padStart(3, '0')}`, bgId, bidPool[i], i + 1, opts.startDate],
          client,
        );
        bmIds.push(bmId);
      }

      for (let m = 1; m <= scheme.durationMonths; m++) {
        const dueDate = addMonthsIsoDate(opts.startDate, m - 1);
        const isReserved = m === 2 || m === scheme.durationMonths;
        if (m === 1) {
          const calc = calculateBidMonth({
            scheme,
            monthNumber: 1,
            memberCount: 20,
            bidAmountPaise: opts.month1BidPaise,
            roundingPolicy: 'FLOOR',
            standardSchedule: BID_1L_STANDARD_SCHEDULE,
          });
          const bmMonth = await pgQueryOne<{ id: number }>(
            `INSERT INTO bid_month (bid_group_id, month_number, due_date, auction_date, is_reserved, winner_member_id, winner_customer_id, applied_bid_paise, payout_paise, commission_paise, dividend_pool_paise, individual_dividend_paise, installment_paise, status, snapshot_json, finalized_by, finalized_at)
             VALUES ($1, 1, $2, $3, FALSE, $4, $5, $6, $7, $8, $9, $10, $11, 'FINALIZED', $12::jsonb, $13, NOW())
             RETURNING id`,
            [
              bgId,
              dueDate,
              addMonthsIsoDate(opts.startDate, 0),
              bmIds[1],
              bidPool[1],
              calc.appliedBidPaise,
              calc.payoutPaise,
              calc.commissionPaise,
              calc.dividendPoolPaise,
              calc.individualDividendPaise,
              calc.installmentPaise,
              JSON.stringify(calc),
              actorUserId,
            ],
            client,
          );
          await pgExecute(`UPDATE bid_members SET has_won = TRUE, won_month = 1 WHERE id = $1`, [bmIds[1]], client);

          for (let idx = 0; idx < bmIds.length; idx++) {
            const paidPaise = idx < 4 ? calc.installmentPaise : idx === 4 ? Math.floor(calc.installmentPaise / 2) : 0;
            const dueSt = paidPaise === calc.installmentPaise ? 'PAID' : paidPaise > 0 ? 'PARTIALLY_PAID' : 'PENDING';
            const mdRow = await pgQueryOne<{ id: number }>(
              `INSERT INTO member_dues (bid_month_id, bid_group_id, bid_member_id, customer_id, month_number, due_date, installment_paise, amount_paid_paise, status)
               VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8)
               RETURNING id`,
              [bmMonth!.id, bgId, bmIds[idx], bidPool[idx], dueDate, calc.installmentPaise, paidPaise, dueSt],
              client,
            );
            if (paidPaise > 0 && mdRow) {
              const payId = await nextPgSequenceId('payments', 'id', client);
              const pCode = `PAY-${String(payId).padStart(5, '0')}`;
              const txnRef = `TXN-BID-${pCode}`;
              await pgExecute(
                `INSERT INTO payments (id, payment_code, customer_id, chit_category, bid_member_id, member_due_id, month_number, amount_paise, payment_method, payment_status, payment_date, transaction_ref, notes, recorded_by, verified_by, is_demo)
                 VALUES ($1, $2, $3, 'BID', $4, $5, 1, $6, 'UPI', 'COMPLETED', $7, $8, 'Bid Chit installment collection', $9, $10, TRUE)`,
                [payId, pCode, bidPool[idx], bmIds[idx], mdRow.id, paidPaise, dueDate, txnRef, actorUserId, actorUserId],
                client,
              );
              const rcpId = await nextPgSequenceId('receipts', 'id', client);
              await pgExecute(
                `INSERT INTO receipts (id, receipt_number, payment_id, customer_id, chit_category, group_name, month_number, amount_paise, remaining_outstanding_paise, payment_method, transaction_ref, issued_date, issued_by)
                 VALUES ($1, $2, $3, $4, 'BID', $5, 1, $6, $7, 'UPI', $8, $9, $10)`,
                [rcpId, `RCP-2026-${String(rcpId).padStart(5, '0')}`, payId, bidPool[idx], opts.groupName, paidPaise, Math.max(0, calc.installmentPaise - paidPaise), txnRef, dueDate, actorUserId],
                client,
              );
            }
          }

          const poId = await nextPgSequenceId('payouts', 'id', client);
          await pgExecute(
            `INSERT INTO payouts (id, payout_code, chit_category, customer_id, bid_month_id, month_number, payout_amount_paise, payout_date, payment_method, transaction_ref, status, notes, recorded_by, is_demo)
             VALUES ($1, $2, 'BID', $3, $4, 1, $5, $6, 'BANK_TRANSFER', $7, 'PAID', 'Month 1 Bid Chit Winner Payout', $8, TRUE)`,
            [poId, `PAYOUT-BD-${String(poId).padStart(5, '0')}`, bidPool[1], bmMonth!.id, calc.payoutPaise, dueDate, `TXN-NEFT-BD${poId}`, actorUserId],
            client,
          );
        } else if (m === 2) {
          const calc = calculateBidMonth({ scheme, monthNumber: 2, memberCount: 20 });
          const bmMonth = await pgQueryOne<{ id: number }>(
            `INSERT INTO bid_month (bid_group_id, month_number, due_date, auction_date, is_reserved, installment_paise, status, snapshot_json, finalized_by, finalized_at)
             VALUES ($1, 2, $2, $3, TRUE, $4, 'FINALIZED', $5::jsonb, $6, NOW())
             RETURNING id`,
            [bgId, dueDate, dueDate, calc.installmentPaise, JSON.stringify(calc), actorUserId],
            client,
          );
          for (let idx = 0; idx < bmIds.length; idx++) {
            await pgExecute(
              `INSERT INTO member_dues (bid_month_id, bid_group_id, bid_member_id, customer_id, month_number, due_date, installment_paise, amount_paid_paise, status)
               VALUES ($1, $2, $3, $4, 2, $5, $6, 0, 'COMPANY_RESERVED')`,
              [bmMonth!.id, bgId, bmIds[idx], bidPool[idx], dueDate, calc.installmentPaise],
              client,
            );
          }
        } else {
          await pgExecute(
            `INSERT INTO bid_month (bid_group_id, month_number, due_date, is_reserved, installment_paise, status)
             VALUES ($1, $2, $3, $4, $5, 'PENDING')`,
            [bgId, m, dueDate, isReserved, scheme.baseInstallmentPaise],
            client,
          );
        }
      }
    };

    await seedBidGroup({
      schemeCode: 'BID_3L',
      groupCode: 'BD-3L-001',
      groupName: 'BID1',
      startDate: '2026-09-01',
      enrollCount: 20,
      month1BidPaise: 5000000,
    });
    await seedBidGroup({
      schemeCode: 'BID_1L',
      groupCode: 'BD-1L-002',
      groupName: 'BID2',
      startDate: '2026-10-01',
      enrollCount: 12,
      month1BidPaise: 3000000,
    });

    await pgExecute(
      `INSERT INTO notifications (type, title, message, severity)
       VALUES ('SYSTEM', 'Account Register Ready', 'Fixed Chit Series A-D (A-12, B-11, C-7, D-2, A1, B1) and Bid Chit groups (BID1, BID2) are active.', 'INFO')`,
      [],
      client,
    );

    const cnts = await pgQueryOne<{
      customers: number;
      fixed_groups: number;
      fixed_customers: number;
      bid_groups: number;
      payments: number;
      receipts: number;
      payouts: number;
    }>(
      `SELECT
        (SELECT COUNT(*) FROM customers) AS customers,
        (SELECT COUNT(*) FROM fixed_groups) AS fixed_groups,
        (SELECT COUNT(*) FROM fixed_customers) AS fixed_customers,
        (SELECT COUNT(*) FROM bid_group) AS bid_groups,
        (SELECT COUNT(*) FROM payments) AS payments,
        (SELECT COUNT(*) FROM receipts) AS receipts,
        (SELECT COUNT(*) FROM payouts) AS payouts`,
      [],
      client,
    );

    return cnts!;
  });

  return { summary, accounts };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  try {
    if (args.has('--reset-only')) {
      await resetDemoDatabase();
      await ensureAdminRolesAndAccounts();
      console.log('Reset alaiammanchitfund_demo operational tables and ensured admin accounts.');
    } else if (args.has('--provision-admins')) {
      const res = await ensureAdminRolesAndAccounts();
      console.log(
        'Admin accounts provisioned:',
        JSON.stringify({
          developerEmail: res.developerEmail,
          clientEmail: res.clientEmail,
          developerTempGenerated: Boolean(res.generatedTempPasswords.developer),
          clientTempGenerated: Boolean(res.generatedTempPasswords.client),
        }),
      );
    } else {
      const res = await seedClientDemoShowcase();
      console.log(
        'Seeded isolated showcase:',
        JSON.stringify({
          summary: res.summary,
          developerEmail: res.accounts.developerEmail,
          clientEmail: res.accounts.clientEmail,
          developerTempGenerated: Boolean(res.accounts.generatedTempPasswords.developer),
          clientTempGenerated: Boolean(res.accounts.generatedTempPasswords.client),
        }),
      );
    }
  } finally {
    await closePgPool();
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('demoShowcase.ts')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
