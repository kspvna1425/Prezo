import {
  AnalysisSchema, OutlineSchema, SlidesBatchSchema, SlideSchema, ChatResponseSchema, AskProfileSchema, THEME_CATALOG,
  type Analysis, type Deck, type GenerateOptions, type OutlineItem, type Slide, type SlideAction, type DeckPatchOp,
} from '@slidegenie/shared';
import { callAI } from '../ai/aiRouter.js';
import { analysisPrompt, mergeAnalysisPrompt, outlinePrompt, slidesPrompt, slideEditPrompt, chatPrompt, askProfilePrompt } from '../prompts/index.js';
import { getEffectiveProfile, matchFixedAnswer, wantsClosingSlide } from './profileService.js';
import { enforceDeck, normalizeOutline, slideFromOutline, withId } from './deckService.js';
import { imageForSlide } from './imageService.js';
import { logger } from '../utils/logger.js';
import { getTemplate } from './templates.js';

const CHUNK = 10_000;
const BATCH = 5;

function chunkText(t: string, size = CHUNK): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < t.length) {
    let end = Math.min(t.length, i + size);
    if (end < t.length) {
      const para = t.lastIndexOf('\n\n', end);
      if (para > i + size * 0.5) end = para;
    }
    out.push(t.slice(i, end));
    i = end;
  }
  return out;
}

/* ---------------- STEP B: analysis ---------------- */
export async function analyzeContent(userId: string, content: string, sourceKind: string, options: GenerateOptions) {
  const base = { task: 'analysis' as const, userId, useProfile: options.useProfile, schema: AnalysisSchema, relevanceText: content.slice(0, 20000) };
  const providers: string[] = [];
  let analysis: Analysis;
  if (content.length <= CHUNK * 1.3) {
    const r = await callAI({ ...base, prompt: analysisPrompt(content, options, sourceKind), meta: { content, ...options } });
    analysis = r.data; providers.push(r.providerLabel);
  } else {
    const chunks = chunkText(content).slice(0, 12);
    const parts: Analysis[] = [];
    for (const [i, c] of chunks.entries()) {
      const r = await callAI({ ...base, prompt: analysisPrompt(c, options, `${sourceKind} (part ${i + 1} of ${chunks.length})`), meta: { content: c, ...options } });
      parts.push(r.data); providers.push(r.providerLabel);
    }
    const merged = await callAI({ ...base, prompt: mergeAnalysisPrompt(parts, options), meta: { content: content.slice(0, CHUNK), ...options } });
    analysis = merged.data; providers.push(merged.providerLabel);
  }
  return { analysis, provider: [...new Set(providers)].join(' + ') };
}

/* ---------------- STEP C: outline (EXACTLY N) ---------------- */
export async function buildOutline(userId: string, content: string, analysis: Analysis | null, options: GenerateOptions) {
  const profile = options.useProfile ? await getEffectiveProfile(userId) : null;
  const needsClosing = options.useProfile && wantsClosingSlide(profile);
  const n = options.slideCount;
  const r = await callAI({
    task: 'outline', userId, useProfile: options.useProfile, schema: OutlineSchema,
    prompt: outlinePrompt({ content, analysis, options, needsClosing }),
    relevanceText: content.slice(0, 20000),
    meta: { content, slideCount: n, needsClosing, title: analysis?.title },
  });
  let items = r.data.slides;
  if (items.length !== n) {
    logger.warn(`[outline] model returned ${items.length} entries, expected ${n}; asking again once`);
    try {
      const again = await callAI({
        task: 'outline', userId, useProfile: options.useProfile, schema: OutlineSchema,
        prompt: `${outlinePrompt({ content, analysis, options, needsClosing })}\n\nIMPORTANT: your previous answer had ${items.length} slides. It MUST have exactly ${n}.`,
        relevanceText: content.slice(0, 20000), meta: { content, slideCount: n, needsClosing, title: analysis?.title },
      });
      if (Math.abs(again.data.slides.length - n) < Math.abs(items.length - n)) items = again.data.slides;
    } catch { /* keep first */ }
  }
  const outline = normalizeOutline(items, n, needsClosing);
  // a custom / uploaded format fixes the layout of every position: apply it exactly (the AI only writes the content)
  const tpl = options.templateId?.startsWith('fmt_') ? getTemplate(options.templateId) : undefined;
  if (tpl?.slides.length) {
    const layouts = tpl.slides.map((sl) => sl.layout);
    outline.forEach((o, i) => {
      if (needsClosing && i === outline.length - 1) return; // the profile's closing slide stays
      const l = i === outline.length - 1 && layouts[layouts.length - 1] === 'closing' ? 'closing' : layouts[i];
      if (l && !(l === 'closing' && i !== outline.length - 1)) o.suggestedLayout = l;
    });
  }
  return { outline, provider: r.providerLabel };
}

