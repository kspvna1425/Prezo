import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight, ArrowUp, BadgeCheck, BarChart3, Briefcase, Building2, ChevronDown, Download, FileText, Globe2, GraduationCap,
  Image as ImageIcon, Languages, LayoutTemplate, Mail, MapPin, MessageSquareText, MonitorPlay, MousePointer2, Palette, PenLine,
  Maximize2, Pause, Play, Presentation, Redo2, SkipBack, SkipForward, Rocket, Share2, ShieldCheck, Sparkles, Type, Undo2, Wand2, Zap,
} from 'lucide-react';
import type { Slide } from '@shared';
import { api } from '../lib/api';
import { useApp } from '../store/app';
import { setAfterAuth, setPendingPrompt } from '../lib/afterAuth';
import { previewSlidesOf, showcaseSlide, usePublicTemplates } from '../lib/publicTemplates';
import { getTheme } from '../themes/themes';
import { BUSINESS_DECK, BUSINESS_THEMES } from '../lib/businessDeck';
import { ScaledSlide } from '../components/slide/SlideView';
import { HowVideo } from '../components/site/HowVideo';
import { PublicSite, useSite, useWidth } from '../components/site/PublicSite';
import { CategoryTiles, TemplateRow } from '../components/site/TemplateCard';
import { orderedCategories } from './Gallery';
import ContactForm from '../components/ContactForm';
import { PlanCard, UpgradeModal, type PlanInfo } from '../lib/plans';
import { usePaymentsEnabled } from '../lib/razorpay';
import type { AutoRun, Tpl } from './Home';


const fade = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-80px' }, transition: { duration: 0.55 } };

/** The public home page: one long page; the menu links scroll to its sections (#features, #pricing, …). */
export default function Landing() {
  const loc = useLocation();
  const { tpls } = usePublicTemplates();

  // follow #section links, including ones that arrive from another page
  useEffect(() => {
    const id = loc.hash.replace('#', '');
    if (!id) { window.scrollTo({ top: 0 }); return; }
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    return () => clearTimeout(t);
  }, [loc.hash]);

  return (
    <PublicSite>
      <Hero tpls={tpls} />
      <HowItWorks />
      <StudioSection />
      <UseCaseMarquee />
      <DeckPlayer />
      <Features tpls={tpls} />
      <TemplatesPreview tpls={tpls} />
      <WhoItsFor />
      <Pricing />
      <Contact />
    </PublicSite>
  );
}

function SectionHead({ eyebrow, title, sub, center = true }: { eyebrow: string; title: React.ReactNode; sub?: string; center?: boolean }) {
  return (
    <motion.div {...fade} className={center ? 'mx-auto max-w-3xl text-center' : 'max-w-2xl'}>
      <span className="eyebrow">{eyebrow}</span>
      <h2 className="h-section mt-4">{title}</h2>
      {sub && <p className={`mt-4 text-lg text-slate-600 dark:text-slate-400 ${center ? 'mx-auto max-w-2xl' : ''}`}>{sub}</p>}
    </motion.div>
  );
}

/* ───────────────────────── Hero: prompt box + live studio ───────────────────────── */
const MODES = [
  { id: 'deck', label: 'Presentation', icon: Presentation, examples: ['A 10-slide talk on how AI is changing classrooms', 'Our quarterly sales results for the leadership team', 'A friendly onboarding guide for new employees'] },
  { id: 'pitch', label: 'Pitch deck', icon: Rocket, examples: ['An investor pitch for a food-delivery app in small cities', 'A seed round deck for a solar-powered cold storage startup'] },
  { id: 'lesson', label: 'Lesson', icon: GraduationCap, examples: ['A class 8 science lesson on the water cycle', 'An introduction to photosynthesis with a quick quiz at the end'] },
  { id: 'notes', label: 'From my notes', icon: FileText, examples: ['Paste your notes, an article or a report here and we\'ll turn it into slides…'] },
] as const;
const IDEAS = ['Marketing plan for an eco-friendly water bottle', 'Project update for a website redesign', 'Workshop on time management', 'History of the Indian space programme'];

/** Types example ideas into the empty prompt box, one letter at a time. */
function useTypewriter(lines: readonly string[], paused: boolean) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (paused) return;
    let line = 0, i = 0, del = false;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const full = lines[line % lines.length];
      i += del ? -2 : 1;
      setText(full.slice(0, Math.max(0, i)));
      if (!del && i >= full.length) { del = true; t = setTimeout(tick, 1800); return; }
      if (del && i <= 0) { del = false; line++; i = 0; }
      t = setTimeout(tick, del ? 18 : 38);
    };
    t = setTimeout(tick, 400);
    return () => clearTimeout(t);
  }, [lines, paused]);
  return text;
}

