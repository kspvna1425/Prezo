/**
 * One-time, idempotent start-up migration: removes plain-text email addresses from the database.
 *  - users:            email → emailHash (HMAC, for login lookups) + emailEncrypted (AES-256-GCM)
 *  - contact_requests: email → emailHash + emailEncrypted
 *  - activity_logs:    actorEmail / email-like target → encrypted + HMAC
 * Safe to run on every start: documents already converted are skipped.
 */
import mongoose from 'mongoose';
import { emailLookupHash, encryptPII, isEncryptedPII } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

const looksLikeEmail = (s: unknown): s is string => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export async function encryptStoredEmails() {
  const db = mongoose.connection.db;
  if (!db) return;
  const users = db.collection('users');

  // the old unique index on the plain email would reject several documents without one
  const idx = await users.indexes().catch(() => []);
  if (idx.some((i) => i.name === 'email_1')) await users.dropIndex('email_1');

  let nUsers = 0;
  for await (const u of users.find({ email: { $type: 'string', $ne: '' } }, { projection: { email: 1 } })) {
    const email = String(u.email).trim().toLowerCase();
    await users.updateOne({ _id: u._id }, { $set: { emailHash: emailLookupHash(email), emailEncrypted: encryptPII(email) }, $unset: { email: '' } });
    nUsers++;
  }

  let nContact = 0;
  const contacts = db.collection('contact_requests');
  for await (const c of contacts.find({ email: { $type: 'string', $ne: '' } }, { projection: { email: 1 } })) {
    const email = String(c.email).trim().toLowerCase();
    await contacts.updateOne({ _id: c._id }, { $set: { email: '', emailHash: emailLookupHash(email), emailEncrypted: encryptPII(email) } });
    nContact++;
  }

  let nLogs = 0;
  const logs = db.collection('activity_logs');
  for await (const l of logs.find({ $or: [{ actorEmail: { $type: 'string', $ne: '' } }, { target: { $regex: '@' } }] }, { projection: { actorEmail: 1, target: 1 } })) {
    const set: Record<string, string> = {};
    if (looksLikeEmail(l.actorEmail) && !isEncryptedPII(l.actorEmail)) {
      const e = l.actorEmail.trim().toLowerCase(); set.actorEmail = encryptPII(e); set.actorEmailHash = emailLookupHash(e);
    }
    if (looksLikeEmail(l.target) && !isEncryptedPII(l.target)) {
      const e = l.target.trim().toLowerCase(); set.target = encryptPII(e); set.targetHash = emailLookupHash(e);
    }
    if (Object.keys(set).length) { await logs.updateOne({ _id: l._id }, { $set: set }); nLogs++; }
  }

  if (nUsers || nContact || nLogs) {
    logger.info(`Security migration: encrypted the email addresses of ${nUsers} account(s), ${nContact} contact request(s) and ${nLogs} activity log entr${nLogs === 1 ? 'y' : 'ies'}.`);
  }
}
