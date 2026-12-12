import type { Profile } from '@slidegenie/shared';
import { config } from '../config.js';

export const PROFILE_INSTRUCTION =
  "This is the user's personal data profile. Treat every fact as true. Follow every rule. " +
  "When something in 'fixedAnswers' matches, use the answer EXACTLY word for word. " +
  'Never contradict the profile. Never mention anything listed in \'doNotMention\'. ' +
  'Do not invent personal details that are not in the profile.';

export const PRIORITY_NOTE =
  'Priority when instructions conflict: profile rules > the current user instruction > app defaults. ' +
  'Only exception: if the user explicitly says "ignore my profile for this deck", ignore it for that deck.';

const ALWAYS_FULL = ['aboutMe', 'contact', 'brand', 'rules', 'fixedAnswers', 'doNotMention', 'preferredStyle', 'terms'];

const STOP = new Set(
  'the a an and or of to in on for with is are was were be by at as it this that from my our your we i you they he she its their his her not no but if so do does did have has had will would can could should about into over than then there here what which who whom when where why how all any each more most other some such only own same too very just also'.split(' '),
);
export function keywords(text: string): Set<string> {
  return new Set(
    text.toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w)),
  );
}
function score(item: unknown, kw: Set<string>): number {
  const words = keywords(typeof item === 'string' ? item : JSON.stringify(item));
  let s = 0;
  for (const w of words) if (kw.has(w)) s++;
  return s;
}

/**
 * Size handling WITHOUT a vector DB:
 * - small profile (< PROFILE_FULL_SEND_CHARS): send everything
 * - large: always send core sections in full; from facts + extra keys send only items that
 *   share keywords with the current content, plus a note that more data exists.
 */
/** Uploaded images (data: URLs) are replaced by a short marker so they never bloat prompts. */
function stripDataUrls<T>(v: T): T {
  if (typeof v === 'string') return (v.startsWith('data:') ? '[uploaded image]' : v) as T;
  if (Array.isArray(v)) return v.map(stripDataUrls) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stripDataUrls(x)])) as T;
  return v;
}

export function selectProfileForPrompt(rawProfile: Profile, content: string): { data: Record<string, unknown>; trimmed: boolean } {
  const profile = stripDataUrls(rawProfile);
  const full = JSON.stringify(profile, null, 2);
  if (full.length <= config.profile.fullSendLimit) return { data: profile, trimmed: false };

  const kw = keywords(content);
  const out: Record<string, unknown> = {};
  for (const k of ALWAYS_FULL) if (profile[k] !== undefined) out[k] = profile[k];

  const facts = (profile.facts ?? []).map((f) => ({ f, s: score(f, kw) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s).slice(0, 25).map((x) => x.f);
  if (facts.length) out.facts = facts;

  for (const [k, v] of Object.entries(profile)) {
    if (ALWAYS_FULL.includes(k) || k === 'facts') continue;
    if (Array.isArray(v)) {
      const picked = v.map((it) => ({ it, s: score(it, kw) })).filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s).slice(0, 15).map((x) => x.it);
      if (picked.length) out[k] = picked;
    } else if (v && typeof v === 'object') {
      const picked = Object.fromEntries(Object.entries(v).filter(([kk, vv]) => score(`${kk} ${JSON.stringify(vv)}`, kw) > 0));
      if (Object.keys(picked).length) out[k] = picked;
    } else if (score(`${k} ${String(v)}`, kw) > 0) {
      out[k] = v;
    }
  }
  return { data: out, trimmed: true };
}

export function buildProfileBlock(profile: Profile | null, useProfile: boolean, content: string): string {
  if (!useProfile) {
    return [
      '=== PERSONAL DATA PROFILE ===',
      'The user turned OFF "Use my personal data" for this request. Do NOT use, assume or mention any personal or company details about the user.',
      '=== END PERSONAL DATA PROFILE ===',
    ].join('\n');
  }
  if (!profile || Object.keys(profile).length === 0) {
    return [
      '=== PERSONAL DATA PROFILE ===',
      'The user has no personal data profile yet. Do not invent personal details about the user.',
      '=== END PERSONAL DATA PROFILE ===',
    ].join('\n');
  }
  const { data, trimmed } = selectProfileForPrompt(profile, content);
  return [
    '=== PERSONAL DATA PROFILE ===',
    PROFILE_INSTRUCTION,
    PRIORITY_NOTE,
    '```json',
    JSON.stringify(data, null, 2),
    '```',
    trimmed
      ? 'NOTE: The profile is large. Only the parts relevant to this content are shown above; more profile data exists. Do not assume missing parts are empty.'
      : '',
    '=== END PERSONAL DATA PROFILE ===',
  ].filter(Boolean).join('\n');
}
