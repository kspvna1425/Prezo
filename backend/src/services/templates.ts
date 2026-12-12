import type { BrandSnapshot, Slide } from '@slidegenie/shared';
import { nanoid } from 'nanoid';
import { TemplateModel } from '../db/models.js';
import { AppError } from '../utils/logger.js';
import { catalogTemplates, CATEGORY_ORDER } from './templateCatalog.js';

/**
 * The 12 hand-made presentation templates (templateCatalog.ts adds the rest: 10 per category). Each has its own theme (colours + typography), a preferred layout
 * rhythm and a style guide that is added to the AI prompts when the user picks it. Starter slides use
 * [bracketed] placeholders — no invented numbers. Seeded into the `templates` table on start-up.
 */
export interface Template {
  id: string; name: string; category: string; description: string; emoji: string; themeId: string;
  styleGuide: string; slides: Slide[];
  /** Formats only: colours/fonts used with the "my-brand" theme. */
  brand?: BrandSnapshot | null;
}

const s = (layout: Slide['layout'], title: string, blocks: Slide['blocks'] = [], extra: Partial<Slide> = {}): Slide => ({
  id: '', layout, title, blocks, speakerNotes: extra.speakerNotes ?? `Talk through: ${title}.`, image: null, ...extra,
});
const bullets = (...items: string[]) => [{ type: 'bulletList' as const, items }];
const img = (query: string) => ({ image: { query, url: '', alt: query, credit: '' } });
const cards = (...c: [string, string, string][]) => [{ type: 'cards' as const, cards: c.map(([icon, title, text]) => ({ icon, title, text })) }];
const steps = (type: 'timeline' | 'process', ...st: [string, string][]) => [{ type, steps: st.map(([label, text]) => ({ label, text })) }];

