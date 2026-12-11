import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowRight, ArrowUp, Check, FileUp, Lock, FolderOpen, Globe, Languages, Layers, Sparkles, Wand2 } from 'lucide-react';
import { FORMATS_CATEGORY, FormatUploadButton, previewBrand, TemplateOptions, useTemplateAccess, useTemplates } from '../lib/templates';
import type { BrandSnapshot, Slide } from '@shared';
import { api, errMsg } from '../lib/api';
import { useApp } from '../store/app';
import { ScaledSlide } from '../components/slide/SlideView';
import { timeAgo } from '../components/ui';
import AccountOverview from '../components/AccountOverview';
import { PlanPicker } from '../components/PlanPicker';
import { clearPendingPrompt, peekPendingPrompt } from '../lib/afterAuth';

export interface Tpl { id: string; name: string; category: string; description: string; emoji: string; themeId: string; slideCount: number; firstSlide: Slide; previewSlides: Slide[]; advanced?: boolean;
  /** free = basic (everyone) · premium = any paid plan · advanced = Business plan */
  tier?: 'free' | 'premium' | 'advanced' }
interface DeckSummary { id: string; title: string; themeId: string; slideCount: number; updatedAt: string; firstSlide: Slide | null; brand: BrandSnapshot | null }

/** What Home hands to the generator page. */
export interface AutoRun { prompt: string; slideCount: number; templateId: string; themeId: string; language: string }

const SUGGESTIONS = [
  'Create a 10-slide presentation about Artificial Intelligence in Education',
  'Investor pitch deck for a food-delivery startup in tier-2 cities',
  'Quarterly sales review for a B2B software team',
  'Workshop on time management for new employees',
  'Marketing plan for launching an eco-friendly water bottle',
  'Project status report for a website redesign',
];
const LANGS = ['English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati', 'Tamil', 'Telugu', 'Bengali', 'Spanish', 'French', 'German', 'Arabic'];

