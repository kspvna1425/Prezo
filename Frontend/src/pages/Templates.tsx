import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Crown, FilePlus2, FolderOpen, Globe2, Lock, Play, Puzzle, Search, Sparkles, Trash2 } from 'lucide-react';
import type { Slide } from '@shared';
import { api, errMsg } from '../lib/api';
import { ScaledSlide } from '../components/slide/SlideView';
import { useApp } from '../store/app';
import { Empty, Spinner } from '../components/ui';
import { FORMATS_CATEGORY, FormatUploadButton, isFormat, previewBrand, useTemplateAccess, useTemplates, type FormatTpl } from '../lib/templates';
import type { BrandSnapshot } from '@shared';
import type { Tpl } from './Home';
import { showcaseSlide } from '../lib/publicTemplates';
import { TemplateRow } from '../components/site/TemplateCard';
import { orderedCategories } from './Gallery';
import { PlanPicker } from '../components/PlanPicker';

/**
 * Template preview, Canva style: rendered only once the card scrolls into view (the library has 110+ templates).
 * Hovering plays a quick ~3-second preview of the template's first slides; the card tilts in 3D with the pointer.
 */
function PreviewMedia({ slides, themeId, brand, width = 420 }: { slides: Slide[]; themeId: string; width?: number; brand: BrandSnapshot | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  const [hover, setHover] = useState(false);
  const [k, setK] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShow(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!hover || slides.length < 2) { setK(0); return; }
    const t = setInterval(() => setK((x) => (x + 1) % slides.length), 1000);
    return () => clearInterval(t);
  }, [hover, slides.length]);
  const move = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTilt({ x: ((e.clientY - r.top) / r.height - 0.5) * -8, y: ((e.clientX - r.left) / r.width - 0.5) * 10 });
  };
  return (
    <div ref={ref} className="relative aspect-video w-full [perspective:900px]"
      onPointerEnter={() => setHover(true)} onPointerLeave={() => { setHover(false); setTilt({ x: 0, y: 0 }); }} onPointerMove={move}>
      <div className="h-full w-full overflow-hidden rounded-xl shadow-md ring-1 ring-black/5 transition-transform duration-200 will-change-transform group-hover:shadow-2xl dark:ring-white/10"
        style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
        {show && slides[k]
          ? <ScaledSlide key={k} width={width} slide={slides[k]} themeId={themeId} brand={brand} className="!w-full animate-[fadeIn_.35s_ease]" />
          : <div className="skeleton h-full w-full !rounded-none" />}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/0 via-white/0 to-white/25 opacity-0 transition group-hover:opacity-100" />
      </div>
      {slides.length > 1 && (
        <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1 opacity-0 transition group-hover:opacity-100">
          {slides.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === k ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />)}
        </div>
      )}
      {!hover && slides.length > 1 && (
        <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white opacity-0 backdrop-blur transition group-hover:opacity-100"><Play size={9} fill="currentColor" />3s preview</span>
      )}
    </div>
  );
}

const QUICK_TAGS = ['Pitch deck', 'Lesson', 'Report', 'Marketing', 'Portfolio', 'Proposal', 'Thesis', 'Sales'];