const HANDMADE: Template[] = [
  {
    id: 'business', name: 'Business Presentation', category: 'Business', emoji: '💼', themeId: 'corporate',
    description: 'Clear agenda, findings and recommendations for any business meeting',
    styleGuide: 'Business presentation: agenda early, one key message per slide, recommendations and next steps at the end. Favour title-bullets, two-column, big-stat, chart and comparison layouts. Confident, plain business English.',
    slides: [
      s('title', '[Presentation title]', [], { subtitle: '[Team / meeting · date]' }),
      s('title-bullets', 'Agenda', [{ type: 'numberedList', items: ['[Context]', '[Findings]', '[Recommendation]', '[Next steps]'] }]),
      s('two-column', 'Where we are', [{ type: 'twoColumn', left: { heading: 'Working well', items: ['[Point]', '[Point]'] }, right: { heading: 'Needs attention', items: ['[Point]', '[Point]'] } }]),
      s('big-stat', 'Key numbers', [{ type: 'stat', value: '[Number]', label: '[What it measures]' }, { type: 'stat', value: '[Number]', label: '[What it measures]' }]),
      s('title-bullets', 'Recommendation', bullets('[What we should do]', '[Why]', '[Expected result]')),
      s('closing', 'Next steps', [{ type: 'paragraph', text: '[Owner · action · date]' }]),
    ],
  },
  {
    id: 'corporate-pitch', name: 'Corporate Pitch Deck', category: 'Business', emoji: '🏛️', themeId: 'executive',
    description: 'Boardroom-ready pitch for partners, clients or leadership',
    styleGuide: 'Corporate pitch deck for senior decision makers: executive summary first, value proposition, proof, commercial model, the ask. Formal, concise, outcome-focused. Favour big-stat, three-cards, comparison and timeline layouts.',
    slides: [
      s('title', '[Proposal name]', [], { subtitle: '[Prepared for · company]' }),
      s('title-bullets', 'Executive summary', bullets('[The opportunity]', '[Our proposal]', '[Expected value]')),
      s('three-cards', 'Why us', cards(['🏆', '[Strength]', '[Evidence]'], ['🤝', '[Strength]', '[Evidence]'], ['📈', '[Strength]', '[Evidence]'])),
      s('comparison', 'Options considered', [{ type: 'table', headers: ['', 'Option A', 'Option B'], rows: [['[Cost]', '[ ]', '[ ]'], ['[Time]', '[ ]', '[ ]']] }]),
      s('timeline', 'Implementation', steps('timeline', ['[Q1]', '[Phase]'], ['[Q2]', '[Phase]'], ['[Q3]', '[Phase]'])),
      s('closing', 'Decision requested', [{ type: 'paragraph', text: '[What we need approved, by when]' }]),
    ],
  },
  {
    id: 'education', name: 'Education Presentation', category: 'Education', emoji: '🎓', themeId: 'chalk',
    description: 'Lessons and lectures: objectives, concepts, examples, recap and quiz',
    styleGuide: 'Educational presentation for learners: start with learning objectives, explain one concept per slide in simple language, use examples and analogies, add a process or timeline where steps exist, end with a recap and 3 quiz questions. Favour title-bullets, image-right, process/timeline, three-cards and quote layouts.',
    slides: [
      s('title', '[Lesson title]', [], { subtitle: '[Class · subject]' }),
      s('title-bullets', 'Learning objectives', bullets('[Students will be able to…]', '[…]', '[…]')),
      s('image-right', '[Key concept]', bullets('[Simple explanation]', '[Example]'), img('classroom learning')),
      s('timeline', 'Step by step', steps('process', ['1', '[Step]'], ['2', '[Step]'], ['3', '[Step]'])),
      s('three-cards', 'Recap', cards(['💡', '[Idea]', '[One line]'], ['🔍', '[Idea]', '[One line]'], ['✅', '[Idea]', '[One line]'])),
      s('closing', 'Quick quiz', [{ type: 'numberedList', items: ['[Question 1]', '[Question 2]', '[Question 3]'] }]),
    ],
  },
  {
    id: 'marketing', name: 'Marketing Presentation', category: 'Marketing', emoji: '📣', themeId: 'vibrant',
    description: 'Campaigns, launches and go-to-market plans with bold visuals',
    styleGuide: 'Marketing presentation: energetic and audience-focused. Cover audience/personas, insight, campaign idea, channels, timeline, KPIs. Short punchy headlines, image-heavy. Favour full-bleed, image-left/right, three-cards, big-stat and timeline layouts.',
    slides: [
      s('title', '[Campaign name]', [], { subtitle: '[Tagline]' }),
      s('full-bleed', 'The big idea', [{ type: 'paragraph', text: '[One-sentence campaign idea]' }], img('creative marketing campaign')),
      s('three-cards', 'Who we are talking to', cards(['🎯', '[Persona]', '[Need]'], ['🧑‍💻', '[Persona]', '[Need]'], ['👩‍👧', '[Persona]', '[Need]'])),
      s('image-left', 'Channels', bullets('[Channel and role]', '[Channel and role]', '[Channel and role]'), img('social media marketing')),
      s('big-stat', 'Targets', [{ type: 'stat', value: '[Target]', label: '[KPI]' }, { type: 'stat', value: '[Target]', label: '[KPI]' }]),
      s('closing', "Let's launch", [{ type: 'paragraph', text: '[Call to action]' }]),
    ],
  },
  {
    id: 'startup-pitch', name: 'Startup Pitch Deck', category: 'Startup', emoji: '🚀', themeId: 'aurora',
    description: 'Problem → solution → market → traction → team → the ask',
    styleGuide: 'Investor pitch deck (YC/Sequoia style): problem, solution, why now, market size, product, business model, traction, competition, team, the ask. One idea per slide, bold short headlines. Favour big-stat, three-cards, comparison, chart and timeline layouts.',
    slides: [
      s('title', '[Company name]', [], { subtitle: '[One-line description of what you do]' }),
      s('title-bullets', 'The problem', bullets('[Who has the problem]', '[What it costs them today]', '[Why existing options fail]')),
      s('image-right', 'Our solution', bullets('[What the product does]', '[Key benefit 1]', '[Key benefit 2]'), img('startup product team')),
      s('big-stat', 'Market', [{ type: 'stat', value: '[TAM]', label: 'Total addressable market' }, { type: 'stat', value: '[SAM]', label: 'Serviceable market' }]),
      s('comparison', 'Competition', [{ type: 'table', headers: ['', 'Us', '[Competitor A]', '[Competitor B]'], rows: [['[Feature]', '✓', '✗', '✓'], ['[Feature]', '✓', '✓', '✗']] }]),
      s('closing', 'The ask', [{ type: 'paragraph', text: '[How much you are raising and what it will achieve]' }]),
    ],
  },
  {
    id: 'technology', name: 'Technology Presentation', category: 'Technology', emoji: '🖥️', themeId: 'midnight',
    description: 'Architecture, product and engineering talks',
    styleGuide: 'Technology presentation for a technical audience: problem, architecture/how it works, key components, process flows, performance, roadmap. Precise terminology, diagrams over prose. Favour process/timeline, three-cards, two-column, comparison and chart layouts.',
    slides: [
      s('title', '[Technology / system name]', [], { subtitle: '[Talk subtitle]' }),
      s('title-bullets', 'The challenge', bullets('[Technical problem]', '[Constraints]', '[Goals]')),
      s('timeline', 'How it works', steps('process', ['Input', '[Describe]'], ['Process', '[Describe]'], ['Output', '[Describe]'])),
      s('three-cards', 'Core components', cards(['🧩', '[Component]', '[Role]'], ['⚙️', '[Component]', '[Role]'], ['🔐', '[Component]', '[Role]'])),
      s('two-column', 'Trade-offs', [{ type: 'twoColumn', left: { heading: 'Benefits', items: ['[ ]', '[ ]'] }, right: { heading: 'Costs', items: ['[ ]', '[ ]'] } }]),
      s('closing', 'Roadmap & questions', [{ type: 'paragraph', text: '[What comes next]' }]),
    ],
  },
  {
    id: 'minimal', name: 'Minimal Professional', category: 'Professional', emoji: '◻️', themeId: 'minimal',
    description: 'Lots of white space, strong typography, one idea per slide',
    styleGuide: 'Minimal professional style: very little text, one strong statement per slide, generous white space. Max 3 bullets per slide. Prefer section-header, quote, big-stat and title-bullets layouts; avoid decorative cards.',
    slides: [
      s('title', '[Title]', [], { subtitle: '[Subtitle]' }),
      s('section-header', '[Section one]', [], { subtitle: '[One line]' }),
      s('title-bullets', '[Key point]', bullets('[Short line]', '[Short line]', '[Short line]')),
      s('quote', '[Quote]', [{ type: 'quote', text: '[A memorable line]', author: '[Author]' }]),
      s('closing', 'Thank you', [{ type: 'paragraph', text: '[Contact]' }]),
    ],
  },
  {
    id: 'creative', name: 'Creative Modern', category: 'Creative', emoji: '🎨', themeId: 'sunset',
    description: 'Expressive, story-driven slides with big images and bold type',
    styleGuide: 'Creative modern style: tell a story, use evocative headlines, big images and few words. Mix full-bleed, image-left, image-right, quote and three-cards layouts so consecutive slides look different.',
    slides: [
      s('title', '[Story title]', [], { subtitle: '[Hook]' }),
      s('full-bleed', '[Opening scene]', [{ type: 'paragraph', text: '[One evocative sentence]' }], img('creative studio colorful')),
      s('image-left', '[The idea]', [{ type: 'paragraph', text: '[Describe the idea]' }], img('abstract art')),
      s('quote', '[Inspiration]', [{ type: 'quote', text: '[Quote]', author: '[Author]' }]),
      s('closing', '[Final thought]', [{ type: 'paragraph', text: '[Call to action]' }]),
    ],
  },
  {
    id: 'dark-premium', name: 'Dark Premium', category: 'Premium', emoji: '🖤', themeId: 'onyx',
    description: 'Luxury black-and-gold look for high-stakes presentations',
    styleGuide: 'Dark premium style: elegant, confident and exclusive. Short refined headlines, generous spacing, few strong numbers. Favour big-stat, quote, image-right, section-header and three-cards layouts.',
    slides: [
      s('title', '[Title]', [], { subtitle: '[Exclusive subtitle]' }),
      s('section-header', '[Chapter]', [], { subtitle: '[One line]' }),
      s('big-stat', '[Headline result]', [{ type: 'stat', value: '[Number]', label: '[Meaning]' }]),
      s('image-right', '[Feature]', bullets('[Point]', '[Point]'), img('luxury dark elegant')),
      s('closing', '[Closing line]', [{ type: 'paragraph', text: '[Contact]' }]),
    ],
  },
  {
    id: 'portfolio', name: 'Portfolio Presentation', category: 'Personal', emoji: '🗂️', themeId: 'paper',
    description: 'Show who you are, your skills and your best work',
    styleGuide: 'Portfolio presentation: about me, skills, selected projects (one per slide with problem → what I did → result), testimonials, contact. Personal and warm, first person. Favour image-left/right, three-cards, quote and timeline layouts.',
    slides: [
      s('title', '[Your name]', [], { subtitle: '[Role · speciality]' }),
      s('image-left', 'About me', [{ type: 'paragraph', text: '[Two sentences about you]' }], img('designer portrait workspace')),
      s('three-cards', 'What I do', cards(['✏️', '[Skill]', '[Detail]'], ['📐', '[Skill]', '[Detail]'], ['🚀', '[Skill]', '[Detail]'])),
      s('image-right', '[Project name]', bullets('[Problem]', '[What I did]', '[Result]'), img('project showcase')),
      s('closing', "Let's work together", [{ type: 'paragraph', text: '[Email · website]' }]),
    ],
  },
  {
    id: 'project-report', name: 'Project Report', category: 'Report', emoji: '📋', themeId: 'slate',
    description: 'Status, milestones, metrics, risks and next steps',
    styleGuide: 'Project report: status summary (on track / at risk), milestones timeline, metrics with charts, risks & mitigations table, decisions needed, next steps. Factual and scannable. Favour big-stat, timeline, chart, comparison and title-bullets layouts.',
    slides: [
      s('title', '[Project name] — status report', [], { subtitle: '[Reporting period]' }),
      s('big-stat', 'Summary', [{ type: 'stat', value: '[On track]', label: 'Overall status' }, { type: 'stat', value: '[x%]', label: 'Complete' }]),
      s('timeline', 'Milestones', steps('timeline', ['[Date]', '[Done]'], ['[Date]', '[In progress]'], ['[Date]', '[Next]'])),
      s('comparison', 'Risks', [{ type: 'table', headers: ['Risk', 'Impact', 'Mitigation'], rows: [['[Risk]', '[High]', '[Plan]']] }]),
      s('closing', 'Next steps', bullets('[Action · owner · date]', '[Action · owner · date]')),
    ],
  },
  {
    id: 'sales', name: 'Sales Presentation', category: 'Sales', emoji: '🤝', themeId: 'ocean',
    description: 'Client needs, your solution, proof, pricing and next steps',
    styleGuide: 'Sales presentation: customer pain first, then solution, benefits (not features), proof/case study, pricing or packages, objections, clear next step. Persuasive and customer-centred ("you"). Favour three-cards, comparison, big-stat, quote and image-right layouts.',
    slides: [
      s('title', '[Solution] for [Client]', [], { subtitle: '[Date · presenter]' }),
      s('title-bullets', 'What we heard', bullets('[Client need]', '[Client need]', '[Client need]')),
      s('three-cards', 'How we help', cards(['⚡', '[Benefit]', '[How]'], ['💰', '[Benefit]', '[How]'], ['🛡️', '[Benefit]', '[How]'])),
      s('quote', 'Customer story', [{ type: 'quote', text: '[Testimonial]', author: '[Customer]' }]),
      s('comparison', 'Packages', [{ type: 'table', headers: ['', 'Basic', 'Pro'], rows: [['[Feature]', '✓', '✓'], ['Price', '[ ]', '[ ]']] }]),
      s('closing', 'Next steps', [{ type: 'paragraph', text: '[Proposed next step and date]' }]),
    ],
  },
];

