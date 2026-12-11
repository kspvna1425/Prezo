import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Personal Data Profile                                               */
/* Every section optional; unknown keys are kept (passthrough).        */
/* ------------------------------------------------------------------ */
const str = z.string();
const optStr = str.optional();

export const ProfileSchema = z
  .object({
    aboutMe: z
      .object({
        name: optStr, role: optStr, company: optStr, city: optStr,
        experience: optStr, skills: z.array(str).optional(), bio: optStr,
      })
      .passthrough()
      .optional(),
    contact: z
      .object({ email: optStr, phone: optStr, website: optStr, linkedin: optStr })
      .passthrough()
      .optional(),
    brand: z
      .object({
        logoUrl: optStr, primaryColor: optStr, secondaryColor: optStr,
        fontHeading: optStr, fontBody: optStr, tagline: optStr,
      })
      .passthrough()
      .optional(),
    facts: z.array(str).optional(),
    fixedAnswers: z
      .array(z.object({ whenAsked: str, answerExactly: str }).passthrough())
      .optional(),
    rules: z.array(str).optional(),
    preferredStyle: z
      .object({
        tone: optStr, textAmount: optStr, language: optStr,
        slideCountDefault: z.number().int().min(1).max(40).optional(),
        themeName: optStr,
      })
      .passthrough()
      .optional(),
    terms: z.record(str).optional(),
    doNotMention: z.array(str).optional(),
  })
  .passthrough();
export type Profile = z.infer<typeof ProfileSchema>;

/* ------------------------------------------------------------------ */
/* Generation options                                                  */
/* ------------------------------------------------------------------ */
export const OUTPUT_TYPES = ['Presentation', 'Document', 'Webpage', 'Social post'] as const;
export const TEXT_AMOUNTS = ['Brief', 'Medium', 'Detailed'] as const;
export const TONES = ['Professional', 'Casual', 'Educational', 'Persuasive', 'Fun'] as const;
export const IMAGE_SOURCES = ['Stock photos', 'AI images', 'None'] as const;
export const PASTE_MODES = ['generate', 'condense', 'preserve'] as const;
export const LANGUAGES = [
  'English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati', 'Tamil', 'Telugu', 'Bengali',
  'Spanish', 'French', 'German', 'Portuguese', 'Arabic', 'Japanese',
] as const;

export const GenerateOptionsSchema = z.object({
  slideCount: z.number().int().min(1).max(40),
  outputType: z.enum(OUTPUT_TYPES).default('Presentation'),
  textAmount: z.enum(TEXT_AMOUNTS).default('Medium'),
  tone: z.enum(TONES).default('Professional'),
  audience: z.string().default(''),
  language: z.string().default('English'),
  imageSource: z.enum(IMAGE_SOURCES).default('Stock photos'),
  themeId: z.string().default('my-brand'),
  /** Template chosen on the home screen ('' = let the AI choose). Adds that template's style guide to the prompts. */
  templateId: z.string().max(60).default(''),
  useProfile: z.boolean().default(true),
  pasteMode: z.enum(PASTE_MODES).default('generate'),
});
export type GenerateOptions = z.infer<typeof GenerateOptionsSchema>;

/* ------------------------------------------------------------------ */
/* AI outputs                                                          */
/* ------------------------------------------------------------------ */
const strArr = z.array(z.coerce.string()).default([]);

