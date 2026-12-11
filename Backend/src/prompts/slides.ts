import type { GenerateOptions, OutlineItem } from '@slidegenie/shared';
import { JSON_ONLY, NO_FAKE_NUMBERS, styleLines } from './common.js';

export const BLOCK_GUIDE = `Each slide: {"id":"","layout":"<layout>","title":"string","subtitle":"optional string","blocks":[...],"speakerNotes":"2-4 sentences the presenter can say","image":{"query":"stock photo search","url":"","alt":"short alt text","credit":""} or null}

Block types (use the exact "type" values):
- {"type":"paragraph","text":"..."}
- {"type":"bulletList","items":["..."]}
- {"type":"numberedList","items":["..."]}
- {"type":"quote","text":"...","author":"..."}
- {"type":"stat","value":"42%","label":"what it measures"}   (ONLY real numbers from the source/profile)
- {"type":"twoColumn","left":{"heading":"...","items":["..."]},"right":{"heading":"...","items":["..."]}}
- {"type":"table","headers":["..."],"rows":[["..."]]}   (comparison table)
- {"type":"timeline","steps":[{"label":"...","text":"..."}]}
- {"type":"process","steps":[{"label":"...","text":"..."}]}
- {"type":"cards","cards":[{"icon":"single emoji","title":"...","text":"..."}]}   (3-4 cards)
- {"type":"chart","chartType":"bar|line|pie","title":"...","labels":["..."],"values":[1,2]}   (ONLY real numbers)
- {"type":"callout","text":"...","tone":"info|success|warning"}

Layout → blocks guide:
title: subtitle + optional paragraph | section-header: subtitle only | title-bullets: bulletList |
image-left / image-right: paragraph or bulletList + image | full-bleed: short paragraph + image |
two-column: twoColumn | three-cards: cards | big-stat: 1-3 stat blocks | quote: quote |
timeline: timeline or process | comparison: table | chart: chart + optional paragraph | closing: paragraph`;

export function slidesPrompt(args: {
  items: OutlineItem[];
  total: number;
  options: Partial<GenerateOptions>;
  content: string;
  deckTitle: string;
}): string {
  const { items, total, options, content, deckTitle } = args;
  const preserve = options.pasteMode === 'preserve';
  return [
    `Write the full slides for these ${items.length} outline entries of the ${total}-slide deck "${deckTitle}".`,
    `Return EXACTLY ${items.length} slides in the same order, one per outline entry, keeping each entry's layout unless it clearly does not fit.`,
    preserve ? 'PRESERVE MODE: use the user\'s exact sentences from the source; do not rewrite them.' : '',
    styleLines(options),
    NO_FAKE_NUMBERS,
    'Always write speakerNotes. Use images only when needsImage is true (set image.url to "" — the app fills it).',
    BLOCK_GUIDE,
    'Return JSON: {"slides":[ ...slides ]}',
    JSON_ONLY,
    `--- OUTLINE ENTRIES ---\n${JSON.stringify(items)}`,
    `--- SOURCE CONTENT (for facts) ---\n${content.slice(0, 16000)}`,
  ].filter(Boolean).join('\n\n');
}
