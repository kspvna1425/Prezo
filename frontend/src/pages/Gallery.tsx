import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Search, Sparkles, X } from 'lucide-react';
import { PublicSite, useWidth } from '../components/site/PublicSite';
import { CategoryTiles, TemplateCard, TemplateRow, categoryStyle } from '../components/site/TemplateCard';
import { usePublicTemplates } from '../lib/publicTemplates';
import { Empty } from '../components/ui';
import type { Tpl } from './Home';

const QUICK = ['Pitch deck', 'Quarterly review', 'Lesson', 'Report', 'Marketing plan', 'Proposal', 'Portfolio'];
/** Rows on the "All" view, most popular first; any other categories follow. */
export const CATEGORY_ORDER = ['Business', 'Startup', 'Sales', 'Marketing', 'Education', 'Report', 'Professional', 'Technology', 'Creative', 'Personal', 'Premium'];

export function orderedCategories(tpls: Tpl[]) {
  const present = [...new Set(tpls.map((t) => t.category))];
  return [...CATEGORY_ORDER.filter((c) => present.includes(c)), ...present.filter((c) => !CATEGORY_ORDER.includes(c))];
}

/** How many columns the grid shows at the current screen width (matches the Tailwind classes below). */
const colsFor = (w: number) => (w >= 1280 ? 4 : w >= 1024 ? 3 : w >= 640 ? 2 : 1);

export function useCardWidth() {
  const [ref, gridW] = useWidth<HTMLDivElement>(1200);
  const [vw, setVw] = useState(() => window.innerWidth);
  useEffect(() => { const on = () => setVw(window.innerWidth); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  const cols = colsFor(vw);
  // 20px gap between columns
  return [ref, Math.floor((gridW - (cols - 1) * 20) / cols)] as const;
}

/** The public template gallery, Canva style: category shortcuts, a row per category, and a grid when filtering. */
export default function Gallery() {
  const { tpls, failed } = usePublicTemplates();
  const [params, setParams] = useSearchParams();
  const cat = params.get('cat') ?? 'All';
  const [q, setQ] = useState(params.get('q') ?? '');
  const [gridRef, cardW] = useCardWidth();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [cat]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of tpls ?? []) m.set(t.category, (m.get(t.category) ?? 0) + 1);
    return m;
  }, [tpls]);
  const cats = useMemo(() => orderedCategories(tpls ?? []), [tpls]);
  const setCat = (c: string) => { const p = new URLSearchParams(params); if (c === 'All') p.delete('cat'); else p.set('cat', c); setParams(p, { replace: true }); };
  const needle = q.trim().toLowerCase();
  const words = needle.split(/\s+/).filter(Boolean);
  const shown = (tpls ?? []).filter((t) => (cat === 'All' || t.category.toLowerCase() === cat.toLowerCase())
    && words.every((w) => `${t.name} ${t.description} ${t.category}`.toLowerCase().includes(w)));
  const browsing = cat === 'All' && !needle;
  const st = categoryStyle(cat);

  return (
    <PublicSite>
      {/* banner with search */}
      <section className="px-3 pt-4 sm:px-4">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-r from-[#5b21b6] via-[#7c3aed] to-[#06b6d4] px-5 py-14 text-center text-white sm:py-16">
          <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-fuchsia-400/40 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 right-10 h-72 w-72 rounded-full bg-cyan-300/40 blur-3xl" />
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="relative mx-auto max-w-3xl">
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">What will you <span className="accent-serif">present</span> today?</h1>
            <p className="mx-auto mt-3 max-w-xl text-white/85">{tpls ? `${tpls.length} ready-made templates.` : 'Ready-made templates.'} Open one to see its slides, pick your colours and start editing.</p>
            <div className="relative mx-auto mt-7 max-w-2xl">
              <Search size={19} className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="w-full rounded-full border-0 bg-white py-4 pl-12 pr-12 text-base text-slate-900 shadow-2xl outline-none ring-4 ring-white/25 placeholder:text-slate-400 focus:ring-white/50"
                placeholder="Search thousands of ideas: pitch deck, lesson plan, sales report…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search templates" />
              {q && <button onClick={() => setQ('')} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Clear search"><X size={16} /></button>}
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {QUICK.map((t) => <button key={t} onClick={() => { setQ(t); setCat('All'); }} className="rounded-full bg-white/15 px-3 py-1 text-sm font-medium text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/25">{t}</button>)}
            </div>
          </motion.div>
        </div>
      </section>

      <section className="px-4 pt-8 sm:px-6">
        <div className="mx-auto max-w-7xl"><CategoryTiles cats={cats} active={cat} onPick={setCat} counts={counts} /></div>
      </section>

      <section className="px-4 pb-16 pt-6 sm:px-6">
        <div className="mx-auto max-w-7xl">
          {!tpls && <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i}><div className="skeleton aspect-video !rounded-xl" /><div className="skeleton mt-3 h-4 w-2/3" /></div>)}</div>}

          {tpls && browsing && (
            <div className="space-y-10">
              {cats.map((c) => (
                <TemplateRow key={c} title={c} tpls={tpls.filter((t) => t.category === c)} hrefFor={(t) => `/gallery/${t.id}`} onSeeAll={() => setCat(c)} />
              ))}
            </div>
          )}

          {tpls && !browsing && (
            <>
              <div className="mb-5 flex flex-wrap items-center gap-3">
                {cat !== 'All' && <button onClick={() => setCat('All')} className="btn-soft !px-3 !py-1.5 text-sm"><ArrowLeft size={14} />All templates</button>}
                {cat !== 'All' && <span className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${st.tone} text-white`}><st.icon size={18} /></span>}
                <h2 className="text-2xl font-extrabold tracking-[-0.02em]">{needle ? `Results for “${q.trim()}”` : `${cat} presentations`}</h2>
                <span className="text-sm text-slate-500">{shown.length} template{shown.length === 1 ? '' : 's'}</span>
              </div>
              <div ref={gridRef} className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {shown.map((t, i) => (
                  <motion.div key={t.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}>
                    <TemplateCard t={t} to={`/gallery/${t.id}`} width={cardW} />
                  </motion.div>
                ))}
              </div>
            </>
          )}
          {tpls && shown.length === 0 && (
            failed
              ? <Empty icon={Sparkles} title="We couldn't load the templates">Please check your connection and refresh the page.</Empty>
              : <Empty icon={Search} title="Nothing matches that search">Try a different word, or pick another category.</Empty>
          )}
        </div>
      </section>
    </PublicSite>
  );
}
