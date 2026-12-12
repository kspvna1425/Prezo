import type { Analysis, GenerateOptions } from '@slidegenie/shared';
import { LAYOUTS } from '@slidegenie/shared';
import { JSON_ONLY, NO_FAKE_NUMBERS, styleLines } from './common.js';

export function outlinePrompt(args: {
  content: string;
  analysis: Analysis | null;
  options: Partial<GenerateOptions> & { slideCount: number };
  needsClosing: boolean;
}): string {
  const { content, analysis, options, needsClosing } = args;
  const n = options.slideCount;
  const modeLine =
    options.pasteMode === 'preserve'
      ? 'MODE: PRESERVE — keep the user\'s exact wording. Only split the text across slides; do not rewrite, add or remove content.'
      : options.pasteMode === 'condense'
        ? 'MODE: CONDENSE — summarize the content down to the essentials.'
        : 'MODE: GENERATE — rewrite and expand the content into a strong narrative.';
  return [
    `Create a presentation outline with EXACTLY ${n} slide entries — not ${n - 1}, not ${n + 1}. Count them.`,
    modeLine,
    styleLines(options),
    NO_FAKE_NUMBERS,
    `Allowed layouts: ${LAYOUTS.join(', ')}.`,
    n > 1 ? 'Slide 1 must use layout "title".' : '',
    needsClosing && n > 1
      ? `Slide ${n} must be a closing / thank-you slide (layout "closing") — the app will add the user's name and contact details to it.`
      : '',
    'Vary layouts: avoid the same layout twice in a row unless truly needed. Use "big-stat" or "chart" only when real numbers exist.',
    'Return JSON: {"slides":[{"slideNumber":1,"title":"string","keyBullets":["string"],"suggestedLayout":"layout","needsImage":true,"imageQuery":"2-4 word stock photo search"}]}',
    JSON_ONLY,
    analysis ? `--- AI ANALYSIS ---\n${JSON.stringify(analysis)}` : '',
    `--- SOURCE CONTENT ---\n${content.slice(0, 24000)}`,
  ].filter(Boolean).join('\n\n');
}
