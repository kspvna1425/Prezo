import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Bold, Italic, Underline, List, AlignLeft, AlignCenter, AlignRight, Undo2, Redo2, Play, Share2, Download,
  MessageSquare, Palette, Plus, Image as ImageIcon, BarChart3, Trash2, ChevronUp, ChevronDown, MonitorPlay, Check, Loader2, Heading2, Heading3, Pilcrow, Save,
} from 'lucide-react';
import { LAYOUTS, type Block, type Deck, type Slide, type SlideAction } from '@shared';
import { api, errMsg } from '../lib/api';
import { useEditor } from '../store/editor';
import { useApp } from '../store/app';
import { SlideView, SLIDE_W, SLIDE_H } from '../components/slide/SlideView';
import { ThumbList, ImagePicker, SlideAIMenu, ChatPanel, ChartDataEditor, ShareDialog, newBlock } from '../components/EditorParts';
import { allThemes } from '../themes/themes';
import { DarkToggle, ProviderBadge } from '../components/Shell';
import { plainText } from '../components/slide/EditableText';

const BLOCK_TYPES: [Block['type'], string][] = [
  ['paragraph', 'Paragraph'], ['bulletList', 'Bullet list'], ['numberedList', 'Numbered list'], ['quote', 'Quote'], ['stat', 'Big number'],
  ['twoColumn', 'Two columns'], ['table', 'Comparison table'], ['timeline', 'Timeline'], ['process', 'Process arrows'], ['cards', 'Cards grid'], ['chart', 'Chart'], ['callout', 'Callout'],
];

