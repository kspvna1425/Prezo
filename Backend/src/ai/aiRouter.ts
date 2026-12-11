/**
 * aiRouter — the ONLY way the app talks to AI models.
 *
 * Guarantees:
 *  - The PERSONAL DATA PROFILE block is injected at the top of the system prompt of EVERY call
 *    (it is built here, not by features, so it can never be forgotten).
 *  - The user may use the providers the admin assigned (admins: every enabled provider). Routing strategy
 *    (Admin → Settings): 'balanced' spreads requests over the providers with the most spare daily capacity;
 *    'priority' keeps the user's primary first, then their fallbacks.
 *  - Providers that are rate limited / failing rest for a while (see providerHealth.ts); capped ones are skipped.
 *  - The user's daily AI request limit (plan or admin override) is checked before any call.
 *  - 429 / 5xx / timeout (45 s) / network error  -> retry once (not on 429), then fall back to the next provider.
 *  - Invalid JSON or zod failure                 -> one "repair your JSON" follow-up, then fall back.
 *  - Every attempt (success or failure) is written to usage_logs with its latency.
 *  - Users can have their OWN API keys (set by the admin per user). Those are tried first, with their own
 *    daily / per-minute caps; then — unless the admin switched it off for that user — the shared keys.
 */
import type { ZodType, ZodTypeDef } from 'zod';
import type { AITask, ProviderName } from '@slidegenie/shared';
import { config } from '../config.js';
import { AppError, extractJson, logger, sleep } from '../utils/logger.js';
import { buildProfileBlock, repairPrompt, SYSTEM_BASE } from '../prompts/index.js';
import { getEffectiveProfile } from '../services/profileService.js';
import { assertAiQuota, recordUsage } from '../services/usageService.js';
import { getAssignments, getUserApiKeySecret, getUserApiKeySecrets, getUserById, recordUserKeyTest, PROVIDER_IDS, type ProviderId } from '../services/userService.js';
import { getRuntime, isUsable, recordTest } from '../services/providerConfigService.js';
import { classifyError, noteProviderFailure, noteProviderSuccess, orderProviders, personalKey, personalKeyState } from '../services/providerHealth.js';
import { getSettings } from '../services/plans.js';
import { groqProvider, openrouterProvider } from './providers/openaiCompat.js';
import { geminiProvider } from './providers/gemini.js';
import { mockProvider } from './providers/mock.js';
import { ProviderError, type ChatMessage, type Provider } from './providers/types.js';

export const PROVIDERS: Record<ProviderName, Provider> = {
  groq: groqProvider,
  gemini: geminiProvider,
  openrouter: openrouterProvider,
  mock: mockProvider,
};

export const DEFAULT_ORDER: Record<AITask, ProviderName[]> = {
  analysis: ['gemini', 'groq', 'openrouter'],
  outline: ['groq', 'gemini', 'openrouter'],
  slides: ['groq', 'gemini', 'openrouter'],
  edit: ['groq', 'gemini', 'openrouter'],
  chat: ['groq', 'gemini', 'openrouter'],
  askProfile: ['groq', 'gemini', 'openrouter'],
};

export interface AICallArgs<T> {
  task: AITask;
  userId: string;
  /** Per-deck "Use my personal data" toggle. The block is still sent (saying the profile is off). */
  useProfile: boolean;
  prompt: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: ZodType<T, ZodTypeDef, any>;
  /** Text used for keyword-scoring large profiles. Defaults to the prompt. */
  relevanceText?: string;
  extraSystem?: string;
  meta?: Record<string, unknown>;
  maxTokens?: number;
  temperature?: number;
}
export interface AIResult<T> {
  data: T;
  provider: ProviderName;
  providerLabel: string;
  model: string;
  attempts: string[];
}

/* ---------- debug prompt capture (dev only) ---------- */
export const debugPrompts: { at: string; userId: string; task: AITask; provider: string; system: string; user: string }[] = [];
function capture(userId: string, task: AITask, provider: string, messages: ChatMessage[]) {
  if (!config.ai.debugPrompts) return;
  debugPrompts.push({
    at: new Date().toISOString(), userId, task, provider,
    system: messages.find((m) => m.role === 'system')?.content ?? '',
    user: messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n---\n'),
  });
  if (debugPrompts.length > 50) debugPrompts.shift();
}

/** Providers this user may use, in the order to try them. Admins: every enabled provider. */
export async function providerOrder(userId: string, task: AITask): Promise<ProviderName[]> {
  const user = await getUserById(userId);
  let base: ProviderId[];
  if (user?.role === 'admin') base = DEFAULT_ORDER[task].filter((p): p is ProviderId => p !== 'mock');
  else base = (await getAssignments(userId)).map((a) => a.providerId);
  const { routingStrategy } = await getSettings();
  const order: ProviderName[] = orderProviders(base.filter((p) => isUsable(p)), routingStrategy);
  if (config.ai.mock) order.push('mock');
  return order;
}

