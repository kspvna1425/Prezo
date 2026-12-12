import { config } from '../../config.js';
import { getRuntime, isUsable } from '../../services/providerConfigService.js';
import { type Provider, type ChatMessage, type ChatOptions, httpError, ProviderError } from './types.js';

/** Groq and OpenRouter both speak the OpenAI chat-completions protocol. */
function makeOpenAICompat(name: 'groq' | 'openrouter', label: string): Provider {
  const rt = () => getRuntime(name);
  return {
    name,
    label,
    model: () => rt()?.model ?? '',
    available: () => isUsable(name),
    async chat(messages: ChatMessage[], opts: ChatOptions) {
      const r = rt();
      if (!r) throw new ProviderError(`${label} is not configured`, 400, false);
      const cfg = () => ({ key: opts.override?.key || r.key, model: opts.override?.model || r.model, baseUrl: r.baseUrl });
      const body: Record<string, unknown> = {
        model: cfg().model,
        messages,
        temperature: opts.temperature ?? 0.6,
        max_tokens: opts.maxTokens ?? 4096,
      };
      // JSON mode (Groq supports it; on OpenRouter free models support varies, so we only hint via prompt there)
      if (name === 'groq') body.response_format = { type: 'json_object' };
      // reasoning models spend output tokens on thinking; keep it short so the JSON fits
      if (name === 'groq' && /gpt-oss|qwen3|deepseek-r1/i.test(cfg().model)) body.reasoning_effort = 'low';
      // OpenRouter's unified reasoning switch (ignored by models that do not reason)
      if (name === 'openrouter') body.reasoning = { effort: 'low', exclude: true };
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg().key}`,
      };
      if (name === 'openrouter') {
        headers['HTTP-Referer'] = config.publicAppUrl;
        headers['X-Title'] = 'PPTStudio';
      }
      let res: Response;
      try {
        res = await fetch(`${cfg().baseUrl}/chat/completions`, {
          method: 'POST', headers, body: JSON.stringify(body), signal: opts.signal,
        });
      } catch (e) {
        throw new ProviderError(`${label} network error: ${(e as Error).message}`);
      }
      if (!res.ok) throw await httpError(res, label);
      const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = json.choices?.[0]?.message?.content;
      // empty = the model used its whole budget (e.g. on reasoning); retrying the same call rarely helps
      if (!text) throw new ProviderError(`${label} returned an empty response`, 502, false);
      return text;
    },
  };
}

export const groqProvider = makeOpenAICompat('groq', 'Groq');
export const openrouterProvider = makeOpenAICompat('openrouter', 'OpenRouter');
