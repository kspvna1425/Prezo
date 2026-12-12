import type { ProviderName, AITask } from '@slidegenie/shared';

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export interface ChatOptions {
  maxTokens?: number;
  temperature?: number;
  signal: AbortSignal;
  task: AITask;
  /** Structured hints, only used by the offline mock provider. */
  meta?: Record<string, unknown>;
  /** Admin "Test connection" with a key/model that is not saved yet. */
  override?: { key?: string; model?: string };
}

export interface Provider {
  name: ProviderName;
  label: string;
  model(): string;
  available(): boolean;
  chat(messages: ChatMessage[], opts: ChatOptions): Promise<string>;
}

export class ProviderError extends Error {
  constructor(message: string, public status?: number, public retryable = true, public retryAfterMs?: number) {
    super(message);
  }
}

export async function httpError(res: Response, provider: string): Promise<ProviderError> {
  let body = '';
  try { body = (await res.text()).slice(0, 300); } catch { /* ignore */ }
  const retryable = res.status === 429 || res.status >= 500 || res.status === 408;
  const ra = Number(res.headers.get('retry-after'));
  return new ProviderError(`${provider} HTTP ${res.status}: ${body}`, res.status, retryable, Number.isFinite(ra) ? ra * 1000 : undefined);
}
