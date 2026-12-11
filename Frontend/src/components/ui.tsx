import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Loader2, type LucideIcon } from 'lucide-react';
import toast from 'react-hot-toast';

export function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={`toggle ${checked ? 'bg-brand-600' : 'bg-slate-300 dark:bg-white/20'}`}>
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}

export const Spinner = ({ size = 16, className = '' }: { size?: number; className?: string }) => <Loader2 size={size} className={`animate-spin ${className}`} />;

export function PageLoader() {
  return <div className="flex h-64 items-center justify-center text-slate-400"><Spinner size={28} /></div>;
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'brand' }: { label: string; value: React.ReactNode; hint?: string; icon: LucideIcon; tone?: 'brand' | 'green' | 'amber' | 'sky' }) {
  const tones = {
    brand: 'bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100',
    green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    sky: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  };
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${tones[tone]}`}><Icon size={18} /></span>
      </div>
      <div className="mt-2 text-3xl font-bold tabular-nums tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-slate-500">
      <span>{(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of {total}</span>
      <div className="flex gap-1">
        <button className="btn-outline !px-2 !py-1" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
        <span className="px-2 py-1">Page {page} / {pages}</span>
        <button className="btn-outline !px-2 !py-1" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
      </div>
    </div>
  );
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-white/5"><Icon size={22} /></span>
      <div className="font-semibold">{title}</div>
      {children && <div className="max-w-sm text-sm text-slate-500">{children}</div>}
    </div>
  );
}

/** Shows a one-time secret (e.g. a generated password) with a copy button. */
export function SecretBox({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); toast.success('Copied'); setTimeout(() => setDone(false), 1500); }
    catch { toast.error('Could not copy — select the text and copy it manually.'); }
  };
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
      <div className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">{label}</div>
      <div className="mt-1 flex items-center gap-2">
        <code className="flex-1 select-all break-all rounded-lg bg-white px-3 py-2 font-mono text-base dark:bg-black/30">{value}</code>
        <button className="btn-outline" onClick={copy}>{done ? <Check size={16} /> : <Copy size={16} />}Copy</button>
      </div>
      <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">Shown only once. Give it to the user securely — only a one-way hash is stored, so it cannot be viewed again.</p>
    </div>
  );
}

export const timeAgo = (iso?: string | null) => {
  if (!iso) return 'never';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString();
};