export default function Editor() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const ed = useEditor();
  const { deck, current, selectedBlock } = ed;
  const appBrand = useApp((s) => s.brand);
  const can = useApp((s) => s.can);
  const brand = deck?.brand ?? appBrand;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [chat, setChat] = useState(false);
  const [imgOpen, setImgOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [lastProvider, setLastProvider] = useState('');
  const [exporting, setExporting] = useState<string | null>(null);
  const [menu, setMenu] = useState<'theme' | 'export' | 'present' | 'block' | null>(null);
  const canvasBox = useRef<HTMLDivElement>(null);
  const [canvasW, setCanvasW] = useState(900);

  useEffect(() => {
    setLoading(true);
    api.get<Deck>(`/decks/${id}`).then((d) => { ed.load(d); setLoading(false); }).catch((e) => { toast.error(errMsg(e)); nav('/presentations'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // fit canvas
  useEffect(() => {
    const el = canvasBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth - 48, h = el.clientHeight - 48;
      setCanvasW(Math.max(280, Math.min(w, (h * SLIDE_W) / SLIDE_H)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, chat]);

  // autosave (debounced)
  const save = useCallback(async () => {
    const st = useEditor.getState();
    if (!st.deck || st.version === st.savedVersion) return;
    const v = st.version;
    setSaving(true);
    try {
      await api.put(`/decks/${st.deck.id}`, { title: st.deck.title, themeId: st.deck.themeId, slides: st.deck.slides });
      useEditor.getState().markSaved(v);
    } catch (e) { toast.error(`Autosave failed: ${errMsg(e)}`); } finally { setSaving(false); }
  }, []);
  useEffect(() => {
    if (!ed.version) return;
    const t = setTimeout(save, 2500);
    return () => clearTimeout(t);
  }, [ed.version, save]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { const s = useEditor.getState(); if (s.version !== s.savedVersion) { e.preventDefault(); save(); } };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); save(); };
  }, [save]);

  // keyboard shortcuts (outside text editing)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); useEditor.getState().undo(); }
      else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); useEditor.getState().redo(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      else if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); const s = useEditor.getState(); s.setCurrent(s.current + 1); }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); const s = useEditor.getState(); s.setCurrent(s.current - 1); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [save]);

  if (loading || !deck) {
    return <div className="flex h-full"><div className="w-52 space-y-3 p-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton aspect-video" />)}</div><div className="flex-1 p-10"><div className="skeleton aspect-video" /></div></div>;
  }
  const slide = deck.slides[current];
  const upd = (s: Slide) => ed.updateSlide(current, s);
  const block = selectedBlock != null ? slide.blocks[selectedBlock] : undefined;
  const exec = (cmd: string) => document.execCommand(cmd);
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  const toggleList = () => {
    if (selectedBlock == null || !block) return toast('Click a text block first.');
    if (block.type === 'paragraph') upd({ ...slide, blocks: slide.blocks.map((b, i) => (i === selectedBlock ? { type: 'bulletList', items: block.text.split(/<br\s*\/?>/i).filter((x) => plainText(x).trim()) } : b)) });
    else if (block.type === 'bulletList' || block.type === 'numberedList') upd({ ...slide, blocks: slide.blocks.map((b, i) => (i === selectedBlock ? { type: 'paragraph', text: block.items.join('<br>') } : b)) });
  };
  const setLevel = (level: 'h2' | 'h3' | 'body') => {
    if (!block || block.type !== 'paragraph') return toast('Select a paragraph block to change its heading level.');
    upd({ ...slide, blocks: slide.blocks.map((b, i) => (i === selectedBlock ? { ...block, level } : b)) });
  };
  const moveBlock = (d: -1 | 1) => {
    if (selectedBlock == null) return;
    const j = selectedBlock + d;
    if (j < 0 || j >= slide.blocks.length) return;
    const bl = [...slide.blocks];
    [bl[selectedBlock], bl[j]] = [bl[j], bl[selectedBlock]];
    upd({ ...slide, blocks: bl });
    ed.setSelectedBlock(j);
  };

  const runAI = async (action: SlideAction, o?: { targetLanguage?: string; extra?: string }) => {
    setAiBusy(true);
    try {
      const r = await api.post<{ slide: Slide; provider: string }>(`/decks/${deck.id}/ai/slide`, { index: current, action, slides: deck.slides, ...o });
      ed.updateSlide(current, r.slide);
      setLastProvider(r.provider);
      toast.success('Slide updated — Ctrl+Z to undo');
    } catch (e) { toast.error(errMsg(e)); } finally { setAiBusy(false); }
  };

  const doExport = async (kind: 'pptx' | 'pdf' | 'png' | 'png-all') => {
    setMenu(null);
    await save();
    setExporting(kind);
    const d = { title: deck.title, themeId: deck.themeId, slides: deck.slides, brand };
    try {
      if (kind === 'pptx') await (await import('../export/pptx')).exportPptx(d);
      else if (kind === 'pdf') await (await import('../export/pdfPng')).exportPdf(d, (n, t) => setExporting(`pdf ${n}/${t}`));
      else await (await import('../export/pdfPng')).exportPng(d, kind === 'png' ? 'current' : 'all', current, (n, t) => setExporting(`png ${n}/${t}`));
      toast.success('Export ready');
    } catch (e) { console.error(e); toast.error(`Export failed: ${errMsg(e)}`); } finally { setExporting(null); }
  };

  const unsaved = ed.version !== ed.savedVersion;
  const saveNow = async () => {
    if (!unsaved) { toast.success('All changes are saved'); return; }
    await save();
    const st = useEditor.getState();
    if (st.version === st.savedVersion) toast.success('Presentation saved');
  };
  const TB = ({ onClick, title, children, active }: { onClick: () => void; title: string; children: React.ReactNode; active?: boolean }) => (
    <button className={`btn-ghost !p-1.5 ${active ? '!bg-brand-100 dark:!bg-brand-500/20' : ''}`} title={title} aria-label={title} onMouseDown={keepFocus} onClick={onClick}>{children}</button>
  );

  return (
    <div className="flex h-full flex-col" onClick={() => menu && setMenu(null)}>
      {/* top bar */}
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#0f0f1a]">
        <Link to="/presentations" className="btn-ghost !p-1.5" aria-label="Back to my presentations"><ArrowLeft size={18} /></Link>
        <input className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-1 text-base font-semibold outline-none hover:bg-slate-100 focus:bg-slate-100 dark:hover:bg-white/5 dark:focus:bg-white/5 sm:max-w-sm" value={deck.title}
          onChange={(e) => useEditor.setState((s) => ({ deck: s.deck && { ...s.deck, title: e.target.value }, version: s.version + 1 }))} aria-label="Deck title" />
        <ProviderBadge provider={lastProvider} />
        <div className="ml-auto flex items-center gap-1">
          <button onClick={saveNow} disabled={saving} title={unsaved ? 'Save changes (Ctrl+S)' : 'All changes saved'} aria-label="Save"
            className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition ${unsaved
              ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30 hover:bg-brand-700'
              : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5'}`}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : unsaved ? <Save size={16} /> : <Check size={16} className="text-emerald-500" />}
            <span className="hidden sm:inline">{saving ? 'Saving…' : unsaved ? 'Save' : 'Saved'}</span>
            {unsaved && !saving && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-[#0b0b14]" />}
          </button>
          <button className="btn-ghost !p-1.5" title="Undo (Ctrl+Z)" onClick={ed.undo} disabled={!ed.past.length}><Undo2 size={17} /></button>
          <button className="btn-ghost !p-1.5" title="Redo (Ctrl+Y)" onClick={ed.redo} disabled={!ed.future.length}><Redo2 size={17} /></button>
          <div className="relative">
            <button className="btn-outline !py-1.5" onClick={(e) => { e.stopPropagation(); setMenu(menu === 'theme' ? null : 'theme'); }}><Palette size={15} /><span className="hidden lg:inline">Theme</span></button>
            {menu === 'theme' && (
              <div className="card absolute right-0 top-10 z-40 grid max-h-[70vh] w-72 grid-cols-2 gap-2 overflow-auto p-2" onClick={(e) => e.stopPropagation()}>
                {allThemes(brand).map((t) => (
                  <button key={t.id} onClick={() => ed.setTheme(t.id)} className={`overflow-hidden rounded-lg text-left ring-2 ${deck.themeId === t.id ? 'ring-brand-500' : 'ring-transparent'}`}>
                    <div className="h-14 p-2" style={{ background: t.background, color: t.text, fontFamily: t.headingFont }}><div className="text-sm font-bold">Aa</div><div className="mt-1 h-1.5 w-8 rounded" style={{ background: t.accent }} /></div>
                    <div className="bg-slate-50 px-2 py-1 text-xs dark:bg-white/5">{t.name}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className={`btn-outline !py-1.5 ${chat ? '!border-brand-500' : ''}`} onClick={() => setChat(!chat)}><MessageSquare size={15} /><span className="hidden lg:inline">Edit with AI</span></button>
          {can('share') && <button className="btn-outline !py-1.5" onClick={() => setShareOpen(true)}><Share2 size={15} /><span className="hidden lg:inline">Share</span></button>}
          {can('export') && <div className="relative">
            <button className="btn-outline !py-1.5" disabled={!!exporting} onClick={(e) => { e.stopPropagation(); setMenu(menu === 'export' ? null : 'export'); }}>
              {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}<span className="hidden lg:inline">{exporting ? `Exporting ${exporting}…` : 'Export'}</span>
            </button>
            {menu === 'export' && (
              <div className="card absolute right-0 top-10 z-40 w-56 p-1 text-sm">
                <button className="btn-ghost w-full !justify-start" onClick={() => doExport('pptx')}>PowerPoint (.pptx)</button>
                <button className="btn-ghost w-full !justify-start" onClick={() => doExport('pdf')}>PDF (16:9)</button>
                <button className="btn-ghost w-full !justify-start" onClick={() => doExport('png')}>PNG — current slide</button>
                <button className="btn-ghost w-full !justify-start" onClick={() => doExport('png-all')}>PNG — all slides (.zip)</button>
              </div>
            )}
          </div>}
          <div className="relative">
            <button className="btn-primary !py-1.5" onClick={(e) => { e.stopPropagation(); setMenu(menu === 'present' ? null : 'present'); }}><Play size={15} />Present</button>
            {menu === 'present' && (
              <div className="card absolute right-0 top-10 z-40 w-56 p-1 text-sm">
                <button className="btn-ghost w-full !justify-start" onClick={async () => { await save(); nav(`/present/${deck.id}?start=${current}`); }}><Play size={14} />From this slide</button>
                <button className="btn-ghost w-full !justify-start" onClick={async () => { await save(); nav(`/present/${deck.id}?start=0`); }}><Play size={14} />From the beginning</button>
                <button className="btn-ghost w-full !justify-start" onClick={async () => { await save(); window.open(`/presenter/${deck.id}`, `presenter-${deck.id}`, 'width=1200,height=760'); nav(`/present/${deck.id}?start=${current}`); }}><MonitorPlay size={14} />With presenter view</button>
              </div>
            )}
          </div>
          <DarkToggle />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* thumbnails */}
        <aside className="hidden w-52 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0c0c16] md:block">
          <ThumbList slides={deck.slides} current={current} themeId={deck.themeId} brand={brand}
            onSelect={ed.setCurrent} onMove={ed.moveSlide} onAdd={() => ed.addSlide(current)} onDuplicate={ed.duplicateSlide}
            onDelete={(i) => { if (deck.slides.length > 1) ed.removeSlide(i); }} />
        </aside>

        {/* canvas */}
        <section className="flex min-w-0 flex-1 flex-col">
          {/* format toolbar */}
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-white px-2 py-1.5 dark:border-white/10 dark:bg-[#0f0f1a]">
            <TB title="Bold" onClick={() => exec('bold')}><Bold size={16} /></TB>
            <TB title="Italic" onClick={() => exec('italic')}><Italic size={16} /></TB>
            <TB title="Underline" onClick={() => exec('underline')}><Underline size={16} /></TB>
            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
            <TB title="Toggle bullet list" onClick={toggleList}><List size={16} /></TB>
            <TB title="Heading" onClick={() => setLevel('h2')} active={block?.type === 'paragraph' && block.level === 'h2'}><Heading2 size={16} /></TB>
            <TB title="Sub-heading" onClick={() => setLevel('h3')} active={block?.type === 'paragraph' && block.level === 'h3'}><Heading3 size={16} /></TB>
            <TB title="Body text" onClick={() => setLevel('body')}><Pilcrow size={16} /></TB>
            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
            <TB title="Align left" active={!slide.align || slide.align === 'left'} onClick={() => upd({ ...slide, align: 'left' })}><AlignLeft size={16} /></TB>
            <TB title="Align center" active={slide.align === 'center'} onClick={() => upd({ ...slide, align: 'center' })}><AlignCenter size={16} /></TB>
            <TB title="Align right" active={slide.align === 'right'} onClick={() => upd({ ...slide, align: 'right' })}><AlignRight size={16} /></TB>
            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
            <select className="input !w-auto !py-1 text-xs" value={slide.layout} onChange={(e) => upd({ ...slide, layout: e.target.value as Slide['layout'] })} aria-label="Layout">
              {LAYOUTS.map((l) => <option key={l}>{l}</option>)}
            </select>
            <div className="relative">
              <button className="btn-ghost !py-1 text-xs" onClick={(e) => { e.stopPropagation(); setMenu(menu === 'block' ? null : 'block'); }}><Plus size={14} />Block</button>
              {menu === 'block' && (
                <div className="card absolute left-0 top-9 z-40 w-48 p-1 text-sm">
                  {BLOCK_TYPES.map(([t, l]) => (
                    <button key={t} className="btn-ghost w-full !justify-start !py-1" onClick={() => { upd({ ...slide, blocks: [...slide.blocks, newBlock(t)] }); ed.setSelectedBlock(slide.blocks.length); }}>{l}</button>
                  ))}
                </div>
              )}
            </div>
            {selectedBlock != null && block && (
              <>
                <TB title="Move block up" onClick={() => moveBlock(-1)}><ChevronUp size={16} /></TB>
                <TB title="Move block down" onClick={() => moveBlock(1)}><ChevronDown size={16} /></TB>
                {block.type === 'chart' && <TB title="Edit chart data" onClick={() => setChartOpen(true)}><BarChart3 size={16} /></TB>}
                <TB title="Delete block" onClick={() => { upd({ ...slide, blocks: slide.blocks.filter((_, i) => i !== selectedBlock) }); ed.setSelectedBlock(null); }}><Trash2 size={16} /></TB>
              </>
            )}
            <TB title="Image" onClick={() => setImgOpen(true)}><ImageIcon size={16} /></TB>
            <div className="ml-auto"><SlideAIMenu busy={aiBusy} onAction={runAI} /></div>
          </div>

          <div ref={canvasBox} className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto bg-slate-100 p-6 dark:bg-[#08080f]">
            {aiBusy && <div className="absolute inset-0 z-10 grid place-items-center bg-white/40 backdrop-blur-[1px] dark:bg-black/30"><div className="card flex items-center gap-2 px-4 py-2 text-sm"><Loader2 size={16} className="animate-spin" />AI is working on this slide…</div></div>}
            <div className="shadow-2xl" style={{ width: canvasW, height: (canvasW * SLIDE_H) / SLIDE_W }}>
              <div style={{ transform: `scale(${canvasW / SLIDE_W})`, transformOrigin: '0 0', width: SLIDE_W, height: SLIDE_H }}>
                <SlideView key={`${slide.id}-${deck.themeId}`} slide={slide} themeId={deck.themeId} brand={brand} editable onChange={upd}
                  onImageClick={() => setImgOpen(true)} onFocusBlock={ed.setSelectedBlock} pageNumber={current + 1} />
              </div>
            </div>
          </div>

          {/* speaker notes */}
          <div className="border-t border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-[#0f0f1a]">
            <label className="label !mb-0.5 px-1" htmlFor="notes">Speaker notes — slide {current + 1} of {deck.slides.length}</label>
            <textarea id="notes" key={slide.id} className="input h-20 resize-y text-sm" defaultValue={slide.speakerNotes} placeholder="What will you say on this slide?"
              onBlur={(e) => e.target.value !== slide.speakerNotes && upd({ ...slide, speakerNotes: e.target.value })} />
          </div>
        </section>

        {chat && (
          <div className="fixed inset-0 z-40 md:static md:z-auto">
            <ChatPanel deckId={deck.id} onClose={() => setChat(false)}
              getState={() => { const d = useEditor.getState().deck!; return { slides: d.slides, title: d.title, themeId: d.themeId }; }}
              onResult={(r) => ed.apply((x) => ({ ...x, slides: r.slides, title: r.title, themeId: r.themeId || x.themeId }))} />
          </div>
        )}
      </div>

      {imgOpen && (
        <ImagePicker initialQuery={slide.image?.query || plainText(slide.title)} onClose={() => setImgOpen(false)}
          onRemove={() => upd({ ...slide, image: null, layout: ['image-left', 'image-right', 'full-bleed'].includes(slide.layout) ? 'title-bullets' : slide.layout })}
          onPick={(img) => upd({ ...slide, image: img, layout: ['title', 'image-left', 'image-right', 'full-bleed'].includes(slide.layout) ? slide.layout : 'image-right' })} />
      )}
      {chartOpen && block?.type === 'chart' && (
        <ChartDataEditor block={block} onClose={() => setChartOpen(false)} onSave={(nb) => upd({ ...slide, blocks: slide.blocks.map((b, i) => (i === selectedBlock ? nb : b)) })} />
      )}
      {shareOpen && <ShareDialog deckId={deck.id} initialShareId={deck.shareId} onClose={() => setShareOpen(false)} onChange={(sid) => useEditor.setState((s) => ({ deck: s.deck && { ...s.deck, shareId: sid } }))} />}
    </div>
  );
}
