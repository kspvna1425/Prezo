/**
 * AI provider configuration, managed by the admin and stored in the MongoDB api_configurations collection.
 * API keys are encrypted at rest and only decrypted here, on the server. Nothing in this file
 * ever returns a key to a route — routes get `hasKey` and the last 4 characters.
 */
import { config } from '../config.js';
import { ApiConfigModel } from '../db/models.js';
import { iso } from '../db/mongo.js';
import { decryptSecret, encryptSecret, last4 } from '../utils/crypto.js';
import { AppError, logger } from '../utils/logger.js';
import { PROVIDER_IDS, type ProviderId } from './userService.js';

export interface ProviderRuntime {
  id: ProviderId; label: string; key: string; model: string; baseUrl: string; enabled: boolean;
  defaultModel: string; defaultBaseUrl: string; dailyLimit: number | null; rpmLimit: number | null;
  keyLast4: string | null; lastTestAt: string | null; lastTestOk: boolean | null; lastTestMessage: string | null; updatedAt: string;
}

/** The fixed catalogue of the three supported providers (API Provider 1, 2 and 3). */
export const CATALOGUE: Record<ProviderId, { label: string; sortOrder: number; defaultModel: string; defaultBaseUrl: string }> = {
  openrouter: { label: 'OpenRouter', sortOrder: 1, defaultModel: 'google/gemma-4-31b-it:free', defaultBaseUrl: 'https://openrouter.ai/api/v1' },
  gemini: { label: 'Gemini', sortOrder: 2, defaultModel: 'gemini-3.5-flash-lite', defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta' },
  groq: { label: 'Groq', sortOrder: 3, defaultModel: 'openai/gpt-oss-120b', defaultBaseUrl: 'https://api.groq.com/openai/v1' },
};

const cache = new Map<ProviderId, ProviderRuntime>();

/** Make sure one configuration document exists per provider. */
async function ensureCatalogue() {
  for (const id of PROVIDER_IDS) {
    const c = CATALOGUE[id];
    await ApiConfigModel.updateOne(
      { _id: id },
      { $set: { label: c.label, sortOrder: c.sortOrder, defaultModel: c.defaultModel, defaultBaseUrl: c.defaultBaseUrl }, $setOnInsert: { model: c.defaultModel, enabled: false } },
      { upsert: true },
    );
  }
}

export async function loadProviderConfigs() {
  const rows = await ApiConfigModel.find().sort({ sortOrder: 1 }).lean();
  cache.clear();
  for (const r of rows) {
    const id = r._id as ProviderId;
    if (!PROVIDER_IDS.includes(id)) continue;
    const key = decryptSecret(r.apiKeyEncrypted ?? null);
    if (r.apiKeyEncrypted && !key) logger.warn(`${r.label} API key could not be decrypted (ENCRYPTION_KEY changed?). Re-enter it in Admin → AI Providers.`);
    cache.set(id, {
      id, label: r.label ?? id, key, model: r.model || r.defaultModel || '',
      baseUrl: (r.baseUrl || r.defaultBaseUrl || '').replace(/\/$/, ''),
      enabled: !!r.enabled, defaultModel: r.defaultModel ?? '', defaultBaseUrl: r.defaultBaseUrl ?? '',
      dailyLimit: r.dailyLimit ?? null, rpmLimit: r.rpmLimit ?? null,
      keyLast4: r.apiKeyLast4 ?? null, lastTestAt: r.lastTestAt ? iso(r.lastTestAt) : null,
      lastTestOk: r.lastTestOk ?? null, lastTestMessage: r.lastTestMessage ?? null, updatedAt: iso(r.updatedAt),
    });
  }
}

export function getRuntime(id: ProviderId): ProviderRuntime | undefined { return cache.get(id); }
export const isUsable = (id: ProviderId) => { const r = cache.get(id); return !!r && r.enabled && !!r.key; };

/** Safe view for the admin UI. */
export function listProviderConfigs() {
  return PROVIDER_IDS.map((id) => cache.get(id)).filter(Boolean).map((r, i) => ({
    id: r!.id, label: r!.label, slot: i + 1, model: r!.model, baseUrl: r!.baseUrl, enabled: r!.enabled,
    defaultModel: r!.defaultModel, defaultBaseUrl: r!.defaultBaseUrl, dailyLimit: r!.dailyLimit, rpmLimit: r!.rpmLimit,
    hasKey: !!r!.key, keyLast4: r!.keyLast4, usable: isUsable(r!.id),
    lastTestAt: r!.lastTestAt, lastTestOk: r!.lastTestOk, lastTestMessage: r!.lastTestMessage, updatedAt: r!.updatedAt,
  }));
}

export async function saveProviderConfig(id: ProviderId, input: {
  apiKey?: string; clearKey?: boolean; model?: string; baseUrl?: string | null; enabled?: boolean;
  dailyLimit?: number | null; rpmLimit?: number | null;
}, adminId: string | null) {
  const cur = cache.get(id);
  if (!cur) throw new AppError(404, 'Unknown provider.');
  const newKey = input.clearKey ? '' : input.apiKey?.trim() ? input.apiKey.trim() : cur.key;
  const enabled = input.enabled ?? cur.enabled;
  if (enabled && !newKey) throw new AppError(400, `Add an API key before enabling ${cur.label}.`);
  const model = input.model?.trim() || cur.model;
  // a new key or model makes the last "Test connection" result meaningless
  const keyChanged = newKey !== cur.key || model !== cur.model;
  const set: Record<string, unknown> = {
    apiKeyEncrypted: newKey ? encryptSecret(newKey) : null, apiKeyLast4: newKey ? last4(newKey) : null, model,
    baseUrl: input.baseUrl === null ? null : input.baseUrl?.trim() || (cur.baseUrl === cur.defaultBaseUrl ? null : cur.baseUrl),
    enabled, updatedBy: adminId,
  };
  if (input.dailyLimit !== undefined) set.dailyLimit = input.dailyLimit;
  if (input.rpmLimit !== undefined) set.rpmLimit = input.rpmLimit;
  if (keyChanged) Object.assign(set, { lastTestAt: null, lastTestOk: null, lastTestMessage: null });
  await ApiConfigModel.updateOne({ _id: id }, { $set: set });
  await loadProviderConfigs();
  return listProviderConfigs().find((p) => p.id === id)!;
}

/** First start: copy keys from server/.env into the database (encrypted), so existing setups keep working. */
export async function seedProvidersFromEnv() {
  await ensureCatalogue();
  await loadProviderConfigs();
  for (const id of PROVIDER_IDS) {
    const env = config.ai[id];
    const cur = cache.get(id);
    if (!cur || cur.key || !env.key) continue;
    await ApiConfigModel.updateOne({ _id: id }, {
      $set: { apiKeyEncrypted: encryptSecret(env.key), apiKeyLast4: last4(env.key), model: env.model || cur.model, enabled: true },
    });
    logger.info(`${cur.label}: API key imported from server/.env into the database (encrypted). Manage it in Admin → AI Providers.`);
  }
  await loadProviderConfigs();
}

export async function recordTest(id: ProviderId, ok: boolean, message: string) {
  await ApiConfigModel.updateOne({ _id: id }, { $set: { lastTestAt: new Date(), lastTestOk: ok, lastTestMessage: message.slice(0, 300) } });
  await loadProviderConfigs();
}

/** Models available to the given key, for the admin's model dropdown. Best-effort; free text is always allowed. */
export async function listModels(id: ProviderId, apiKey?: string): Promise<string[]> {
  const r = cache.get(id);
  if (!r) throw new AppError(404, 'Unknown provider.');
  const key = apiKey?.trim() || r.key;
  const signal = AbortSignal.timeout(15_000);
  try {
    if (id === 'gemini') {
      if (!key) return SUGGESTED[id];
      const res = await fetch(`${r.baseUrl}/models?pageSize=200`, { headers: { 'x-goog-api-key': key }, signal });
      if (!res.ok) return SUGGESTED[id];
      const j = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
      return (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, '')).sort();
    }
    // OpenRouter's model list is public; Groq needs the key
    if (id === 'groq' && !key) return SUGGESTED[id];
    const res = await fetch(`${r.baseUrl}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {}, signal });
    if (!res.ok) return SUGGESTED[id];
    const j = (await res.json()) as { data?: { id: string }[] };
    const ids = (j.data ?? []).map((m) => m.id).sort();
    // OpenRouter lists hundreds; show free ones first
    return id === 'openrouter' ? [...ids.filter((m) => m.endsWith(':free')), ...ids.filter((m) => !m.endsWith(':free'))] : ids;
  } catch {
    return SUGGESTED[id];
  }
}

/** Shown when the live model list cannot be fetched. Verified working on 2026-12-05; providers retire models often. */
export const SUGGESTED: Record<ProviderId, string[]> = {
  openrouter: ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'baidu/ernie-5.5-flash-preview:free', 'google/gemma-4-26b-a4b-it:free', 'deepseek/deepseek-v4.1-flash'],
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-lite-latest', 'gemini-flash-latest'],
  groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
};
