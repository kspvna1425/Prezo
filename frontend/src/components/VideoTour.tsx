import { Component, useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3, Check, Download, FileText, LayoutTemplate, ListOrdered, Maximize2, Minimize2, MonitorPlay, Pause, Play, PenLine, Rotate3d,
  RotateCcw, Share2, SkipBack, SkipForward, Sparkles, UserPlus, Wand2, type LucideIcon,
} from 'lucide-react';

/**
 * "How PPTStudio works" — a 10-second video tour on a 360° stage.
 * Ten scenes stand in a ring; over the 10 seconds the ring turns one full 360° (1 s per scene), then loops.
 * The viewer can drag (or swipe) to spin the stage all the way round at any time.
 * If VITE_TOUR_VIDEO_URL is set (an .mp4/.webm, e.g. a real screen recording), that file is shown instead.
 */

type Mock = 'welcome' | 'signup' | 'dashboard' | 'prompt' | 'outline' | 'templates' | 'generate' | 'edit' | 'present' | 'export';
interface Chapter { title: string; icon: LucideIcon; tone: string; mock: Mock; captions: [string, string, string, string] }

const CHAPTERS: Chapter[] = [
  { title: 'Welcome to PPTStudio', icon: Sparkles, tone: 'from-brand-500 to-fuchsia-500', mock: 'welcome', captions: [
    'PPTStudio is an AI presentation studio — ideas in, beautiful decks out.',
    'Type one sentence or upload a document, and a complete deck is ready in about a minute.',
    'Every slide stays fully editable: text, layout, charts, images and theme.',
    'In this tour you will see the whole journey — from sign-up to a finished PowerPoint.'] },
  { title: 'Create your free account', icon: UserPlus, tone: 'from-emerald-500 to-teal-400', mock: 'signup', captions: [
    'Click “Sign up free” at the top of the home page — a small window opens.',
    'Enter your name, email and a password with letters and numbers.',
    'Your free trial starts straight away — no card needed.',
    'Already registered? Use “Log in” and you land on your dashboard.'] },
  { title: 'Your dashboard', icon: LayoutTemplate, tone: 'from-sky-500 to-cyan-400', mock: 'dashboard', captions: [
    'The dashboard is your home: a prompt box, recent presentations and your plan usage.',
    'Use the sidebar for Presentations, Templates and your Account.',
    'The big “Create” button starts a new presentation from anywhere.',
    'Pilot, the chat assistant in the corner, answers questions in English, Hindi or Hinglish.'] },
  { title: 'Describe your topic', icon: Wand2, tone: 'from-violet-500 to-brand-500', mock: 'prompt', captions: [
    'Write what your talk is about — for example “Investor pitch for a food-delivery startup”.',
    'Or paste text, upload a PDF, Word or PowerPoint file, or import a web page.',
    'Pick the number of slides, language, tone and how much text you want.',
    'Press Generate — or step through analysis and outline for full control.'] },
  { title: 'AI analysis & outline', icon: ListOrdered, tone: 'from-amber-500 to-orange-500', mock: 'outline', captions: [
    'The AI first reads your content and suggests a title, audience and key messages.',
    'Then it plans an outline: one line per slide, with the main points.',
    'Drag to reorder, edit titles, add or delete slides before anything is built.',
    'Happy with the plan? Click “Generate presentation”.'] },
  { title: 'Choose a premium template', icon: LayoutTemplate, tone: 'from-pink-500 to-rose-500', mock: 'templates', captions: [
    'Choose from 110+ designer templates across business, education, marketing and more.',
    'Hover a template to preview its slides — each has its own fonts and colours.',
    'Upload your company PowerPoint once and reuse it as your own format.',
    'Add your logo and brand colours in your profile — every deck follows them.'] },
  { title: 'Watch your slides being built', icon: BarChart3, tone: 'from-cyan-500 to-blue-500', mock: 'generate', captions: [
    'Slides appear one by one, live, as the AI writes and designs them.',
    'Data becomes real charts, processes become timelines, comparisons become tables.',
    'Speaker notes are written for every slide.',
    'When the last slide is ready, the editor opens automatically.'] },
  { title: 'Edit like a pro', icon: PenLine, tone: 'from-fuchsia-500 to-purple-600', mock: 'edit', captions: [
    'Click any text on the slide to change it — bold, lists and headings are one click away.',
    'Drag thumbnails to reorder, duplicate or delete slides, swap layouts and images.',
    'Ask the AI to shorten, expand, translate or redesign a single slide.',
    'Press the Save icon at the top — or let autosave keep every change for you.'] },
  { title: 'Present & share', icon: MonitorPlay, tone: 'from-emerald-500 to-lime-500', mock: 'present', captions: [
    'Present full-screen from the first slide or the current one.',
    'Presenter view shows your notes, the next slide and a timer on a second screen.',
    'Share a view-only link — anyone can open it, no account needed.',
    'See how many times your shared deck was viewed.'] },
  { title: 'Download PowerPoint & PDF', icon: Download, tone: 'from-orange-500 to-amber-400', mock: 'export', captions: [
    'Export an editable PowerPoint (.pptx), a print-ready PDF or PNG images.',
    'Your plan sets how many presentations you can create — start with a free trial.',
    'Upgrade any time: ₹99, ₹199, ₹299 or ₹599 (premium templates on Business).',
    'That’s it — sign up free and make your first deck in a minute!'] },
];

