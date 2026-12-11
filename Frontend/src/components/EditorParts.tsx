import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Copy, Plus, Trash2, X, Upload, Search, Link2, ImageOff, Send, Sparkles, Loader2, Copy as CopyIcon, Globe } from 'lucide-react';
import type { Block, BrandSnapshot, Slide, SlideAction } from '@shared';
import { LANGUAGES } from '@shared';
import { api, errMsg } from '../lib/api';
import { ScaledSlide } from './slide/SlideView';
import { ProviderBadge } from './Shell';

/* ---------------- Modal ---------------- */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={onClose}>
      <div className={`card max-h-[90vh] w-full overflow-auto p-5 ${wide ? 'max-w-4xl' : 'max-w-lg'}`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="mb-4 flex items-center"><h3 className="text-lg font-bold">{title}</h3><button className="btn-ghost ml-auto !p-1.5" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        {children}
      </div>
    </div>
  );
}

/* ---------------- Thumbnails (drag & drop) ---------------- */
function Thumb({ slide, i, active, themeId, brand, onSelect, onDuplicate, onDelete }: { slide: Slide; i: number; active: boolean; themeId: string; brand?: BrandSnapshot | null; onSelect: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slide.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }} className="group relative flex gap-2">
      <span className="w-5 pt-1 text-right text-xs text-slate-500">{i + 1}</span>
      <button {...attributes} {...listeners} onClick={onSelect} aria-label={`Slide ${i + 1}`}
        className={`overflow-hidden rounded-md ring-2 transition ${active ? 'ring-brand-500' : 'ring-transparent hover:ring-slate-300 dark:hover:ring-white/20'} ${isDragging ? 'opacity-70 shadow-xl' : ''}`}>
        <ScaledSlide width={168} slide={slide} themeId={themeId} brand={brand} />
      </button>
      <div className="absolute right-1 top-1 hidden gap-0.5 group-hover:flex">
        <button className="rounded bg-black/60 p-1 text-white" title="Duplicate" onClick={onDuplicate}><Copy size={12} /></button>
        <button className="rounded bg-black/60 p-1 text-white" title="Delete" onClick={onDelete}><Trash2 size={12} /></button>
      </div>
    </div>
  );
}

export function ThumbList({ slides, current, themeId, brand, onSelect, onMove, onAdd, onDuplicate, onDelete }: {
  slides: Slide[]; current: number; themeId: string; brand?: BrandSnapshot | null; onSelect: (i: number) => void; onMove: (a: number, b: number) => void;
  onAdd: () => void; onDuplicate: (i: number) => void; onDelete: (i: number) => void;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const end = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    onMove(slides.findIndex((s) => s.id === e.active.id), slides.findIndex((s) => s.id === e.over!.id));
  };
  return (
    <div className="flex flex-col gap-3 p-3">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
        <SortableContext items={slides.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {slides.map((s, i) => (
            <Thumb key={s.id} slide={s} i={i} active={i === current} themeId={themeId} brand={brand} onSelect={() => onSelect(i)} onDuplicate={() => onDuplicate(i)} onDelete={() => onDelete(i)} />
          ))}
        </SortableContext>
      </DndContext>
      <button className="btn-outline ml-7" onClick={onAdd}><Plus size={14} />Add slide</button>
    </div>
  );
}

/* ---------------- Image picker ---------------- */
interface ImgResult { url: string; thumb: string; alt: string; credit: string; creditUrl?: string; source: string }

async function fileToDataUrl(f: File, max = 1600): Promise<string> {
  const src = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(f); });
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(f.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.86);
}
export { fileToDataUrl };

