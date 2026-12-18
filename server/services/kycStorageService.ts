import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getPgTargetInfo, isTestRuntime } from '../db/postgres';
import { getSupabaseAdminClient, KYC_STORAGE_BUCKET } from '../db/supabaseClient';
import { isProductionRuntime } from '../security/auth';

const SIGNED_URL_TTL_MS = 120 * 1000; // 2 minutes short-lived access
const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32).toString('hex');
const LOCAL_DEMO_KYC_DIR = path.resolve(process.cwd(), 'private_storage', 'demo_kyc');

function useLocalDemoKycVault(): boolean {
  return (
    process.env.DEMO_LOCAL_KYC_STORAGE === '1' &&
    !isProductionRuntime() &&
    getPgTargetInfo().isLocal
  );
}

// Strictly isolated in-memory vault used only during Vitest/test runs so tests never
// upload synthetic documents into the production Supabase kyc-documents bucket.
const testMockKycStorage = new Map<string, { buffer: Buffer; mimeType: string }>();

export function resetMockKycStorageForTests(): void {
  if (!isTestRuntime()) {
    throw new Error('resetMockKycStorageForTests() may only be called in test runtime.');
  }
  testMockKycStorage.clear();
}

export function getKycSigningKey(): string {
  const kycSecret = process.env.KYC_SIGNING_SECRET?.trim();
  if (kycSecret) return kycSecret;

  if (isProductionRuntime()) {
    throw new Error(
      'Security violation: KYC_SIGNING_SECRET must be configured in production/Vercel runtimes.',
    );
  }
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SIGNING_KEY;
}

export function validateSafeStoragePath(storagePath: string): string {
  const normalized = storagePath.replace(/\\/g, '/').trim();
  if (
    !normalized ||
    normalized.startsWith('/') ||
    normalized.includes('..') ||
    !/^[a-zA-Z0-9_./-]+$/.test(normalized)
  ) {
    throw new Error('Invalid private storage path traversal rejected.');
  }
  return normalized;
}

/**
 * Inspects file magic bytes to prevent spoofed file extensions or MIME types.
 */
export function detectVerifiedMimeType(
  buffer: Buffer,
  declaredMime: string,
  originalName: string,
): 'image/jpeg' | 'image/png' | 'application/pdf' {
  if (!buffer || buffer.length < 4) {
    throw new Error('Uploaded file is empty or corrupted.');
  }

  const ext = path.extname(originalName).toLowerCase();
  const allowedExts = ['.jpg', '.jpeg', '.png', '.pdf'];
  if (!allowedExts.includes(ext)) {
    throw new Error('Unsupported file extension. Allowed: JPG, JPEG, PNG, PDF.');
  }

  // JPEG: FF D8 FF
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  // PNG: 89 50 4E 47
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  // PDF: 25 50 44 46 (%PDF)
  const isPdf =
    buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;

  if (
    isJpeg &&
    (declaredMime === 'image/jpeg' || declaredMime === 'image/jpg' || ext === '.jpg' || ext === '.jpeg')
  ) {
    return 'image/jpeg';
  }
  if (isPng && (declaredMime === 'image/png' || ext === '.png')) {
    return 'image/png';
  }
  if (isPdf && (declaredMime === 'application/pdf' || ext === '.pdf')) {
    return 'application/pdf';
  }

  throw new Error(
    'File content signature does not match an accepted JPG, JPEG, PNG, or PDF document.',
  );
}

/**
 * Stores binary document buffer inside private Supabase Storage bucket `kyc-documents`
 * (or isolated in-memory vault during test runs). Returns an internal object key, never a public URL.
 */
export async function savePrivateKycFile(params: {
  customerId: number;
  documentType: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  buffer: Buffer;
}): Promise<string> {
  const ext =
    params.mimeType === 'image/png'
      ? '.png'
      : params.mimeType === 'application/pdf'
        ? '.pdf'
        : '.jpg';

  const safeDocType = params.documentType.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const fileKey = validateSafeStoragePath(
    `cust_${params.customerId}/${safeDocType}_${crypto.randomUUID()}${ext}`,
  );

  if (isTestRuntime()) {
    testMockKycStorage.set(fileKey, {
      buffer: Buffer.from(params.buffer),
      mimeType: params.mimeType,
    });
    return fileKey;
  }

  if (useLocalDemoKycVault()) {
    const abs = path.resolve(LOCAL_DEMO_KYC_DIR, fileKey);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, params.buffer);
    return fileKey;
  }

  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.storage
    .from(KYC_STORAGE_BUCKET)
    .upload(fileKey, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Failed to store document in private KYC vault: ${error.message}`);
  }

  return fileKey;
}

export async function readPrivateKycFile(storagePath: string): Promise<Buffer> {
  const safePath = validateSafeStoragePath(storagePath);

  if (isTestRuntime()) {
    const hit = testMockKycStorage.get(safePath);
    if (!hit) {
      throw new Error('Document file not found in private storage.');
    }
    return hit.buffer;
  }

  if (useLocalDemoKycVault()) {
    const abs = path.resolve(LOCAL_DEMO_KYC_DIR, safePath);
    if (!fs.existsSync(abs)) {
      throw new Error('Document file not found in private demo storage.');
    }
    return fs.readFileSync(abs);
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.storage.from(KYC_STORAGE_BUCKET).download(safePath);
  if (error || !data) {
    throw new Error('Document file not found in private storage.');
  }
  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function deletePrivateKycFile(storagePath: string): Promise<void> {
  const safePath = validateSafeStoragePath(storagePath);

  if (isTestRuntime()) {
    testMockKycStorage.delete(safePath);
    return;
  }

  if (useLocalDemoKycVault()) {
    const abs = path.resolve(LOCAL_DEMO_KYC_DIR, safePath);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
    return;
  }

  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.storage.from(KYC_STORAGE_BUCKET).remove([safePath]);
  if (error) {
    throw new Error(`Failed to delete private KYC document: ${error.message}`);
  }
}

interface SignedDocPayload {
  docId: number;
  userId: number;
  exp: number;
  nonce: string;
}

/**
 * Generates a short-lived HMAC-signed token bound to document ID + user ID + expiration.
 */
export function createSignedDocumentToken(
  docId: number,
  userId: number,
  ttlMs = SIGNED_URL_TTL_MS,
): {
  token: string;
  expiresAt: string;
} {
  const exp = Date.now() + ttlMs;
  const payload: SignedDocPayload = {
    docId,
    userId,
    exp,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getKycSigningKey())
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifySignedDocumentToken(token: string, expectedDocId: number): SignedDocPayload {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new Error('Malformed signed document token.');
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getKycSigningKey())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new Error('Invalid document signature.');
  }

  const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedDocPayload;
  if (parsed.docId !== expectedDocId) {
    throw new Error('Signed URL token does not match requested document.');
  }
  if (!parsed.exp || parsed.exp < Date.now()) {
    throw new Error('Signed document URL has expired. Request a new preview link.');
  }
  return parsed;
}
