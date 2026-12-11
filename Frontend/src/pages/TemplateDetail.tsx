import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Check, ChevronLeft, ChevronRight, Crown, Layers, Lock, MousePointerClick, Palette, PenLine, Presentation, Sparkles, Wand2,
} from 'lucide-react';
import { api, ApiError, errMsg } from '../lib/api';
import { useApp } from '../store/app';
import { setAfterAuth } from '../lib/afterAuth';
import { PlanPicker } from '../components/PlanPicker';
import { layoutName, previewSlidesOf, showcaseSlide, tierOf, usePublicTemplates } from '../lib/publicTemplates';
import { getTheme, THEMES } from '../themes/themes';
import { ScaledSlide } from '../components/slide/SlideView';
import { PublicSite, useSite, useWidth } from '../components/site/PublicSite';
import { TemplateCard } from '../components/site/TemplateCard';
import { useCardWidth } from './Gallery';
import { Spinner } from '../components/ui';
import type { Tpl } from './Home';

const THEME_CHOICES = ['aurora', 'corporate', 'ocean', 'sunset', 'forest', 'paper', 'minimal', 'royal', 'pastel-blobs', 'gradient-glass', 'executive', 'neon'];

/**
 * One template's own page: a large preview, its slides, a colour-theme picker and a name for the new presentation.
 * "Use this template" asks visitors to log in (or sign up) first, then brings them straight back and opens it in the editor.
 * `inApp` = shown inside the signed-in studio (at /templates/:id) instead of on the public website (/gallery/:id).
 */
export default function TemplateDetail({ inApp = false }: { inApp?: boolean }) {
  return inApp ? <Detail inApp /> : <PublicSite><Detail inApp={false} /></PublicSite>;
}

function Detail({ inApp }: { inApp: boolean }) {
  const { id = '' } = useParams();
  const { tpls, failed } = usePublicTemplates();
  const t = tpls?.find((x) => x.id === id);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [id]);

  if (!tpls) return <DetailSkeleton />;
  if (!t) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center">
        <h1 className="text-2xl font-extrabold">{failed ? "We couldn't load this template" : 'This template is not available'}</h1>
        <p className="mt-2 text-slate-500">{failed ? 'Please check your connection and refresh the page.' : 'It may have been removed or renamed. Have a look at the other templates instead.'}</p>
        <Link to={inApp ? '/templates' : '/gallery'} className="btn-dark mt-6">See all templates</Link>
      </div>
    );
  }
  return <DetailBody key={t.id} t={t} all={tpls} inApp={inApp} />;
}