/** One way to answer a request: a provider with either the user's own key or the shared (admin) key. */
export interface Route { name: ProviderName; source: 'personal' | 'shared'; key?: string; model: string }

/**
 * Routes for one request: the user's own keys first (online ones, then resting ones), then the shared providers
 * unless the admin turned shared keys off for this user. Own keys over their daily cap are skipped.
 */
export async function routesFor(userId: string, task: AITask): Promise<{ routes: Route[]; ownKeys: number; sharedAllowed: boolean }> {
  const user = await getUserById(userId);
  const own = user ? await getUserApiKeySecrets(userId) : [];
  const rank = (id: string) => { const i = DEFAULT_ORDER[task].indexOf(id as ProviderName); return i < 0 ? 9 : i; };
  const withState = own.map((k) => ({ k, st: personalKeyState(userId, k.providerId, k) })).filter((x) => x.st.state !== 'quota');
  const online = withState.filter((x) => x.st.state === 'online').sort((a, b) => a.st.today / (a.k.dailyLimit || 1000) - b.st.today / (b.k.dailyLimit || 1000) || rank(a.k.providerId) - rank(b.k.providerId));
  const resting = withState.filter((x) => x.st.state !== 'online');
  const routes: Route[] = [...online, ...resting].map(({ k }) => ({
    name: k.providerId, source: 'personal', key: k.key, model: k.model || getRuntime(k.providerId)?.model || '',
  }));
  const sharedAllowed = user?.role === 'admin' || user?.useSharedKeys !== false;
  if (sharedAllowed) for (const n of await providerOrder(userId, task)) routes.push({ name: n, source: 'shared', model: PROVIDERS[n].model() });
  return { routes, ownKeys: own.length, sharedAllowed };
}

