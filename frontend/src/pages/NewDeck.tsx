import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowLeft, FileUp, GripVertical, Link2, Plus, RefreshCw, Sparkles, Trash2, Type, Wand2, ClipboardPaste, UserCheck } from 'lucide-react';
import {
  LAYOUTS, LANGUAGES, OUTPUT_TYPES, TEXT_AMOUNTS, TONES, IMAGE_SOURCES,
  type Analysis, type GenerateOptions, type OutlineItem, type Slide, type Deck,
} from '@shared';
import { api, errMsg } from '../lib/api';
import { useApp } from '../store/app';
import { ProviderBadge } from '../components/Shell';
import PremiumLoader from '../components/PremiumLoader';
import { ScaledSlide } from '../components/slide/SlideView';
import { allThemes } from '../themes/themes';
import type { AutoRun, Tpl } from './Home';
import { FormatUploadButton, TemplateOptions, useTemplateAccess, useTemplates } from '../lib/templates';

type Tab = 'topic' | 'paste' | 'file' | 'url';
type Step = 'input' | 'analysis' | 'outline' | 'generating';
type OItem = OutlineItem & { _k: string };
const key = () => Math.random().toString(36).slice(2);

const defaults: GenerateOptions = {
  slideCount: 10, outputType: 'Presentation', textAmount: 'Medium', tone: 'Professional', audience: '', language: 'English',
  imageSource: 'Stock photos', themeId: 'my-brand', templateId: '', useProfile: true, pasteMode: 'generate',
};