const CH_LEN = 1;                                    // seconds per chapter
const TOTAL = CHAPTERS.length * CH_LEN;              // 0:10
const STEP = 360 / CHAPTERS.length;                  // degrees between scenes in the ring
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtClock = (s: number) => fmt(s * 60);   // demo clock inside the presenter scene
const EXTERNAL = (import.meta.env.VITE_TOUR_VIDEO_URL as string | undefined)?.trim();

/** If anything in the tour ever fails, hide the tour — never take the whole page down (white screen). */
class TourBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('Video tour failed:', e); }
  render() {
    if (this.state.failed) {
      return <div className="grid aspect-video w-full place-items-center rounded-2xl border border-slate-200 bg-gradient-to-br from-brand-50 to-fuchsia-50 text-sm font-semibold text-slate-500 dark:border-white/10 dark:from-brand-500/10 dark:to-fuchsia-500/10">PPTStudio — ideas in, beautiful decks out.</div>;
    }
    return this.props.children;
  }
}

export default function VideoTour() {
  return <TourBoundary><VideoTourInner /></TourBoundary>;
}

function VideoTourInner() {
  if (EXTERNAL) {
    return (
      <Frame>
        <video src={EXTERNAL} controls playsInline preload="metadata" className="aspect-video w-full bg-black" />
      </Frame>
    );
  }
  return <Tour />;
}

