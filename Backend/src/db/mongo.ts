/**
 * MongoDB connection (Mongoose).
 *  - MONGODB_URI set   → that server (MongoDB Atlas, your own MongoDB, Docker …). Use this in production.
 *  - MONGODB_URI empty → the app starts its own local MongoDB, stored in server/data/mongodb, so it runs on a
 *                        PC with nothing installed. The MongoDB binary is downloaded once (~780 MB) on first use.
 */
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { config, DATA_DIR } from '../config.js';
import { logger } from '../utils/logger.js';
import { ensureIndexes } from './models.js';
import { encryptStoredEmails } from './migrations.js';

mongoose.set('strictQuery', true);

let kind: 'mongodb' | 'embedded' | 'none' = 'none';
let embedded: { stop: (o?: { doCleanup?: boolean }) => Promise<unknown> } | null = null;
export const dbKind = () => kind;

async function startEmbedded(): Promise<string> {
  const dir = config.db.embeddedDir || path.join(DATA_DIR, 'mongodb');
  fs.mkdirSync(dir, { recursive: true });
  // a crash can leave a lock file behind; MongoDB recovers the data itself once the lock is gone
  const lock = path.join(dir, 'mongod.lock');
  if (fs.existsSync(lock) && fs.statSync(lock).size === 0) fs.rmSync(lock, { force: true });
  const { MongoMemoryServer } = await import('mongodb-memory-server-core');
  logger.info('Starting the local MongoDB (first start downloads MongoDB once; this can take a few minutes)…');
  const server = await MongoMemoryServer.create({
    instance: { dbPath: dir, storageEngine: 'wiredTiger', port: config.db.embeddedPort, ip: '127.0.0.1', launchTimeout: 120_000 },
  });
  embedded = server;
  return server.getUri('slidegenie');
}

export async function initDb() {
  if (kind !== 'none') return;
  let uri = config.db.uri;
  if (uri) {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
    kind = 'mongodb';
    logger.info(`Database: MongoDB connected (${mongoose.connection.host}/${mongoose.connection.name})`);
  } else {
    uri = await startEmbedded();
    await mongoose.connect(uri);
    kind = 'embedded';
    logger.info(`Database: local MongoDB at ${uri} (data in server/data/mongodb) — set MONGODB_URI to use MongoDB Atlas or your own server`);
  }
  await encryptStoredEmails(); // must run before the indexes are built (emailHash is unique)
  await ensureIndexes();
}

export async function closeDb() {
  await mongoose.disconnect().catch(() => undefined);
  if (embedded) { await embedded.stop({ doCleanup: false }).catch(() => undefined); embedded = null; }
  kind = 'none';
}

/** ISO string for a Date (or anything date-like); '' for empty. */
export const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : v ? new Date(String(v)).toISOString() : '');
/** Days (daily limits, charts) follow this time zone. */
export const APP_TZ = process.env.APP_TIMEZONE || 'Asia/Kolkata';
/** Midnight today in APP_TZ, as a UTC instant. */
export function startOfToday() {
  const now = new Date();
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(now).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offset = asUtc - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day) - offset);
}
/** 'YYYY-MM-DD' of a date in APP_TZ. */
export const localDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: APP_TZ }).format(d);
export const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
