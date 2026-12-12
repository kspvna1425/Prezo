import { getRuntime, isUsable } from '../../services/providerConfigService.js';
import { type Provider, type ChatMessage, type ChatOptions, httpError, ProviderError } from './types.js';

export const geminiProvider: Provider = {
  name: 'gemini',
  label: 'Gemini',
  model: () => getRuntime('gemini')?.model ?? '',
  available: () => isUsable('gemini'),
  async chat(messages: ChatMessage[], opts: ChatOptions) {
    const r = getRuntime('gemini');
    if (!r) throw new ProviderError('Gemini is not configured', 400, false);
    const key = opts.override?.key || r.key;
    const model = opts.override?.model || r.model;
    const baseUrl = r.baseUrl;
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    const body = {
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: {
        temperature: opts.temperature ?? 0.6,
        maxOutputTokens: opts.maxTokens ?? 8192,
        responseMimeType: 'application/json',
      },
    };
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: opts.signal,
      });
    } catch (e) {
      throw new ProviderError(`Gemini network error: ${(e as Error).message}`);
    }
    if (!res.ok) throw await httpError(res, 'Gemini');
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
    if (!text) throw new ProviderError('Gemini returned an empty response', 502, false);
    return text;
  },
};
