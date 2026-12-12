import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Briefcase, ChevronLeft, ChevronRight, Cpu, Crown, GraduationCap, Heart, LineChart, Lock, Megaphone, Palette, Presentation,
  Rocket, Sparkles, Star, TrendingUp, type LucideIcon,
} from 'lucide-react';
import type { BrandSnapshot } from '@shared';
import { ScaledSlide } from '../slide/SlideView';
import { previewSlidesOf, showcaseSlide, tierOf } from '../../lib/publicTemplates';
import type { Tpl } from '../../pages/Home';

/** A colour and icon for every template category (Canva-style shortcut tiles). */
export const CATEGORY_STYLE: Record<string, { icon: LucideIcon; tone: string }> = {
  Business: { icon: Briefcase, tone: 'from-blue-600 to-indigo-500' },
  Professional: { icon: Presentation, tone: 'from-slate-700 to-slate-500' },
  Sales: { icon: TrendingUp, tone: 'from-emerald-500 to-teal-400' },
  Marketing: { icon: Megaphone, tone: 'from-pink-500 to-rose-400' },
  Startup: { icon: Rocket, tone: 'from-violet-600 to-fuchsia-500' },
  Technology: { icon: Cpu, tone: 'from-cyan-500 to-sky-500' },
  Education: { icon: GraduationCap, tone: 'from-amber-500 to-orange-400' },
  Report: { icon: LineChart, tone: 'from-teal-600 to-emerald-500' },
  Creative: { icon: Palette, tone: 'from-orange-500 to-red-400' },
  Personal: { icon: Heart, tone: 'from-rose-500 to-pink-400' },
  Premium: { icon: Star, tone: 'from-amber-400 to-yellow-500' },
};
export const categoryStyle = (c: string) => CATEGORY_STYLE[c] ?? { icon: Sparkles, tone: 'from-brand-600 to-fuchsia-500' };

/**
 * A template in the gallery, Canva style: a clean thumbnail that lifts on hover and flips through its slides,
 * a crown on paid templates, and the name underneath. The whole card links to the template's own page.
 */
