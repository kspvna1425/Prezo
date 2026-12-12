import type { GenerateOptions } from '@slidegenie/shared';
import { getTemplate } from '../services/templates.js';

export const JSON_ONLY =
  'Respond with STRICT JSON only: no markdown fences, no comments, no text before or after the JSON. Use double quotes for all keys and strings.';

export const NO_FAKE_NUMBERS =
  'Never invent statistics, numbers, dates, quotes or personal details. Use numbers that appear in the source content or the profile. ' +
  'You may also use widely published figures you are highly confident about, but then name the source and year in the label (e.g. "UNESCO, 2023"). ' +
  'If you are not sure a number is real, use a qualitative point instead.';

export function styleLines(o: Partial<GenerateOptions>): string {
  const textRule =
    o.textAmount === 'Detailed'
      ? 'Text amount: Detailed — up to 8 bullets per slide, full sentences allowed.'
      : o.textAmount === 'Brief'
        ? 'Text amount: Brief — max 4 bullets per slide, max ~8 words per bullet.'
        : 'Text amount: Medium — max 6 bullets per slide, max ~12 words per bullet.';
  return [
    `Output type: ${o.outputType ?? 'Presentation'}.`,
    `Tone: ${o.tone ?? 'Professional'}.`,
    o.audience ? `Audience: ${o.audience}.` : '',
    `Language: write ALL visible text and speaker notes in ${o.language ?? 'English'}.` +
      (o.language === 'Hinglish' ? ' (Hinglish = Hindi written in Latin script mixed with English.)' : '') +
      (o.language === 'Hindi' ? ' Use Devanagari script.' : ''),
    textRule,
    '(Profile rules about text length override these limits.)',
    getTemplate(o.templateId) ? `Template style — ${getTemplate(o.templateId)!.name}: ${getTemplate(o.templateId)!.styleGuide}` : '',
    'Design: make it look like a designed deck, not text on slides — vary layouts so no two consecutive slides share one, use cards, stats, charts, timelines, tables and images where they fit the content.',
  ].filter(Boolean).join('\n');
}

export const SYSTEM_BASE =
  'You are PPTStudio, an expert presentation writer and information designer. You write clear, concise, well-structured content.';
