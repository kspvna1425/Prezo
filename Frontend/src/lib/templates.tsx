import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FileUp, Loader2 } from 'lucide-react';
import type { BrandSnapshot } from '@shared';
import { api, errMsg } from './api';
import { useApp } from '../store/app';
import type { Tpl } from '../pages/Home';

/** A custom format saved from a presentation (by this user, or shared by an admin). */
export interface FormatTpl extends Tpl { custom: true; mine: boolean; shared: boolean; ownerName: string; createdAt: string; brand: BrandSnapshot | null; source: 'deck' | 'upload' }
export const FORMATS_CATEGORY = 'My Formats';

/** Built-in templates plus the user's formats (formats first). `null` while loading. */
export function useTemplates(withFormats = true) {
  const [tpls, setTpls] = useState<(Tpl | FormatTpl)[] | null>(null);
  const load = useCallback(async () => {
    const [t, f] = await Promise.all([
      api.get<Tpl[]>('/templates').catch(() => [] as Tpl[]),
      withFormats ? api.get<FormatTpl[]>('/formats').catch(() => [] as FormatTpl[]) : Promise.resolve([] as FormatTpl[]),
    ]);
    setTpls([...f, ...t]);
  }, [withFormats]);
  useEffect(() => { void load(); }, [load]);
  return { tpls, reload: load };
}

export const isFormat = (t: Tpl | FormatTpl): t is FormatTpl => (t as FormatTpl).custom === true;

/**
 * Which templates the signed-in user's plan includes. The server checks this again on every use;
 * this only shows the locks. Free trial: basic templates · paid plans: the full library · Business: also 'advanced'.
 */
export function useTemplateAccess() {
  const [lim, setLim] = useState<{ premiumTemplates?: boolean; advancedTemplates?: boolean } | null>(null);
  const refresh = useCallback(() => api.get<{ limits?: { premiumTemplates?: boolean; advancedTemplates?: boolean } }>('/auth/me').then((r) => setLim(r.limits ?? {})).catch(() => setLim({})), []);
  useEffect(() => { void refresh(); }, [refresh]);
  const locked = useCallback((t: Tpl | FormatTpl) => {
    if (isFormat(t) || !lim) return false;
    if (t.tier === 'advanced' || t.advanced) return lim.advancedTemplates === false;
    if (t.tier === 'premium') return lim.premiumTemplates === false;
    return false;
  }, [lim]);
  const upsellText = (t: Tpl | FormatTpl) => (t.tier === 'advanced' || t.advanced
    ? 'Advanced premium templates are part of the ₹599 Business plan.'
    : 'Premium templates are for paid plans (from ₹99). Upgrade to unlock the full library.');
  /** Which plans unlock this template: 'business' for advanced ones, 'paid' for premium ones. */
  const needOf = (t: Tpl | FormatTpl): 'business' | 'paid' => (t.tier === 'advanced' || t.advanced ? 'business' : 'paid');
  return { locked, upsellText, needOf, refresh, ready: !!lim };
}

/** <option>s grouped by category, for template pickers. */
export function TemplateOptions({ tpls, locked }: { tpls: Tpl[]; locked?: (t: Tpl) => boolean }) {
  const groups = new Map<string, Tpl[]>();
  for (const t of tpls) groups.set(t.category, [...(groups.get(t.category) ?? []), t]);
  return (
    <>
      {[...groups.entries()].map(([cat, list]) => (
        <optgroup key={cat} label={cat === FORMATS_CATEGORY ? '🧩 My Formats' : cat}>
          {list.map((t) => { const l = locked?.(t); return <option key={t.id} value={t.id} disabled={l}>{l ? '🔒' : t.emoji} {t.name}{l ? (t.tier === 'advanced' || t.advanced ? ' — Business plan' : ' — paid plans') : ''}</option>; })}
        </optgroup>
      ))}
    </>
  );
}

/** Brand to preview a template with: an uploaded format's own colours, else the user's brand. */
export const previewBrand = (t: Tpl | FormatTpl, userBrand: BrandSnapshot | null) => (isFormat(t) && t.brand ? { ...(userBrand ?? {}), ...t.brand } : userBrand);

export interface UploadedFormat { id: string; name: string; slideCount: number; themeId: string }

/** "Upload your format" button: sends a .pptx / .potx, which becomes a format the user can create presentations with. */
export function FormatUploadButton({ onDone, className = 'btn-outline', label = 'Upload your format (.pptx)' }: { onDone: (f: UploadedFormat) => void; className?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const isAdmin = useApp((s) => s.user?.role === 'admin');
  const pick = async (file?: File | null) => {
    if (!file) return;
    if (!/\.(pptx|potx)$/i.test(file.name)) { toast.error('Please choose a PowerPoint file (.pptx or .potx).'); return; }
    if (file.size > 40 * 1024 * 1024) { toast.error('The file is larger than 40 MB.'); return; }
    const shared = isAdmin && confirm('Share this format with every client too? (OK = share, Cancel = only for you)');
    setBusy(true);
    try {
      const f = await api.upload<UploadedFormat>('/formats/upload', file, { shared: String(shared) });
      toast.success(`Format “${f.name}” is ready — ${f.slideCount} slides, your colours and fonts.`);
      onDone(f);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => input.current?.click()} title="Use your own PowerPoint design: its colours, fonts and slide structure">
        {busy ? <Loader2 size={15} className="animate-spin" /> : <FileUp size={15} />}{busy ? 'Reading your format…' : label}
      </button>
      <input ref={input} type="file" className="hidden" accept=".pptx,.potx,application/vnd.openxmlformats-officedocument.presentationml.presentation" onChange={(e) => pick(e.target.files?.[0])} />
    </>
  );
}
