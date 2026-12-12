import { useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, KeyRound, PlugZap, Trash2, Undo2 } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { Spinner, Toggle, timeAgo } from '../ui';
import { INFO } from '../../pages/admin/Providers';
import type { ProviderCfg } from '../../pages/admin/AdminDashboard';

/** What the server tells the admin about a user's saved key — never the key itself. */
export interface SavedUserKey {
  providerId: string; hasKey: boolean; keyLast4: string | null; model: string; dailyLimit: number | null; rpmLimit: number | null;
  enabled: boolean; lastTestAt: string | null; lastTestOk: boolean | null; lastTestMessage: string | null;
  health?: { status: 'online' | 'cooling' | 'quota'; statusReason: string; requestsToday: number; remainingToday: number | null; lastError: string | null; lastErrorAt: string | null };
}
/** The form's draft for one provider. apiKey is only what the admin typed now (blank = keep the saved key). */
export interface KeyDraft { providerId: string; apiKey: string; clearKey: boolean; model: string; dailyLimit: string; rpmLimit: string; enabled: boolean; saved: SavedUserKey | null }

export const draftsFrom = (ids: string[], saved: SavedUserKey[] = []): KeyDraft[] => ids.map((id) => {
  const s = saved.find((k) => k.providerId === id) ?? null;
  return { providerId: id, apiKey: '', clearKey: false, model: s?.model ?? '', dailyLimit: s?.dailyLimit ? String(s.dailyLimit) : '', rpmLimit: s?.rpmLimit ? String(s.rpmLimit) : '', enabled: s?.enabled ?? true, saved: s };
});

const capVal = (v: string) => { const n = Math.floor(Number(v)); return v.trim() && n >= 1 ? n : null; };
/** Body for the API: only providers that have (or will have) a key, or whose key is being removed. */
export const draftsToBody = (drafts: KeyDraft[]) => drafts
  .filter((d) => d.clearKey ? !!d.saved : d.apiKey.trim() || d.saved)
  .map((d) => d.clearKey ? { providerId: d.providerId, clearKey: true } : {
    providerId: d.providerId, ...(d.apiKey.trim() ? { apiKey: d.apiKey.trim() } : {}),
    model: d.model.trim(), dailyLimit: capVal(d.dailyLimit), rpmLimit: capVal(d.rpmLimit), enabled: d.enabled,
  });

