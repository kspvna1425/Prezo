import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Puzzle, Globe2, Copy, Download, FolderOpen, Loader2, MoreVertical, Pencil, Plus, Search, Trash2, Eye, LayoutTemplate, Play } from 'lucide-react';
import type { BrandSnapshot, Deck, Slide } from '@shared';
import { api, errMsg } from '../lib/api';
import { ScaledSlide } from '../components/slide/SlideView';
import { useApp } from '../store/app';
import { Empty, Spinner } from '../components/ui';
import { Modal } from '../components/EditorParts';

interface DeckSummary { id: string; title: string; themeId: string; slideCount: number; createdAt: string; updatedAt: string; firstSlide: Slide | null; brand: BrandSnapshot | null; views: number; shareId: string | null }

export default function Dashboard() {
  const [decks, setDecks] = useState<DeckSummary[] | null>(null);
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const nav = useNavigate();
  const brand = useApp((s) => s.brand);
  const can = useApp((s) => s.can);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [sort, setSort] = useState<'updated' | 'created' | 'title'>('updated');
  const [toDelete, setToDelete] = useState<DeckSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [fmt, setFmt] = useState<{ deck: DeckSummary; name: string; description: string; shared: boolean; busy?: boolean } | null>(null);
  const isAdmin = useApp((s) => s.user?.role === 'admin');
  const saveFormat = async () => {
    if (!fmt) return;
    setFmt({ ...fmt, busy: true });
    try {
      await api.post('/formats', { deckId: fmt.deck.id, name: fmt.name, description: fmt.description, shared: fmt.shared });
      toast.success(`Saved as format “${fmt.name}” — find it in Templates → My Formats`);
      setFmt(null);
    } catch (e) { toast.error(errMsg(e)); setFmt({ ...fmt, busy: false }); }
  };

  const load = () => api.get<DeckSummary[]>('/decks').then(setDecks).catch((e) => { toast.error(errMsg(e)); setDecks([]); });
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => {
    const list = (decks ?? []).filter((d) => d.title.toLowerCase().includes(q.toLowerCase()));
    return [...list].sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'created' ? b.createdAt.localeCompare(a.createdAt) : b.updatedAt.localeCompare(a.updatedAt));
  }, [decks, q, sort]);

  const download = async (d: DeckSummary, kind: 'pptx' | 'pdf') => {
    setDownloading(d.id);
    try {
      const full = await api.get<Deck>(`/decks/${d.id}`);
      const data = { title: full.title, themeId: full.themeId, slides: full.slides, brand: full.brand ?? brand };
      if (kind === 'pptx') await (await import('../export/pptx')).exportPptx(data);
      else await (await import('../export/pdfPng')).exportPdf(data, () => undefined);
      toast.success('Download ready');
    } catch (e) { toast.error(`Download failed: ${errMsg(e)}`); } finally { setDownloading(null); }
  };

  const rename = async (d: DeckSummary, title: string) => {
    setRenaming(null);
    if (!title.trim() || title === d.title) return;
    await api.put(`/decks/${d.id}`, { title }).catch((e) => toast.error(errMsg(e)));
    load();
  };
  const duplicate = async (d: DeckSummary) => {
    await api.post(`/decks/${d.id}/duplicate`).then(() => toast.success('Duplicated')).catch((e) => toast.error(errMsg(e)));
    load();
  };
  const remove = (d: DeckSummary) => setToDelete(d);
  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.del(`/decks/${toDelete.id}`);
      setDecks((list) => (list ?? []).filter((x) => x.id !== toDelete.id));
      toast.success(`“${toDelete.title}” deleted`);
      setToDelete(null);
    } catch (e) { toast.error(errMsg(e)); } finally { setDeleting(false); }
  };

  return (
    <div onClick={() => setMenu(null)}>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div><h1 className="page-title">My Presentations</h1><p className="page-sub">{decks ? `${decks.length} project${decks.length === 1 ? '' : 's'}` : 'Loading…'}</p></div>
        <select className="input !w-auto sm:ml-auto" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
          <option value="updated">Last edited</option><option value="created">Newest</option><option value="title">Title A–Z</option>
        </select>
        <div className="relative w-full sm:w-72">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input className="input !pl-9" placeholder="Search by title…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <button onClick={() => nav('/client/dashboard')} className="card flex aspect-[16/12] flex-col items-center justify-center gap-2 border-dashed text-slate-500 transition hover:border-brand-500 hover:text-brand-600">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100"><Plus /></span>
          <span className="font-semibold">Create with AI</span>
          <span className="text-xs">Topic, text, file or link</span>
        </button>
        {decks === null && Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton aspect-[16/12]" />)}
        {shown.map((d) => (
          <div key={d.id} className="card group relative overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-brand-500/10">
            <div className="relative overflow-hidden border-b border-slate-200 dark:border-white/10">
              <Link to={`/editor/${d.id}`} className="block"><Thumb deck={d} brand={d.brand ?? brand} /></Link>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 bg-slate-900/45 opacity-0 backdrop-blur-[2px] transition group-hover:pointer-events-auto group-hover:opacity-100">
                <button className="btn bg-white !px-3 text-slate-900 shadow-lg hover:bg-brand-50" onClick={() => nav(`/editor/${d.id}`)}><Pencil size={15} />Edit</button>
                <button className="btn bg-white/90 !px-3 text-slate-900 shadow-lg hover:bg-white" onClick={() => nav(`/present/${d.id}`)} aria-label="Present"><Play size={15} /></button>
                <button className="btn bg-red-600 !px-3 text-white shadow-lg hover:bg-red-700" onClick={() => remove(d)}><Trash2 size={15} />Delete</button>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3">
              <div className="min-w-0 flex-1">
                {renaming === d.id ? (
                  <input autoFocus className="input !py-1" defaultValue={d.title} onBlur={(e) => rename(d, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
                ) : (
                  <Link to={`/editor/${d.id}`} className="block truncate font-semibold hover:text-brand-600">{d.title}</Link>
                )}
                <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  <span>{d.slideCount} slides</span>·<span>{new Date(d.updatedAt).toLocaleDateString()}</span>
                  {downloading === d.id && <Loader2 size={12} className="animate-spin" />}
                  {d.shareId && <span className="flex items-center gap-0.5"><Eye size={12} />{d.views}</span>}
                </div>
              </div>
              <div className="relative flex items-center">
                <button className="btn-ghost !p-1.5 text-slate-500 hover:text-brand-600" title="Edit" aria-label="Edit" onClick={() => nav(`/editor/${d.id}`)}><Pencil size={15} /></button>
                <button className="btn-ghost !p-1.5 text-slate-500 hover:!bg-red-50 hover:text-red-600 dark:hover:!bg-red-500/10" title="Delete" aria-label="Delete" onClick={() => remove(d)}><Trash2 size={15} /></button>
                <button className="btn-ghost !p-1.5" aria-label="More actions" onClick={(e) => { e.stopPropagation(); setMenu(menu === d.id ? null : d.id); }}><MoreVertical size={16} /></button>
                {menu === d.id && (
                  <div className="card absolute right-0 top-8 z-20 w-48 p-1 text-sm" onClick={(e) => e.stopPropagation()}>
                    <button className="btn-ghost w-full !justify-start" onClick={() => nav(`/editor/${d.id}`)}><Pencil size={14} />Open editor</button>
                    <button className="btn-ghost w-full !justify-start" onClick={() => nav(`/present/${d.id}`)}><Play size={14} />Present</button>
                    <button className="btn-ghost w-full !justify-start" onClick={() => { setRenaming(d.id); setMenu(null); }}><Pencil size={14} />Rename</button>
                    {can('export') && <>
                      <button className="btn-ghost w-full !justify-start" disabled={!!downloading} onClick={() => { download(d, 'pptx'); setMenu(null); }}><Download size={14} />Download .pptx</button>
                      <button className="btn-ghost w-full !justify-start" disabled={!!downloading} onClick={() => { download(d, 'pdf'); setMenu(null); }}><Download size={14} />Download PDF</button>
                    </>}
                    <button className="btn-ghost w-full !justify-start" onClick={() => { duplicate(d); setMenu(null); }}><Copy size={14} />Duplicate</button>
                    <button className="btn-ghost w-full !justify-start" onClick={() => { setFmt({ deck: d, name: `${d.title} format`.slice(0, 80), description: '', shared: false }); setMenu(null); }}><Puzzle size={14} />Save as format</button>
                    <button className="btn-danger w-full !justify-start" onClick={() => { remove(d); setMenu(null); }}><Trash2 size={14} />Delete</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      {fmt && (
        <Modal title="Save as format" onClose={() => !fmt.busy && setFmt(null)}>
          <div className="space-y-3">
            <p className="text-sm text-slate-500">Saves the theme and the slide structure of <b>{fmt.deck.title}</b> ({fmt.deck.slideCount} slides). New presentations made with this format — with AI or from scratch — follow the same layouts in the same order.</p>
            <div><label className="label" htmlFor="fmt-name">Format name</label><input id="fmt-name" className="input" maxLength={80} value={fmt.name} onChange={(e) => setFmt({ ...fmt, name: e.target.value })} /></div>
            <div><label className="label" htmlFor="fmt-desc">Description (optional)</label><input id="fmt-desc" className="input" maxLength={300} value={fmt.description} onChange={(e) => setFmt({ ...fmt, description: e.target.value })} placeholder="e.g. Our monthly client report format" /></div>
            {isAdmin && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fmt.shared} onChange={(e) => setFmt({ ...fmt, shared: e.target.checked })} /><Globe2 size={14} />Share with every client</label>}
            <div className="flex justify-end gap-2">
              <button className="btn-outline" onClick={() => setFmt(null)} disabled={fmt.busy}>Cancel</button>
              <button className="btn-primary" disabled={fmt.busy || fmt.name.trim().length < 2} onClick={saveFormat}>{fmt.busy ? <Spinner /> : <Puzzle size={15} />}Save format</button>
            </div>
          </div>
        </Modal>
      )}
      {toDelete && (
        <Modal title="Delete presentation?" onClose={() => !deleting && setToDelete(null)}>
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200">
              <Trash2 size={18} className="mt-0.5 shrink-0" />
              <span><b>“{toDelete.title}”</b> and its {toDelete.slideCount} slides will be deleted permanently. Share links stop working. This cannot be undone.</span>
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-outline" disabled={deleting} onClick={() => setToDelete(null)}>Cancel</button>
              <button className="btn bg-red-600 text-white hover:bg-red-700" disabled={deleting} onClick={confirmDelete}>{deleting ? <Spinner /> : <Trash2 size={15} />}Delete permanently</button>
            </div>
          </div>
        </Modal>
      )}
      {decks && decks.length > 0 && shown.length === 0 && <Empty icon={Search} title="No matches">Nothing matches “{q}”.</Empty>}
      {decks && decks.length === 0 && (
        <Empty icon={FolderOpen} title="No presentations yet">
          <Link to="/client/dashboard" className="font-semibold text-brand-600">Create one with AI</Link> or <Link to="/templates" className="inline-flex items-center gap-1 font-semibold text-brand-600"><LayoutTemplate size={14} />start from a template</Link>.
        </Empty>
      )}
    </div>
  );
}

function Thumb({ deck, brand }: { deck: DeckSummary; brand: BrandSnapshot | null }) {
  const [w, setW] = useState(300);
  return (
    <div ref={(el) => { if (el && Math.abs(el.clientWidth - w) > 2) setW(el.clientWidth); }} className="w-full">
      {deck.firstSlide ? <ScaledSlide width={w} slide={deck.firstSlide} themeId={deck.themeId} brand={brand} /> : <div className="aspect-video bg-slate-100 dark:bg-white/5" />}
    </div>
  );
}
