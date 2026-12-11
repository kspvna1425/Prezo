import { THEME_CATALOG, type Slide } from '@slidegenie/shared';
import { JSON_ONLY, NO_FAKE_NUMBERS } from './common.js';
import { BLOCK_GUIDE } from './slides.js';

export function chatPrompt(args: { message: string; deckTitle: string; themeId?: string; slides: Slide[]; history: { role: string; text: string }[] }): string {
  const compact = args.slides.map((s, i) => ({ index: i, ...s }));
  return [
    'You are the "Edit with AI" assistant inside a presentation editor.',
    'The user either (a) asks you to change the deck, or (b) asks a question.',
    'For changes, return a JSON patch. Slide indexes are 0-based. Operations:',
    '{"op":"updateSlide","index":2,"slide":{...full slide...}}',
    '{"op":"insertSlide","index":3,"slide":{...}}   (inserts BEFORE index; "after slide 3" in human 1-based numbering = index 3)',
    '{"op":"deleteSlide","index":4}',
    '{"op":"moveSlide","from":1,"to":5}',
    '{"op":"setTitle","title":"..."}',
    '{"op":"setTheme","themeId":"midnight"}   (change the look. Allowed themeIds: ' + THEME_CATALOG.map((t) => `${t.id} = ${t.mood}${t.dark ? ' [dark]' : ''}`).join('; ') + ')',
    'Change ONLY what the user asked for. Do not rewrite slides that the request does not affect. "Add 5 more slides" = 5 insertSlide ops; "change the theme" = one setTheme op and no slide changes.',
    'For language changes (e.g. "change the language to Hindi") translate every slide with updateSlide, keeping layouts and numbers.',
    'For deck-wide changes (e.g. "make it more formal") return updateSlide for every affected slide.',
    'For questions about the user (name, company, email…) answer ONLY from the personal data profile; use fixedAnswers word for word; if the profile does not contain it, say you do not have that information. Return an empty patch for questions.',
    NO_FAKE_NUMBERS,
    BLOCK_GUIDE,
    'Return JSON: {"reply":"short friendly message to the user","patch":[...ops]}',
    JSON_ONLY,
    args.history.length ? `--- RECENT CHAT ---\n${args.history.slice(-6).map((h) => `${h.role}: ${h.text}`).join('\n')}` : '',
    `--- DECK "${args.deckTitle}" (current themeId: ${args.themeId ?? 'unknown'}) ---\n${JSON.stringify(compact)}`,
    `--- USER MESSAGE ---\n${args.message}`,
  ].filter(Boolean).join('\n\n');
}