/** Every built-in template, grouped by category (hand-made ones first in each category). */
/**
 * Canva-style redesign: every built-in template now uses one of the decorated premium themes
 * (organic blobs, bold geometry, modern arches, retro waves, …). The older plain themes stay available in the editor.
 */
const CANVA_LOOK: Record<string, string> = {
  corporate: 'pro-diagonal', executive: 'editorial-frame', minimal: 'editorial-frame', onyx: 'editorial-frame',
  slate: 'tech-grid', midnight: 'tech-grid', neon: 'tech-grid', aurora: 'gradient-glass', royal: 'gradient-glass',
  sand: 'modern-arch', paper: 'modern-arch', forest: 'eco-leaf', chalk: 'playful-doodle',
  vibrant: 'bold-geo', sunset: 'retro-waves', ocean: 'pastel-blobs', rose: 'pastel-blobs',
};

export const TEMPLATES: Template[] = [...HANDMADE, ...catalogTemplates()]
  .map((t) => ({ ...t, themeId: CANVA_LOOK[t.themeId] ?? t.themeId }))
  .map((t, i) => ({ t, i }))
  .sort((a, b) => (CATEGORY_ORDER.indexOf(a.t.category) - CATEGORY_ORDER.indexOf(b.t.category)) || a.i - b.i)
  .map(({ t }) => t);

