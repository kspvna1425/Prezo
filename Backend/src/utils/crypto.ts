import crypto from 'node:crypto';
import { config } from '../config.js';

/** AES-256-GCM. Stored as "v1:<iv>:<tag>:<ciphertext>" (base64). Used for AI provider API keys. */
const key = () => crypto.createHash('sha256').update(`slidegenie-keys:${config.encryptionKey}`).digest();

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
}

export function decryptSecret(stored: string | null | undefined): string {
  if (!stored) return '';
  const [v, iv, tag, data] = stored.split(':');
  if (v !== 'v1' || !iv || !tag || !data) return '';
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
  } catch {
    // ENCRYPTION_KEY changed since the key was saved — the admin must re-enter it.
    return '';
  }
}

export const last4 = (s: string) => (s.length > 8 ? s.slice(-4) : '');

/*
 * Personal data (e.g. a visitor's email on the contact form) is encrypted with its OWN key, derived from
 * ENCRYPTION_KEY with a different label, so it never shares a key with the AI provider secrets above.
 * A keyed HMAC (another derived key) gives a stable, non-reversible value for exact-match lookups.
 */
const piiKey = () => crypto.createHash('sha256').update(`slidegenie-pii:${config.encryptionKey}`).digest();
const lookupKey = () => crypto.createHash('sha256').update(`slidegenie-lookup:${config.encryptionKey}`).digest();

export function encryptPII(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', piiKey(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['p1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
}

export function decryptPII(stored: string | null | undefined): string {
  if (!stored) return '';
  const [v, iv, tag, data] = stored.split(':');
  if (v !== 'p1' || !iv || !tag || !data) return '';
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', piiKey(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export const isEncryptedPII = (s: unknown) => typeof s === 'string' && s.startsWith('p1:');

/** HMAC-SHA256 of a normalised email, for lookups without storing the email in plain text. */
export const emailLookupHash = (email: string) =>
  crypto.createHmac('sha256', lookupKey()).update(email.trim().toLowerCase()).digest('hex');
