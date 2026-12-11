import type { GenerateOptions, Slide, SlideAction } from '@slidegenie/shared';
import { LAYOUTS } from '@slidegenie/shared';
import { JSON_ONLY, NO_FAKE_NUMBERS, styleLines } from './common.js';
import { BLOCK_GUIDE } from './slides.js';

export const ACTION_INSTRUCTIONS: Record<SlideAction, string> = {
  rewrite: 'Rewrite this slide so it is clearer and more engaging. Keep the same meaning and layout.',
  shorten: 'Shorten this slide: fewer and shorter bullets, cut filler words. Keep the key message.',
  expand: 'Expand this slide with more useful detail and explanation (stay within the text limits).',
  visual: 'Make this slide more visual: convert text into cards, a process, a timeline, stats or a chart where it fits, and add an image query.',
  layout: 'Change this slide to a different, better-suited layout and restructure the blocks for it.',
  regenerate: 'Regenerate this slide from scratch on the same topic with fresh wording.',
  translate: 'Translate all visible text and speaker notes of this slide into the target language. Keep the structure.',
  grammar: 'Fix grammar, spelling and punctuation only. Do not change meaning or structure.',
  'to-table': 'Turn the content of this slide into a comparison table (layout "comparison", one table block).',
  'to-chart': 'Turn this slide into a chart (layout "chart", one chart block) using ONLY numbers already on the slide. If there are no numbers, use a cards layout instead and say so in speakerNotes.',
  'to-timeline': 'Turn this slide into a timeline (layout "timeline", one timeline block).',
};

export function slideEditPrompt(args: {
  slide: Slide;
  action: SlideAction;
  extra?: string;
  targetLanguage?: string;
  options: Partial<GenerateOptions>;
  deckTitle: string;
  prevLayout?: string;
  nextLayout?: string;
}): string {
  const { slide, action, extra, targetLanguage, options, deckTitle, prevLayout, nextLayout } = args;
  return [
    `Deck: "${deckTitle}". Task: ${ACTION_INSTRUCTIONS[action]}`,
    action === 'translate' ? `Target language: ${targetLanguage || 'Hindi'}.` : '',
    action === 'layout' ? `Current layout: ${slide.layout}. Neighbouring layouts: ${prevLayout ?? '-'} / ${nextLayout ?? '-'}. Pick from: ${LAYOUTS.join(', ')}.` : '',
    extra ? `Additional instruction from the user: ${extra}` : '',
    styleLines({ ...options, language: action === 'translate' ? targetLanguage : options.language }),
    NO_FAKE_NUMBERS,
    BLOCK_GUIDE,
    'Return JSON: {"slides":[ <the one edited slide> ]}',
    JSON_ONLY,
    `--- CURRENT SLIDE ---\n${JSON.stringify(slide)}`,
  ].filter(Boolean).join('\n\n');
}