export function ImagePicker({ initialQuery, onPick, onRemove, onClose }: { initialQuery: string; onPick: (img: { url: string; alt: string; credit: string; creditUrl?: string; query: string }) => void; onRemove: () => void; onClose: () => void }) {
  const [q, setQ] = useState(initialQuery);
  const [res, setRes] = useState<ImgResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const search = async () => {
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await api.get<{ results: ImgResult[]; configured: { unsplash: boolean; openverse: boolean } }>(`/images/search?q=${encodeURIComponent(q)}`);
      setRes(r.results);
      setNote(!r.configured.unsplash && !r.configured.openverse ? 'Photo search is switched off (set UNSPLASH_ACCESS_KEY, or OPENVERSE_ENABLED=true, in server/.env). You can still upload an image or paste a link.' : r.results.length ? '' : 'No results — try other words.');
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  useEffect(() => { if (initialQuery) search(); /* eslint-disable-next-line */ }, []);
  return (
    <Modal title="Replace image" onClose={onClose} wide>
      <div className="mb-3 flex gap-2">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} placeholder="Search stock photos" />
        <button className="btn-primary" onClick={search} disabled={busy}>{busy ? <Loader2 className="animate-spin" size={16} /> : <Search size={16} />}Search</button>
      </div>
      {note && <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">{note}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {res?.map((r) => (
          <button key={r.url} className="group relative overflow-hidden rounded-lg" onClick={() => { onPick({ url: r.url, alt: r.alt, credit: r.credit, creditUrl: r.creditUrl, query: q }); onClose(); }}>
            <img src={r.thumb} alt={r.alt} className="aspect-video w-full object-cover transition group-hover:scale-105" />
            <span className="absolute bottom-0 left-0 right-0 truncate bg-black/50 px-1.5 py-0.5 text-[10px] text-white">{r.credit}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
        <label className="btn-outline cursor-pointer"><Upload size={16} />Upload my image
          <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            try { onPick({ url: await fileToDataUrl(f), alt: f.name, credit: '', query: q }); onClose(); } catch { toast.error('Could not read that image.'); }
          }} />
        </label>
        <div className="flex flex-1 gap-2"><input className="input" placeholder="…or paste an image link" value={link} onChange={(e) => setLink(e.target.value)} />
          <button className="btn-outline" disabled={!/^https?:\/\//.test(link)} onClick={() => { onPick({ url: link, alt: '', credit: '', query: q }); onClose(); }}><Link2 size={16} />Use</button></div>
        <button className="btn-danger" onClick={() => { onRemove(); onClose(); }}><ImageOff size={16} />Remove image</button>
      </div>
    </Modal>
  );
}