async function callWithTimeout(p: Provider, messages: ChatMessage[], args: AICallArgs<unknown>, route?: Route): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), config.ai.timeoutMs);
  try {
    capture(args.userId, args.task, p.name, messages);
    return await p.chat(messages, {
      signal: ctrl.signal, task: args.task, meta: args.meta,
      maxTokens: args.maxTokens, temperature: args.temperature,
      override: route?.source === 'personal' ? { key: route.key, model: route.model } : undefined,
    });
  } catch (e) {
    if (ctrl.signal.aborted) throw new ProviderError(`${p.label} timed out after ${config.ai.timeoutMs / 1000}s`, 408, false);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function validate<T>(text: string, schema: ZodType<T, ZodTypeDef, any>): { ok: true; data: T } | { ok: false; error: string } {
  let raw: unknown;
  try { raw = extractJson(text); } catch (e) { return { ok: false, error: `Invalid JSON: ${(e as Error).message}` }; }
  const r = schema.safeParse(raw);
  if (r.success) return { ok: true, data: r.data };
  return {
    ok: false,
    error: r.error.issues.slice(0, 8).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; '),
  };
}

export async function buildSystemPrompt(args: Pick<AICallArgs<unknown>, 'userId' | 'useProfile' | 'relevanceText' | 'prompt' | 'extraSystem'>) {
  const profile = args.useProfile ? await getEffectiveProfile(args.userId) : null;
  const block = buildProfileBlock(profile, args.useProfile, args.relevanceText ?? args.prompt);
  // Profile block goes FIRST, at the top of the system prompt.
  return [block, SYSTEM_BASE, args.extraSystem ?? ''].filter(Boolean).join('\n\n');
}

export async function callAI<T>(args: AICallArgs<T>): Promise<AIResult<T>> {
  const user = await getUserById(args.userId);
  if (user) await assertAiQuota(user);
  const { routes, ownKeys, sharedAllowed } = await routesFor(args.userId, args.task);
  if (routes.length === 0) {
    throw new AppError(503, user?.role === 'admin'
      ? 'No AI provider is enabled. Add an API key and enable a provider in Admin → AI Providers.'
      : ownKeys && !sharedAllowed
        ? 'Your API keys have reached their limits for now. Please try again later or contact your administrator.'
        : 'No AI provider is available for your account right now. Please contact your administrator.');
  }
  const system = await buildSystemPrompt(args);
  const attempts: string[] = [];

  for (const route of routes) {
    const { name } = route;
    const p = PROVIDERS[name];
    const label = route.source === 'personal' ? `${p.label} (own key)` : p.label;
    const healthId = route.source === 'personal' ? personalKey(args.userId, name) : name;
    const model = route.model || p.model();
    const log = (e: { success: boolean; latencyMs?: number; error?: string; errorKind?: string }) =>
      void recordUsage({ userId: args.userId, provider: name, model, task: args.task, keySource: route.source, ...e });
    const base: ChatMessage[] = [{ role: 'system', content: system }, { role: 'user', content: args.prompt }];
    let text: string | null = null;

    // 1) call, retry once on transient errors
    for (let attempt = 1; attempt <= 2 && text === null; attempt++) {
      const t0 = Date.now();
      try {
        text = await callWithTimeout(p, base, args as AICallArgs<unknown>, route);
      } catch (e) {
        const err = e as ProviderError;
        const kind = classifyError(err.status, err.message);
        log({ success: false, latencyMs: Date.now() - t0, error: err.message, errorKind: kind });
        if (name !== 'mock') noteProviderFailure(healthId, kind, err.message, err.retryAfterMs);
        attempts.push(`${label} try ${attempt}: ${err.message.slice(0, 160)}`);
        logger.warn(`[aiRouter] ${args.task} ${label} attempt ${attempt} failed: ${err.message.slice(0, 200)}`);
        // 401/400 -> next provider; 429 -> the provider is resting, so use another one instead of waiting
        if (err.retryable === false || kind === 'rate_limit') break;
        if (attempt === 1) await sleep(Math.min(err.retryAfterMs ?? 1200, 3000));
      }
    }
    if (text === null) continue;

    // 2) validate; one repair follow-up; then fall back
    let v = validate(text, args.schema);
    if (!v.ok) {
      attempts.push(`${label}: invalid JSON (${v.error.slice(0, 120)}) → repair`);
      try {
        const repaired = await callWithTimeout(p, [...base, { role: 'assistant', content: text }, { role: 'user', content: repairPrompt(v.error) }], args as AICallArgs<unknown>, route);
        v = validate(repaired, args.schema);
      } catch (e) {
        attempts.push(`${label} repair failed: ${(e as Error).message.slice(0, 120)}`);
      }
    }
    if (!v.ok) {
      attempts.push(`${label}: still invalid after repair → falling back`);
      log({ success: false, error: 'invalid JSON after repair', errorKind: 'invalid_output' });
      logger.warn(`[aiRouter] ${args.task} ${label} invalid JSON after repair, falling back`);
      continue;
    }

    logger.info(`[aiRouter] ${args.task} answered by ${label} (${model})`);
    log({ success: true });
    if (name !== 'mock') noteProviderSuccess(healthId);
    return { data: v.data, provider: name, providerLabel: label, model, attempts };
  }

  throw new AppError(503,
    `All AI providers available to you (${[...new Set(routes.map((r) => PROVIDERS[r.name].label))].join(', ')}) are busy or failing right now. Please wait a minute and try again; if it keeps happening, contact your administrator.`,
    { attempts });
}

export function providerStatus() {
  return (Object.keys(PROVIDERS) as ProviderName[])
    .filter((n) => n !== 'mock' || config.ai.mock)
    .map((n) => ({ name: n, label: PROVIDERS[n].label, model: PROVIDERS[n].model(), configured: PROVIDERS[n].available() }));
}

/** Admin "Test connection": a tiny real request with the saved (or a not-yet-saved) key and model. */
export async function testProvider(id: ProviderId, override?: { key?: string; model?: string }) {
  const p = PROVIDERS[id];
  const rt = getRuntime(id);
  if (!override?.key && !rt?.key) return { ok: false, message: 'No API key saved yet.', latencyMs: 0, model: override?.model || rt?.model || '' };
  const model = override?.model || rt?.model || '';
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  let result: { ok: boolean; message: string };
  try {
    const text = await p.chat(
      [{ role: 'system', content: 'You are a connection test. Reply with JSON only.' }, { role: 'user', content: 'Reply with exactly {"ok":true}' }],
      { signal: ctrl.signal, task: 'chat', maxTokens: 1024, temperature: 0, override },
    );
    result = { ok: true, message: `Connected. ${model} replied: ${text.trim().slice(0, 60)}` };
  } catch (e) {
    const err = e as ProviderError;
    const why = ctrl.signal.aborted ? 'timed out after 25 s'
      : err.status === 401 || err.status === 403 ? 'the API key was rejected (401/403)'
      : err.status === 404 ? `model "${model}" was not found (404)`
      : err.status === 429 ? 'rate limited (429) — the key works but is over its limit right now'
      : err.message.slice(0, 200);
    result = { ok: false, message: `Failed: ${why}` };
  } finally { clearTimeout(timer); }
  // only remember the result for the saved configuration
  if (!override?.key) await recordTest(id, result.ok, result.message);
  return { ...result, latencyMs: Date.now() - t0, model };
}

/** Admin "Test" for one user's own key: the saved key, or a typed one that is not saved yet. */
export async function testUserKey(userId: string, id: ProviderId, override?: { key?: string; model?: string }) {
  const saved = await getUserApiKeySecret(userId, id);
  const key = override?.key || saved?.key;
  const model = override?.model ?? saved?.model ?? '';
  if (!key) return { ok: false, message: 'No API key saved for this user yet.', latencyMs: 0, model };
  const r = await testProvider(id, { key, model: model || getRuntime(id)?.model });
  if (!override?.key) {
    await recordUserKeyTest(userId, id, r.ok, r.message);
    if (r.ok) noteProviderSuccess(personalKey(userId, id));
  }
  return r;
}

export const ALL_PROVIDER_IDS = PROVIDER_IDS;
