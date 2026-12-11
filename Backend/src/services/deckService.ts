import { nanoid } from 'nanoid';
import type { Block, Deck, GenerateOptions, OutlineItem, Profile, Slide } from '@slidegenie/shared';
import { GenerateOptionsSchema } from '@slidegenie/shared';
import { PresentationModel } from '../db/models.js';
import { iso } from '../db/mongo.js';
import { AppError } from '../utils/logger.js';
import { bannedWords, wantsClosingSlide } from './profileService.js';

export type DeckDoc = Deck;

/* ---------------- MongoDB repository: presentations (slides embedded in order) ---------------- */
const FIELDS: (keyof Deck)[] = ['title', 'themeId', 'options', 'analysis', 'outline', 'brand', 'sourceText', 'shareId', 'views', 'providerLog', 'slides', 'updatedAt', 'createdAt'];

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
function toDeck(r: any): Deck {
  const slides = (r.slides ?? []) as Slide[];
  return {
    id: r._id, userId: r.userId, title: r.title, themeId: r.themeId, slides,
    options: GenerateOptionsSchema.parse({ slideCount: Math.max(1, slides.length || 1), ...(r.options ?? {}) }),
    analysis: r.analysis ?? null, outline: r.outline ?? [], brand: r.brand ?? null,
    sourceText: r.sourceText ?? undefined, shareId: r.shareId ?? null, views: r.views ?? 0,
    providerLog: r.providerLog ?? [], createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt),
  };
}

const toDate = (v: unknown) => (v ? new Date(String(v)) : new Date());

export const decks = () => ({
  async findOne(filter: { id?: string; shareId?: string }): Promise<Deck | null> {
    const q = filter.id ? { _id: filter.id } : filter.shareId ? { shareId: filter.shareId } : null;
    if (!q) return null;
    const r = await PresentationModel.findOne(q).lean();
    return r ? toDeck(r) : null;
  },
  async insert(d: Deck): Promise<Deck> {
    await PresentationModel.create({
      _id: d.id, userId: d.userId, title: d.title, themeId: d.themeId, templateId: d.options?.templateId || null,
      options: d.options ?? {}, analysis: d.analysis ?? null, outline: d.outline ?? [], brand: d.brand ?? null,
      sourceText: d.sourceText ?? null, shareId: d.shareId ?? null, views: d.views ?? 0, providerLog: d.providerLog ?? [],
      slides: d.slides, createdAt: toDate(d.createdAt), updatedAt: toDate(d.updatedAt),
    });
    return d;
  },
  async update(id: string, patch: Partial<Deck>): Promise<Deck | null> {
    const set: Record<string, unknown> = {};
    for (const k of FIELDS) {
      if (!(k in patch)) continue;
      const v = patch[k];
      set[k] = k === 'updatedAt' || k === 'createdAt' ? toDate(v) : v ?? null;
    }
    if (Object.keys(set).length) await PresentationModel.updateOne({ _id: id }, { $set: set });
    return this.findOne({ id });
  },
  async remove(id: string) {
    const r = await PresentationModel.deleteOne({ _id: id });
    return r.deletedCount > 0;
  },
});

/** Ownership is part of the query: a user can never load another user's presentation. */
export async function getOwnedDeck(userId: string, id: string): Promise<Deck> {
  const r = await PresentationModel.findOne({ _id: id, userId }).lean();
  if (!r) throw new AppError(404, 'Presentation not found.');
  return toDeck(r);
}

/** Dashboard cards: metadata + first slide only. */
export async function listDeckSummaries(userId: string, limit = 500) {
  const rows = await PresentationModel.aggregate([
    { $match: { userId } }, { $sort: { updatedAt: -1 } }, { $limit: limit },
    { $project: { title: 1, themeId: 1, templateId: 1, brand: 1, shareId: 1, views: 1, createdAt: 1, updatedAt: 1,
      slideCount: { $size: { $ifNull: ['$slides', []] } }, firstSlide: { $first: '$slides' } } },
  ]);
  return rows.map((r) => ({
    id: r._id, title: r.title, themeId: r.themeId, templateId: r.templateId ?? null, slideCount: r.slideCount,
    createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt), firstSlide: r.firstSlide ?? null,
    brand: r.brand ?? null, shareId: r.shareId ?? null, views: r.views ?? 0,
  }));
}

