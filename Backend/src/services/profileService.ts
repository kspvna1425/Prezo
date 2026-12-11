import fs from 'node:fs';
import path from 'node:path';
import { nanoid } from 'nanoid';
import { checkProfileText, type Profile, type ProfileIssue } from '@slidegenie/shared';
import { ProfileModel } from '../db/models.js';
import { iso } from '../db/mongo.js';
import { config, DATA_DIR } from '../config.js';
import { AppError, logger } from '../utils/logger.js';

export interface ProfileVersion { versionId: string; data: Profile; savedAt: string; note: string }
export interface ProfileDoc {
  id: string; // = userId
  userId: string;
  data: Profile;
  updatedAt: string;
  source: 'editor' | 'upload' | 'form' | 'local-file' | 'seed' | 'restore';
  versions: ProfileVersion[];
}
const profiles = () => ({
  async findOne({ id }: { id: string }): Promise<ProfileDoc | null> {
    const r = await ProfileModel.findById(id).lean();
    return r ? { id: r._id as string, userId: r._id as string, data: (r.data ?? {}) as Profile, versions: (r.versions ?? []) as ProfileVersion[], source: r.source as ProfileDoc['source'], updatedAt: iso(r.updatedAt) } : null;
  },
  async insert(d: ProfileDoc) {
    await ProfileModel.create({ _id: d.userId, data: d.data, versions: d.versions, source: d.source, updatedAt: new Date(d.updatedAt) });
    return d;
  },
  async update(id: string, p: Pick<ProfileDoc, 'data' | 'updatedAt' | 'source' | 'versions'>) {
    await ProfileModel.updateOne({ _id: id }, { $set: { data: p.data, versions: p.versions, source: p.source, updatedAt: new Date(p.updatedAt) } });
    return this.findOne({ id });
  },
});

export async function getProfileDoc(userId: string) {
  return profiles().findOne({ id: userId });
}
export async function getEffectiveProfile(userId: string): Promise<Profile | null> {
  const d = await getProfileDoc(userId);
  return d && Object.keys(d.data ?? {}).length ? d.data : null;
}

/** Save a new profile; previous one goes into version history (last 10 kept). */
export async function saveProfile(userId: string, text: string, source: ProfileDoc['source'], note = ''): Promise<{ doc: ProfileDoc; warnings: ProfileIssue[] }> {
  const check = checkProfileText(text);
  if (!check.ok) throw new AppError(400, 'Your profile JSON has a problem.', { errors: check.errors });
  const data = check.profile!;
  const existing = await getProfileDoc(userId);
  const now = new Date().toISOString();
  if (existing) {
    if (JSON.stringify(existing.data) === JSON.stringify(data)) return { doc: existing, warnings: check.warnings };
    const versions = [
      { versionId: nanoid(8), data: existing.data, savedAt: existing.updatedAt, note: `before ${source} save` },
      ...(existing.versions ?? []),
    ].slice(0, config.profile.maxVersions);
    const doc = (await profiles().update(userId, { data, updatedAt: now, source, versions }))!;
    return { doc, warnings: check.warnings };
  }
  const doc: ProfileDoc = { id: userId, userId, data, updatedAt: now, source, versions: [] };
  void note;
  await profiles().insert(doc);
  return { doc, warnings: check.warnings };
}

export async function restoreVersion(userId: string, versionId: string) {
  const d = await getProfileDoc(userId);
  const v = d?.versions?.find((x) => x.versionId === versionId);
  if (!d || !v) throw new AppError(404, 'That profile version was not found.');
  return saveProfile(userId, JSON.stringify(v.data), 'restore', `restored ${versionId}`);
}

/* -------- local single-user file: server/data/my_profile.json -------- */
let localProfileText: string | null = null;
export function readLocalProfileFile() {
  const file = path.join(DATA_DIR, 'my_profile.json');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  const check = checkProfileText(text);
  if (!check.ok) {
    logger.warn(`server/data/my_profile.json is invalid and was NOT loaded: ${check.errors.map((e) => e.message).join(' | ')}`);
    return;
  }
  localProfileText = text;
  logger.info('Found server/data/my_profile.json — it will be applied to the local user.');
}

/** Apply the local file to LOCAL_PROFILE_EMAIL's account (or the first account if not set). */
export async function applyLocalProfileTo(userId: string) {
  if (!localProfileText) return;
  await saveProfile(userId, localProfileText, 'local-file', 'loaded from my_profile.json');
  logger.info(`Applied my_profile.json to user ${userId}`);
}
export function hasLocalProfile() { return localProfileText !== null; }

/* -------- deterministic fixed-answer matching (guarantees word-for-word) -------- */
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
export function matchFixedAnswer(profile: Profile | null, question: string): string | null {
  if (!profile?.fixedAnswers?.length) return null;
  const q = norm(question);
  let best: { a: string; s: number } | null = null;
  for (const fa of profile.fixedAnswers) {
    const w = norm(fa.whenAsked);
    if (!w) continue;
    if (q === w) return fa.answerExactly;
    const words = w.split(' ').filter((x) => x.length > 2);
    const qWords = new Set(q.split(' '));
    const s = words.length ? words.filter((x) => qWords.has(x)).length / words.length : 0;
    if (s >= 0.75 && (!best || s > best.s)) best = { a: fa.answerExactly, s };
  }
  return best?.a ?? null;
}

/** Words the rules forbid, e.g. "Never use the word 'leverage'". */
export function bannedWords(profile: Profile | null): string[] {
  const out: string[] = [];
  for (const r of profile?.rules ?? []) {
    const m = r.match(/(?:never|don'?t|do not|avoid)\s+(?:use|using|say|saying|write|writing)?\s*(?:the\s+)?(?:words?|term|phrase)\s+(.+)$/i);
    if (m) for (const q of m[1].matchAll(/["'“‘]([^"'”’]+)["'”’]/g)) out.push(q[1]);
  }
  return out;
}

export function wantsClosingSlide(profile: Profile | null): boolean {
  if (!profile) return false;
  const c = profile.contact ?? {};
  const hasContact = Object.values(c).some((v) => typeof v === 'string' && v.trim());
  const ruleSays = (profile.rules ?? []).some((r) => /thank\s*you|closing slide|contact (details|slide)/i.test(r));
  return hasContact || ruleSays;
}