function KeyCard({ d, cfg, userId, onChange }: { d: KeyDraft; cfg?: ProviderCfg; userId?: string; onChange: (d: KeyDraft) => void }) {
  const [show, setShow] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const info = INFO[d.providerId];
  const has = !d.clearKey && (!!d.apiKey.trim() || !!d.saved);
  const set = (p: Partial<KeyDraft>) => { onChange({ ...d, ...p }); if ('apiKey' in p || 'model' in p) setResult(null); };
  const test = async () => {
    setTesting(true); setResult(null);
    try {
      const body = { apiKey: d.apiKey.trim() || undefined, model: d.model.trim() || undefined };
      // a typed key is tested directly; a saved key is tested on the server (it never comes back to the browser)
      const r = userId && !body.apiKey
        ? await api.post<{ ok: boolean; message: string }>(`/admin/users/${userId}/api-keys/${d.providerId}/test`, body)
        : await api.post<{ ok: boolean; message: string }>(`/admin/providers/${d.providerId}/test`, { ...body, model: body.model || cfg?.model });
      setResult(r);
    } catch (e) { setResult({ ok: false, message: errMsg(e) }); } finally { setTesting(false); }
  };
  const last = result ?? (d.saved && !d.apiKey && d.saved.lastTestAt ? { ok: !!d.saved.lastTestOk, message: `${d.saved.lastTestMessage ?? ''} · ${timeAgo(d.saved.lastTestAt)}` } : null);
  const h = d.saved?.health;

  return (
    <div className={`rounded-xl border-2 p-4 transition ${has ? 'border-brand-500/70 bg-brand-50/40 dark:bg-brand-500/5' : 'border-dashed border-slate-200 dark:border-white/10'}`}>
      <div className="flex items-center gap-2">
        <KeyRound size={16} className="text-brand-600" />
        <span className="font-semibold">{cfg?.label ?? d.providerId}</span>
        {d.clearKey ? <span className="badge-red ml-auto">Will be removed</span>
          : has ? <span className="ml-auto"><Toggle checked={d.enabled} onChange={(v) => set({ enabled: v })} label={`Use ${cfg?.label} key`} /></span>
            : <span className="badge-gray ml-auto">No own key</span>}
      </div>

      {d.clearKey ? (
        <button type="button" className="btn-outline mt-3 w-full !text-xs" onClick={() => set({ clearKey: false })}><Undo2 size={14} />Keep the saved key</button>
      ) : (
        <>
          <label className="label mt-3" htmlFor={`uk-${d.providerId}`}>API key</label>
          <div className="relative">
            <input id={`uk-${d.providerId}`} className="input !pr-9 font-mono text-xs" type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false}
              value={d.apiKey} onChange={(e) => set({ apiKey: e.target.value })}
              placeholder={d.saved ? `Saved ••••${d.saved.keyLast4 ?? ''} — type to replace` : `Paste this user's key (${info?.keyHint ?? ''})`} />
            <button type="button" className="absolute right-2 top-1.5 p-1 text-slate-400" onClick={() => setShow(!show)} aria-label={show ? 'Hide key' : 'Show key'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
          </div>
          <div className="mt-1 flex justify-between text-xs">
            {info && <a href={info.keyUrl} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">Get a key ↗</a>}
            {d.saved && <button type="button" className="inline-flex items-center gap-1 text-red-600 hover:underline" onClick={() => set({ clearKey: true, apiKey: '' })}><Trash2 size={12} />Remove key</button>}
          </div>

          {has && (
            <>
              <label className="label mt-3" htmlFor={`um-${d.providerId}`}>Model</label>
              <input id={`um-${d.providerId}`} className="input font-mono text-xs" value={d.model} onChange={(e) => set({ model: e.target.value })} placeholder={`Same as shared: ${cfg?.model ?? ''}`} />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div><label className="label" htmlFor={`ud-${d.providerId}`}>Daily limit</label>
                  <input id={`ud-${d.providerId}`} className="input" type="number" min={1} placeholder="No limit" value={d.dailyLimit} onChange={(e) => set({ dailyLimit: e.target.value })} /></div>
                <div><label className="label" htmlFor={`ur-${d.providerId}`}>Per minute</label>
                  <input id={`ur-${d.providerId}`} className="input" type="number" min={1} placeholder="No limit" value={d.rpmLimit} onChange={(e) => set({ rpmLimit: e.target.value })} /></div>
              </div>
              {h && (
                <div className="mt-3 rounded-lg bg-white/70 px-3 py-2 text-xs dark:bg-white/5">
                  <div className="flex justify-between"><span>Today</span><b className="tabular-nums">{h.requestsToday}{d.saved?.dailyLimit ? ` / ${d.saved.dailyLimit}` : ''} requests</b></div>
                  {h.status !== 'online' && <div className="mt-1 text-amber-600">{h.statusReason}</div>}
                </div>
              )}
              <button type="button" className="btn-outline mt-3 w-full !text-xs" onClick={test} disabled={testing}>{testing ? <Spinner /> : <PlugZap size={14} />}Test this key</button>
              {last && (
                <div className={`mt-2 flex gap-1.5 rounded-lg px-2.5 py-2 text-xs ${last.ok ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'}`}>
                  {last.ok ? <CheckCircle2 size={14} className="shrink-0" /> : <AlertTriangle size={14} className="shrink-0" />}<span className="break-words">{last.message}</span>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Admin: this user's OWN API keys for the three providers, each with its own model and limits. */
export default function UserApiKeys({ drafts, setDrafts, providers, userId, useShared, setUseShared, disabled }: {
  drafts: KeyDraft[]; setDrafts: (d: KeyDraft[]) => void; providers: ProviderCfg[]; userId?: string;
  useShared: boolean; setUseShared: (v: boolean) => void; disabled?: boolean;
}) {
  const own = drafts.filter((d) => !d.clearKey && (d.apiKey.trim() || d.saved)).length;
  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 font-bold"><KeyRound size={17} />This user's own API keys</h2>
      <p className="mb-4 text-sm text-slate-500">
        {disabled ? 'Admins use the shared keys from AI Providers.'
          : "Give this user their own key for any of the three providers. Their requests use these keys first, with the limits you set here. Keys are encrypted on the server and never shown again — only the last 4 characters."}
      </p>
      {!disabled && (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            {drafts.map((d) => (
              <KeyCard key={d.providerId} d={d} cfg={providers.find((p) => p.id === d.providerId)} userId={userId}
                onChange={(n) => setDrafts(drafts.map((x) => (x.providerId === n.providerId ? n : x)))} />
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-white/5">
            <span><span className="block text-sm font-semibold">Also use the shared keys</span>
              <span className="text-xs text-slate-500">{useShared
                ? own ? 'When this user\'s own keys are missing, at their limit or failing, the shared providers below take over.' : 'This user has no own key yet, so the shared providers below are used.'
                : own ? 'Only this user\'s own keys are used. When they reach their limits, AI requests stop until the next day.' : 'Warning: no own key and shared keys are off — this user cannot use AI.'}</span></span>
            <Toggle checked={useShared} onChange={setUseShared} label="Also use the shared keys" />
          </div>
        </>
      )}
    </section>
  );
}