export const AnalysisSchema = z.object({
  title: z.string(),
  oneLineSummary: z.string(),
  audience: z.string().default(''),
  purpose: z.string().default(''),
  tone: z.string().default(''),
  keyThemes: strArr,
  keyPoints: strArr,
  dataPoints: strArr,
  suggestedStructure: strArr,
  gaps: strArr,
  readingLevel: z.string().default(''),
  profileItemsUsed: strArr,
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export const LAYOUTS = [
  'title', 'section-header', 'title-bullets', 'image-left', 'image-right', 'full-bleed',
  'two-column', 'three-cards', 'big-stat', 'quote', 'timeline', 'comparison', 'chart', 'closing',
] as const;
export type Layout = (typeof LAYOUTS)[number];
const LayoutSchema = z.preprocess((v) => normalizeLayout(String(v ?? '')), z.enum(LAYOUTS));

export function normalizeLayout(v: string): Layout {
  const s = v.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  if ((LAYOUTS as readonly string[]).includes(s)) return s as Layout;
  const map: Record<string, Layout> = {
    'title-and-bullets': 'title-bullets', bullets: 'title-bullets', 'title-bullet': 'title-bullets',
    section: 'section-header', 'full-bleed-image': 'full-bleed', 'fullbleed': 'full-bleed',
    'image-overlay': 'full-bleed', 'cards': 'three-cards', 'cards-grid': 'three-cards',
    stat: 'big-stat', 'thank-you': 'closing', 'closing-thank-you': 'closing', end: 'closing',
    'two-columns': 'two-column', table: 'comparison', process: 'timeline',
  };
  return map[s] ?? 'title-bullets';
}

export const OutlineItemSchema = z.object({
  slideNumber: z.coerce.number().int(),
  title: z.string(),
  keyBullets: strArr,
  suggestedLayout: LayoutSchema.default('title-bullets'),
  needsImage: z.coerce.boolean().default(false),
  imageQuery: z.string().default(''),
});
export type OutlineItem = z.infer<typeof OutlineItemSchema>;
export const OutlineSchema = z.object({ slides: z.array(OutlineItemSchema) });

/* Blocks ------------------------------------------------------------ */
export const BlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), text: z.string(), level: z.enum(['h2', 'h3', 'body']).optional() }),
  z.object({ type: z.literal('bulletList'), items: z.array(z.string()) }),
  z.object({ type: z.literal('numberedList'), items: z.array(z.string()) }),
  z.object({ type: z.literal('quote'), text: z.string(), author: z.string().optional() }),
  z.object({ type: z.literal('stat'), value: z.string(), label: z.string() }),
  z.object({
    type: z.literal('twoColumn'),
    left: z.object({ heading: z.string().default(''), items: z.array(z.string()).default([]) }),
    right: z.object({ heading: z.string().default(''), items: z.array(z.string()).default([]) }),
  }),
  z.object({ type: z.literal('table'), headers: z.array(z.string()), rows: z.array(z.array(z.coerce.string())) }),
  z.object({
    type: z.literal('timeline'),
    steps: z.array(z.object({ label: z.string(), text: z.string().default('') })),
  }),
  z.object({
    type: z.literal('process'),
    steps: z.array(z.object({ label: z.string(), text: z.string().default('') })),
  }),
  z.object({
    type: z.literal('cards'),
    cards: z.array(z.object({ icon: z.string().default('✨'), title: z.string(), text: z.string().default('') })),
  }),
  z.object({
    type: z.literal('chart'),
    chartType: z.enum(['bar', 'line', 'pie']).default('bar'),
    title: z.string().default(''),
    labels: z.array(z.coerce.string()),
    values: z.array(z.coerce.number()),
  }),
  z.object({ type: z.literal('callout'), text: z.string(), tone: z.enum(['info', 'success', 'warning']).default('info') }),
]);
export type Block = z.infer<typeof BlockSchema>;
export type BlockType = Block['type'];

export const SlideImageSchema = z.object({
  query: z.string().default(''),
  url: z.string().default(''),
  alt: z.string().default(''),
  credit: z.string().default(''),
  creditUrl: z.string().optional(),
});
export type SlideImage = z.infer<typeof SlideImageSchema>;

export const SlideSchema = z.object({
  id: z.string().default(''),
  layout: LayoutSchema,
  title: z.string().default(''),
  subtitle: z.string().optional(),
  blocks: z.array(BlockSchema).default([]),
  speakerNotes: z.string().default(''),
  image: SlideImageSchema.optional().nullable(),
  accentColor: z.string().optional(),
  showLogo: z.boolean().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
});
export type Slide = z.infer<typeof SlideSchema>;
export const SlidesBatchSchema = z.object({ slides: z.array(SlideSchema) });

/* Deck -------------------------------------------------------------- */
export interface BrandSnapshot {
  primaryColor?: string; secondaryColor?: string; fontHeading?: string; fontBody?: string;
  logoUrl?: string; tagline?: string;
  /** Set by uploaded PowerPoint formats: the slide background and text colour (otherwise a light tint is used). */
  bgColor?: string; textColor?: string;
}
export function brandSnapshot(p?: Profile | null): BrandSnapshot | null {
  const b = p?.brand;
  if (!b || !Object.values(b).some((v) => typeof v === 'string' && v)) return null;
  return {
    primaryColor: b.primaryColor || undefined, secondaryColor: b.secondaryColor || undefined,
    fontHeading: b.fontHeading || undefined, fontBody: b.fontBody || undefined,
    logoUrl: b.logoUrl || undefined, tagline: b.tagline || undefined,
  };
}

export interface Deck {
  id: string;
  userId: string;
  title: string;
  themeId: string;
  slides: Slide[];
  options: GenerateOptions;
  analysis?: Analysis | null;
  outline?: OutlineItem[];
  sourceText?: string;
  /** Snapshot of brand look only (colors/fonts/logo) — never the full profile. */
  brand?: BrandSnapshot | null;
  shareId?: string | null;
  views?: number;
  createdAt: string;
  updatedAt: string;
  providerLog?: string[];
}