function Hero({ tpls }: { tpls: Tpl[] | null }) {
  const { token, user } = useApp();
  const { auth } = useSite();
  const nav = useNavigate();
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>('deck');
  const [prompt, setPrompt] = useState('');
  const [count, setCount] = useState(10);
  const [focused, setFocused] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const current = MODES.find((m) => m.id === mode)!;
  const typed = useTypewriter(current.examples, focused || !!prompt);

  const go = () => {
    const text = prompt.trim();
    if (text.length < 3) { setPrompt(current.examples[0].replace(/…$/, '')); box.current?.focus(); return; }
    if (token && user) {
      const auto: AutoRun = { prompt: text, slideCount: count, templateId: '', themeId: '', language: 'English' };
      nav('/new', { state: { auto } });
      return;
    }
    setPendingPrompt(text);
    setAfterAuth('/client/dashboard');
    auth('signup', 'Create your free account and your idea will be waiting for you in the studio.');
  };

  return (
    <section id="home" className="relative overflow-hidden px-4 pb-10 pt-12 sm:px-6 sm:pt-20">
      <div className="mx-auto max-w-5xl text-center">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <button onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })} className="eyebrow transition hover:bg-white">
            <span className="rounded-full bg-gradient-to-r from-brand-600 to-fuchsia-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">New</span>
            Upload your own PowerPoint design and reuse it <ArrowRight size={12} />
          </button>
        </motion.div>
        <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.05 }} className="h-display mt-6">
          Presentations that<br className="hidden sm:block" /> <span className="accent-serif ink-grad">design themselves</span>
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.12 }} className="mx-auto mt-6 max-w-2xl text-lg text-slate-600 dark:text-slate-300 sm:text-xl">
          Tell PPTStudio what your talk is about. In about a minute you get a complete, good-looking deck that you can change however you like, just like a designer would.
        </motion.p>
      </div>

      {/* prompt box */}
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.2 }} className="mx-auto mt-10 max-w-3xl">
        <div className="mb-3 flex flex-wrap justify-center gap-1.5" role="tablist" aria-label="What do you want to make?">
          {MODES.map((m) => (
            <button key={m.id} role="tab" aria-selected={mode === m.id} onClick={() => { setMode(m.id); box.current?.focus(); }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${mode === m.id ? 'bg-slate-900 text-white shadow dark:bg-white dark:text-slate-900' : 'bg-white/60 text-slate-600 ring-1 ring-slate-900/10 hover:bg-white dark:bg-white/5 dark:text-slate-300 dark:ring-white/10'}`}>
              <m.icon size={14} />{m.label}
            </button>
          ))}
        </div>
        <div className="glass relative p-2 transition focus-within:shadow-[0_30px_80px_-30px_rgba(106,70,224,.55)]">
          <div className="relative">
            <textarea ref={box} rows={mode === 'notes' ? 4 : 2} value={prompt} onChange={(e) => setPrompt(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } }}
              aria-label="Describe your presentation"
              className="w-full resize-none rounded-2xl bg-transparent px-4 pb-2 pt-3 text-lg outline-none placeholder:text-slate-400" placeholder={focused ? current.examples[0] : ''} />
            {!prompt && !focused && <span className="caret pointer-events-none absolute left-4 top-3 text-lg text-slate-400">{typed}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2 px-2 pb-1">
            <label className="chip-select"><LayoutTemplate size={13} />
              <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Number of slides">
                {[5, 8, 10, 12, 15].map((n) => <option key={n} value={n}>{n} slides</option>)}
              </select>
            </label>
            <span className="chip-select"><Languages size={13} />English, Hindi + 10 more</span>
            <button onClick={go} className="btn-dark ml-auto !py-2.5"><Sparkles size={16} />Generate<span className="hidden sm:inline"> my deck</span></button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {IDEAS.map((i) => (
            <button key={i} onClick={() => { setPrompt(i); box.current?.focus(); }} className="inline-flex items-center gap-1 rounded-full border border-slate-900/10 bg-white/50 px-3 py-1 text-sm text-slate-600 transition hover:bg-white hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              <ArrowUp size={12} className="rotate-45" />{i}
            </button>
          ))}
        </div>
        <p className="mt-4 text-center text-sm text-slate-500">Free to start · No credit card · Download as PowerPoint or PDF</p>
      </motion.div>
    </section>
  );
}

/** The live editor preview, shown right after "How it works". */
function StudioSection() {
  return (
    <section className="px-4 pb-8 sm:px-6">
      <motion.div {...fade} className="mx-auto max-w-6xl">
        <StudioMockup />
      </motion.div>
    </section>
  );
}

/** The studio preview shows a real, finished business deck (title, numbers, chart, cards). */
const STUDIO_SLIDES = [BUSINESS_DECK[0], BUSINESS_DECK[2], BUSINESS_DECK[3], BUSINESS_DECK[4]];
const STUDIO_THEMES = ['executive', 'pro-diagonal', 'corporate', 'editorial-frame', 'onyx', 'gradient-glass', 'royal', 'pastel-blobs'];
const AI_ASKS = ['Make slide 2 shorter', 'Add a chart for our growth', 'Switch to a warmer colour theme', 'Translate this deck into Hindi'];

/**
 * A small working copy of the editor on the home page: click a colour theme or a slide and the preview changes,
 * so visitors can feel what designing with PPTStudio is like before they sign up.
 */
function StudioMockup() {
  const slides = STUDIO_SLIDES;
  const [k, setK] = useState(0);
  const [theme, setTheme] = useState<string | null>(null);
  const [auto, setAuto] = useState(true);
  const [ask, setAsk] = useState(0);
  const [stageRef, stageW] = useWidth<HTMLDivElement>(700);
  const themeId = theme ?? 'executive';

  // until the visitor clicks something, gently show off a few looks
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => {
      setTheme((cur) => STUDIO_THEMES[(STUDIO_THEMES.indexOf(cur ?? '') + 1) % STUDIO_THEMES.length]);
      setK((x) => (x + 1) % slides.length);
    }, 3200);
    return () => clearInterval(t);
  }, [auto, slides.length]);
  useEffect(() => { const t = setInterval(() => setAsk((x) => (x + 1) % AI_ASKS.length), 2600); return () => clearInterval(t); }, []);
  const stop = () => setAuto(false);
  const tools = [Type, ImageIcon, BarChart3, Palette, Wand2];

  return (
    <div className="relative">
      <div className="pointer-events-none absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[3rem] bg-gradient-to-br from-brand-300/40 via-fuchsia-200/40 to-orange-200/50 blur-3xl dark:from-brand-600/20 dark:via-fuchsia-600/10 dark:to-transparent" />
      <div className="overflow-hidden rounded-[1.75rem] border border-white/80 bg-white/80 shadow-[0_40px_120px_-40px_rgba(46,29,102,.55)] backdrop-blur-xl dark:border-white/10 dark:bg-[#12111c]/90">
        {/* window bar */}
        <div className="flex items-center gap-3 border-b border-slate-900/5 px-4 py-2.5 dark:border-white/10">
          <div className="flex gap-1.5"><span className="h-3 w-3 rounded-full bg-[#ff5f57]" /><span className="h-3 w-3 rounded-full bg-[#febc2e]" /><span className="h-3 w-3 rounded-full bg-[#28c840]" /></div>
          <div className="hidden items-center gap-1 text-slate-400 sm:flex"><Undo2 size={15} /><Redo2 size={15} /></div>
          <div className="mx-auto truncate text-sm font-semibold text-slate-600 dark:text-slate-300">Q3 Business Review <span className="font-normal text-slate-400">· saved</span></div>
          <div className="hidden items-center gap-2 sm:flex">
            <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-900/10 dark:text-slate-300 dark:ring-white/10"><Share2 size={12} />Share</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white dark:bg-white dark:text-slate-900"><Play size={11} fill="currentColor" />Present</span>
          </div>
        </div>

        <div className="grid grid-cols-[64px_1fr] md:grid-cols-[120px_1fr_230px]">
          {/* slide list */}
          <div className="space-y-2 border-r border-slate-900/5 bg-slate-50/60 p-2 dark:border-white/10 dark:bg-white/[0.02] md:p-3">
            {slides.map((s, i) => (
              <button key={i} onClick={() => { stop(); setK(i); }} aria-label={`Slide ${i + 1}`}
                className={`block w-full overflow-hidden rounded-lg ring-2 transition ${i === k ? 'ring-brand-500' : 'ring-transparent hover:ring-slate-300 dark:hover:ring-white/20'}`}>
                <ScaledSlide width={96} slide={s} themeId={themeId} brand={null} className="pointer-events-none !w-full" />
              </button>
            ))}
          </div>

          {/* canvas */}
          <div className="relative bg-[radial-gradient(rgba(15,23,42,.06)_1px,transparent_1px)] p-3 [background-size:16px_16px] dark:bg-[radial-gradient(rgba(255,255,255,.06)_1px,transparent_1px)] sm:p-6">
            <div className="mb-3 hidden w-fit items-center gap-1 rounded-full bg-white px-1.5 py-1 shadow-sm ring-1 ring-slate-900/5 dark:bg-white/10 dark:ring-white/10 sm:flex">
              {tools.map((I, i) => <span key={i} className={`grid h-7 w-7 place-items-center rounded-full ${i === 4 ? 'bg-gradient-to-br from-brand-500 to-fuchsia-500 text-white' : 'text-slate-500 dark:text-slate-300'}`}><I size={14} /></span>)}
            </div>
            <div ref={stageRef} className="relative overflow-hidden rounded-xl shadow-xl ring-1 ring-slate-900/10">
              <AnimatePresence mode="wait">
                <motion.div key={`${k}-${themeId}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
                  <ScaledSlide width={stageW} slide={slides[k] ?? slides[0]} themeId={themeId} brand={null} className="pointer-events-none" />
                </motion.div>
              </AnimatePresence>
              <motion.span className="pointer-events-none absolute hidden items-center gap-1 sm:flex" animate={{ left: ['30%', '62%', '45%', '30%'], top: ['35%', '55%', '25%', '35%'] }} transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}>
                <MousePointer2 size={20} className="fill-fuchsia-500 text-white drop-shadow" />
                <span className="rounded-full bg-fuchsia-500 px-2 py-0.5 text-[11px] font-semibold text-white shadow">You</span>
              </motion.span>
            </div>
          </div>

          {/* design panel */}
          <div className="hidden border-l border-slate-900/5 p-4 text-left dark:border-white/10 md:block">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Colour theme</div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {STUDIO_THEMES.map((id) => {
                const th = getTheme(id);
                return (
                  <button key={id} onClick={() => { stop(); setTheme(id); }} title={th.name} aria-label={`Try the ${th.name} theme`} aria-pressed={themeId === id}
                    className={`relative aspect-square rounded-xl ring-2 ring-offset-2 ring-offset-white transition hover:scale-105 dark:ring-offset-[#12111c] ${themeId === id ? 'ring-slate-900 dark:ring-white' : 'ring-transparent'}`}
                    style={{ background: th.background }}>
                    <span className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full" style={{ background: th.accent }} />
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">{getTheme(themeId).name}{auto && ' · click one to try it'}</div>
            <div className="mt-5 text-xs font-bold uppercase tracking-wider text-slate-400">Fonts</div>
            <div className="mt-2 rounded-xl bg-slate-900/[0.04] px-3 py-2 dark:bg-white/5">
              <div className="truncate text-sm font-bold" style={{ fontFamily: getTheme(themeId).headingFont }}>Heading · {getTheme(themeId).headingFont.split(',')[0].replace(/"/g, '')}</div>
              <div className="truncate text-xs text-slate-500" style={{ fontFamily: getTheme(themeId).bodyFont }}>Body text looks like this</div>
            </div>
            <div className="mt-5 text-xs font-bold uppercase tracking-wider text-slate-400">Ask the AI</div>
            <div className="mt-2 rounded-xl border border-brand-200 bg-brand-50/70 p-2.5 text-sm dark:border-brand-500/30 dark:bg-brand-500/10">
              <AnimatePresence mode="wait">
                <motion.div key={ask} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="flex items-center gap-1.5 text-brand-800 dark:text-brand-100">
                  <Sparkles size={13} className="shrink-0" />“{AI_ASKS[ask]}”
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-4 text-center text-sm text-slate-500"><MousePointer2 size={13} className="mr-1 inline" />This is a live preview. Click the slides and colour themes to try it.</p>
    </div>
  );
}

/* ───────────────────────── Marquee ───────────────────────── */
function UseCaseMarquee() {
  const items = ['Pitch decks', 'Lesson plans', 'Sales reviews', 'Project reports', 'Webinars', 'Portfolios', 'Thesis defences', 'Team updates', 'Product launches', 'Workshops', 'Client proposals', 'Seminar slides'];
  return (
    <div className="relative mx-auto mt-6 max-w-7xl overflow-hidden px-4 py-6 [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
      <p className="mb-4 text-center text-sm font-medium text-slate-500">People use PPTStudio for</p>
      <div className="marquee flex w-max gap-3">
        {[...items, ...items].map((t, i) => (
          <span key={i} className="whitespace-nowrap rounded-full border border-slate-900/10 bg-white/60 px-4 py-2 text-[15px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">{t}</span>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── How it works ───────────────────────── */
function HowItWorks() {
  const steps = [
    { icon: MessageSquareText, h: 'Say what you need', p: 'Type a sentence, paste your notes, or upload a PDF, Word file or PowerPoint.', tone: 'from-brand-500 to-fuchsia-500' },
    { icon: Palette, h: 'Pick a look', p: 'Choose one of 110+ templates, or let the AI pick. Your logo and colours are added for you.', tone: 'from-orange-400 to-rose-500' },
    { icon: PenLine, h: 'Make it yours', p: 'Click to change any word, swap layouts, or simply ask the AI: “make this slide shorter”.', tone: 'from-sky-500 to-indigo-500' },
    { icon: MonitorPlay, h: 'Present and share', p: 'Present full screen with notes, share a link, or download PowerPoint, PDF or images.', tone: 'from-emerald-500 to-teal-500' },
  ];
  return (
    <section id="how" className="scroll-mt-24 px-4 pb-20 pt-12 sm:px-6">
      <SectionHead eyebrow="How it works" title={<>From idea to applause in <span className="accent-serif ink-grad">four easy steps</span></>} sub="No design skills needed. If you can write a message, you can make a great presentation." />
      <div className="mx-auto mt-14 grid max-w-7xl items-stretch gap-8 lg:grid-cols-[1fr_1.15fr]">
        <ol className="space-y-3">
          {steps.map(({ icon: Icon, h, p, tone }, i) => (
            <motion.li key={h} {...fade} transition={{ duration: 0.5, delay: i * 0.07 }} className="glass flex gap-4 p-5">
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${tone} text-white shadow-lg`}><Icon size={22} /></span>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Step {i + 1}</div>
                <h3 className="text-lg font-bold">{h}</h3>
                <p className="mt-0.5 text-[15px] text-slate-600 dark:text-slate-400">{p}</p>
              </div>
            </motion.li>
          ))}
        </ol>
        <motion.div {...fade} className="flex min-w-0">
          <HowVideo />
        </motion.div>
      </div>
    </section>
  );
}

/* ───────────────────────── Features ───────────────────────── */
function Features({ tpls }: { tpls: Tpl[] | null }) {
  return (
    <section id="features" className="scroll-mt-24 px-4 py-24 sm:px-6">
      <SectionHead eyebrow="Features" title={<>Everything a designer does, <span className="accent-serif ink-grad">without the wait</span></>} sub="PPTStudio writes, lays out and styles your slides, and you stay in charge of every detail." />
      <div className="mx-auto mt-16 max-w-7xl space-y-6">
        <FeatureRow
          eyebrow="Write" title="It writes the first draft for you"
          text="PPTStudio plans the story first, shows you the outline to approve, then writes every slide with headings, key points, tables, charts and speaker notes. In English, Hindi, Hinglish and 10 more languages."
          points={['Outline you can change before anything is built', 'Speaker notes for every slide', 'Turns long documents into short, clear slides']}
          visual={<OutlineVisual />}
        />
        <FeatureRow flip
          eyebrow="Design" title="Looks professionally designed, every time"
          text="Pick a template and every slide follows it: fonts, colours, spacing and decoration. Change the theme and the whole deck updates at once. Upload your company's PowerPoint and new decks follow it exactly."
          points={['110+ templates for business, school and more', 'Your logo and brand colours on every slide', 'Upload a .pptx and reuse its design']}
          visual={<ThemeVisual />}
        />
        <FeatureRow
          eyebrow="Edit" title="Change anything, just by asking"
          text="Click any text to type over it, drag slides into a new order, swap a layout, or tell the AI what you want in plain words. Every change is saved, and you can always go back."
          points={['Edit right on the slide', '“Shorten”, “add a chart”, “make it more visual”', 'Version history so nothing is ever lost']}
          visual={<ChatVisual />}
        />
      </div>
      <div className="mx-auto mt-6 grid max-w-7xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Download, h: 'Download anywhere', p: 'PowerPoint you can edit, print-ready PDF, or PNG images.' },
          { icon: Share2, h: 'Share with a link', p: 'Send a view-only link and see how many people opened it.' },
          { icon: Languages, h: '12+ languages', p: 'Write in English, Hindi, Hinglish, Marathi, Tamil and more.' },
          { icon: ShieldCheck, h: 'Private and secure', p: 'Only you can see your work, and you can delete it any time.' },
        ].map(({ icon: Icon, h, p }, i) => (
          <motion.div key={h} {...fade} transition={{ duration: 0.5, delay: i * 0.06 }} className="glass p-6">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900"><Icon size={18} /></span>
            <h3 className="mt-4 font-bold">{h}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{p}</p>
          </motion.div>
        ))}
      </div>
      <LiveStatsStrip />
    </section>
  );
}

function FeatureRow({ eyebrow, title, text, points, visual, flip }: { eyebrow: string; title: string; text: string; points: string[]; visual: React.ReactNode; flip?: boolean }) {
  return (
    <motion.div {...fade} className="glass grid items-center gap-8 overflow-hidden p-6 sm:p-10 lg:grid-cols-2">
      <div className={flip ? 'lg:order-2' : ''}>
        <span className="text-sm font-bold uppercase tracking-[0.16em] text-brand-600 dark:text-brand-300">{eyebrow}</span>
        <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.02em] sm:text-4xl">{title}</h3>
        <p className="mt-4 text-[17px] leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
        <ul className="mt-6 space-y-2.5">
          {points.map((p) => <li key={p} className="flex items-start gap-2 text-[15px] font-medium"><BadgeCheck size={18} className="mt-0.5 shrink-0 text-emerald-500" />{p}</li>)}
        </ul>
      </div>
      <div className={`min-w-0 ${flip ? 'lg:order-1' : ''}`}>{visual}</div>
    </motion.div>
  );
}

/* ── feature pictures: small working copies of the editor, Canva style ── */
function Floating({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`absolute z-10 rounded-2xl bg-white/95 px-3 py-2 text-sm font-semibold shadow-[0_15px_40px_-15px_rgba(46,29,102,.45)] ring-1 ring-slate-900/5 backdrop-blur dark:bg-[#1b1a28]/95 dark:ring-white/10 ${className}`}>{children}</div>;
}

/** "Write": the request, the outline it produced, and the finished agenda slide. */
function OutlineVisual() {
  const [ref, w] = useWidth<HTMLDivElement>(480);
  const rows = ['The quarter at a glance', 'Revenue and growth drivers', 'What our customers told us', 'Priorities and roadmap for Q4'];
  return (
    <div ref={ref} className="relative rounded-[1.75rem] bg-gradient-to-br from-violet-200 via-fuchsia-100 to-orange-100 p-5 pb-24 dark:from-brand-500/25 dark:via-fuchsia-500/10 dark:to-transparent sm:p-7 sm:pb-28">
      <div className="max-w-[78%] rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-900/5 dark:bg-[#151522] dark:ring-white/10">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500"><span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-[10px] text-white dark:bg-white dark:text-slate-900">You</span>asked for</div>
        <p className="mt-2 text-[15px] font-medium">“Q3 business review for our leadership team, 8 slides, keep it crisp.”</p>
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-white/10">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-700 dark:text-brand-200"><Sparkles size={13} />Outline ready</div>
          <ol className="mt-2 space-y-1.5">
            {rows.map((r, i) => (
              <motion.li key={r} initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.2 + i * 0.15 }} className="flex items-center gap-2 text-sm">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">✓</span>{r}
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
      <motion.div initial={{ opacity: 0, y: 30, rotate: 0 }} whileInView={{ opacity: 1, y: 0, rotate: -3 }} viewport={{ once: true }} transition={{ delay: 0.5, duration: 0.6 }}
        className="absolute -bottom-2 right-4 w-[62%] overflow-hidden rounded-xl shadow-2xl ring-4 ring-white dark:ring-[#151522]">
        <ScaledSlide width={Math.floor(w * 0.62)} slide={BUSINESS_DECK[1]} themeId="executive" brand={null} className="pointer-events-none" />
      </motion.div>
      <Floating className="bottom-[46%] right-3 hidden sm:block"><Sparkles size={13} className="mr-1 inline text-fuchsia-500" />Written in 12 seconds</Floating>
    </div>
  );
}

/** "Design": a Canva-like editor with a template panel; clicking a look restyles the slide. */
function ThemeVisual() {
  const [ref, w] = useWidth<HTMLDivElement>(520);
  const [theme, setTheme] = useState('pro-diagonal');
  const looks = ['pro-diagonal', 'executive', 'editorial-frame', 'onyx', 'corporate', 'gradient-glass'];
  const rail = [LayoutTemplate, Type, ImageIcon, Palette, BarChart3];
  const panelW = Math.max(120, Math.floor(w * 0.3));
  const thumbW = Math.floor((panelW - 24) / 2);
  return (
    <div className="rounded-[1.75rem] bg-gradient-to-br from-sky-200 via-indigo-100 to-violet-200 p-3 dark:from-sky-500/20 dark:via-indigo-500/10 dark:to-transparent sm:p-5">
      <div ref={ref} className="flex overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/5 dark:bg-[#151522] dark:ring-white/10">
        <div className="flex w-11 shrink-0 flex-col items-center gap-3 bg-slate-900 py-3 text-white/70 dark:bg-black/40">
          {rail.map((I, i) => <span key={i} className={`grid h-8 w-8 place-items-center rounded-lg ${i === 0 ? 'bg-white/15 text-white' : ''}`}><I size={15} /></span>)}
        </div>
        <div className="shrink-0 border-r border-slate-100 p-2.5 dark:border-white/10" style={{ width: panelW }}>
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Templates</div>
          <div className="grid grid-cols-2 gap-2">
            {looks.map((id) => (
              <button key={id} onClick={() => setTheme(id)} aria-label={`Use the ${getTheme(id).name} look`}
                className={`overflow-hidden rounded-md ring-2 transition hover:scale-[1.03] ${theme === id ? 'ring-brand-500' : 'ring-transparent'}`}>
                <ScaledSlide width={thumbW} slide={BUSINESS_DECK[0]} themeId={id} brand={null} className="pointer-events-none" />
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0 flex-1 bg-slate-100 p-3 dark:bg-white/[0.03]">
          <AnimatePresence mode="wait">
            <motion.div key={theme} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden rounded-lg shadow-lg">
              <ScaledSlide width={Math.max(140, w - 44 - panelW - 24)} slide={BUSINESS_DECK[3]} themeId={theme} brand={null} className="pointer-events-none" />
            </motion.div>
          </AnimatePresence>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500"><span>Page 4 of 8</span><span className="font-semibold text-brand-600 dark:text-brand-300">{getTheme(theme).name}</span></div>
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-slate-600 dark:text-slate-400"><MousePointer2 size={12} className="mr-1 inline" />Click a template on the left to restyle the slide</p>
    </div>
  );
}

/** "Edit": a selected text box with its toolbar, and the AI answering a request. */
function ChatVisual() {
  const [ref, w] = useWidth<HTMLDivElement>(480);
  return (
    <div ref={ref} className="relative rounded-[1.75rem] bg-gradient-to-br from-emerald-100 via-teal-50 to-sky-200 p-5 pb-28 pt-16 dark:from-emerald-500/15 dark:via-transparent dark:to-sky-500/15 sm:p-7 sm:pb-28 sm:pt-16">
      <Floating className="left-5 top-4 flex items-center gap-2 !py-1.5 !text-xs sm:left-7">
        <span className="rounded-md border border-slate-200 px-2 py-0.5 dark:border-white/10">Poppins ▾</span>
        <span className="rounded-md border border-slate-200 px-2 py-0.5 dark:border-white/10">48</span>
        <b>B</b><i className="font-serif">I</i><u>U</u>
        <span className="h-4 w-4 rounded-full bg-[#0B2A5B] ring-2 ring-white" />
        <span className="hidden rounded-full bg-gradient-to-r from-brand-600 to-fuchsia-500 px-2 py-0.5 text-white sm:inline">✨ Magic edit</span>
      </Floating>
      <div className="relative overflow-hidden rounded-xl shadow-2xl ring-1 ring-slate-900/10">
        <ScaledSlide width={Math.max(160, w - (w < 640 ? 40 : 56))} slide={BUSINESS_DECK[2]} themeId="executive" brand={null} className="pointer-events-none" />
        <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.4 }}
          className="pointer-events-none absolute left-[5%] top-[9%] h-[16%] w-[62%] rounded-sm border-2 border-brand-500">
          {['-left-1.5 -top-1.5', '-right-1.5 -top-1.5', '-left-1.5 -bottom-1.5', '-right-1.5 -bottom-1.5'].map((p) => <span key={p} className={`absolute h-3 w-3 rounded-full border-2 border-brand-500 bg-white ${p}`} />)}
        </motion.div>
      </div>
      <motion.div initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.7 }}
        className="absolute bottom-4 left-5 right-5 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-900/5 dark:bg-[#151522] dark:ring-white/10 sm:left-auto sm:w-[72%]">
        <div className="flex justify-end"><span className="rounded-2xl rounded-br-md bg-slate-900 px-3 py-1.5 text-sm text-white dark:bg-white dark:text-slate-900">Add last year's numbers for comparison</span></div>
        <div className="mt-2 flex"><span className="rounded-2xl rounded-bl-md bg-brand-50 px-3 py-1.5 text-sm text-brand-900 dark:bg-brand-500/15 dark:text-brand-100"><Sparkles size={12} className="mr-1 inline" />Done! Each number now shows the change from Q3 last year.</span></div>
      </motion.div>
    </div>
  );
}

/* ───────────────────────── A business deck, played like a video ───────────────────────── */
const SLIDE_SECONDS = 4;

function DeckPlayer() {
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState(BUSINESS_THEMES[0].id);
  const [stageRef, stageW] = useWidth<HTMLDivElement>(900);
  const [stripRef, stripW] = useWidth<HTMLDivElement>(900);
  const box = useRef<HTMLDivElement>(null);
  const n = BUSINESS_DECK.length;
  const running = playing && visible;

  // only play while the player is on screen
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!visible || (e.target as HTMLElement)?.closest('input,textarea,select')) return;
      if (e.key === 'ArrowRight') setK((x) => (x + 1) % n);
      if (e.key === 'ArrowLeft') setK((x) => (x - 1 + n) % n);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [visible, n]);
  const full = () => { const el = box.current; if (!el) return; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen?.().catch(() => undefined); };
  const thumbW = Math.max(70, Math.floor((stripW - (n - 1) * 8) / n));

  return (
    <section id="showcase" className="scroll-mt-24 px-4 py-24 sm:px-6">
      <SectionHead eyebrow="See a finished deck" title={<>A business presentation, <span className="accent-serif ink-grad">made in a minute</span></>}
        sub="This whole Q3 business review was created from one sentence. Press play, switch the look, or click any slide." />
      <motion.div {...fade} className="mx-auto mt-12 max-w-5xl">
        <div ref={box} className="overflow-hidden rounded-[1.75rem] bg-[#0d0c16] p-3 shadow-[0_40px_120px_-40px_rgba(46,29,102,.7)] ring-1 ring-white/10 sm:p-4">
          {/* story-style progress, one segment per slide */}
          <div className="mb-3 flex gap-1.5">
            {BUSINESS_DECK.map((_, i) => (
              <button key={i} onClick={() => setK(i)} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15" aria-label={`Go to slide ${i + 1}`}>
                {i < k && <span className="block h-full w-full bg-white" />}
                {i === k && (
                  <span key={`${k}-${theme}`} className="block h-full bg-white"
                    style={{ animation: `sp-fill ${SLIDE_SECONDS}s linear forwards`, animationPlayState: running ? 'running' : 'paused' }}
                    onAnimationEnd={() => setK((x) => (x + 1) % n)} />
                )}
              </button>
            ))}
          </div>
          <div ref={stageRef} className="relative overflow-hidden rounded-xl">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={`${k}-${theme}`} initial={{ opacity: 0, x: 60, scale: 0.98 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -60, scale: 0.98 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
                <motion.div initial={{ scale: 1 }} animate={{ scale: running ? 1.025 : 1 }} transition={{ duration: SLIDE_SECONDS, ease: 'linear' }} style={{ transformOrigin: '50% 50%' }}>
                  <ScaledSlide width={stageW} slide={BUSINESS_DECK[k]} themeId={theme} brand={null} className="pointer-events-none" />
                </motion.div>
              </motion.div>
            </AnimatePresence>
            <button onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'} className="absolute inset-0 grid place-items-center opacity-0 transition hover:opacity-100 focus-visible:opacity-100">
              <span className="grid h-16 w-16 place-items-center rounded-full bg-black/55 text-white backdrop-blur">{playing ? <Pause size={26} /> : <Play size={26} className="ml-1" fill="currentColor" />}</span>
            </button>
          </div>
          {/* controls */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-white">
            <button onClick={() => setK((x) => (x - 1 + n) % n)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Previous slide"><SkipBack size={16} /></button>
            <button onClick={() => setPlaying((p) => !p)} className="grid h-10 w-10 place-items-center rounded-full bg-white text-slate-900" aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={17} /> : <Play size={17} className="ml-0.5" fill="currentColor" />}</button>
            <button onClick={() => setK((x) => (x + 1) % n)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Next slide"><SkipForward size={16} /></button>
            <span className="ml-1 text-sm tabular-nums text-white/70">{k + 1} / {n}</span>
            <span className="hidden truncate text-sm font-semibold sm:inline">· {BUSINESS_DECK[k].title}</span>
            <div className="ml-auto flex items-center gap-1 overflow-x-auto">
              {BUSINESS_THEMES.map((t) => (
                <button key={t.id} onClick={() => setTheme(t.id)} aria-pressed={theme === t.id}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition ${theme === t.id ? 'bg-white text-slate-900' : 'text-white/75 hover:bg-white/10'}`}>
                  <span className="h-3 w-3 rounded-full ring-1 ring-white/40" style={{ background: getTheme(t.id).accent }} />{t.label}
                </button>
              ))}
              <button onClick={full} className="ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-white/10" aria-label="Full screen"><Maximize2 size={15} /></button>
            </div>
          </div>
        </div>
        {/* filmstrip */}
        <div ref={stripRef} className="mt-4 hidden gap-2 sm:flex">
          {BUSINESS_DECK.map((sl, i) => (
            <button key={i} onClick={() => setK(i)} aria-label={`Slide ${i + 1}: ${sl.title}`}
              className={`overflow-hidden rounded-lg ring-2 transition hover:-translate-y-0.5 ${i === k ? 'ring-brand-500' : 'ring-transparent opacity-75 hover:opacity-100'}`}>
              <ScaledSlide width={thumbW} slide={sl} themeId={theme} brand={null} className="pointer-events-none" />
            </button>
          ))}
        </div>
      </motion.div>
    </section>
  );
}

/* live numbers from the server (refreshed every 30 s), counted up smoothly */
interface LiveStats { presentations: number; presentationsToday: number; users: number; slides: number; shareViews: number; templates: number; lastCreatedAt: string | null; at: string }

function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now(); const a = from.current; let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 1200);
      const v = Math.round(a + (value - a) * (1 - Math.pow(1 - k, 3)));
      setN(v); from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{n.toLocaleString('en-IN')}</>;
}

function LiveStatsStrip() {
  const [st, setSt] = useState<LiveStats | null>(null);
  useEffect(() => {
    const load = () => api.get<LiveStats>('/public/stats').then(setSt).catch(() => undefined);
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);
  if (!st) return null;
  const items = [
    { label: 'presentations made', v: st.presentations },
    { label: 'made today', v: st.presentationsToday },
    { label: 'slides written', v: st.slides },
    { label: 'people creating', v: st.users },
  ];
  return (
    <motion.div {...fade} className="mx-auto mt-6 flex max-w-7xl flex-wrap items-center justify-center gap-x-10 gap-y-4 rounded-3xl border border-slate-900/10 px-6 py-5 dark:border-white/10">
      <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
        <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>Live right now
      </span>
      {items.map((x) => (
        <span key={x.label} className="text-center"><span className="text-2xl font-extrabold tabular-nums tracking-tight"><CountUp value={x.v} /></span> <span className="text-sm text-slate-500">{x.label}</span></span>
      ))}
    </motion.div>
  );
}

/* ───────────────────────── Templates ───────────────────────── */
function TemplatesPreview({ tpls }: { tpls: Tpl[] | null }) {
  const nav = useNavigate();
  const cats = useMemo(() => orderedCategories(tpls ?? []), [tpls]);
  if (tpls && !tpls.length) return null;
  return (
    <section id="templates" className="scroll-mt-24 px-4 py-24 sm:px-6">
      <SectionHead eyebrow="Templates" title={<>Start from something <span className="accent-serif ink-grad">beautiful</span></>} sub="Click any template to see its slides, try it in other colours and give it your own name." />
      <div className="mx-auto mt-10 max-w-7xl">
        <CategoryTiles cats={cats} active="" onPick={(c) => nav(c === 'All' ? '/gallery' : `/gallery?cat=${encodeURIComponent(c)}`)} />
        <div className="mt-10 space-y-10">
          {!tpls && <div className="flex gap-4 overflow-hidden">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton aspect-video w-72 shrink-0 !rounded-xl" />)}</div>}
          {cats.slice(0, 3).map((c) => (
            <TemplateRow key={c} title={c} tpls={(tpls ?? []).filter((t) => t.category === c)} hrefFor={(t) => `/gallery/${t.id}`} seeAll={`/gallery?cat=${encodeURIComponent(c)}`} />
          ))}
        </div>
      </div>
      <div className="mt-8 text-center">
        <Link to="/gallery" className="btn-dark !px-6 !py-3 text-base">Browse all {tpls?.length ?? ''} templates <ArrowRight size={16} /></Link>
      </div>
    </section>
  );
}

/* ───────────────────────── Who it's for ───────────────────────── */
function WhoItsFor() {
  const who = [
    { icon: GraduationCap, t: 'Students and teachers', d: 'Project reports, seminar slides and lesson plans in minutes, in simple English, Hindi or your own language.', bg: 'from-sky-100 to-indigo-50 dark:from-sky-500/10 dark:to-transparent' },
    { icon: Briefcase, t: 'Working professionals', d: 'Sales reviews, client proposals and weekly updates in your company colours, every single time.', bg: 'from-orange-100 to-rose-50 dark:from-orange-500/10 dark:to-transparent' },
    { icon: Rocket, t: 'Founders and startups', d: 'Investor pitches and product decks with charts, comparisons and a strong closing slide.', bg: 'from-fuchsia-100 to-brand-50 dark:from-fuchsia-500/10 dark:to-transparent' },
    { icon: Building2, t: 'Teams and agencies', d: 'Upload your company PowerPoint once, and every new deck follows the same layout and design.', bg: 'from-emerald-100 to-teal-50 dark:from-emerald-500/10 dark:to-transparent' },
  ];
  return (
    <section className="px-4 py-24 sm:px-6">
      <SectionHead eyebrow="Who it's for" title={<>Made for anyone with <span className="accent-serif ink-grad">something to say</span></>} />
      <div className="mx-auto mt-14 grid max-w-7xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {who.map(({ icon: Icon, t, d, bg }, i) => (
          <motion.div key={t} {...fade} transition={{ duration: 0.5, delay: i * 0.07 }} className={`rounded-3xl border border-white/70 bg-gradient-to-br ${bg} p-7 dark:border-white/10`}>
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white"><Icon size={22} /></span>
            <h3 className="mt-5 text-lg font-bold">{t}</h3>
            <p className="mt-2 text-[15px] text-slate-600 dark:text-slate-400">{d}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

/* ───────────────────────── Pricing ───────────────────────── */
function Pricing() {
  const [plans, setPlans] = useState<PlanInfo[] | null>(null);
  const [upgrade, setUpgrade] = useState<string | null>(null);
  const { auth } = useSite();
  const signedIn = !!useApp((x) => x.token);
  const isAdmin = useApp((x) => x.user?.role === 'admin');
  const online = usePaymentsEnabled();
  // visitors sign up first, then land on their account page with the payment window for this plan open
  const buyAfterSignup = (p: PlanInfo) => { setAfterAuth(`/account/settings?buy=${p.id}`); auth('signup', `Create your free account to get the ${p.label} plan.`); };
  useEffect(() => { api.get<{ plans: PlanInfo[] }>('/public/plans').then((r) => setPlans(r.plans)).catch(() => setPlans([])); }, []);
  if (plans && !plans.length) return null;
  return (
    <section id="pricing" className="scroll-mt-24 px-4 py-24 sm:px-6">
      <SectionHead eyebrow="Pricing" title={<>Start free. <span className="accent-serif ink-grad">Upgrade when you're ready.</span></>} sub="Your free trial includes 3 AI presentations. After that, pick the plan that suits you. Prices are in Indian rupees." />
      <div className="mx-auto mt-14 grid max-w-7xl gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {!plans && Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-96 !rounded-3xl" />)}
        {plans?.map((p, k) => (
          <motion.div key={p.id} {...fade} transition={{ duration: 0.5, delay: k * 0.06 }} className="flex">
            <PlanCard p={p} action={
              p.price === 0
                ? (signedIn ? <Link to="/client/dashboard" className="btn-outline w-full">Open my studio</Link>
                  : <button onClick={() => auth('signup')} className="btn-outline w-full">Start my free trial</button>)
                : signedIn && !isAdmin
                  ? <button onClick={() => setUpgrade(p.id)} className={`btn w-full ${p.highlight ? 'bg-white text-brand-700 hover:bg-brand-50' : 'btn-primary'}`}>{online ? `Buy ${p.label}` : `Choose ${p.label}`}</button>
                  : signedIn
                    ? <Link to="/admin/settings" className={`btn w-full ${p.highlight ? 'bg-white text-brand-700 hover:bg-brand-50' : 'btn-primary'}`}>Manage plans</Link>
                    : <button onClick={() => buyAfterSignup(p)} className={`btn w-full ${p.highlight ? 'bg-white text-brand-700 hover:bg-brand-50' : 'btn-primary'}`}>Get {p.label}</button>
            } />
          </motion.div>
        ))}
      </div>
      <p className="mt-8 text-center text-sm text-slate-500">{online
        ? 'Pay securely with UPI, card, net banking or wallet (Razorpay). Your plan switches on straight away and we email you a receipt.'
        : 'Choose a plan from your account. We switch it on as soon as your payment arrives and confirm by email.'}</p>
      {upgrade && plans && <UpgradeModal plans={plans} currentId={useApp.getState().user?.plan?.id ?? ''} initialId={upgrade} onClose={() => setUpgrade(null)} />}
    </section>
  );
}

/* ───────────────────────── Contact ───────────────────────── */
function Contact() {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => { api.get<{ email: string | null }>('/auth/contact-info').then((r) => setEmail(r.email)).catch(() => undefined); }, []);
  const rows = [
    ...(email ? [{ icon: Mail, k: 'Email', v: email, href: `mailto:${email}` }] : []),
    { icon: MapPin, k: 'Where we are', v: 'Pune, India · helping people everywhere' },
    { icon: Globe2, k: 'We speak', v: 'English, Hindi and Hinglish' },
    { icon: Zap, k: 'Reply time', v: 'Usually within one working day' },
  ];
  return (
    <section id="contact" className="scroll-mt-24 px-4 py-24 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_1.25fr]">
        <motion.div {...fade}>
          <span className="eyebrow">Contact us</span>
          <h2 className="h-section mt-4">We'd love to <span className="accent-serif ink-grad">hear from you</span></h2>
          <p className="mt-4 text-lg text-slate-600 dark:text-slate-400">A question about plans, something not working, or an idea for a feature? Leave your details and we'll get back to you by email or give you a call.</p>
          <div className="mt-8 space-y-3">
            {rows.map(({ icon: Icon, k, v, href }) => {
              const body = (
                <>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900"><Icon size={17} /></span>
                  <span className="min-w-0"><span className="block text-xs text-slate-500">{k}</span><span className="block break-all font-semibold">{v}</span></span>
                </>
              );
              return href
                ? <a key={k} href={href} className="glass flex items-center gap-3 !rounded-2xl p-4 transition hover:-translate-y-0.5">{body}</a>
                : <div key={k} className="glass flex items-center gap-3 !rounded-2xl p-4">{body}</div>;
            })}
          </div>
        </motion.div>
        <motion.div {...fade} className="glass p-6 sm:p-8">
          <h3 className="text-xl font-bold">Send us a message</h3>
          <p className="mb-5 mt-1 text-sm text-slate-500">All fields are needed so we can reach you the way you prefer.</p>
          <ContactForm />
        </motion.div>
      </div>
    </section>
  );
}

