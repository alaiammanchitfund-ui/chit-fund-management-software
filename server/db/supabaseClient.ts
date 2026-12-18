import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const EXPECTED_SUPABASE_PROJECT_REF = 'dxbthtswkzqzekgwyyqx';
export const EXPECTED_SUPABASE_URL = `https://${EXPECTED_SUPABASE_PROJECT_REF}.supabase.co`;
export const KYC_STORAGE_BUCKET = 'kyc-documents';

if (typeof window !== 'undefined') {
  throw new Error('server/db/supabaseClient.ts must never be imported in browser/frontend code.');
}

let cachedAdminClient: SupabaseClient | null = null;

function validateSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid SUPABASE_URL format.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('SUPABASE_URL must use HTTPS.');
  }
  const expectedHost = `${EXPECTED_SUPABASE_PROJECT_REF}.supabase.co`;
  if (parsed.hostname !== expectedHost) {
    throw new Error(
      `SUPABASE_URL host mismatch: expected "${expectedHost}", got "${parsed.hostname}". Refusing cross-project connection.`,
    );
  }
  return trimmed;
}

export function getSupabaseConfigStatus() {
  const url = process.env.SUPABASE_URL?.trim() || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim() || process.env.SUPABASE_ANON_KEY?.trim() || '';

  return {
    expectedProjectRef: EXPECTED_SUPABASE_PROJECT_REF,
    hasSupabaseUrl: Boolean(url),
    urlMatchesExpectedProject: url ? url.replace(/\/+$/, '') === EXPECTED_SUPABASE_URL : false,
    hasServiceRoleKey: Boolean(serviceRoleKey),
    hasAnonOrPublishableKey: Boolean(anonKey),
    hasDatabaseUrl: Boolean(process.env.DATABASE_URL?.trim()),
    hasSessionSecret: Boolean(process.env.SESSION_SECRET?.trim()),
  };
}

/**
 * Returns the single centralized server-side Supabase admin client (service_role).
 * Never expose this client or SUPABASE_SERVICE_ROLE_KEY to browser code.
 */
export function getSupabaseAdminClient(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient;

  const rawUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!rawUrl) {
    throw new Error('Missing server environment variable SUPABASE_URL.');
  }
  if (!serviceRoleKey) {
    throw new Error('Missing server environment variable SUPABASE_SERVICE_ROLE_KEY.');
  }
  if (serviceRoleKey.startsWith('sb_publishable_')) {
    throw new Error(
      'Invalid SUPABASE_SERVICE_ROLE_KEY: publishable key cannot be used for server-side privileged access.',
    );
  }

  const validatedUrl = validateSupabaseUrl(rawUrl);
  cachedAdminClient = createClient(validatedUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return cachedAdminClient;
}

export async function verifySupabaseStorageConnection(): Promise<{
  ok: boolean;
  bucketId: string;
  isPublic: boolean;
  fileSizeLimit: number | null;
  allowedMimeTypes: string[];
}> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.storage.getBucket(KYC_STORAGE_BUCKET);
  if (error || !data) {
    throw new Error(`Supabase Storage bucket verification failed: ${error?.message || 'Bucket not found'}`);
  }
  if (data.public) {
    throw new Error(`Security violation: Storage bucket "${KYC_STORAGE_BUCKET}" must be private (public = false).`);
  }
  return {
    ok: true,
    bucketId: data.id,
    isPublic: Boolean(data.public),
    fileSizeLimit: data.file_size_limit ?? null,
    allowedMimeTypes: Array.isArray(data.allowed_mime_types) ? data.allowed_mime_types : [],
  };
}
