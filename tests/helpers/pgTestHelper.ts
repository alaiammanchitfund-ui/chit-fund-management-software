import 'dotenv/config';
import { pgExecute, getPgTargetInfo, closePgPool, ensurePgInitialized } from '../../server/db/postgres';
import { ADMIN_DEFAULT_PERMISSIONS, SUPER_ADMIN_PERMISSIONS } from '../../server/db/constants';

export function assertIsolatedTestDatabase(): {
  mode: 'test' | 'runtime';
  host: string;
  port: number;
  database: string;
  isLocal: boolean;
} {
  const info = getPgTargetInfo();
  if (info.mode !== 'test' || !info.isLocal || !['127.0.0.1', 'localhost'].includes(info.host)) {
    throw new Error(
      `Refusing test execution: expected isolated local test PostgreSQL target, got mode=${info.mode} host=${info.host}`,
    );
  }
  return info;
}

/**
 * Clears synthetic operational records from the isolated local test database
 * while leaving seeded reference tables (005_reference_seed_data) intact.
 */
export async function resetSyntheticTestData(): Promise<void> {
  assertIsolatedTestDatabase();
  await ensurePgInitialized();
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

  // Restore reference defaults mutated by admin/KYC tests so every suite starts isolated.
  await pgExecute(
    `UPDATE user_roles SET permissions_json = $1::jsonb, updated_at = NOW() WHERE name = 'SUPER_ADMIN'`,
    [JSON.stringify(SUPER_ADMIN_PERMISSIONS)],
  );
  await pgExecute(
    `UPDATE user_roles SET permissions_json = $1::jsonb, updated_at = NOW() WHERE name = 'ADMIN'`,
    [JSON.stringify(ADMIN_DEFAULT_PERMISSIONS)],
  );
  await pgExecute(`
    UPDATE company_settings
    SET receipt_prefix = 'RCP',
        kyc_require_before_chit_enrollment = FALSE,
        kyc_require_before_payout = FALSE,
        kyc_max_file_size_bytes = 5242880,
        updated_at = NOW()
    WHERE id = (SELECT id FROM company_settings ORDER BY id LIMIT 1)
  `);
}

export async function shutdownTestDbPool(): Promise<void> {
  await closePgPool();
}

export async function apiReq(
  baseUrl: string,
  pathname: string,
  options: RequestInit & { cookie?: string } = {},
): Promise<{ status: number; body: Record<string, any>; setCookie: string | null }> {
  const { cookie, ...init } = options;
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
      ...(init.headers || {}),
    },
  });
  const setCookie = res.headers.get('set-cookie');
  const body = (await res.json().catch(() => ({}))) as Record<string, any>;
  return { status: res.status, body, setCookie };
}