export const slideCountFrom = (text: string) => {
  const m = text.match(/(\d{1,2})\s*-?\s*(?:slides?|pages?)/i);
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 40 ? n : null;
};

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export default function Home() {
  const nav = useNavigate();
  const loc = useLocation() as { state?: { templateId?: string } };
  const { user, brand, can } = useApp();
  // an idea typed on the website before signing up is waiting here
  const [prompt, setPrompt] = useState(peekPendingPrompt);
  const [count, setCount] = useState<number | 'auto'>('auto');
  const [templateId, setTemplateId] = useState(loc.state?.templateId ?? '');
  const [language, setLanguage] = useState('English');
  const { tpls: tplList, reload: reloadTpls } = useTemplates();
  const tpls = tplList ?? [];
  const { locked, upsellText, needOf, refresh } = useTemplateAccess();
  const [unlock, setUnlock] = useState<Tpl | null>(null);
  const [recent, setRecent] = useState<DeckSummary[] | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api.get<DeckSummary[]>('/decks').then((d) => setRecent(d.slice(0, 4))).catch((e) => { toast.error(errMsg(e)); setRecent([]); });
  }, []);
  useEffect(() => { if (loc.state?.templateId) box.current?.focus(); }, [loc.state?.templateId]);
  useEffect(() => { if (peekPendingPrompt()) { clearPendingPrompt(); box.current?.focus(); } }, []);

  const detected = useMemo(() => slideCountFrom(prompt), [prompt]);
  const slideCount = count === 'auto' ? detected ?? 10 : count;
  const tpl = tpls.find((t) => t.id === templateId);

  const go = () => {
    const text = prompt.trim();
    if (text.length < 3) { toast.error('Describe the presentation you want first.'); box.current?.focus(); return; }
    const auto: AutoRun = { prompt: text, slideCount, templateId, themeId: tpl?.themeId ?? '', language };
    nav('/new', { state: { auto } });
  };

  return (
    <div className="space-y-12">
      {unlock && <PlanPicker need={needOf(unlock)} templateName={unlock.name} onClose={() => setUnlock(null)}
        onPaid={() => { const t = unlock; void refresh(); setTemplateId(t.id); toast.success(`“${t.name}” is unlocked. Type your topic and press Generate.`); box.current?.focus(); }} />}
      {/* hero + chat box */}
      <section className="relative pt-2 sm:pt-8">
        <div className="pointer-events-none absolute inset-x-0 -top-10 -z-10 h-72 bg-[radial-gradient(600px_220px_at_50%_0%,rgba(124,92,240,.20),transparent_70%)]" />
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold text-brand-600">{greeting()}{user?.name ? `, ${user.name.split(' ')[0]}` : ''} 👋</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">
            Turn your ideas into <span className="bg-gradient-to-r from-brand-600 via-fuchsia-500 to-amber-500 bg-clip-text text-transparent">beautiful presentations</span> with AI.
          </h1>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
          className="mx-auto mt-8 max-w-3xl rounded-3xl border border-slate-200 bg-white p-3 shadow-[0_20px_60px_-20px_rgba(76,29,149,.35)] focus-within:border-brand-400 dark:border-white/10 dark:bg-white/[0.04]">
          <textarea ref={box} value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} aria-label="Describe your presentation"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } }}
            placeholder="Describe the presentation you want to create..."
            className="w-full resize-none bg-transparent px-3 py-2 text-base outline-none placeholder:text-slate-400 sm:text-lg" />
          <div className="flex flex-wrap items-center gap-2 px-1 pt-1">
            <label className="chip-select" title="Number of slides">
              <Layers size={14} />
              <select value={count} onChange={(e) => setCount(e.target.value === 'auto' ? 'auto' : Number(e.target.value))} aria-label="Number of slides">
                <option value="auto">{detected ? `${detected} slides (from your text)` : 'Auto · 10 slides'}</option>
                {[5, 6, 8, 10, 12, 15, 20, 25].map((n) => <option key={n} value={n}>{n} slides</option>)}
              </select>
            </label>
            <label className="chip-select" title="Template">
              <Wand2 size={14} />
              <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} aria-label="Template">
                <option value="">AI picks the style</option>
                <TemplateOptions tpls={tpls} locked={locked} />
              </select>
            </label>
            <label className="chip-select" title="Language">
              <Languages size={14} />
              <select value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Language">
                {LANGS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <button onClick={go} disabled={!prompt.trim()} className="btn-primary ml-auto !rounded-full !px-4 !py-2.5" aria-label="Generate presentation">
              <Sparkles size={16} /><span className="hidden sm:inline">Generate</span><ArrowUp size={16} className="sm:hidden" />
            </button>
          </div>
        </motion.div>

        <div className="mx-auto mt-4 flex max-w-3xl flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => { setPrompt(s); box.current?.focus(); }}
              className="rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 text-xs text-slate-600 transition hover:border-brand-400 hover:text-brand-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              {s}
            </button>
          ))}
        </div>
        {(can('uploadFiles') || can('importUrl')) && (
          <p className="mt-4 text-center text-sm text-slate-500">
            Have a document or a link?{' '}
            <Link to="/new" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
              {can('uploadFiles') && <FileUp size={14} />}{can('importUrl') && <Globe size={14} />}Create from a file, pasted text or a web page
            </Link>
          </p>
        )}
      </section>

      {/* plan, limits, AI engines, profile */}
      <AccountOverview />

      {/* template formats */}
      <section>
        <div className="mb-3 flex items-end justify-between">
          <div><h2 className="text-lg font-bold">Presentation formats</h2><p className="text-sm text-slate-500">Pick a format, or let the AI choose.</p></div>
          <div className="flex flex-wrap items-center gap-3">
            <FormatUploadButton className="btn-outline !py-1.5 text-xs" label="Upload your format" onDone={async (f) => { await reloadTpls(); setTemplateId(f.id); box.current?.focus(); }} />
            <Link to="/templates" className="text-sm font-semibold text-brand-600 hover:underline">All templates <ArrowRight size={14} className="inline" /></Link>
          </div>
        </div>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
          <button onClick={() => setTemplateId('')} className={`tpl-pill ${templateId === '' ? 'tpl-pill-active' : ''}`}>
            <div className="grid aspect-video place-items-center rounded-lg bg-gradient-to-br from-brand-100 via-fuchsia-100 to-amber-100 text-brand-700 dark:from-brand-500/20 dark:via-fuchsia-500/10 dark:to-amber-500/10 dark:text-brand-100"><Sparkles /></div>
            <div className="mt-2 flex items-center gap-1 text-sm font-semibold">{templateId === '' && <Check size={14} className="text-brand-600" />}AI chooses</div>
          </button>
          {pillTemplates(tpls, templateId).map((t) => (
            <button key={t.id} onClick={() => { if (locked(t)) { setUnlock(t); return; } setTemplateId(t.id); box.current?.focus(); }} className={`tpl-pill ${templateId === t.id ? 'tpl-pill-active' : ''}`} title={locked(t) ? upsellText(t) : t.description}>
              <div className="pointer-events-none relative overflow-hidden rounded-lg"><ScaledSlide width={176} slide={t.firstSlide} themeId={t.themeId} brand={previewBrand(t, brand)} />
                {locked(t) && <div className="absolute inset-0 grid place-items-center bg-slate-950/40"><span className="grid h-8 w-8 place-items-center rounded-full bg-white/90 text-slate-800"><Lock size={14} /></span></div>}</div>
              <div className="mt-2 flex items-center gap-1 truncate text-sm font-semibold">{templateId === t.id && <Check size={14} className="shrink-0 text-brand-600" />}<span className="truncate">{t.name}</span></div>
              <div className="truncate text-[11px] text-slate-500">{t.category}</div>
            </button>
          ))}
        </div>
      </section>

      {/* recent */}
      <section>
        <div className="mb-3 flex items-end justify-between">
          <div><h2 className="text-lg font-bold">Recent presentations</h2><p className="text-sm text-slate-500">Pick up where you left off.</p></div>
          <Link to="/presentations" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline"><FolderOpen size={14} />My Projects</Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {recent === null && Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton aspect-[16/12]" />)}
          {recent?.map((d) => (
            <Link key={d.id} to={`/editor/${d.id}`} className="card group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
              <Thumb slide={d.firstSlide} themeId={d.themeId} brand={d.brand ?? brand} />
              <div className="p-3">
                <div className="truncate font-semibold group-hover:text-brand-600">{d.title}</div>
                <div className="text-xs text-slate-500">{d.slideCount} slides · edited {timeAgo(d.updatedAt)}</div>
              </div>
            </Link>
          ))}
        </div>
        {recent?.length === 0 && <div className="card p-8 text-center text-sm text-slate-500">Your presentations will appear here. Describe one above to get started.</div>}
      </section>
    </div>
  );
}

/** The format strip: the user's formats, one template per category, and the selected one. */
function pillTemplates(tpls: Tpl[], selected: string) {
  const seen = new Set<string>();
  return tpls.filter((t) => {
    if (t.category === FORMATS_CATEGORY || t.id === selected) return true;
    if (seen.has(t.category)) return false;
    seen.add(t.category); return true;
  });
}

export function Thumb({ slide, themeId, brand }: { slide: Slide | null; themeId: string; brand: BrandSnapshot | null }) {
  const [w, setW] = useState(280);
  return (
    <div ref={(el) => { if (el && Math.abs(el.clientWidth - w) > 2) setW(el.clientWidth); }} className="pointer-events-none w-full border-b border-slate-200 dark:border-white/10">
      {slide ? <ScaledSlide width={w} slide={slide} themeId={themeId} brand={brand} /> : <div className="aspect-video bg-slate-100 dark:bg-white/5" />}
    </div>
  );
}