export default function NewDeck() {
  const nav = useNavigate();
  const loc = useLocation() as { state?: { auto?: AutoRun } };
  const { profile, brand, can } = useApp();
  const { tpls: tplList, reload: reloadTpls } = useTemplates();
  const tpls = tplList ?? [];
  const [autoMode, setAutoMode] = useState(false);
  const autoStarted = useRef(false);
  const [tab, setTab] = useState<Tab>('topic');
  const [step, setStep] = useState<Step>('input');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [opts, setOpts] = useState<GenerateOptions>(defaults);
  const [busy, setBusy] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analysisProvider, setAnalysisProvider] = useState('');
  const [outline, setOutline] = useState<OItem[]>([]);
  const [outlineProvider, setOutlineProvider] = useState('');
  const [genSlides, setGenSlides] = useState<(Slide | null)[]>([]);
  const [genDeck, setGenDeck] = useState<Deck | null>(null);
  const [genProviders, setGenProviders] = useState<string[]>([]);
  const prefilled = useRef(false);

  // pre-fill options from profile.preferredStyle
  useEffect(() => {
    if (!profile || prefilled.current) return;
    prefilled.current = true;
    const ps = profile.preferredStyle ?? {};
    setOpts((o) => ({
      ...o,
      tone: (TONES as readonly string[]).includes(ps.tone ?? '') ? (ps.tone as GenerateOptions['tone']) : o.tone,
      textAmount: (TEXT_AMOUNTS as readonly string[]).includes(ps.textAmount ?? '') ? (ps.textAmount as GenerateOptions['textAmount']) : o.textAmount,
      language: ps.language || o.language,
      slideCount: ps.slideCountDefault ?? o.slideCount,
      themeId: ps.themeName || o.themeId,
    }));
  }, [profile]);

  const set = <K extends keyof GenerateOptions>(k: K, v: GenerateOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));
  const sourceKind = tab === 'topic' ? 'topic' : tab === 'paste' ? 'pasted text' : tab === 'file' ? 'document' : 'web article';
  const content = text.trim();

  const onFile = async (f?: File | null) => {
    if (!f) return;
    setBusy('Reading your file…');
    try {
      const r = await api.upload<{ text: string; title: string }>('/generate/extract/file', f);
      setText(r.text); setFileName(f.name); setSourceTitle(r.title);
      toast.success(`Extracted ${r.text.length.toLocaleString()} characters`);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  };
  const onUrl = async () => {
    setBusy('Fetching the page…');
    try {
      const r = await api.post<{ text: string; title: string }>('/generate/extract/url', { url });
      setText(r.text); setSourceTitle(r.title);
      toast.success(`Imported “${r.title}”`);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  };

  const analyze = async () => {
    if (content.length < 3) return toast.error(tab === 'topic' ? 'Please type a topic first.' : 'There is no text yet.');
    setBusy('AI is reading and analyzing your content…');
    try {
      const r = await api.post<{ analysis: Analysis; provider: string; useProfile: boolean }>('/generate/analyze', { content, sourceKind, options: opts });
      setAnalysis(r.analysis); setAnalysisProvider(r.provider);
      if (!r.useProfile && opts.useProfile) { set('useProfile', false); toast('“Ignore my profile” detected — profile is OFF for this deck.'); }
      setStep('analysis');
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  };

  const buildOutline = async () => {
    setBusy(`Building an outline with exactly ${opts.slideCount} slides…`);
    try {
      const r = await api.post<{ outline: OutlineItem[]; provider: string }>('/generate/outline', { content, sourceKind, options: opts, analysis });
      setOutline(r.outline.map((o) => ({ ...o, _k: key() }))); setOutlineProvider(r.provider);
      setStep('outline');
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  };

  const generate = () => generateWith(outline, analysis, opts, content);
  const generateWith = async (outline: OItem[], analysis: Analysis | null, opts: GenerateOptions, content: string) => {
    if (!outline.length) return;
    setStep('generating');
    setGenSlides(outline.map(() => null)); setGenProviders([]);
    const body = {
      title: analysis?.title ?? sourceTitle ?? '', content: content || analysis?.oneLineSummary || '',
      outline: outline.map(({ _k, ...o }, i) => ({ ...o, keyBullets: o.keyBullets.filter((b) => b.trim()), slideNumber: i + 1 })), options: { ...opts, slideCount: outline.length }, analysis,
    };
    let deckId = '';
    try {
      await api.stream('/generate/slides', body, (ev) => {
        if (ev.type === 'deck') { deckId = ev.deck.id; setGenDeck(ev.deck); }
        if (ev.type === 'slide') setGenSlides((s) => { const c = [...s]; c[ev.index] = ev.slide; return c; });
        if (ev.type === 'provider') setGenProviders((p) => [...new Set([...p, ev.provider])]);
        if (ev.type === 'error') throw new Error(ev.error);
        if (ev.type === 'done') { toast.success(`Your ${ev.deck.slides.length}-slide presentation is ready!`); setTimeout(() => nav(`/editor/${ev.deck.id}`), 700); }
      });
    } catch (e) {
      toast.error(errMsg(e), { duration: 8000 });
      if (deckId) toast('Partial slides were saved — you can open them from My Presentations.');
      setAutoMode(false);
      setStep('outline');
    }
  };

  /* One-click flow from the Home chat box: prompt → outline → slides → editor, no stops. */
  useEffect(() => {
    const auto = loc.state?.auto;
    if (!auto || autoStarted.current) return;
    autoStarted.current = true;
    nav('.', { replace: true, state: null }); // a page refresh must not start a second generation
    const o: GenerateOptions = {
      ...opts, slideCount: auto.slideCount, templateId: auto.templateId, language: auto.language,
      themeId: auto.themeId || opts.themeId,
    };
    setTab('topic'); setText(auto.prompt); setOpts(o); setAutoMode(true);
    (async () => {
      setBusy(`Planning a ${o.slideCount}-slide outline…`);
      try {
        const r = await api.post<{ outline: OutlineItem[]; provider: string }>('/generate/outline', { content: auto.prompt, sourceKind: 'topic', options: o, analysis: null });
        const items = r.outline.map((x) => ({ ...x, _k: key() }));
        setOutline(items); setOutlineProvider(r.provider); setBusy(null);
        await generateWith(items, null, o, auto.prompt);
      } catch (e) {
        setBusy(null); setAutoMode(false); setStep('input');
        toast.error(errMsg(e), { duration: 8000 });
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------------------------- UI ---------------------------------- */
  if (autoMode && step !== 'generating') {
    return (
      <PremiumLoader title={busy ?? 'Getting started…'} subtitle={`“${text.length > 140 ? `${text.slice(0, 140)}…` : text}”`} />
    );
  }
  if (step === 'generating') {
    const done = genSlides.filter(Boolean).length;
    return (
      <div>
        <div className="card mb-5 overflow-hidden">
          <PremiumLoader compact title={`Generating “${genDeck?.title ?? '…'}”`} progress={done / Math.max(1, genSlides.length)}
            steps={['Writing every slide…', 'Choosing layouts and charts…', 'Adding speaker notes…', 'Applying your template…', 'Adding the final polish…']} />
          <div className="flex flex-wrap items-center justify-center gap-2 pb-4">
            <span className="chip">{done} / {genSlides.length} slides</span>
            {genProviders.map((p) => <ProviderBadge key={p} provider={p} />)}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {genSlides.map((s, i) => (
            <div key={i} className="card overflow-hidden">
              {s ? <ScaledSlide width={380} slide={s} themeId={genDeck?.themeId ?? opts.themeId} brand={genDeck?.brand ?? brand} className="!w-full" /> : <div className="skeleton aspect-video !rounded-none" />}
              <div className="px-3 py-2 text-xs text-slate-500">{i + 1}. {s?.title ?? outline[i]?.title}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <Stepper step={step} onBack={(s) => setStep(s)} />
      {busy && (
        <div className="card mb-4 overflow-hidden"><PremiumLoader compact title={busy} /></div>
      )}

      {step === 'input' && (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="card p-5">
            <div className="mb-4 flex flex-wrap gap-1">
              {([['topic', 'Generate from topic', Type], ['paste', 'Paste text', ClipboardPaste], ['file', 'Import file', FileUp], ['url', 'Import from URL', Link2]] as const)
                .filter(([k]) => (k !== 'file' || can('uploadFiles')) && (k !== 'url' || can('importUrl'))).map(([k, label, Icon]) => (
                <button key={k} className={`tab flex items-center gap-1.5 ${tab === k ? 'tab-active' : ''}`} onClick={() => { setTab(k); if (k === 'topic') setText(''); }}><Icon size={15} />{label}</button>
              ))}
            </div>
            {tab === 'topic' && (
              <div>
                <label className="label" htmlFor="topic">What is your presentation about?</label>
                <textarea id="topic" className="input min-h-[120px] text-base" placeholder="e.g. How Power BI dashboards improved plant OEE — for the monthly management review" value={text} onChange={(e) => setText(e.target.value)} />
              </div>
            )}
            {tab === 'paste' && (
              <div className="space-y-3">
                <textarea className="input min-h-[260px]" placeholder="Paste your notes, article or report here…" value={text} onChange={(e) => setText(e.target.value)} />
                <div className="flex flex-wrap gap-2 text-sm">
                  {([['generate', 'Generate (rewrite & expand)'], ['condense', 'Condense (summarize)'], ['preserve', 'Preserve (keep my exact text)']] as const).map(([m, l]) => (
                    <label key={m} className={`btn-outline cursor-pointer ${opts.pasteMode === m ? '!border-brand-500 !bg-brand-50 dark:!bg-brand-500/10' : ''}`}>
                      <input type="radio" className="sr-only" checked={opts.pasteMode === m} onChange={() => set('pasteMode', m)} />{l}
                    </label>
                  ))}
                </div>
              </div>
            )}
            {tab === 'file' && (
              <div className="space-y-3">
                <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}
                  className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 p-10 text-center hover:border-brand-500 dark:border-white/15">
                  <FileUp className="text-brand-600" />
                  <span className="font-semibold">{fileName || 'Drop a file or click to browse'}</span>
                  <span className="text-xs text-slate-500">PDF, DOCX, PPTX, TXT or MD — up to 25 MB</span>
                  <input type="file" className="hidden" accept=".pdf,.docx,.pptx,.txt,.md,.markdown" onChange={(e) => onFile(e.target.files?.[0])} />
                </label>
                {text && <textarea className="input min-h-[160px] font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} aria-label="Extracted text" />}
              </div>
            )}
            {tab === 'url' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input className="input" placeholder="https://example.com/article" value={url} onChange={(e) => setUrl(e.target.value)} />
                  <button className="btn-outline" onClick={onUrl} disabled={!url || !!busy}>Import</button>
                </div>
                {text && <textarea className="input min-h-[160px] font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} aria-label="Extracted text" />}
              </div>
            )}
            {(tab === 'file' || tab === 'url') && text && (
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {([['generate', 'Generate'], ['condense', 'Condense'], ['preserve', 'Preserve']] as const).map(([m, l]) => (
                  <label key={m} className={`btn-outline cursor-pointer ${opts.pasteMode === m ? '!border-brand-500 !bg-brand-50 dark:!bg-brand-500/10' : ''}`}>
                    <input type="radio" className="sr-only" checked={opts.pasteMode === m} onChange={() => set('pasteMode', m)} />{l}
                  </label>
                ))}
              </div>
            )}
            <div className="mt-5 flex items-center gap-3">
              <button className="btn-primary !px-5 !py-2.5" onClick={analyze} disabled={!!busy || content.length < 3}><Wand2 size={16} />Analyze with AI</button>
              <span className="text-xs text-slate-500">{content.length ? `${content.length.toLocaleString()} characters` : ''}</span>
            </div>
          </div>

          <OptionsPanel opts={opts} set={set} tpls={tpls} hasProfile={!!profile && Object.keys(profile).length > 0}
            onUploaded={async (f) => { await reloadTpls(); set('templateId', f.id); set('themeId', 'my-brand'); }} />
        </div>
      )}

      {step === 'analysis' && analysis && (
        <div className="card p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold">AI Analysis</h2>
            <ProviderBadge provider={analysisProvider} />
            {opts.useProfile ? <span className="chip"><UserCheck size={12} />Personal data ON</span> : <span className="chip !bg-slate-200 !text-slate-600 dark:!bg-white/10 dark:!text-slate-300">Personal data OFF</span>}
          </div>
          <p className="mb-1 text-lg font-semibold">{analysis.title}</p>
          <p className="mb-4 text-slate-600 dark:text-slate-300">{analysis.oneLineSummary}</p>
          <div className="grid gap-4 md:grid-cols-3">
            <Info label="Audience" value={analysis.audience} /><Info label="Purpose" value={analysis.purpose} /><Info label="Tone · Reading level" value={`${analysis.tone} · ${analysis.readingLevel}`} />
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <ListInfo label="Key themes" items={analysis.keyThemes} />
            <ListInfo label="Key points" items={analysis.keyPoints} />
            <ListInfo label="Data points found" items={analysis.dataPoints} empty="No numbers found — slides will use qualitative points (no invented stats)." />
            <ListInfo label="Suggested structure" items={analysis.suggestedStructure} />
            <ListInfo label="Gaps / missing" items={analysis.gaps} />
            <ListInfo label="Personal profile items used" items={analysis.profileItemsUsed} empty={opts.useProfile ? 'None' : 'Profile is OFF for this deck'} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button className="btn-outline" onClick={() => setStep('input')}><ArrowLeft size={16} />Back</button>
            <label className="flex items-center gap-2 text-sm">Slides
              <input type="number" min={1} max={40} className="input !w-20" value={opts.slideCount} onChange={(e) => set('slideCount', Math.max(1, Math.min(40, Number(e.target.value) || 1)))} />
            </label>
            <button className="btn-primary !px-5 !py-2.5" onClick={buildOutline} disabled={!!busy}><Sparkles size={16} />Build outline</button>
          </div>
        </div>
      )}

      {step === 'outline' && (
        <OutlineEditor outline={outline} setOutline={setOutline} provider={outlineProvider} busy={!!busy}
          slideCount={opts.slideCount} setSlideCount={(n) => set('slideCount', n)} onRegenerate={buildOutline} onGenerate={generate} onBack={() => setStep('analysis')} />
      )}
    </div>
  );
}

function Stepper({ step, onBack }: { step: Step; onBack: (s: Step) => void }) {
  const steps: [Step, string][] = [['input', '1. Content'], ['analysis', '2. AI analysis'], ['outline', '3. Outline'], ['generating', '4. Generate']];
  const idx = steps.findIndex(([s]) => s === step);
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
      {steps.map(([s, l], i) => (
        <button key={s} disabled={i >= idx} onClick={() => onBack(s)} className={`rounded-full px-3 py-1 font-medium ${i === idx ? 'bg-brand-600 text-white' : i < idx ? 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100' : 'bg-slate-200 text-slate-500 dark:bg-white/10'}`}>{l}</button>
      ))}
    </div>
  );
}

const Info = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><div className="label">{label}</div><div className="text-sm">{value || '—'}</div></div>
);
const ListInfo = ({ label, items, empty = '—' }: { label: string; items: string[]; empty?: string }) => (
  <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
    <div className="label">{label}</div>
    {items.length ? <ul className="list-disc space-y-0.5 pl-5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <div className="text-sm text-slate-500">{empty}</div>}
  </div>
);

function OptionsPanel({ opts, set, tpls, hasProfile, onUploaded }: { opts: GenerateOptions; set: <K extends keyof GenerateOptions>(k: K, v: GenerateOptions[K]) => void; tpls: Tpl[]; hasProfile: boolean; onUploaded: (f: { id: string }) => void }) {
  const brand = useApp((s) => s.brand);
  const { locked } = useTemplateAccess();
  const sel = <K extends keyof GenerateOptions>(k: K, label: string, values: readonly string[]) => (
    <div><label className="label">{label}</label>
      <select className="input" value={String(opts[k])} onChange={(e) => set(k, e.target.value as GenerateOptions[K])}>{values.map((v) => <option key={v}>{v}</option>)}</select>
    </div>
  );
  return (
    <div className="card space-y-3 p-5">
      <div><label className="label" htmlFor="tpl">Template</label>
        <select id="tpl" className="input" value={opts.templateId} onChange={(e) => {
          const t = tpls.find((x) => x.id === e.target.value);
          set('templateId', e.target.value);
          if (t) set('themeId', t.themeId);
        }}>
          <option value="">AI picks the style</option>
          <TemplateOptions tpls={tpls} locked={locked} />
        </select>
        <div className="mt-2 rounded-xl border border-dashed border-brand-300 bg-brand-50/50 p-2.5 dark:border-brand-500/30 dark:bg-brand-500/5">
          <FormatUploadButton className="btn-ghost w-full !justify-start !py-1.5 text-brand-700 dark:text-brand-100" onDone={onUploaded} />
          <p className="px-1 text-[11px] text-slate-500">Your own PowerPoint design — the AI builds the deck in its colours, fonts and slide structure.</p>
        </div>
      </div>
      <div><label className="label" htmlFor="sc">Number of slides (exact)</label>
        <input id="sc" type="number" min={1} max={40} className="input" value={opts.slideCount} onChange={(e) => set('slideCount', Math.max(1, Math.min(40, Number(e.target.value) || 1)))} /></div>
      {sel('outputType', 'Output type', OUTPUT_TYPES)}
      {sel('textAmount', 'Text amount', TEXT_AMOUNTS)}
      {sel('tone', 'Tone', TONES)}
      <div><label className="label" htmlFor="aud">Audience</label><input id="aud" className="input" placeholder="e.g. plant managers" value={opts.audience} onChange={(e) => set('audience', e.target.value)} /></div>
      {sel('language', 'Language', LANGUAGES)}
      {sel('imageSource', 'Images', IMAGE_SOURCES)}
      <div><label className="label">Theme</label>
        <select className="input" value={opts.themeId} onChange={(e) => set('themeId', e.target.value)}>
          {allThemes(brand).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      <label className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 p-3 text-sm dark:bg-brand-500/10">
        <span><span className="font-semibold">Use my personal data</span><br /><span className="text-xs text-slate-500">{hasProfile ? 'Applies your profile facts, rules & brand' : 'No profile yet — add one in Account'}</span></span>
        <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={opts.useProfile} onChange={(e) => set('useProfile', e.target.checked)} />
      </label>
    </div>
  );
}

function OutlineRow({ item, i, update, remove }: { item: OItem; i: number; update: (o: OItem) => void; remove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item._k });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={`card flex gap-3 p-3 ${isDragging ? 'shadow-xl ring-2 ring-brand-500' : ''}`}>
      <button className="cursor-grab touch-none self-start pt-2 text-slate-400" aria-label="Drag to reorder" {...attributes} {...listeners}><GripVertical size={18} /></button>
      <div className="w-7 pt-2 text-sm font-bold text-brand-600">{i + 1}</div>
      <div className="min-w-0 flex-1 space-y-2">
        <input className="input font-semibold" value={item.title} onChange={(e) => update({ ...item, title: e.target.value })} aria-label="Slide title" />
        <textarea className="input min-h-[60px] text-sm" value={item.keyBullets.join('\n')} placeholder="Key points (one per line)"
          onChange={(e) => update({ ...item, keyBullets: e.target.value.split('\n') })} aria-label="Key bullets" />
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select className="input !w-auto !py-1 text-xs" value={item.suggestedLayout} onChange={(e) => update({ ...item, suggestedLayout: e.target.value as OItem['suggestedLayout'] })}>
            {LAYOUTS.map((l) => <option key={l}>{l}</option>)}
          </select>
          <label className="flex items-center gap-1"><input type="checkbox" checked={item.needsImage} onChange={(e) => update({ ...item, needsImage: e.target.checked })} />Image</label>
          {item.needsImage && <input className="input !w-48 !py-1 text-xs" value={item.imageQuery} placeholder="Image search" onChange={(e) => update({ ...item, imageQuery: e.target.value })} />}
        </div>
      </div>
      <button className="btn-danger self-start !p-2" onClick={remove} aria-label="Delete slide"><Trash2 size={16} /></button>
    </div>
  );
}

function OutlineEditor({ outline, setOutline, provider, busy, slideCount, setSlideCount, onRegenerate, onGenerate, onBack }: {
  outline: OItem[]; setOutline: (o: OItem[]) => void; provider: string; busy: boolean; slideCount: number;
  setSlideCount: (n: number) => void; onRegenerate: () => void; onGenerate: () => void; onBack: () => void;
}) {
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = outline.findIndex((o) => o._k === e.active.id), to = outline.findIndex((o) => o._k === e.over!.id);
    setOutline(arrayMove(outline, from, to));
  };
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">Outline</h2>
        <span className="chip">{outline.length} slides</span>
        <ProviderBadge provider={provider} />
        <span className="text-xs text-slate-500">Nothing is generated until you click “Generate presentation”.</span>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={outline.map((o) => o._k)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {outline.map((o, i) => (
              <OutlineRow key={o._k} item={o} i={i} update={(n) => setOutline(outline.map((x) => (x._k === o._k ? n : x)))} remove={() => setOutline(outline.filter((x) => x._k !== o._k))} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <button className="btn-outline mt-3" onClick={() => setOutline([...outline, { _k: key(), slideNumber: outline.length + 1, title: 'New slide', keyBullets: [], suggestedLayout: 'title-bullets', needsImage: false, imageQuery: '' }])}><Plus size={16} />Add slide</button>
      <div className="sticky bottom-0 mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-slate-50/90 py-4 backdrop-blur dark:border-white/10 dark:bg-[#0b0b14]/90">
        <button className="btn-outline" onClick={onBack}><ArrowLeft size={16} />Back</button>
        <label className="flex items-center gap-2 text-sm">Slide count
          <input type="number" min={1} max={40} className="input !w-20" value={slideCount} onChange={(e) => setSlideCount(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} />
        </label>
        <button className="btn-outline" onClick={onRegenerate} disabled={busy}><RefreshCw size={16} />Regenerate outline</button>
        <button className="btn-primary ml-auto !px-5 !py-2.5" onClick={onGenerate} disabled={busy || !outline.length}><Sparkles size={16} />Generate presentation ({outline.length})</button>
      </div>
    </div>
  );
}