/* ---------------- Per-slide AI menu ---------------- */
const ACTIONS: [SlideAction, string][] = [
  ['rewrite', 'Rewrite'], ['shorten', 'Shorten'], ['expand', 'Expand'], ['visual', 'Make more visual'], ['layout', 'Change layout'],
  ['regenerate', 'Regenerate this slide'], ['grammar', 'Fix grammar'], ['to-table', 'Turn into table'], ['to-chart', 'Turn into chart'], ['to-timeline', 'Turn into timeline'],
];
export function SlideAIMenu({ onAction, busy }: { onAction: (a: SlideAction, opts?: { targetLanguage?: string; extra?: string }) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState('Hindi');
  const [extra, setExtra] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', c);
    return () => document.removeEventListener('mousedown', c);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button className="btn-primary !py-1.5" onClick={() => setOpen(!open)} disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}AI</button>
      {open && (
        <div className="card absolute right-0 top-10 z-40 w-64 p-2 text-sm">
          <input className="input mb-2 !py-1.5 text-xs" placeholder="Optional extra instruction…" value={extra} onChange={(e) => setExtra(e.target.value)} />
          {ACTIONS.map(([a, l]) => (
            <button key={a} className="btn-ghost w-full !justify-start !py-1.5" onClick={() => { setOpen(false); onAction(a, { extra: extra || undefined }); }}>{l}</button>
          ))}
          <div className="mt-1 flex gap-1 border-t border-slate-200 pt-2 dark:border-white/10">
            <select className="input !py-1 text-xs" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select>
            <button className="btn-outline !py-1 text-xs" onClick={() => { setOpen(false); onAction('translate', { targetLanguage: lang, extra: extra || undefined }); }}><Globe size={13} />Translate</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Global AI chat ---------------- */
interface Msg { role: 'user' | 'assistant'; text: string; provider?: string }
export function ChatPanel({ deckId, getState, onResult, onClose }: {
  deckId: string; getState: () => { slides: Slide[]; title: string; themeId: string };
  onResult: (r: { slides: Slide[]; title: string; themeId?: string | null }) => void; onClose: () => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([{ role: 'assistant', text: 'Hi! Tell me how to change the deck — e.g. “make the whole deck more formal” or “add a slide about pricing after slide 3”. You can also ask questions like “what is my company name?”.' }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);
  const send = async () => {
    const message = input.trim();
    if (!message || busy) return;
    setInput(''); setMsgs((m) => [...m, { role: 'user', text: message }]); setBusy(true);
    try {
      const st = getState();
      const r = await api.post<{ reply: string; patch: unknown[]; slides: Slide[]; title: string; themeId: string | null; provider: string }>(`/decks/${deckId}/ai/chat`, {
        message, history: msgs.slice(-8).map((m) => ({ role: m.role, text: m.text })), slides: st.slides, title: st.title, themeId: st.themeId,
      });
      if (r.patch.length) onResult({ slides: r.slides, title: r.title, themeId: r.themeId });
      setMsgs((m) => [...m, { role: 'assistant', text: r.reply + (r.patch.length ? `\n\n✓ Applied ${r.patch.length} change${r.patch.length > 1 ? 's' : ''} (Ctrl+Z to undo)` : ''), provider: r.provider }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', text: `⚠️ ${errMsg(e)}` }]);
    } finally { setBusy(false); }
  };
  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white dark:border-white/10 dark:bg-[#10101c] md:w-96">
      <div className="flex items-center border-b border-slate-200 p-3 dark:border-white/10"><Sparkles size={16} className="mr-2 text-brand-600" /><b>Edit with AI</b><button className="btn-ghost ml-auto !p-1" onClick={onClose} aria-label="Close chat"><X size={16} /></button></div>
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.role === 'user' ? 'ml-auto bg-brand-600 text-white' : 'bg-slate-100 dark:bg-white/5'}`}>
            {m.text}{m.provider && <div className="mt-1"><ProviderBadge provider={m.provider} /></div>}
          </div>
        ))}
        {busy && <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={14} className="animate-spin" />Thinking…</div>}
        <div ref={end} />
      </div>
      <div className="flex gap-2 border-t border-slate-200 p-3 dark:border-white/10">
        <textarea className="input min-h-[44px] resize-none" rows={2} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type an instruction…"
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="btn-primary self-end" onClick={send} disabled={busy || !input.trim()} aria-label="Send"><Send size={16} /></button>
      </div>
    </aside>
  );
}

/* ---------------- Chart data editor ---------------- */
export function ChartDataEditor({ block, onSave, onClose }: { block: Extract<Block, { type: 'chart' }>; onSave: (b: Block) => void; onClose: () => void }) {
  const [b, setB] = useState(block);
  const rows = b.labels.map((l, i) => [l, b.values[i] ?? 0] as const);
  const setRow = (i: number, l: string, v: number) => setB({ ...b, labels: b.labels.map((x, k) => (k === i ? l : x)), values: b.labels.map((_, k) => (k === i ? v : b.values[k] ?? 0)) });
  return (
    <Modal title="Chart data" onClose={onClose}>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <input className="input" value={b.title} placeholder="Chart title" onChange={(e) => setB({ ...b, title: e.target.value })} />
        <select className="input" value={b.chartType} onChange={(e) => setB({ ...b, chartType: e.target.value as 'bar' })}><option value="bar">Bar</option><option value="line">Line</option><option value="pie">Pie</option></select>
      </div>
      <div className="space-y-1.5">
        {rows.map(([l, v], i) => (
          <div key={i} className="flex gap-2">
            <input className="input" value={l} onChange={(e) => setRow(i, e.target.value, v)} aria-label="Label" />
            <input className="input !w-32" type="number" value={v} onChange={(e) => setRow(i, l, Number(e.target.value))} aria-label="Value" />
            <button className="btn-danger !p-2" onClick={() => setB({ ...b, labels: b.labels.filter((_, k) => k !== i), values: b.values.filter((_, k) => k !== i) })}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button className="btn-outline" onClick={() => setB({ ...b, labels: [...b.labels, `Item ${b.labels.length + 1}`], values: [...b.values, 0] })}><Plus size={14} />Row</button>
        <button className="btn-primary ml-auto" onClick={() => { onSave(b); onClose(); }}>Save</button>
      </div>
    </Modal>
  );
}

/* ---------------- Share dialog ---------------- */
export function ShareDialog({ deckId, initialShareId, onClose, onChange }: { deckId: string; initialShareId?: string | null; onClose: () => void; onChange: (id: string | null) => void }) {
  const [shareId, setShareId] = useState(initialShareId ?? null);
  const [busy, setBusy] = useState(false);
  const link = shareId ? `${location.origin}/p/${shareId}` : '';
  const create = async () => {
    setBusy(true);
    try { const r = await api.post<{ shareId: string }>(`/decks/${deckId}/share`); setShareId(r.shareId); onChange(r.shareId); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const disable = async () => {
    setBusy(true);
    try { await api.del(`/decks/${deckId}/share`); setShareId(null); onChange(null); toast.success('Link disabled'); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Share" onClose={onClose}>
      <p className="mb-3 text-sm text-slate-500">Anyone with the link can view this deck as a read-only web page. Your personal data profile is never included.</p>
      {shareId ? (
        <>
          <div className="flex gap-2"><input className="input" readOnly value={link} onFocus={(e) => e.target.select()} />
            <button className="btn-primary" onClick={() => { navigator.clipboard.writeText(link); toast.success('Link copied'); }}><CopyIcon size={16} />Copy</button></div>
          <div className="mt-3 flex gap-2"><a className="btn-outline" href={link} target="_blank" rel="noreferrer">Open</a><button className="btn-danger ml-auto" onClick={disable} disabled={busy}>Disable link</button></div>
        </>
      ) : <button className="btn-primary" onClick={create} disabled={busy}>Create public link</button>}
    </Modal>
  );
}

export function newBlock(type: Block['type']): Block {
  switch (type) {
    case 'paragraph': return { type, text: 'New paragraph' };
    case 'bulletList': return { type, items: ['Point one', 'Point two'] };
    case 'numberedList': return { type, items: ['Step one', 'Step two'] };
    case 'quote': return { type, text: 'Quote text', author: '' };
    case 'stat': return { type, value: '00', label: 'What this number means' };
    case 'twoColumn': return { type, left: { heading: 'Left', items: ['Point'] }, right: { heading: 'Right', items: ['Point'] } };
    case 'table': return { type, headers: ['Column A', 'Column B'], rows: [['…', '…'], ['…', '…']] };
    case 'timeline': return { type, steps: [{ label: 'Phase 1', text: '…' }, { label: 'Phase 2', text: '…' }, { label: 'Phase 3', text: '…' }] };
    case 'process': return { type, steps: [{ label: 'Input', text: '…' }, { label: 'Process', text: '…' }, { label: 'Output', text: '…' }] };
    case 'cards': return { type, cards: [{ icon: '🎯', title: 'Card', text: '…' }, { icon: '⚙️', title: 'Card', text: '…' }, { icon: '🚀', title: 'Card', text: '…' }] };
    case 'chart': return { type, chartType: 'bar', title: '', labels: ['A', 'B', 'C'], values: [0, 0, 0] };
    case 'callout': return { type, text: 'Important note', tone: 'info' };
  }
}