/* AI chat / patch --------------------------------------------------- */
export const DeckPatchOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('updateSlide'), index: z.coerce.number().int(), slide: SlideSchema }),
  z.object({ op: z.literal('insertSlide'), index: z.coerce.number().int(), slide: SlideSchema }),
  z.object({ op: z.literal('deleteSlide'), index: z.coerce.number().int() }),
  z.object({ op: z.literal('moveSlide'), from: z.coerce.number().int(), to: z.coerce.number().int() }),
  z.object({ op: z.literal('setTitle'), title: z.string() }),
  z.object({ op: z.literal('setTheme'), themeId: z.string() }),
]);
export type DeckPatchOp = z.infer<typeof DeckPatchOpSchema>;
export const ChatResponseSchema = z.object({
  reply: z.string(),
  patch: z.array(DeckPatchOpSchema).default([]),
});
export type ChatResponse = z.infer<typeof ChatResponseSchema>;

export const AskProfileSchema = z.object({ answer: z.string(), source: z.string().default('') });

export const SLIDE_ACTIONS = [
  'rewrite', 'shorten', 'expand', 'visual', 'layout', 'regenerate', 'translate', 'grammar',
  'to-table', 'to-chart', 'to-timeline',
] as const;
export type SlideAction = (typeof SLIDE_ACTIONS)[number];

export type ProviderName = 'groq' | 'gemini' | 'openrouter' | 'mock';
export type AITask = 'analysis' | 'outline' | 'slides' | 'edit' | 'chat' | 'askProfile';
export const AI_TASKS: AITask[] = ['analysis', 'outline', 'slides', 'edit', 'chat', 'askProfile'];

/* Theme catalogue (the visual definitions live in client/src/themes) ------ */
export const THEME_CATALOG: { id: string; name: string; dark: boolean; mood: string }[] = [
  { id: 'my-brand', name: 'My Brand', dark: false, mood: 'your brand colours' },
  { id: 'corporate', name: 'Corporate', dark: false, mood: 'clean blue business' },
  { id: 'executive', name: 'Executive', dark: false, mood: 'navy and gold, boardroom pitch' },
  { id: 'chalk', name: 'Chalkboard', dark: true, mood: 'classroom, education' },
  { id: 'vibrant', name: 'Vibrant', dark: false, mood: 'bold pink/orange marketing' },
  { id: 'aurora', name: 'Aurora', dark: true, mood: 'startup gradient' },
  { id: 'midnight', name: 'Midnight', dark: true, mood: 'technology, dark blue' },
  { id: 'minimal', name: 'Minimal', dark: false, mood: 'black and white, minimal' },
  { id: 'sunset', name: 'Sunset', dark: true, mood: 'creative warm gradient' },
  { id: 'onyx', name: 'Onyx', dark: true, mood: 'dark premium, black and gold' },
  { id: 'paper', name: 'Paper', dark: false, mood: 'editorial serif, portfolio' },
  { id: 'slate', name: 'Slate', dark: true, mood: 'report, data, dark grey' },
  { id: 'ocean', name: 'Ocean', dark: false, mood: 'fresh teal, sales' },
  { id: 'forest', name: 'Forest', dark: false, mood: 'green, natural' },
  { id: 'neon', name: 'Neon', dark: true, mood: 'neon on black, futuristic' },
  { id: 'rose', name: 'Rose', dark: false, mood: 'soft pink, elegant' },
  { id: 'sand', name: 'Sand', dark: false, mood: 'warm beige' },
  { id: 'royal', name: 'Royal', dark: true, mood: 'purple and gold' },
  { id: 'pastel-blobs', name: 'Pastel Organic', dark: false, mood: 'soft pastel blobs, friendly, Canva style' },
  { id: 'bold-geo', name: 'Bold Geometric', dark: false, mood: 'yellow and black, bold shapes, marketing' },
  { id: 'modern-arch', name: 'Modern Beige', dark: false, mood: 'beige arches, elegant, portfolio' },
  { id: 'retro-waves', name: 'Retro Groovy', dark: false, mood: 'orange retro waves, creative' },
  { id: 'pro-diagonal', name: 'Pro Blue Angles', dark: false, mood: 'blue angled shapes, corporate' },
  { id: 'tech-grid', name: 'Tech Grid', dark: true, mood: 'dark grid with glow, technology, data' },
  { id: 'playful-doodle', name: 'Playful Doodle', dark: false, mood: 'colourful doodles, education, kids' },
  { id: 'eco-leaf', name: 'Eco Leaf', dark: false, mood: 'green leaves, nature, sustainability' },
  { id: 'editorial-frame', name: 'Editorial Mono', dark: false, mood: 'black and white frame, editorial, executive' },
  { id: 'gradient-glass', name: 'Gradient Glass', dark: true, mood: 'vivid purple-pink gradient, startup pitch' },
];