/* ───────────── Custom formats: saved by an admin (optionally shared with every client) or by a client ───────────── */

export interface Format extends Template { ownerId: string; ownerName: string; shared: boolean; createdAt: string; source: 'deck' | 'upload' }
/** In memory so prompt building can look a format up synchronously; loaded on start-up, kept in step on save/delete. */
const formats = new Map<string, Format>();

/**
 * Template tiers:
 *  - 'free':     the basic templates, open to everyone (including the free trial)
 *  - 'premium':  the rest of the library — any active paid plan (Go, Plus, Pro, Business)
 *  - 'advanced': the 'Premium' category — the ₹599 Business plan only
 */
export type TemplateTier = 'free' | 'premium' | 'advanced';
export const FREE_TEMPLATE_IDS = new Set(['business', 'education', 'marketing', 'startup-pitch', 'technology', 'minimal', 'creative', 'portfolio', 'project-report', 'sales']);
/** Tier of a built-in template; custom formats (and unknown ids) return null = no plan lock. */
export function templateTier(id?: string | null): TemplateTier | null {
  const t = id ? TEMPLATES.find((x) => x.id === id) : undefined;
  if (!t) return null;
  if (t.category === 'Premium') return 'advanced';
  return FREE_TEMPLATE_IDS.has(t.id) ? 'free' : 'premium';
}
/** Throws a clear 403 when the user's plan does not include this template. */
export function assertTemplateAllowed(id: string | null | undefined, lim: { premiumTemplates: boolean; advancedTemplates: boolean }) {
  const tier = templateTier(id);
  if (tier === 'advanced' && !lim.advancedTemplates) {
    throw new AppError(403, 'This advanced premium template is part of the ₹599 Business plan. Choose another template or upgrade your plan.', { code: 'plan', need: 'business' });
  }
  if (tier === 'premium' && !lim.premiumTemplates) {
    throw new AppError(403, 'This premium template is for paid plans. On the free trial you can use the basic templates — upgrade to unlock the full library.', { code: 'plan', need: 'paid' });
  }
}

