/**
 * Live health and quota tracking for the three AI providers (in memory; rebuilt from usage_logs on start).
 *
 *  - Rate limited (HTTP 429)        → the provider rests until its Retry-After time (default 60 s).
 *  - Key rejected (401/403)         → rests 10 minutes (the admin is shown the error).
 *  - 3 failures in a row (5xx, timeouts, network) → rests 2 minutes.
 *  - Daily / per-minute caps set by the admin     → the provider is skipped once the cap is reached.
 *
 * The AI router asks `orderProviders()` which providers to try, in which order, for each request.
 */
import { UsageLogModel } from '../db/models.js';
import { localDay, startOfToday } from '../db/mongo.js';
import { getRuntime, isUsable } from './providerConfigService.js';
import { PROVIDER_IDS, type ProviderId } from './userService.js';

interface Health {
  cooldownUntil: number;
  consecutiveFailures: number;
  lastError: string | null;
  lastErrorKind: string | null;
  lastErrorAt: number | null;
  lastSuccessAt: number | null;
  day: string;
  today: number;          // requests sent today (successful or not)
  minute: number[];       // timestamps of requests in the last 60 s
}
const health = new Map<string, Health>();
const fresh = (): Health => ({
  cooldownUntil: 0, consecutiveFailures: 0, lastError: null, lastErrorKind: null, lastErrorAt: null, lastSuccessAt: null,
  day: localDay(new Date()), today: 0, minute: [],
});
function h(id: string): Health {
  let x = health.get(id);
  if (!x) { x = fresh(); health.set(id, x); }
  const d = localDay(new Date());
  if (x.day !== d) { x.day = d; x.today = 0; }
  const cut = Date.now() - 60_000;
  while (x.minute.length && x.minute[0] < cut) x.minute.shift();
  return x;
}

/** Restore today's request counters after a restart. */
export async function loadProviderCounters() {
  const rows = await UsageLogModel.aggregate<{ _id: string; n: number }>([
    { $match: { createdAt: { $gte: startOfToday() }, keySource: { $ne: 'personal' } } }, { $group: { _id: '$providerId', n: { $sum: 1 } } },
  ]);
  for (const r of rows) h(r._id).today = r.n;
  const own = await UsageLogModel.aggregate<{ _id: { u: string; p: string }; n: number }>([
    { $match: { createdAt: { $gte: startOfToday() }, keySource: 'personal' } },
    { $group: { _id: { u: '$userId', p: '$providerId' }, n: { $sum: 1 } } },
  ]);
  for (const r of own) h(personalKey(r._id.u, r._id.p)).today = r.n;
}

/* ---------- a user's OWN key: tracked separately from the shared provider ---------- */
export const personalKey = (userId: string, providerId: string) => `user:${userId}:${providerId}`;

/** Can this user's own key take a request now? Same rules as a shared provider, with the key's own caps. */
export function personalKeyState(userId: string, providerId: string, caps: { dailyLimit: number | null; rpmLimit: number | null }): { state: 'online' | 'cooling' | 'quota'; reason: string; today: number } {
  const x = h(personalKey(userId, providerId));
  if (caps.dailyLimit && x.today >= caps.dailyLimit) return { state: 'quota', reason: `Daily cap of ${caps.dailyLimit} requests reached`, today: x.today };
  if (caps.rpmLimit && x.minute.length >= caps.rpmLimit) return { state: 'cooling', reason: `Per-minute cap of ${caps.rpmLimit} reached`, today: x.today };
  if (x.cooldownUntil > Date.now()) {
    const s = Math.ceil((x.cooldownUntil - Date.now()) / 1000);
    return { state: 'cooling', reason: `${x.lastErrorKind === 'rate_limit' ? 'Rate limited' : x.lastErrorKind === 'auth' ? 'Key rejected' : 'Repeated errors'} — resting ${s}s`, today: x.today };
  }
  return { state: 'online', reason: '', today: x.today };
}

/** Admin view of one user's own keys: requests today, remaining, last error. */
export function personalKeyHealth(userId: string, providerId: string, caps: { dailyLimit: number | null; rpmLimit: number | null }) {
  const x = h(personalKey(userId, providerId));
  const st = personalKeyState(userId, providerId, caps);
  return {
    status: st.state, statusReason: st.reason, requestsToday: x.today, requestsLastMinute: x.minute.length,
    remainingToday: caps.dailyLimit ? Math.max(0, caps.dailyLimit - x.today) : null,
    lastError: x.lastError, lastErrorKind: x.lastErrorKind,
    lastErrorAt: x.lastErrorAt ? new Date(x.lastErrorAt).toISOString() : null,
    lastSuccessAt: x.lastSuccessAt ? new Date(x.lastSuccessAt).toISOString() : null,
  };
}

export function noteProviderRequest(id: string) {
  const x = h(id);
  x.today += 1;
  x.minute.push(Date.now());
}