export function newDeck(userId: string, title: string, options?: Partial<GenerateOptions>, slides: Slide[] = []): Deck {
  const now = new Date().toISOString();
  return {
    id: nanoid(12), userId, title: title || 'Untitled presentation',
    themeId: options?.themeId ?? 'my-brand',
    slides: slides.map(withId),
    options: GenerateOptionsSchema.parse({ slideCount: Math.max(1, slides.length || 10), ...options }),
    analysis: null, outline: [], createdAt: now, updatedAt: now, shareId: null, views: 0, providerLog: [],
  };
}

export const withId = (s: Slide): Slide => ({ ...s, id: s.id && s.id.length > 4 ? s.id : nanoid(10) });

/* ---------------- exact slide count for outlines ---------------- */
export function fallbackOutlineItem(i: number, n: number, closing: boolean): OutlineItem {
  const last = i === n - 1;
  return {
    slideNumber: i + 1,
    title: last && closing ? 'Thank You' : `Key point ${i + 1}`,
    keyBullets: [],
    suggestedLayout: i === 0 && n > 1 ? 'title' : last && closing ? 'closing' : 'title-bullets',
    needsImage: false,
    imageQuery: '',
  };
}

export function normalizeOutline(items: OutlineItem[], n: number, closing: boolean): OutlineItem[] {
  let out = items.slice(0, n);
  // if too many came back and the model put the closing slide at the end, keep it at the end
  if (items.length > n && closing && items[items.length - 1].suggestedLayout === 'closing' && n > 1) {
    out = [...items.slice(0, n - 1), items[items.length - 1]];
  }
  while (out.length < n) out.push(fallbackOutlineItem(out.length, n, false));
  if (closing && n > 1 && out[n - 1].suggestedLayout !== 'closing') {
    out[n - 1] = { ...out[n - 1], suggestedLayout: 'closing', needsImage: false };
  }
  return out.map((it, i) => ({ ...it, slideNumber: i + 1 }));
}

/** Build a usable slide straight from an outline entry (last-resort fallback, never fails). */
export function slideFromOutline(it: OutlineItem): Slide {
  return withId({
    id: '', layout: it.suggestedLayout, title: it.title,
    subtitle: it.suggestedLayout === 'title' ? it.keyBullets[0] : undefined,
    blocks: it.keyBullets.length && it.suggestedLayout !== 'title' ? [{ type: 'bulletList', items: it.keyBullets }] : [],
    speakerNotes: it.keyBullets.join('. '),
    image: it.needsImage ? { query: it.imageQuery, url: '', alt: it.title, credit: '' } : null,
  });
}

/* ---------------- profile enforcement & quality rules ---------------- */
const SYNONYMS: Record<string, string> = { leverage: 'use', leveraging: 'using', leveraged: 'used', synergy: 'teamwork', utilize: 'use', utilise: 'use' };

function scrubText(t: string, banned: RegExp[], noMention: RegExp[]): string | null {
  for (const re of noMention) if (re.test(t)) return null; // drop text that mentions a forbidden item
  let out = t;
  for (const re of banned) out = out.replace(re, (w) => {
    const rep = SYNONYMS[w.toLowerCase()];
    if (!rep) return '';
    return w[0] === w[0].toUpperCase() ? rep[0].toUpperCase() + rep.slice(1) : rep;
  });
  return out.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1');
}

function scrubSlide(s: Slide, banned: RegExp[], noMention: RegExp[]): Slide {
  const st = (t: string | undefined) => (t == null ? t : scrubText(t, banned, noMention) ?? '');
  const arr = (a: string[]) => a.map((x) => scrubText(x, banned, noMention)).filter((x): x is string => x !== null && x.trim() !== '');
  const blocks: Block[] = s.blocks.map((b): Block => {
    switch (b.type) {
      case 'paragraph': case 'callout': return { ...b, text: st(b.text)! };
      case 'quote': return { ...b, text: st(b.text)!, author: st(b.author) };
      case 'bulletList': case 'numberedList': return { ...b, items: arr(b.items) };
      case 'stat': return { ...b, label: st(b.label)!, value: st(b.value)! };
      case 'twoColumn': return { ...b, left: { heading: st(b.left.heading)!, items: arr(b.left.items) }, right: { heading: st(b.right.heading)!, items: arr(b.right.items) } };
      case 'table': return { ...b, headers: b.headers.map((h) => st(h)!), rows: b.rows.map((r) => r.map((c) => st(c)!)) };
      case 'timeline': case 'process': return { ...b, steps: b.steps.map((x) => ({ label: st(x.label)!, text: st(x.text)! })) };
      case 'cards': return { ...b, cards: b.cards.map((c) => ({ ...c, title: st(c.title)!, text: st(c.text)! })) };
      case 'chart': return { ...b, title: st(b.title)!, labels: b.labels.map((l) => st(l)!) };
    }
  });
  return { ...s, title: st(s.title)!, subtitle: st(s.subtitle), speakerNotes: st(s.speakerNotes)!, blocks };
}