function DetailBody({ t, all, inApp }: { t: Tpl; all: Tpl[]; inApp: boolean }) {
  const { token, user, brand } = useApp();
  const { auth } = useSite();
  const nav = useNavigate();
  const loc = useLocation();
  const [params, setParams] = useSearchParams();
  const slides = previewSlidesOf(t);
  const [k, setK] = useState(0);
  const [themeId, setThemeId] = useState(() => params.get('theme') || t.themeId);
  const [name, setName] = useState(() => params.get('name') || t.name);
  const [busy, setBusy] = useState<'' | 'edit' | 'ai'>('');
  const [stageRef, stageW] = useWidth<HTMLDivElement>(760);
  const [relRef, relW] = useCardWidth();
  const tier = tierOf(t);
  const base = inApp ? '/templates' : '/gallery';
  const previewBrand = inApp ? brand : null;
  const signedIn = !!token;
  const started = useRef(false);
  // a paid template the user's plan does not include: the plan picker (with the name/theme to use once paid)
  const [unlock, setUnlock] = useState<{ need: 'paid' | 'business'; title: string; theme: string } | null>(null);

  const themes = useMemo(() => [t.themeId, ...THEME_CHOICES.filter((x) => x !== t.themeId)].filter((x) => THEMES.some((th) => th.id === x) || x === t.themeId), [t.themeId]);
  const related = useMemo(() => all.filter((x) => x.id !== t.id && x.category === t.category).slice(0, 4), [all, t]);
  const layouts = useMemo(() => [...new Set(slides.map((s) => s.layout))], [slides]);

  /** Signed in: make the presentation and open it in the editor. */
  const startEditing = async (title = name, theme = themeId) => {
    if (user && user.emailVerified === false && user.role !== 'admin') {
      setAfterAuth(`${loc.pathname}?start=edit&name=${encodeURIComponent(title)}&theme=${encodeURIComponent(theme)}`);
      toast('Please verify your email first. We\'ll bring you right back here.', { icon: '✉️' });
      nav('/verify-email');
      return;
    }
    setBusy('edit');
    try {
      const d = await api.post<{ id: string; title: string; themeId: string }>('/decks', { templateId: t.id });
      const changes: { title?: string; themeId?: string } = {};
      if (title.trim() && title.trim() !== d.title) changes.title = title.trim().slice(0, 300);
      if (theme !== t.themeId && theme !== d.themeId) changes.themeId = theme;
      if (Object.keys(changes).length) await api.put(`/decks/${d.id}`, changes).catch(() => undefined);
      toast.success('Your presentation is ready. Have fun editing!');
      nav(`/editor/${d.id}`);
    } catch (e) {
      setBusy('');
      const d = e instanceof ApiError ? (e.details as { code?: string; need?: 'paid' | 'business' } | undefined) : undefined;
      if (e instanceof ApiError && e.status === 403 && d?.code === 'plan') {
        // show every plan with its price; once paid, this template opens straight away
        setUnlock({ need: d.need ?? (t.advanced || t.tier === 'advanced' ? 'business' : 'paid'), title, theme });
      } else if (e instanceof ApiError && e.status === 403) {
        toast((x) => (
          <span className="text-sm">{errMsg(e)} <button className="ml-1 font-semibold text-brand-600 underline" onClick={() => { toast.dismiss(x.id); nav('/account/settings'); }}>See plans</button></span>
        ), { icon: '👑', duration: 6000 });
      } else toast.error(errMsg(e));
    }
  };
  const fillWithAi = () => { setBusy('ai'); nav('/client/dashboard', { state: { templateId: t.id } }); };

  /** Visitors: remember what they wanted, ask them to log in, then come back here and carry on. */
  const askToLogIn = (what: 'edit' | 'ai', mode: 'login' | 'signup' = 'signup') => {
    setAfterAuth(`/gallery/${t.id}?start=${what}&name=${encodeURIComponent(name)}&theme=${encodeURIComponent(themeId)}`);
    auth(mode, what === 'edit' ? `Log in or create a free account to open “${t.name}”. We'll bring you right back.` : `Log in or create a free account and the AI will fill “${t.name}” with your content.`);
  };
  const use = () => (signedIn ? startEditing() : askToLogIn('edit'));
  const ai = () => (signedIn ? fillWithAi() : askToLogIn('ai'));

  // back from logging in: carry on with what the visitor asked for
  useEffect(() => {
    const what = params.get('start');
    if (!signedIn || !what || started.current) return;
    started.current = true;
    const n = params.get('name') || t.name; const th = params.get('theme') || t.themeId;
    setParams({}, { replace: true });
    if (what === 'ai') fillWithAi(); else void startEditing(n, th);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);

  const go = (d: number) => setK((x) => (x + d + slides.length) % slides.length);
  const slide = slides[k];

  return (
    <div className={inApp ? '' : 'px-4 pb-10 pt-8 sm:px-6'}>
      {unlock && <PlanPicker need={unlock.need} templateName={t.name} onClose={() => setUnlock(null)}
        onPaid={() => { const u = unlock; setUnlock(null); void startEditing(u.title, u.theme); }} />}
      <div className="mx-auto max-w-7xl">
        <nav className="mb-5 flex flex-wrap items-center gap-1.5 text-sm text-slate-500" aria-label="Breadcrumb">
          <Link to={base} className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-white/70 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white"><ArrowLeft size={14} />All templates</Link>
          <span>/</span>
          {inApp ? <span>{t.category}</span> : <Link to={`/gallery?cat=${encodeURIComponent(t.category)}`} className="hover:text-slate-900 dark:hover:text-white">{t.category}</Link>}
          <span>/</span><span className="font-medium text-slate-800 dark:text-slate-200">{t.name}</span>
        </nav>

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)]">
          {/* ── preview ── */}
          <div className="min-w-0">
            <div className="glass p-3 sm:p-4">
              <div ref={stageRef} className="group relative overflow-hidden rounded-2xl ring-1 ring-slate-900/5 dark:ring-white/10">
                <AnimatePresence mode="wait">
                  {slide && (
                    <motion.div key={`${k}-${themeId}`} initial={{ opacity: 0, scale: 0.99 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                      <ScaledSlide width={stageW} slide={showcaseSlide({ name, description: t.description, category: t.category }, slide, k)} themeId={themeId} brand={previewBrand} className="pointer-events-none" />
                    </motion.div>
                  )}
                </AnimatePresence>
                {slides.length > 1 && <>
                  <button onClick={() => go(-1)} aria-label="Previous slide" className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-800 shadow-lg opacity-0 transition group-hover:opacity-100 max-sm:opacity-100"><ChevronLeft size={20} /></button>
                  <button onClick={() => go(1)} aria-label="Next slide" className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-800 shadow-lg opacity-0 transition group-hover:opacity-100 max-sm:opacity-100"><ChevronRight size={20} /></button>
                </>}
                <span className="absolute bottom-3 left-3 rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-semibold text-white backdrop-blur">Slide {k + 1} of {slides.length} shown</span>
              </div>
              {slides.length > 1 && (
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {slides.map((s, i) => (
                    <button key={i} onClick={() => setK(i)} aria-label={`Show slide ${i + 1}`}
                      className={`overflow-hidden rounded-xl ring-2 transition ${i === k ? 'ring-brand-500' : 'ring-transparent opacity-80 hover:opacity-100'}`}>
                      <ScaledSlide width={Math.max(80, Math.floor((stageW - 24) / 3))} slide={showcaseSlide({ name, description: t.description, category: t.category }, s, i)} themeId={themeId} brand={previewBrand} className="pointer-events-none" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                { icon: MousePointerClick, h: 'Open it', p: signedIn ? 'Give it a name and click “Use this template”.' : 'Log in or sign up free. It takes under a minute.' },
                { icon: PenLine, h: 'Make it yours', p: 'Click any text to change it. Swap pictures, colours and layouts.' },
                { icon: Presentation, h: 'Present or download', p: 'Present full screen, share a link, or download PowerPoint or PDF.' },
              ].map(({ icon: Icon, h, p }, i) => (
                <div key={h} className="glass p-5">
                  <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-slate-900 text-sm font-bold text-white dark:bg-white dark:text-slate-900">{i + 1}</span><Icon size={18} className="text-brand-600 dark:text-brand-300" /></div>
                  <div className="mt-3 font-semibold">{h}</div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{p}</p>
                </div>
              ))}
            </div>
          </div>

          {/* ── details & actions ── */}
          <aside className="glass p-6 lg:sticky lg:top-24">
            <div className="flex items-center gap-2">
              {tier.label && <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${tier.className}`}>{tier.label !== 'Free' && <Crown size={11} />}{tier.label}</span>}
              <span className="text-sm text-slate-500">{t.category}</span>
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-[-0.03em]"><span className="mr-2">{t.emoji}</span>{t.name}</h1>
            <p className="mt-2 text-slate-600 dark:text-slate-300">{t.description}</p>

            <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-slate-900/[0.04] p-3 dark:bg-white/5"><dt className="text-xs text-slate-500">Slides</dt><dd className="mt-0.5 text-lg font-bold">{t.slideCount}</dd></div>
              <div className="rounded-2xl bg-slate-900/[0.04] p-3 dark:bg-white/5"><dt className="text-xs text-slate-500">Style</dt><dd className="mt-0.5 truncate text-sm font-bold leading-7">{getTheme(t.themeId).name}</dd></div>
              <div className="rounded-2xl bg-slate-900/[0.04] p-3 dark:bg-white/5"><dt className="text-xs text-slate-500">Plan</dt><dd className="mt-0.5 text-sm font-bold leading-7">{tier.label || 'See plans'}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-slate-500">{tier.hint}</p>

            <div className="mt-6">
              <div className="label flex items-center gap-1.5"><Palette size={13} />Try a colour theme</div>
              <div className="flex flex-wrap gap-2">
                {themes.map((id) => {
                  const th = getTheme(id);
                  return (
                    <button key={id} onClick={() => setThemeId(id)} title={id === t.themeId ? `${th.name} (original)` : th.name} aria-label={`Theme: ${th.name}`} aria-pressed={themeId === id}
                      className={`relative h-9 w-9 overflow-hidden rounded-full ring-2 ring-offset-2 ring-offset-white transition hover:scale-110 dark:ring-offset-[#151522] ${themeId === id ? 'ring-slate-900 dark:ring-white' : 'ring-transparent'}`}
                      style={{ background: th.background }}>
                      <span className="absolute bottom-1 right-1 h-3 w-3 rounded-full ring-1 ring-white/70" style={{ background: th.accent }} />
                      {themeId === id && <Check size={14} className="absolute inset-0 m-auto drop-shadow" color={th.text} />}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">Showing: <b>{getTheme(themeId).name}</b>{themeId === t.themeId ? ' (the original look)' : '. You can change it again any time in the editor.'}</p>
            </div>

            <div className="mt-5">
              <label className="label" htmlFor="tpl-name">Name your presentation</label>
              <input id="tpl-name" className="input !rounded-xl !py-2.5" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.name} />
            </div>

            <div className="mt-5 space-y-2">
              <button className="btn-dark w-full !py-3 text-base" disabled={!!busy} onClick={use}>
                {busy === 'edit' ? <><Spinner />Opening your copy…</> : signedIn ? <><Layers size={17} />Use this template</> : <><Lock size={16} />Log in to use this template</>}
              </button>
              <button className="btn-soft w-full !py-3 text-base" disabled={!!busy} onClick={ai}>
                {busy === 'ai' ? <Spinner /> : <Wand2 size={17} className="text-brand-600 dark:text-brand-300" />}Fill it with AI from my topic
              </button>
              {!signedIn && (
                <p className="pt-1 text-center text-sm text-slate-500">
                  New here? <button onClick={() => askToLogIn('edit', 'signup')} className="font-semibold text-brand-600 hover:underline">Create a free account</button>
                  {' '}· <button onClick={() => askToLogIn('edit', 'login')} className="font-semibold text-brand-600 hover:underline">Log in</button>
                </p>
              )}
            </div>

            <div className="mt-6 border-t border-slate-900/10 pt-5 dark:border-white/10">
              <div className="label">What's inside</div>
              <ul className="flex flex-wrap gap-1.5">
                {layouts.map((l) => <li key={l} className="rounded-full bg-slate-900/[0.05] px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-white/10 dark:text-slate-200">{layoutName(l)}</li>)}
                {t.slideCount > slides.length && <li className="rounded-full px-2.5 py-1 text-xs text-slate-500">+ {t.slideCount - slides.length} more slides</li>}
              </ul>
              <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500"><Sparkles size={13} className="mt-0.5 shrink-0 text-brand-500" />Your logo and brand colours from your profile are added automatically.</p>
            </div>
          </aside>
        </div>

        {related.length > 0 && (
          <section className="mt-16">
            <div className="mb-4 flex items-end justify-between gap-4">
              <h2 className="text-2xl font-extrabold tracking-[-0.02em]">More {t.category.toLowerCase()} templates</h2>
              <Link to={inApp ? '/templates' : `/gallery?cat=${encodeURIComponent(t.category)}`} className="text-sm font-semibold text-brand-600 hover:underline">See all</Link>
            </div>
            <div ref={relRef} className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {related.map((r) => <TemplateCard key={r.id} t={r} to={`${base}/${r.id}`} width={relW} brand={previewBrand} />)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 pt-14 sm:px-6 lg:grid-cols-[1.55fr_1fr]">
      <div className="skeleton aspect-video !rounded-3xl" />
      <div className="space-y-3"><div className="skeleton h-8 w-2/3" /><div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-5/6" /><div className="skeleton mt-6 h-12 w-full !rounded-full" /></div>
    </div>
  );
}