function Frame({ children, onFull, full }: { children: React.ReactNode; onFull?: () => void; full?: boolean }) {
  return (
    <div className="relative">
      <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-500/25 via-fuchsia-500/15 to-amber-400/25 blur-2xl" />
      <div className={`overflow-hidden border border-slate-200 bg-white shadow-2xl shadow-brand-900/10 dark:border-white/10 dark:bg-[#12121c] ${full ? '' : 'rounded-2xl'}`}>
        <div className="flex items-center gap-1.5 border-b border-slate-100 px-4 py-3 dark:border-white/5">
          <span className="h-3 w-3 rounded-full bg-red-400" /><span className="h-3 w-3 rounded-full bg-amber-400" /><span className="h-3 w-3 rounded-full bg-emerald-400" />
          <span className="ml-3 truncate rounded-md bg-slate-100 px-3 py-1 text-xs text-slate-500 dark:bg-white/5">pptstudio.app · How it works</span>
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand-600 to-fuchsia-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"><Rotate3d size={11} />360° tour</span>
          {onFull && <button onClick={onFull} className="ml-1 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white" aria-label={full ? 'Exit full screen' : 'Full screen'}>{full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>}
        </div>
        {children}
      </div>
    </div>
  );
}

function Tour() {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(true);   // a short clip: plays on its own and loops
  const [started, setStarted] = useState(true);
  const [drag, setDrag] = useState(0);              // extra rotation from the viewer (degrees)
  const [dragging, setDragging] = useState(false);
  const [list, setList] = useState(false);
  const [full, setFull] = useState(false);
  const [w, setW] = useState(520);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const dragFrom = useRef<{ x: number; base: number } | null>(null);

  const idx = Math.max(0, Math.min(CHAPTERS.length - 1, Math.floor(time / CH_LEN) || 0));
  const within = Math.max(0, Math.min(1, (time - idx * CH_LEN) / CH_LEN));   // 0..1 inside the chapter
  const ch = CHAPTERS[idx];
  const caption = ch.captions[0];

  // the clock: real time, 10 minutes in all
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      // rAF time can be slightly older than performance.now() on the first frame → never go backwards
      const dt = Math.max(0, Math.min(0.25, (now - last) / 1000)); last = Math.max(last, now);
      setTime((t) => {
        const n = t + dt;
        return !Number.isFinite(n) || n < 0 || n >= TOTAL ? 0 : n;   // loop
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // size of the stage
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const seek = useCallback((t: number) => { setTime(Math.max(0, Math.min(TOTAL - 0.01, t))); setDrag(0); }, []);
  const play = () => { if (time >= TOTAL - 0.1) seek(0); setStarted(true); setPlaying((p) => !p); };
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.();
  };

  // ring geometry: each new chapter turns the ring a full 360° plus one step
  const panelW = Math.min(w * 0.64, full ? 900 : 440);
  const panelH = panelW * 0.62;
  const radius = panelW / 2 / Math.tan(Math.PI / CHAPTERS.length) + 24;
  // one full 360° turn over the whole clip, smooth (not chapter by chapter)
  const ringAngle = -(time / CH_LEN) * STEP + drag;

  const onDown = (e: React.PointerEvent) => { dragFrom.current = { x: e.clientX, base: drag }; setDragging(true); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); };
  const onMove = (e: React.PointerEvent) => { if (dragFrom.current) setDrag(dragFrom.current.base + (e.clientX - dragFrom.current.x) * 0.45); };
  const onUp = () => { dragFrom.current = null; setDragging(false); };

  return (
    <div ref={root} className={full ? 'flex h-full flex-col justify-center bg-[#0b0b14] p-4' : ''}>
      <Frame onFull={toggleFull} full={full}>
        {/* 360° stage */}
        <div ref={stage} className="relative select-none overflow-hidden bg-[radial-gradient(ellipse_at_center,rgba(124,92,240,.18),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(124,92,240,.28),transparent_70%)]"
          style={{ height: panelH + 70, perspective: `${radius * 2.6}px`, cursor: dragging ? 'grabbing' : 'grab', touchAction: 'pan-y' }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto h-6 w-2/3 rounded-[50%] bg-brand-900/20 blur-xl dark:bg-black/60" />
          <div className="absolute left-1/2 top-[35px]" style={{
            width: panelW, height: panelH, marginLeft: -panelW / 2, transformStyle: 'preserve-3d',
            transform: `translateZ(${-radius}px) rotateY(${ringAngle}deg)`,
            transition: dragging || playing ? 'none' : 'transform .5s ease-out',
          }}>
            {CHAPTERS.map((c, i) => (
              <div key={c.title} className="absolute inset-0" style={{ transform: `rotateY(${i * STEP}deg) translateZ(${radius}px)`, backfaceVisibility: 'hidden' }}>
                <Scene c={c} n={i + 1} active={i === idx} progress={i === idx ? within : i < idx ? 1 : 0} />
              </div>
            ))}
          </div>

          {!started && (
            <button onClick={play} className="absolute inset-0 grid place-items-center bg-slate-950/25 backdrop-blur-[2px] transition hover:bg-slate-950/15" aria-label="Play the 10-second tour">
              <span className="flex flex-col items-center gap-3">
                <span className="relative grid h-20 w-20 place-items-center rounded-full bg-white text-brand-600 shadow-2xl">
                  <span className="absolute inset-0 animate-ping rounded-full bg-white/60" />
                  <Play size={34} className="relative ml-1" fill="currentColor" />
                </span>
                <span className="rounded-full bg-black/60 px-3 py-1 text-sm font-semibold text-white backdrop-blur">Watch: how PPTStudio works · 10 sec</span>
              </span>
            </button>
          )}
          {started && <div className="pointer-events-none absolute right-3 top-2 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur"><Rotate3d size={11} />Drag to look around 360°</div>}
        </div>

        {/* caption */}
        <div className="flex min-h-[52px] items-center gap-2 border-t border-slate-100 px-4 py-2 dark:border-white/5">
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${ch.tone} text-white`}><ch.icon size={14} /></span>
          <p key={caption} className="animate-[fadeIn_.5s_ease] text-sm leading-snug text-slate-700 dark:text-slate-200"><b className="mr-1">{idx + 1}. {ch.title}:</b>{caption}</p>
        </div>

        {/* controls */}
        <div className="relative border-t border-slate-100 px-4 pb-3 pt-2 dark:border-white/5">
          <div className="group relative h-2 cursor-pointer rounded-full bg-slate-200 dark:bg-white/10"
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * TOTAL); setStarted(true); }}
            role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={TOTAL} aria-valuenow={Math.floor(time)}>
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-brand-600 via-fuchsia-500 to-amber-400" style={{ width: `${(time / TOTAL) * 100}%` }} />
            {CHAPTERS.map((_, i) => i > 0 && <span key={i} className="absolute top-0 h-2 w-0.5 bg-white/80 dark:bg-[#12121c]" style={{ left: `${(i / CHAPTERS.length) * 100}%` }} />)}
            <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-600 shadow transition group-hover:scale-125" style={{ left: `${(time / TOTAL) * 100}%` }} />
          </div>
          <div className="mt-2 flex items-center gap-1 text-slate-600 dark:text-slate-300">
            <button onClick={() => seek(time - 2)} className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Back 2 seconds"><SkipBack size={16} /></button>
            <button onClick={play} className="grid h-9 w-9 place-items-center rounded-full bg-brand-600 text-white shadow-md shadow-brand-600/30 transition hover:bg-brand-700" aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} className="ml-0.5" fill="currentColor" />}
            </button>
            <button onClick={() => seek(time + 2)} className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Forward 2 seconds"><SkipForward size={16} /></button>
            <span className="ml-1 font-mono text-xs tabular-nums">{fmt(time)} / {fmt(TOTAL)}</span>
            <div className="ml-auto flex items-center gap-1">
              <button onClick={() => setDrag(0)} className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-white/10" title="Reset 360° view" aria-label="Reset 360° view"><RotateCcw size={15} /></button>
              <button onClick={() => setList((x) => !x)} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 ${list ? 'bg-slate-100 dark:bg-white/10' : ''}`}><ListOrdered size={14} />Chapters</button>
            </div>
          </div>
          {list && (
            <div className="absolute bottom-full right-3 z-20 mb-2 max-h-72 w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-2xl dark:border-white/10 dark:bg-[#1b1b2a]">
              {CHAPTERS.map((c, i) => (
                <button key={c.title} onClick={() => { seek(i * CH_LEN); setStarted(true); setPlaying(true); setList(false); }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-white/5 ${i === idx ? 'font-semibold text-brand-600 dark:text-brand-300' : ''}`}>
                  <span className="w-9 shrink-0 font-mono text-[11px] text-slate-400">{fmt(i * CH_LEN)}</span>
                  {i < idx ? <Check size={13} className="shrink-0 text-emerald-500" /> : <c.icon size={13} className="shrink-0" />}
                  <span className="truncate">{c.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Frame>
    </div>
  );
}

/* ───────────── one scene of the ring ───────────── */
function Scene({ c, n, active, progress }: { c: Chapter; n: number; active: boolean; progress: number }) {
  return (
    <div className={`flex h-full w-full flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl transition-[filter,opacity] duration-700 dark:bg-[#161624] ${active ? 'border-brand-300 dark:border-brand-500/40' : 'border-slate-200 opacity-80 [filter:saturate(.6)] dark:border-white/10'}`}>
      <div className={`flex items-center gap-2 bg-gradient-to-r ${c.tone} px-3 py-2 text-white`}>
        <span className="grid h-6 w-6 place-items-center rounded-md bg-white/20 text-xs font-bold">{n}</span>
        <span className="truncate text-sm font-bold">{c.title}</span>
        <c.icon size={15} className="ml-auto shrink-0" />
      </div>
      <div className="relative min-h-0 flex-1 p-3 text-[11px] text-slate-600 dark:text-slate-300">
        <MockUI kind={c.mock} p={progress} />
      </div>
      <div className="h-1 bg-slate-100 dark:bg-white/5"><div className={`h-full bg-gradient-to-r ${c.tone}`} style={{ width: `${progress * 100}%` }} /></div>
    </div>
  );
}

const bar = 'rounded bg-slate-200 dark:bg-white/10';
const SLIDE_TONES = ['from-brand-500 to-fuchsia-500', 'from-sky-500 to-cyan-400', 'from-amber-400 to-orange-500', 'from-emerald-500 to-teal-400', 'from-rose-500 to-pink-500', 'from-slate-700 to-slate-900'];

function MiniSlide({ tone, title, show = true }: { tone: string; title?: string; show?: boolean }) {
  return (
    <div className={`relative aspect-video overflow-hidden rounded-md shadow ring-1 ring-black/5 transition-all duration-500 ${show ? 'scale-100 opacity-100' : 'scale-90 opacity-0'}`}>
      <div className={`absolute inset-0 bg-gradient-to-br ${tone}`} />
      <div className="absolute left-[8%] top-[14%] h-[10%] w-1/2 rounded-sm bg-white/90" />
      <div className="absolute left-[8%] top-[34%] h-[6%] w-2/3 rounded-sm bg-white/50" />
      <div className="absolute left-[8%] top-[48%] h-[6%] w-3/5 rounded-sm bg-white/50" />
      <div className="absolute bottom-[12%] right-[8%] h-1/3 w-1/4 rounded bg-white/25" />
      {title && <div className="absolute bottom-1 left-1.5 text-[8px] font-bold text-white/90">{title}</div>}
    </div>
  );
}

function MockUI({ kind, p }: { kind: Mock; p: number }) {
  const typed = (s: string) => s.slice(0, Math.round(Math.min(1, p * 2.2) * s.length));
  switch (kind) {
    case 'welcome':
      return (
        <div className="flex h-full flex-col items-center justify-center text-center">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-fuchsia-500 text-white shadow-lg"><Sparkles size={22} /></div>
          <div className="mt-2 text-base font-extrabold text-slate-900 dark:text-white">Ideas in. <span className="bg-gradient-to-r from-brand-600 to-fuchsia-500 bg-clip-text text-transparent">Beautiful decks out.</span></div>
          <div className="mt-2 flex gap-1.5">{['Write', 'Design', 'Present', 'Export'].map((x, i) => <span key={x} className={`rounded-full px-2 py-0.5 font-semibold transition ${p * 4 > i ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-white/10'}`}>{x}</span>)}</div>
        </div>
      );
    case 'signup':
      return (
        <div className="mx-auto flex h-full max-w-[75%] flex-col justify-center gap-1.5">
          {[['Full name', 'Riya Sharma'], ['Email', 'riya@college.edu'], ['Password', '••••••••••']].map(([l, v], i) => (
            <div key={l}><div className="text-[9px] font-semibold text-slate-400">{l}</div>
              <div className="rounded-md border border-slate-200 px-2 py-1 dark:border-white/10">{p * 3.2 > i ? v : <span className="text-slate-300">…</span>}</div></div>
          ))}
          <div className={`mt-1 rounded-md py-1 text-center font-bold text-white transition ${p > 0.75 ? 'bg-emerald-500' : 'bg-brand-600'}`}>{p > 0.75 ? '✓ Account created — free trial' : 'Create account'}</div>
        </div>
      );
    case 'dashboard':
      return (
        <div className="flex h-full gap-2">
          <div className="w-1/5 space-y-1.5 rounded-md bg-slate-50 p-1.5 dark:bg-white/5">{['Home', 'Decks', 'Templates', 'Account'].map((x, i) => <div key={x} className={`rounded px-1 py-0.5 text-[9px] ${Math.floor(p * 4) === i ? 'bg-brand-600 text-white' : ''}`}>{x}</div>)}</div>
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 dark:border-white/10"><Wand2 size={11} className="text-brand-600" /><span className={`h-1.5 w-1/2 ${bar}`} /><span className="ml-auto rounded bg-brand-600 px-1.5 text-[9px] text-white">Create</span></div>
            <div className="grid grid-cols-3 gap-1.5">{SLIDE_TONES.slice(0, 3).map((t) => <MiniSlide key={t} tone={t} />)}</div>
            <div className="flex items-center gap-2"><span className="text-[9px]">Plan usage</span><div className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-white/10"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${20 + p * 30}%` }} /></div></div>
          </div>
        </div>
      );
    case 'prompt':
      return (
        <div className="flex h-full flex-col justify-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border-2 border-brand-300 bg-brand-50/50 px-2 py-2 dark:border-brand-500/40 dark:bg-brand-500/10">
            <Wand2 size={13} className="shrink-0 text-brand-600" />
            <span className="truncate text-xs text-slate-800 dark:text-slate-100">{typed('Investor pitch for a food-delivery startup')}<span className="ml-0.5 inline-block h-3 w-px animate-pulse bg-brand-600 align-middle" /></span>
          </div>
          <div className="flex flex-wrap gap-1">{['10 slides', 'English', 'Professional', 'Medium text'].map((x, i) => <span key={x} className={`rounded-full border px-2 py-0.5 transition ${p > 0.5 + i * 0.08 ? 'border-brand-400 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200' : 'border-slate-200 dark:border-white/10'}`}>{x}</span>)}</div>
          <div className="flex gap-1.5 text-[9px]">{[FileText, Share2].map((I, i) => <span key={i} className="inline-flex items-center gap-1 rounded border border-dashed border-slate-300 px-1.5 py-0.5 dark:border-white/20"><I size={10} />{i ? 'Web link' : 'Upload PDF / Word / PPT'}</span>)}</div>
          <div className={`self-end rounded-md px-3 py-1 font-bold text-white ${p > 0.85 ? 'bg-brand-700 ring-4 ring-brand-300/50' : 'bg-brand-600'}`}>Generate</div>
        </div>
      );
    case 'outline':
      return (
        <div className="space-y-1">
          {['Title — FoodDash', 'The problem', 'Our solution', 'Market size', 'Business model', 'Traction', 'The ask'].map((x, i) => (
            <div key={x} className={`flex items-center gap-1.5 rounded border px-1.5 py-0.5 transition-all duration-500 ${p * 8 > i ? 'translate-x-0 border-slate-200 opacity-100 dark:border-white/10' : 'translate-x-3 border-transparent opacity-0'}`}>
              <span className="text-slate-300">⋮⋮</span><span className="w-3 text-[9px] font-bold text-brand-600">{i + 1}</span><span className="truncate">{x}</span>
            </div>
          ))}
        </div>
      );
    case 'templates':
      return (
        <div className="grid h-full grid-cols-3 content-center gap-1.5">
          {SLIDE_TONES.map((t, i) => (
            <div key={t} className={`transition duration-500 ${Math.floor(p * 6) === i ? 'z-10 -translate-y-1 scale-110 shadow-xl' : ''}`}>
              <MiniSlide tone={t} title={['Pitch', 'Lesson', 'Report', 'Eco', 'Brand', 'Board'][i]} />
            </div>
          ))}
        </div>
      );
    case 'generate':
      return (
        <div className="flex h-full flex-col gap-1.5">
          <div className="flex items-center gap-1.5"><span className="font-bold">Generating…</span><span className="rounded-full bg-slate-100 px-1.5 dark:bg-white/10">{Math.min(6, Math.floor(p * 7))} / 6</span>
            <div className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyan-400" style={{ width: `${Math.min(100, p * 117)}%` }} /></div></div>
          <div className="grid flex-1 grid-cols-3 content-start gap-1.5">{SLIDE_TONES.map((t, i) => <MiniSlide key={t} tone={t} show={p * 7 > i + 1} />)}</div>
        </div>
      );
    case 'edit':
      return (
        <div className="flex h-full gap-2">
          <div className="w-1/5 space-y-1">{SLIDE_TONES.slice(0, 4).map((t, i) => <div key={t} className={i === 1 ? 'rounded ring-2 ring-brand-500' : ''}><MiniSlide tone={t} /></div>)}</div>
          <div className="flex flex-1 flex-col gap-1">
            <div className="flex items-center gap-1 text-[9px]"><b>B</b><i>I</i><u>U</u><span className={`h-2 w-px ${bar}`} /><span>List</span>
              <span className={`ml-auto inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-bold text-white transition ${p > 0.8 ? 'bg-emerald-500' : 'bg-brand-600'}`}>{p > 0.8 ? '✓ Saved' : '💾 Save'}</span></div>
            <div className="relative flex-1 rounded-md bg-gradient-to-br from-sky-500 to-cyan-400 p-2 text-white">
              <div className="text-xs font-bold">{p > 0.3 ? 'A ₹4,000 Cr market' : 'Market size'}<span className="ml-0.5 inline-block h-3 w-px animate-pulse bg-white align-middle" /></div>
              <div className="mt-1 space-y-0.5 text-[9px]">• Fast-growing cities<br />• {p > 0.55 ? 'Young, mobile-first users' : '…'}</div>
              {p > 0.6 && <div className="absolute bottom-1.5 right-1.5 rounded bg-white/90 px-1.5 py-0.5 text-[9px] font-semibold text-brand-700">✨ AI: make it shorter</div>}
            </div>
          </div>
        </div>
      );
    case 'present':
      return (
        <div className="flex h-full gap-2">
          <div className="flex flex-1 items-center justify-center rounded-md bg-slate-900 p-2"><div className="w-full"><MiniSlide tone="from-brand-500 to-fuchsia-500" title="Thank you!" /></div></div>
          <div className="flex w-2/5 flex-col gap-1.5">
            <div className="rounded border border-slate-200 p-1 text-[9px] dark:border-white/10"><b>Notes:</b> thank the audience, invite questions.</div>
            <div className="rounded bg-slate-100 px-1 py-0.5 text-center font-mono text-[10px] dark:bg-white/10">⏱ {fmtClock(p * 9)}</div>
            <div className={`rounded px-1 py-0.5 text-center text-[9px] font-semibold transition ${p > 0.55 ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-white/10'}`}>{p > 0.55 ? '🔗 Link copied · 12 views' : 'Share link'}</div>
          </div>
        </div>
      );
    case 'export':
      return (
        <div className="flex h-full flex-col justify-center gap-1.5">
          {[['PowerPoint (.pptx)', 'bg-orange-500'], ['PDF (16:9)', 'bg-red-500'], ['PNG images (.zip)', 'bg-sky-500']].map(([l, c], i) => (
            <div key={l} className="flex items-center gap-2 rounded-md border border-slate-200 px-2 py-1 dark:border-white/10">
              <span className={`grid h-5 w-5 place-items-center rounded text-white ${c}`}><Download size={11} /></span><span className="flex-1">{l}</span>
              <div className="h-1.5 w-16 rounded-full bg-slate-100 dark:bg-white/10"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(0, Math.min(1, p * 3 - i)) * 100}%` }} /></div>
            </div>
          ))}
          <div className="mt-1 flex gap-1">{[['Free', '3 decks'], ['₹99', '1 mo'], ['₹199', '2 mo'], ['₹299', '3 mo'], ['₹599', '1 yr']].map(([a, b]) => <div key={b} className="flex-1 rounded bg-slate-50 py-0.5 text-center dark:bg-white/5"><b className="block text-slate-900 dark:text-white">{a}</b><span className="text-[9px]">{b}</span></div>)}</div>
        </div>
      );
  }
}