export function closingSlide(profile: Profile, existing?: Slide): Slide {
  const a = profile.aboutMe ?? {};
  const c = profile.contact ?? {};
  const contactItems = [
    c.email && `✉️ ${c.email}`, c.phone && `📞 ${c.phone}`, c.website && `🌐 ${c.website}`, c.linkedin && `💼 ${c.linkedin}`,
  ].filter(Boolean) as string[];
  const who = [a.name, a.role, a.company].filter(Boolean).join(' · ');
  return withId({
    id: existing?.id ?? '',
    layout: 'closing',
    title: existing?.title && /thank|धन्यवाद|shukriya|question/i.test(existing.title) ? existing.title : 'Thank You',
    subtitle: who || existing?.subtitle,
    blocks: [
      ...(profile.brand?.tagline ? [{ type: 'paragraph' as const, text: profile.brand.tagline }] : []),
      ...(contactItems.length ? [{ type: 'bulletList' as const, items: contactItems }] : []),
    ],
    speakerNotes: existing?.speakerNotes || `Thank the audience and share contact details${a.name ? ` for ${a.name}` : ''}. Invite questions.`,
    image: null,
    showLogo: !!profile.brand?.logoUrl,
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `total` = final deck size (pass it when enforcing a partial, streamed prefix). */
export function enforceDeck(slides: Slide[], opts: GenerateOptions, profile: Profile | null, total?: number): Slide[] {
  let out = slides.map(withId);
  const useProfile = opts.useProfile && !!profile;

  // 1) banned words + doNotMention (literal phrases)
  if (useProfile) {
    const banned = bannedWords(profile).map((w) => new RegExp(`\\b${escapeRe(w)}\\w*\\b`, 'gi'));
    const noMention = (profile!.doNotMention ?? []).filter((x) => x.trim().length > 2)
      .map((x) => new RegExp(`\\b${escapeRe(x.trim())}\\b`, 'i'));
    if (banned.length || noMention.length) out = out.map((s) => scrubSlide(s, banned, noMention));
  }

  // 2) concise text unless Detailed or profile rules talk about text length
  const rulesAboutLength = useProfile && (profile!.rules ?? []).some((r) => /bullet|detailed|long|words per/i.test(r));
  if (opts.textAmount !== 'Detailed' && !rulesAboutLength) {
    const max = opts.textAmount === 'Brief' ? 4 : 6;
    out = out.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.type === 'bulletList' || b.type === 'numberedList' ? { ...b, items: b.items.slice(0, max) } : b)) }));
  }

  // 3) closing slide with contact details + logo on title/closing
  const n = total ?? out.length;
  if (useProfile && wantsClosingSlide(profile) && n > 1 && out.length >= n) out[n - 1] = closingSlide(profile!, out[n - 1]);
  if (useProfile && profile!.brand?.logoUrl) {
    out = out.map((s, i) => ((i === 0 && s.layout === 'title') || s.layout === 'closing' ? { ...s, showLogo: true } : s));
  }

  // 4) layout variety: no identical image-left/right or title-bullets twice in a row
  for (let i = 1; i < out.length; i++) {
    if (out[i].layout !== out[i - 1].layout) continue;
    if (out[i].layout === 'image-left') out[i] = { ...out[i], layout: 'image-right' };
    else if (out[i].layout === 'image-right') out[i] = { ...out[i], layout: 'image-left' };
    else if (out[i].layout === 'title-bullets' && opts.imageSource !== 'None') {
      out[i] = { ...out[i], layout: 'image-right', image: out[i].image ?? { query: out[i].title, url: '', alt: out[i].title, credit: '' } };
    }
  }
  return out;
}

/** Public, profile-free copy for share links. */
export function publicDeck(d: Deck) {
  return {
    id: d.id, title: d.title, themeId: d.themeId, slides: d.slides, views: d.views ?? 0,
    brand: d.brand ?? null, updatedAt: d.updatedAt,
  };
}