/* ---------------- STEP D+E: slides, streamed in batches ---------------- */
export async function generateSlides(
  userId: string, deck: Deck, content: string,
  emit: (ev: { type: 'slide'; index: number; slide: Slide } | { type: 'provider'; batch: number; provider: string }) => void,
): Promise<Slide[]> {
  const opts = deck.options;
  const outline = deck.outline ?? [];
  const n = outline.length;
  const profile = opts.useProfile ? await getEffectiveProfile(userId) : null;
  const all: Slide[] = [];

  for (let start = 0, batchNo = 1; start < n; start += BATCH, batchNo++) {
    const items = outline.slice(start, start + BATCH);
    let got: Slide[] = [];
    try {
      const r = await callAI({
        task: 'slides', userId, useProfile: opts.useProfile, schema: SlidesBatchSchema,
        prompt: slidesPrompt({ items, total: n, options: opts, content, deckTitle: deck.title }),
        relevanceText: `${deck.title} ${items.map((i) => `${i.title} ${i.keyBullets.join(' ')}`).join(' ')}`,
        meta: { items, content }, maxTokens: 6000,
      });
      got = r.data.slides;
      emit({ type: 'provider', batch: batchNo, provider: r.providerLabel });
      deck.providerLog = [...(deck.providerLog ?? []), `slides batch ${batchNo}: ${r.providerLabel}`];
    } catch (e) {
      logger.warn(`[slides] batch ${batchNo} failed entirely: ${(e as Error).message}; using outline fallback`);
      if (start === 0 && n <= BATCH) throw e; // nothing generated at all -> surface the friendly error
    }
    // exactly one slide per outline entry
    const batchSlides = items.map((it, k) => {
      const s = got[k];
      if (!s) return slideFromOutline(it);
      const keepImage = opts.imageSource !== 'None' && (it.needsImage || s.image?.query);
      return withId({ ...s, image: keepImage ? (s.image ?? { query: it.imageQuery, url: '', alt: it.title, credit: '' }) : null });
    });

    // images (in parallel)
    if (opts.imageSource !== 'None') {
      await Promise.all(batchSlides.map(async (s, k) => {
        if (!s.image || s.image.url) return;
        const q = s.image.query || items[k].imageQuery || s.title;
        batchSlides[k] = { ...s, image: await imageForSlide(q, opts.imageSource, s.image.alt || s.title) };
      }));
    }

    all.push(...batchSlides);
    const enforced = enforceDeck(all, opts, profile, n);
    for (let i = start; i < all.length; i++) emit({ type: 'slide', index: i, slide: enforced[i] });
    all.splice(0, all.length, ...enforced);
  }
  return enforceDeck(all, opts, profile, n);
}

