import crypto from 'node:crypto';
import { RELEASE_PUBLIC_KEY_SPKI_BASE64 } from './release-public-key.js';

export type ReleaseSignatureStatus = 'verified' | 'missing' | 'invalid';

export interface ReleaseSignatureResult {
  status: ReleaseSignatureStatus;
  reason?: string;
}

export const RELEASE_SIGNATURE_FIELD = 'signature';
export const ED25519_SIGNATURE_BYTES = 64;

// SubjectPublicKeyInfo header for Ed25519 (RFC 8410): 44-byte DER total.
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function releasePublicKeyPem(spkiBase64: string = RELEASE_PUBLIC_KEY_SPKI_BASE64): string {
  const der = Buffer.from(spkiBase64, 'base64');
  if (
    der.length !== ED25519_SPKI_PREFIX.length + 32 ||
    !der.subarray(0, ED25519_SPKI_PREFIX.length).equals(ED25519_SPKI_PREFIX) ||
    der.toString('base64') !== spkiBase64
  ) {
    throw new Error('Pinned release key is not a canonical Ed25519 SPKI public key');
  }
  const body = der.toString('base64').match(/.{1,64}/g)?.join('\n') ?? '';
  return `-----BEGIN PUBLIC KEY-----\n${body}\n-----END PUBLIC KEY-----\n`;
}

/**
 * Canonical signed payload: the parsed manifest object with `signature` removed,
 * serialized with JSON.stringify (preserving key order from the original asset).
 */
export function unsignedReleaseManifestJson(manifest: unknown): Buffer {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Release manifest must be a JSON object');
  }
  // Treat every JSON key, including __proto__, as signed data.
  const unsigned: Record<string, unknown> = Object.create(null);
  for (const [key, value] of Object.entries(manifest as Record<string, unknown>)) {
    if (key !== RELEASE_SIGNATURE_FIELD) unsigned[key] = value;
  }
  const json = JSON.stringify(unsigned);
  if (typeof json !== 'string') throw new Error('Release manifest is not serializable');
  return Buffer.from(json, 'utf8');
}

function decodeSignature(raw: string): Buffer | null {
  const value = raw.trim();
  if (value.length !== 88 || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    return null;
  }
  const decoded = Buffer.from(value, 'base64');
  if (decoded.length !== ED25519_SIGNATURE_BYTES) return null;
  return decoded.toString('base64') === value ? decoded : null;
}

export function verifyReleaseManifestSignature(
  manifest: unknown,
  spkiBase64: string = RELEASE_PUBLIC_KEY_SPKI_BASE64
): ReleaseSignatureResult {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { status: 'invalid', reason: 'manifest is not a JSON object' };
  }
  const raw = (manifest as Record<string, unknown>)[RELEASE_SIGNATURE_FIELD];
  if (typeof raw !== 'string' || !raw.trim()) {
    return { status: 'missing', reason: 'manifest carries no signature' };
  }
  const signature = decodeSignature(raw);
  if (!signature) {
    return { status: 'invalid', reason: 'signature is not canonical 64-byte base64' };
  }
  try {
    const key = crypto.createPublicKey(releasePublicKeyPem(spkiBase64));
    const payload = unsignedReleaseManifestJson(manifest);
    return crypto.verify(null, payload, key, signature)
      ? { status: 'verified' }
      : { status: 'invalid', reason: 'signature does not match the manifest payload' };
  } catch (err) {
    return { status: 'invalid', reason: err instanceof Error ? err.message : String(err) };
  }
}