export function TemplateCard({ t, to, width, brand = null, locked = false, compact = false }: { t: Tpl; to: string; width: number; brand?: BrandSnapshot | null; locked?: boolean; compact?: boolean }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [seen, setSeen] = useState(false);
  const [hover, setHover] = useState(false);
  const [k, setK] = useState(0);
  const slides = previewSlidesOf(t);
  const tier = tierOf(t);
  const paid = tier.label === 'Premium' || tier.label === 'Business';

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!hover || slides.length < 2) { setK(0); return; }
    const id = setInterval(() => setK((x) => (x + 1) % slides.length), 1100);
    return () => clearInterval(id);
  }, [hover, slides.length]);

  return (
    <Link ref={ref} to={to} className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} aria-label={`${t.name}, open template`}>
      <div className="relative overflow-hidden rounded-xl bg-white shadow-[0_1px_3px_rgba(16,12,40,.08),0_8px_24px_-14px_rgba(16,12,40,.25)] ring-1 ring-slate-900/[0.06] transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_22px_45px_-20px_rgba(46,29,102,.5)] dark:bg-white/5 dark:ring-white/10">
        {seen && slides[k]
          ? <ScaledSlide key={k} width={width} slide={showcaseSlide(t, slides[k], k)} themeId={t.themeId} brand={brand} className="pointer-events-none !w-full animate-[fadeIn_.35s_ease]" />
          : <div className="skeleton aspect-video w-full !rounded-none" />}
        {paid && (
          <span title={tier.hint} className="pointer-events-none absolute bottom-2 right-2 grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-amber-950 shadow-md ring-2 ring-white/80">
            {locked ? <Lock size={13} /> : <Crown size={13} />}
          </span>
        )}
        {slides.length > 1 && (
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 flex -translate-x-1/2 gap-1 opacity-0 transition group-hover:opacity-100">
            {slides.map((_, i) => <span key={i} className={`h-1.5 rounded-full shadow transition-all ${i === k ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />)}
          </div>
        )}
        <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white opacity-0 backdrop-blur transition group-hover:opacity-100">{t.slideCount} pages</span>
      </div>
      <div className={`px-0.5 ${compact ? 'pt-2' : 'pt-2.5'}`}>
        <div className="truncate text-[14px] font-semibold text-slate-800 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-200">{t.name}</div>
        {!compact && <div className="truncate text-xs text-slate-500">{t.category} presentation{tier.label === 'Free' ? ' · Free' : ''}</div>}
      </div>
    </Link>
  );
}

/** Round, colourful shortcut tiles for each category (like the shortcuts at the top of Canva). */
export function CategoryTiles({ cats, active, onPick, counts }: { cats: string[]; active: string; onPick: (c: string) => void; counts?: Map<string, number> }) {
  return (
    <div className="flex gap-3 overflow-x-auto px-1 pb-2 pt-1 [scrollbar-width:none] sm:justify-center [&::-webkit-scrollbar]:hidden">
      {['All', ...cats].map((c) => {
        const st = c === 'All' ? { icon: Sparkles, tone: 'from-brand-600 via-fuchsia-500 to-orange-400' } : categoryStyle(c);
        const on = active.toLowerCase() === c.toLowerCase();
        return (
          <button key={c} onClick={() => onPick(c)} className="group flex w-[78px] shrink-0 flex-col items-center gap-1.5" aria-pressed={on}>
            <span className={`grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br ${st.tone} text-white shadow-md transition group-hover:-translate-y-0.5 group-hover:shadow-lg ${on ? 'ring-[3px] ring-slate-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-[#0b0b14]' : ''}`}>
              <st.icon size={22} />
            </span>
            <span className={`text-xs font-semibold ${on ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}>{c}</span>
            {counts && c !== 'All' && <span className="-mt-1 text-[10px] text-slate-400">{counts.get(c) ?? 0}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** One category as a horizontal row that scrolls sideways, with arrows and "See all". */
export function TemplateRow({ title, tpls, hrefFor, seeAll, onSeeAll, brand }: {
  title: string; tpls: Tpl[]; hrefFor: (t: Tpl) => string; seeAll?: string; onSeeAll?: () => void; brand?: BrandSnapshot | null;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: true, right: false });
  const st = categoryStyle(title);
  const update = () => { const el = strip.current; if (el) setEdge({ left: el.scrollLeft < 8, right: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 }); };
  useEffect(() => { update(); }, [tpls.length]);
  const move = (d: number) => { const el = strip.current; if (el) el.scrollBy({ left: d * (el.clientWidth - 80), behavior: 'smooth' }); };
  const CARD = 288;
  const link = 'ml-auto inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white';
  return (
    <section className="relative">
      <div className="mb-3 flex items-center gap-3">
        <span className={`grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br ${st.tone} text-white shadow-sm`}><st.icon size={16} /></span>
        <h3 className="text-xl font-bold tracking-[-0.01em]">{title} presentations <span className="text-sm font-medium text-slate-400">{tpls.length}</span></h3>
        {seeAll ? <Link to={seeAll} className={link}>See all <ArrowRight size={14} /></Link>
          : onSeeAll ? <button onClick={onSeeAll} className={link}>See all <ArrowRight size={14} /></button> : null}
      </div>
      <div className="relative">
        <div ref={strip} onScroll={update} className="-mx-1 flex snap-x gap-4 overflow-x-auto scroll-smooth px-1 pb-3 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tpls.map((t) => <div key={t.id} className="shrink-0 snap-start" style={{ width: CARD }}><TemplateCard t={t} to={hrefFor(t)} width={CARD} brand={brand} compact /></div>)}
        </div>
        {!edge.left && <button onClick={() => move(-1)} aria-label="Scroll left" className="absolute -left-3 top-[38%] grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white text-slate-800 shadow-lg ring-1 ring-slate-900/10 transition hover:scale-105 dark:bg-[#1b1a28] dark:text-white dark:ring-white/10"><ChevronLeft size={18} /></button>}
        {!edge.right && <button onClick={() => move(1)} aria-label="Scroll right" className="absolute -right-3 top-[38%] grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white text-slate-800 shadow-lg ring-1 ring-slate-900/10 transition hover:scale-105 dark:bg-[#1b1a28] dark:text-white dark:ring-white/10"><ChevronRight size={18} /></button>}
      </div>
    </section>
  );
}