export default function Templates() {
  const { tpls, reload } = useTemplates();
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const nav = useNavigate();
  const isAdmin = useApp((s) => s.user?.role === 'admin');
  const userBrand = useApp((s) => s.brand);
  // free trial: basic templates only · paid plans: the premium library · Business: also the advanced ones
  const { locked, needOf, refresh } = useTemplateAccess();
  const [unlock, setUnlock] = useState<Tpl | null>(null);
  // a paid template: show the plans; once paid, the template opens straight away
  const upsell = (t: Tpl) => setUnlock(t);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of tpls ?? []) m.set(t.category, (m.get(t.category) ?? 0) + 1);
    return m;
  }, [tpls]);
  const cats = useMemo(() => ['All', ...(counts.has(FORMATS_CATEGORY) ? [] : [FORMATS_CATEGORY]), ...counts.keys()], [counts]);
  const shown = (tpls ?? []).filter((t) => (cat === 'All' || t.category === cat)
    && (!q.trim() || `${t.name} ${t.description} ${t.category}`.toLowerCase().includes(q.trim().toLowerCase())));
  const builtIn = (tpls ?? []).filter((t) => !isFormat(t)).length;

  const startBlank = async (t: Tpl) => {
    setBusy(t.id);
    try { const d = await api.post<{ id: string }>('/decks', { templateId: t.id }); nav(`/editor/${d.id}`); }
    catch (e) { toast.error(errMsg(e)); setBusy(''); }
  };
  const removeFormat = async (t: FormatTpl) => {
    if (!confirm(`Delete the format “${t.name}”? Presentations made with it are not affected.`)) return;
    try { await api.del(`/formats/${t.id}`); toast.success('Format deleted'); void reload(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const toggleShare = async (t: FormatTpl) => {
    try { await api.put(`/formats/${t.id}`, { shared: !t.shared }); toast.success(t.shared ? 'Now private' : 'Shared with every client'); void reload(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#2a1366] via-[#5b21b6] to-[#c026d3] p-6 text-white shadow-[0_30px_80px_-30px_rgba(91,33,182,.7)] sm:p-10">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-amber-300/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-cyan-300/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:radial-gradient(rgba(255,255,255,.5)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider backdrop-blur"><Crown size={13} className="text-amber-300" />Premium library · {builtIn} templates · {counts.size - (counts.has(FORMATS_CATEGORY) ? 1 : 0)} categories</span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">Presentation templates that <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-orange-300 bg-clip-text text-transparent">look premium</span></h1>
          <p className="mt-3 max-w-2xl text-base text-white/80">Designer layouts, typography and colour for every occasion. Hover any template for a quick 3-second preview, generate it with AI, or start from it and edit every slide.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="relative w-full max-w-xl">
              <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="w-full rounded-full border-0 bg-white py-3.5 pl-11 pr-4 text-base text-slate-900 shadow-xl outline-none ring-4 ring-white/20 placeholder:text-slate-400 focus:ring-amber-300/60" placeholder="Search templates — pitch deck, lesson, report…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <FormatUploadButton className="btn !rounded-full bg-white/15 !px-5 !py-3 text-white ring-1 ring-white/30 backdrop-blur hover:bg-white/25" onDone={async () => { await reload(); setCat(FORMATS_CATEGORY); }} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {QUICK_TAGS.map((t) => (
              <button key={t} onClick={() => { setQ(t.split(' ')[0]); setCat('All'); }} className="rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-white/90 ring-1 ring-white/20 transition hover:bg-white/20">{t}</button>
            ))}
          </div>
        </div>
      </div>

      <div className="sticky top-0 z-20 -mx-4 my-5 flex gap-1.5 overflow-x-auto bg-[#f7f7fb]/85 px-4 py-2 backdrop-blur dark:bg-[#0b0b14]/85 lg:top-0">
        {cats.map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition ${cat === c ? 'bg-slate-900 text-white shadow dark:bg-white dark:text-slate-900' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-brand-300 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10'}`}>
            {c === FORMATS_CATEGORY && <Puzzle size={13} className="mr-1 inline" />}{c}
            <span className={`ml-1.5 rounded-full px-1.5 text-[11px] ${cat === c ? 'bg-white/25' : 'bg-slate-200/80 dark:bg-white/10'}`}>{c === 'All' ? (tpls?.length ?? 0) : counts.get(c) ?? 0}</span>
          </button>
        ))}
      </div>

      {cat === FORMATS_CATEGORY && (
        <div className="card mb-5 flex flex-wrap items-center gap-3 border-dashed p-4 text-sm">
          <Puzzle size={18} className="text-brand-600" />
          <span className="flex-1 text-slate-600 dark:text-slate-300">
            <b>Upload your own PowerPoint</b> (.pptx / .potx) or save any presentation as a <b>format</b> (My Presentations → ⋮ → <i>Save as format</i>), then create new presentations in exactly that structure and style.
            {isAdmin && ' As admin you can share a format with every client.'}
          </span>
          <Link to="/presentations" className="btn-outline !py-1.5"><FolderOpen size={14} />My Presentations</Link>
        </div>
      )}

      {tpls && cat === 'All' && !q.trim() && (
        <div className="space-y-10">
          {orderedCategories(tpls.filter((t) => !isFormat(t))).map((c) => (
            <TemplateRow key={c} title={c} tpls={tpls.filter((t) => !isFormat(t) && t.category === c)} hrefFor={(t) => `/templates/${t.id}`} onSeeAll={() => setCat(c)} brand={userBrand} />
          ))}
          {tpls.some(isFormat) && <h3 className="pt-2 text-xl font-bold">My formats</h3>}
        </div>
      )}
      <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {!tpls && Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton aspect-[16/12] !rounded-xl" />)}
        {(cat === 'All' && !q.trim() ? shown.filter(isFormat) : shown).map((t, i) => (
          <motion.div key={t.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className="group">
            <div className="relative transition duration-300 group-hover:-translate-y-1">
              {t.firstSlide
                ? <PreviewMedia slides={(t.previewSlides?.length ? t.previewSlides : [t.firstSlide]).map((sl, j) => (isFormat(t) ? sl : showcaseSlide(t, sl, j)))} themeId={t.themeId} brand={previewBrand(t, userBrand)} />
                : <div className="aspect-video rounded-xl bg-slate-100 dark:bg-white/5" />}
              <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">{t.slideCount} slides</span>
              {!isFormat(t) && (t.advanced
                ? <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-slate-900 to-brand-700 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-300 shadow ring-1 ring-amber-300/50">{locked(t) ? <Lock size={10} /> : <Crown size={10} />}Advanced · Business</span>
                : t.tier === 'free'
                  ? <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow">Free</span>
                  : <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-orange-400 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-950 shadow">{locked(t) ? <Lock size={10} /> : <Crown size={10} />}Premium</span>)}
              {locked(t) && <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl bg-slate-950/35 backdrop-blur-[1px]"><span className="grid h-11 w-11 place-items-center rounded-full bg-white/90 text-slate-800 shadow-lg"><Lock size={18} /></span></div>}
              {/* actions on hover */}
              <div className="absolute inset-x-2 bottom-2 flex translate-y-2 gap-2 opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 max-sm:translate-y-0 max-sm:opacity-100">
                {locked(t) ? (
                  <button className="btn flex-1 !py-1.5 bg-gradient-to-r from-amber-400 to-orange-500 text-sm font-bold text-amber-950 shadow-lg" onClick={() => upsell(t)}><Crown size={14} />{t.advanced ? 'Unlock with Business' : 'Upgrade to unlock'}</button>
                ) : <>
                <button className="btn-primary flex-1 !py-1.5 text-sm shadow-lg" onClick={() => nav('/client/dashboard', { state: { templateId: t.id } })}><Sparkles size={14} />Generate with AI</button>
                <button className="btn !py-1.5 bg-white text-sm text-slate-800 shadow-lg hover:bg-slate-50" disabled={!!busy} onClick={() => startBlank(t)} title={`Start from the ${t.slideCount}-slide ${isFormat(t) ? 'format' : 'template'}`}>
                  {busy === t.id ? <Spinner /> : <FilePlus2 size={14} />}Use
                </button>
                </>}
              </div>
            </div>
            <div className="mt-2.5 px-0.5">
              <div className="flex items-center gap-2 text-[15px] font-semibold"><span>{t.emoji}</span><span className="truncate">{t.name}</span>
                {isFormat(t)
                  ? <span className={`ml-auto shrink-0 ${t.shared ? 'badge-green' : 'badge-brand'}`}>{t.shared ? <><Globe2 size={11} />Shared</> : 'My format'}</span>
                  : <span className="ml-auto shrink-0 text-xs font-medium text-slate-400">{t.category}</span>}
                {isFormat(t) && t.source === 'upload' && <span className="badge-gray shrink-0">PPTX</span>}
              </div>
              <p className="mt-0.5 line-clamp-1 text-sm text-slate-500">{t.description}{isFormat(t) && !t.mine && t.ownerName ? ` · by ${t.ownerName}` : ''}</p>
              {isFormat(t) && (t.mine || isAdmin) && (
                <div className="mt-2 flex gap-2 border-t border-slate-100 pt-2 dark:border-white/5">
                  {isAdmin && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => toggleShare(t)}><Globe2 size={13} />{t.shared ? 'Make private' : 'Share with all clients'}</button>}
                  <button className="btn-danger ml-auto !px-2 !py-1 text-xs" onClick={() => removeFormat(t)}><Trash2 size={13} />Delete</button>
                </div>
              )}
            </div>
          </motion.div>
        ))}
      </div>
      {tpls && shown.length === 0 && (
        cat === FORMATS_CATEGORY
          ? <Empty icon={Puzzle} title="No formats yet">Open <Link to="/presentations" className="font-semibold text-brand-600">My Presentations</Link>, pick a deck and choose “Save as format”.</Empty>
          : <Empty icon={Search} title="No templates found">Try another search or category.</Empty>
      )}
      {unlock && <PlanPicker need={needOf(unlock)} templateName={unlock.name} onClose={() => setUnlock(null)}
        onPaid={() => { const t = unlock; void refresh(); void startBlank(t); }} />}
    </div>
  );
}