/* ---------------- per-slide AI actions ---------------- */
export async function editSlide(userId: string, deck: Deck, index: number, action: SlideAction, extra?: string, targetLanguage?: string) {
  const slide = deck.slides[index];
  const r = await callAI({
    task: 'edit', userId, useProfile: deck.options.useProfile, schema: SlidesBatchSchema,
    prompt: slideEditPrompt({
      slide, action, extra, targetLanguage, options: deck.options, deckTitle: deck.title,
      prevLayout: deck.slides[index - 1]?.layout, nextLayout: deck.slides[index + 1]?.layout,
    }),
    relevanceText: JSON.stringify(slide), meta: { slide, action },
  });
  let edited = r.data.slides[0] ?? slide;
  edited = { ...edited, id: slide.id };
  if (edited.image && !edited.image.url && deck.options.imageSource !== 'None') {
    edited.image = slide.image?.url ? slide.image : await imageForSlide(edited.image.query || edited.title, deck.options.imageSource, edited.title);
  }
  const profile = deck.options.useProfile ? await getEffectiveProfile(userId) : null;
  const tmp = [...deck.slides];
  tmp[index] = edited;
  const enforced = enforceDeck(tmp, deck.options, profile);
  return { slide: enforced[index], provider: r.providerLabel };
}

/* ---------------- global chat ---------------- */
export async function chatEdit(userId: string, deck: Deck, message: string, history: { role: string; text: string }[]) {
  const ignoreProfile = /ignore my profile/i.test(message);
  const useProfile = deck.options.useProfile && !ignoreProfile;
  const r = await callAI({
    task: 'chat', userId, useProfile, schema: ChatResponseSchema,
    prompt: chatPrompt({ message, deckTitle: deck.title, themeId: deck.themeId, slides: deck.slides, history }),
    relevanceText: message, meta: { message }, maxTokens: 8000,
  });
  let { reply } = r.data;
  // guarantee fixed answers word-for-word for questions about the user
  const exact = useProfile ? matchFixedAnswer(await getEffectiveProfile(userId), message) : null;
  if (exact) reply = exact;
  const patch: DeckPatchOp[] = r.data.patch.map((op) =>
    op.op === 'updateSlide' || op.op === 'insertSlide' ? { ...op, slide: withId({ ...op.slide, id: op.op === 'updateSlide' ? deck.slides[op.index]?.id ?? '' : '' }) } : op);
  return { reply, patch, provider: r.providerLabel };
}

export function applyPatch(slides: Slide[], patch: DeckPatchOp[]): { slides: Slide[]; title?: string; themeId?: string } {
  const out = [...slides];
  let title: string | undefined;
  let themeId: string | undefined;
  for (const op of patch) {
    if (op.op === 'updateSlide' && out[op.index]) out[op.index] = SlideSchema.parse(op.slide);
    else if (op.op === 'insertSlide') out.splice(Math.max(0, Math.min(op.index, out.length)), 0, withId(SlideSchema.parse(op.slide)));
    else if (op.op === 'deleteSlide' && out[op.index] && out.length > 1) out.splice(op.index, 1);
    else if (op.op === 'moveSlide' && out[op.from]) { const [s] = out.splice(op.from, 1); out.splice(Math.min(op.to, out.length), 0, s); }
    else if (op.op === 'setTitle') title = op.title;
    else if (op.op === 'setTheme' && THEME_CATALOG.some((t) => t.id === op.themeId)) themeId = op.themeId;
  }
  return { slides: out, title, themeId };
}

/* ---------------- Ask my profile ---------------- */
export async function askProfile(userId: string, question: string) {
  const r = await callAI({
    task: 'askProfile', userId, useProfile: true, schema: AskProfileSchema,
    prompt: askProfilePrompt(question), relevanceText: question, meta: { question }, temperature: 0,
  });
  const exact = matchFixedAnswer(await getEffectiveProfile(userId), question);
  // fixedAnswers are enforced word-for-word even if the model paraphrased
  if (exact && r.data.answer.trim() !== exact) return { answer: exact, source: 'fixedAnswers (exact)', provider: r.providerLabel, corrected: true };
  return { ...r.data, provider: r.providerLabel, corrected: false };
}