/** Advanced premium templates (the 'Premium' category) are part of the ₹599 Business plan. */
export const isAdvancedTemplate = (id?: string | null) => !!id && TEMPLATES.some((t) => t.id === id && t.category === 'Premium');

/** Built-in template or custom format. No access check: callers check canUseTemplate first. */
export const getTemplate = (id?: string | null): Template | undefined =>
  (id ? TEMPLATES.find((t) => t.id === id) ?? formats.get(id) : undefined);

/** Built-in templates are open to everyone; a format only to its owner, or to everyone when an admin shared it. */
export function canUseTemplate(userId: string, id?: string | null) {
  if (!id) return true;
  if (TEMPLATES.some((t) => t.id === id)) return true;
  const f = formats.get(id);
  return !!f && (f.ownerId === userId || f.shared);
}

/** Keep the templates collection in step with the code (upsert + deactivate removed ones). */
export async function seedTemplates() {
  for (const [i, t] of TEMPLATES.entries()) {
    await TemplateModel.updateOne({ _id: t.id }, {
      $set: { name: t.name, category: t.category, description: t.description, emoji: t.emoji, themeId: t.themeId, styleGuide: t.styleGuide, slides: t.slides, sortOrder: i, isActive: true },
    }, { upsert: true });
  }
  await TemplateModel.updateMany({ _id: { $nin: TEMPLATES.map((t) => t.id) }, custom: { $ne: true } }, { $set: { isActive: false } });
  formats.clear();
  for (const r of await TemplateModel.find({ custom: true, isActive: true }).lean()) formats.set(String(r._id), docToFormat(r));
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
function docToFormat(r: any): Format {
  return {
    id: String(r._id), name: r.name, category: 'My Formats', description: r.description ?? '', emoji: r.emoji ?? '🧩', themeId: r.themeId ?? 'aurora',
    styleGuide: r.styleGuide ?? '', slides: (r.slides ?? []) as Slide[], ownerId: r.ownerId, ownerName: r.ownerName ?? '', shared: !!r.shared,
    brand: r.brand ?? null, source: r.source === 'upload' ? 'upload' : 'deck',
    createdAt: (r.createdAt instanceof Date ? r.createdAt : new Date()).toISOString(),
  };
}

const LAYOUT_NAMES: Record<string, string> = {
  title: 'title', 'section-header': 'section header', 'title-bullets': 'bullets', 'image-left': 'image left', 'image-right': 'image right',
  'full-bleed': 'full-bleed image', 'two-column': 'two columns', 'three-cards': 'cards', 'big-stat': 'big numbers', quote: 'quote',
  timeline: 'timeline/process', comparison: 'comparison table', chart: 'chart', closing: 'closing',
};

/** Turns a presentation into a reusable format: same theme, same slide structure, and a style guide the AI follows. */
export async function createFormat(owner: { id: string; name: string; role: string }, deck: { title: string; themeId: string; slides: Slide[]; brand?: BrandSnapshot | null },
  input: { name: string; description: string; shared: boolean }, source: 'deck' | 'upload' = 'deck') {
  if (!deck.slides.length) throw new AppError(400, 'This presentation has no slides to save as a format.');
  const mine = [...formats.values()].filter((f) => f.ownerId === owner.id).length;
  if (mine >= 50) throw new AppError(400, 'You can keep up to 50 formats. Delete one first.');
  const structure = deck.slides.slice(0, 40).map((sl, i) => `${i + 1}. ${sl.layout} (${LAYOUT_NAMES[sl.layout] ?? sl.layout})`).join('; ');
  const styleGuide = `Custom format “${input.name}”: follow THIS slide structure in this order — use the same layout for each position: ${structure}. ` +
    'Write all titles and content about the new topic. ' +
    `Keep about ${deck.slides.length} slides unless the user asked for another number.`;
  const id = `fmt_${nanoid(10)}`;
  const slides = structuredClone(deck.slides).map((sl) => ({ ...sl, id: '' }));
  const doc = {
    _id: id, name: input.name, category: 'My Formats', description: input.description || (source === 'upload' ? `${deck.slides.length}-slide format from your PowerPoint “${deck.title}”` : `${deck.slides.length}-slide format based on “${deck.title}”`),
    emoji: '🧩', themeId: deck.themeId, styleGuide, slides, sortOrder: 0, isActive: true,
    custom: true, ownerId: owner.id, ownerName: owner.name, shared: owner.role === 'admin' && input.shared, createdAt: new Date(),
    brand: deck.themeId === 'my-brand' ? deck.brand ?? null : null, source,
  };
  await TemplateModel.create(doc);
  const f = docToFormat(doc);
  formats.set(id, f);
  return f;
}

export async function deleteFormat(user: { id: string; role: string }, id: string) {
  const f = formats.get(id);
  if (!f || (f.ownerId !== user.id && user.role !== 'admin')) throw new AppError(404, 'Format not found.');
  await TemplateModel.deleteOne({ _id: id, custom: true });
  formats.delete(id);
}

export async function updateFormat(user: { id: string; role: string }, id: string, patch: { name?: string; description?: string; shared?: boolean }) {
  const f = formats.get(id);
  if (!f || (f.ownerId !== user.id && user.role !== 'admin')) throw new AppError(404, 'Format not found.');
  const next = { ...f, ...(patch.name ? { name: patch.name } : {}), ...(patch.description !== undefined ? { description: patch.description } : {}),
    ...(patch.shared !== undefined && user.role === 'admin' ? { shared: patch.shared } : {}) };
  await TemplateModel.updateOne({ _id: id }, { $set: { name: next.name, description: next.description, shared: next.shared } });
  formats.set(id, next);
  return next;
}

/** Drops a deleted user's formats from memory (the database rows are removed by deleteUser). */
export function forgetFormatsOf(userId: string) {
  for (const [id, f] of formats) if (f.ownerId === userId) formats.delete(id);
}

/** Formats this user may use: their own, plus formats an admin shared with everyone. */
export function listFormats(userId: string) {
  return [...formats.values()]
    .filter((f) => f.ownerId === userId || f.shared)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((f) => ({
      id: f.id, name: f.name, category: 'My Formats', description: f.description, emoji: f.emoji, themeId: f.themeId,
      slideCount: f.slides.length, firstSlide: f.slides[0], previewSlides: f.slides.slice(0, 3),
      custom: true, mine: f.ownerId === userId, shared: f.shared, ownerName: f.ownerName, createdAt: f.createdAt, brand: f.brand ?? null, source: f.source,
    }));
}

export async function listTemplates() {
  const rows = await TemplateModel.find({ isActive: true, custom: { $ne: true } }).sort({ sortOrder: 1 }).lean();
  return rows.map((r) => {
    const slides = (r.slides ?? []) as Slide[];
    return {
      id: r._id, name: r.name, category: r.category, description: r.description, emoji: r.emoji, themeId: r.themeId,
      slideCount: slides.length, firstSlide: slides[0], previewSlides: slides.slice(0, 3), advanced: r.category === 'Premium', tier: templateTier(String(r._id)) ?? 'premium',
    };
  });
}