export type ErrorKind = 'rate_limit' | 'timeout' | 'auth' | 'server' | 'invalid_output' | 'network' | 'other';
export function classifyError(status?: number, message = ''): ErrorKind {
  if (status === 429) return 'rate_limit';
  if (status === 408 || /timed out/i.test(message)) return 'timeout';
  if (status === 401 || status === 403) return 'auth';
  if (status && status >= 500) return 'server';
  if (/fetch failed|network|ECONN|ENOTFOUND/i.test(message)) return 'network';
  return 'other';
}

export function noteProviderFailure(id: string, kind: ErrorKind, message: string, retryAfterMs?: number) {
  const x = h(id);
  x.consecutiveFailures += 1;
  x.lastError = message.slice(0, 300);
  x.lastErrorKind = kind;
  x.lastErrorAt = Date.now();
  let rest = 0;
  if (kind === 'rate_limit') rest = Math.min(Math.max(retryAfterMs ?? 60_000, 5_000), 15 * 60_000);
  else if (kind === 'auth') rest = 10 * 60_000;
  else if (x.consecutiveFailures >= 3) rest = 2 * 60_000;
  if (rest) x.cooldownUntil = Math.max(x.cooldownUntil, Date.now() + rest);
}

export function noteProviderSuccess(id: string) {
  const x = h(id);
  x.consecutiveFailures = 0;
  x.cooldownUntil = 0;
  x.lastSuccessAt = Date.now();
}

/** The admin saved new settings or a new key: give the provider a clean slate. */
export function resetProviderHealth(id: string) {
  const x = h(id);
  x.cooldownUntil = 0; x.consecutiveFailures = 0;
}

type State = 'online' | 'cooling' | 'quota' | 'disabled';
function state(id: ProviderId): { state: State; reason: string } {
  const rt = getRuntime(id);
  if (!rt || !isUsable(id)) return { state: 'disabled', reason: !rt?.key ? 'No API key' : 'Disabled by admin' };
  const x = h(id);
  if (rt.dailyLimit && x.today >= rt.dailyLimit) return { state: 'quota', reason: `Daily cap of ${rt.dailyLimit} requests reached` };
  if (rt.rpmLimit && x.minute.length >= rt.rpmLimit) return { state: 'cooling', reason: `Per-minute cap of ${rt.rpmLimit} reached` };
  if (x.cooldownUntil > Date.now()) {
    const s = Math.ceil((x.cooldownUntil - Date.now()) / 1000);
    return { state: 'cooling', reason: `${x.lastErrorKind === 'rate_limit' ? 'Rate limited' : x.lastErrorKind === 'auth' ? 'Key rejected' : 'Repeated errors'} — resting ${s}s` };
  }
  return { state: 'online', reason: '' };
}

/**
 * Order in which to try providers for one request.
 *  - 'priority': the given order (the user's primary first, then fallbacks).
 *  - 'balanced': spread load — the provider with the most spare daily capacity goes first.
 * Providers that are resting go last (still tried if everything else fails); disabled or capped ones are dropped.
 */
export function orderProviders(candidates: ProviderId[], strategy: 'balanced' | 'priority'): ProviderId[] {
  const usable = candidates.filter((id) => { const s = state(id).state; return s === 'online' || s === 'cooling'; });
  const online = usable.filter((id) => state(id).state === 'online');
  const resting = usable.filter((id) => state(id).state === 'cooling')
    .sort((a, b) => h(a).cooldownUntil - h(b).cooldownUntil);
  if (strategy === 'balanced') {
    // share of the daily capacity already used (no cap = treat as 1 000/day), ties keep the given order
    const load = (id: ProviderId) => h(id).today / (getRuntime(id)?.dailyLimit || 1000);
    online.sort((a, b) => load(a) - load(b) || candidates.indexOf(a) - candidates.indexOf(b));
  }
  return [...online, ...resting];
}

/** Admin view: status, today's requests and remaining quota for each provider. No keys. */
export function providerHealthList() {
  return PROVIDER_IDS.map((id) => {
    const rt = getRuntime(id);
    const x = h(id);
    const s = state(id);
    return {
      id, label: rt?.label ?? id, model: rt?.model ?? '', status: s.state, statusReason: s.reason,
      requestsToday: x.today, dailyLimit: rt?.dailyLimit ?? null, rpmLimit: rt?.rpmLimit ?? null,
      remainingToday: rt?.dailyLimit ? Math.max(0, rt.dailyLimit - x.today) : null,
      requestsLastMinute: x.minute.length,
      consecutiveFailures: x.consecutiveFailures,
      lastError: x.lastError, lastErrorKind: x.lastErrorKind,
      lastErrorAt: x.lastErrorAt ? new Date(x.lastErrorAt).toISOString() : null,
      lastSuccessAt: x.lastSuccessAt ? new Date(x.lastSuccessAt).toISOString() : null,
    };
  });
}

/** User view: just whether each provider is up — nothing about keys or other users. */
export function providerPublicStatus(ids: ProviderId[]) {
  return ids.map((id) => ({ id, label: getRuntime(id)?.label ?? id, status: state(id).state }));
}
