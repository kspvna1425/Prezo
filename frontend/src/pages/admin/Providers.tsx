import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Activity, AlertTriangle, CheckCircle2, ChevronDown, Eye, EyeOff, Gauge, KeyRound, ListRestart, PlugZap, Save, ShieldCheck } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { PageLoader, Spinner, Toggle, timeAgo } from '../../components/ui';
import { ERROR_KIND, HEALTH_BADGE, type ProviderCfg, type ProviderHealth } from './AdminDashboard';

export const INFO: Record<string, { blurb: string; keyUrl: string; keyHint: string }> = {
  openrouter: { blurb: 'One key, hundreds of models. Model ids ending in ":free" cost nothing but have strict daily limits.', keyUrl: 'https://openrouter.ai/keys', keyHint: 'sk-or-…' },
  gemini: { blurb: "Google's Gemini models. Large context — good for long documents.", keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'AIza…' },
  groq: { blurb: 'Very fast inference. A good primary provider for most users.', keyUrl: 'https://console.groq.com/keys', keyHint: 'gsk_…' },
};

export default function Providers() {
  const [list, setList] = useState<ProviderCfg[] | null>(null);
  const [suggested, setSuggested] = useState<Record<string, string[]>>({});
  const [health, setHealth] = useState<ProviderHealth[]>([]);
  useEffect(() => {
    const load = () => api.get<{ providers: ProviderCfg[]; health: ProviderHealth[]; suggestedModels: Record<string, string[]> }>('/admin/providers')
      .then((r) => { setList((l) => l ?? r.providers); setHealth(r.health); setSuggested(r.suggestedModels); }).catch((e) => toast.error(errMsg(e)));
    load();
    const t = setInterval(load, 15_000); // live status
    return () => clearInterval(t);
  }, []);
  if (!list) return <PageLoader />;
  const replace = (p: ProviderCfg) => setList((l) => l && l.map((x) => (x.id === p.id ? p : x)));
  return (
    <div className="space-y-5">
      <div><h1 className="page-title">AI Providers</h1>
        <p className="page-sub">Three independent API integrations. Keys are encrypted (AES-256) on the server and are never sent to any browser — not even this page. Requests are shared across the enabled providers (see Settings → routing) with automatic fallback.</p>
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        {list.map((p) => <ProviderCard key={p.id} p={p} health={health.find((h) => h.id === p.id)} suggested={suggested[p.id] ?? []} onSaved={replace} />)}
      </div>
      <p className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={14} />If a provider fails, times out or hits a rate limit it rests for a while and the next provider takes over automatically. Set a daily or per-minute cap to stay inside each provider's free quota and terms.</p>
    </div>
  );
}

const numOrNull = (v: string) => (v.trim() === '' ? null : Math.max(1, Math.floor(Number(v)) || 1));

function ProviderCard({ p, health, suggested, onSaved }: { p: ProviderCfg; health?: ProviderHealth; suggested: string[]; onSaved: (p: ProviderCfg) => void }) {
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [model, setModel] = useState(p.model);
  const [enabled, setEnabled] = useState(p.enabled);
  const [baseUrl, setBaseUrl] = useState(p.baseUrl === p.defaultBaseUrl ? '' : p.baseUrl);
  const [advanced, setAdvanced] = useState(false);
  const [daily, setDaily] = useState(p.dailyLimit == null ? '' : String(p.dailyLimit));
  const [rpm, setRpm] = useState(p.rpmLimit == null ? '' : String(p.rpmLimit));
  const [models, setModels] = useState<string[]>(suggested);
  const [busy, setBusy] = useState<'' | 'save' | 'test' | 'models'>('');
  const [test, setTest] = useState<{ ok: boolean; message: string; latencyMs: number } | null>(null);
  const info = INFO[p.id];
  const dirty = !!key || model !== p.model || enabled !== p.enabled || baseUrl !== (p.baseUrl === p.defaultBaseUrl ? '' : p.baseUrl)
    || numOrNull(daily) !== p.dailyLimit || numOrNull(rpm) !== p.rpmLimit;

  const save = async (extra: Record<string, unknown> = {}) => {
    setBusy('save');
    try {
      const r = await api.put<{ provider: ProviderCfg }>(`/admin/providers/${p.id}`, { apiKey: key || undefined, model, enabled, baseUrl: baseUrl || null, dailyLimit: numOrNull(daily), rpmLimit: numOrNull(rpm), ...extra });
      onSaved(r.provider); setKey(''); setEnabled(r.provider.enabled); setModel(r.provider.model);
      setDaily(r.provider.dailyLimit == null ? '' : String(r.provider.dailyLimit)); setRpm(r.provider.rpmLimit == null ? '' : String(r.provider.rpmLimit));
      toast.success(`${p.label} saved`);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(''); }
  };
  const runTest = async () => {
    setBusy('test'); setTest(null);
    try {
      // tests what is on screen: an unsaved key/model is tested without being stored
      const r = await api.post<{ ok: boolean; message: string; latencyMs: number; provider: ProviderCfg }>(`/admin/providers/${p.id}/test`, { apiKey: key || undefined, model: model !== p.model ? model : undefined });
      setTest(r);
      if (!key && model === p.model) onSaved(r.provider);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(''); }
  };
  const loadModels = async () => {
    setBusy('models');
    try { const r = await api.post<{ models: string[] }>(`/admin/providers/${p.id}/models`, { apiKey: key || undefined }); setModels(r.models); toast.success(`${r.models.length} models available`); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(''); }
  };
  const status = test ?? (p.lastTestAt ? { ok: !!p.lastTestOk, message: p.lastTestMessage ?? '', latencyMs: 0 } : null);

  return (
    <div className="card flex flex-col p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-fuchsia-500 text-white"><PlugZap size={18} /></span>
        <div className="flex-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">API Provider {p.slot}</div>
          <h2 className="text-lg font-bold leading-tight">{p.label}</h2>
          <div className="mt-0.5 flex flex-wrap gap-1">
            {p.usable ? <span className="badge-green">Enabled</span> : <span className="badge-gray">{p.hasKey ? 'Disabled' : 'Not configured'}</span>}
            {health && p.usable && health.status !== 'online' && <span className={HEALTH_BADGE[health.status].cls} title={health.statusReason}>{HEALTH_BADGE[health.status].text}</span>}
          </div>
        </div>
        <Toggle checked={enabled} onChange={setEnabled} label={`Enable ${p.label}`} />
      </div>
      <p className="mt-3 text-sm text-slate-500">{info.blurb}</p>

      {health && (
        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs dark:bg-white/5">
          <div className="flex items-center justify-between font-semibold"><span className="inline-flex items-center gap-1"><Activity size={13} />Today</span>
            <span className="tabular-nums">{health.requestsToday}{health.dailyLimit ? ` / ${health.dailyLimit}` : ''} requests</span></div>
          {health.dailyLimit && (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"><div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, (health.requestsToday / health.dailyLimit) * 100)}%` }} /></div>
          )}
          <div className="mt-1.5 flex justify-between text-slate-500"><span>{health.remainingToday == null ? 'No daily cap' : `${health.remainingToday} left today`}</span><span>{health.requestsLastMinute} in the last minute</span></div>
          {health.statusReason && <div className="mt-1.5 text-amber-700 dark:text-amber-300">{health.statusReason}</div>}
          {health.lastError && <div className="mt-1.5 truncate text-red-600 dark:text-red-300" title={health.lastError}>Last error ({ERROR_KIND[health.lastErrorKind ?? 'other'] ?? health.lastErrorKind}, {timeAgo(health.lastErrorAt)}): {health.lastError}</div>}
        </div>
      )}

      <div className="mt-4 space-y-3">
        <div>
          <label className="label" htmlFor={`${p.id}-key`}>API key</label>
          <div className="relative">
            <KeyRound size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input id={`${p.id}-key`} className="input !px-9 font-mono" type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)}
              placeholder={p.hasKey ? `Saved key ••••${p.keyLast4 ?? ''} — type to replace` : `Paste key (${info.keyHint})`} />
            <button type="button" className="absolute right-2 top-1.5 p-1 text-slate-400" onClick={() => setShow(!show)} aria-label={show ? 'Hide key' : 'Show key'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
          </div>
          <div className="mt-1 flex justify-between text-xs">
            <a href={info.keyUrl} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">Get a key ↗</a>
            {p.hasKey && <button type="button" className="text-red-600 hover:underline" onClick={() => { if (confirm(`Remove the saved ${p.label} key? The provider will be disabled.`)) save({ clearKey: true, enabled: false, apiKey: undefined }); }}>Remove saved key</button>}
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between"><label className="label" htmlFor={`${p.id}-model`}>Model</label>
            <button type="button" className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-600" onClick={loadModels} disabled={!!busy}>{busy === 'models' ? <Spinner size={12} /> : <ListRestart size={12} />}Load available models</button>
          </div>
          <input id={`${p.id}-model`} className="input font-mono text-xs" list={`${p.id}-models`} value={model} onChange={(e) => setModel(e.target.value)} />
          <datalist id={`${p.id}-models`}>{models.map((m) => <option key={m} value={m} />)}</datalist>
          <p className="mt-1 text-xs text-slate-500">Pick from the list or type any model id. Default: <button type="button" className="font-mono underline" onClick={() => setModel(p.defaultModel)}>{p.defaultModel}</button></p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label !flex items-center gap-1" htmlFor={`${p.id}-daily`}><Gauge size={11} />Daily cap</label>
            <input id={`${p.id}-daily`} className="input" type="number" min={1} placeholder="No cap" value={daily} onChange={(e) => setDaily(e.target.value)} /></div>
          <div><label className="label" htmlFor={`${p.id}-rpm`}>Per minute</label>
            <input id={`${p.id}-rpm`} className="input" type="number" min={1} placeholder="No cap" value={rpm} onChange={(e) => setRpm(e.target.value)} /></div>
        </div>
        <p className="-mt-1 text-xs text-slate-500">Requests PPTStudio may send to this provider. Match your plan with the provider (e.g. free-tier limits).</p>
        <button type="button" className="inline-flex items-center gap-1 text-xs text-slate-500" onClick={() => setAdvanced(!advanced)}><ChevronDown size={12} className={advanced ? 'rotate-180' : ''} />Advanced</button>
        {advanced && (
          <div><label className="label" htmlFor={`${p.id}-url`}>Base URL (proxies only)</label>
            <input id={`${p.id}-url`} className="input font-mono text-xs" placeholder={p.defaultBaseUrl} value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          </div>
        )}
      </div>

      {status && (
        <div className={`mt-4 flex gap-2 rounded-xl p-3 text-xs ${status.ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-200'}`}>
          {status.ok ? <CheckCircle2 size={15} className="shrink-0" /> : <AlertTriangle size={15} className="shrink-0" />}
          <span className="break-words">{status.message}{test ? ` (${(test.latencyMs / 1000).toFixed(1)} s)` : p.lastTestAt ? ` · ${timeAgo(p.lastTestAt)}` : ''}{test && (key || model !== p.model) ? ' — not saved yet' : ''}</span>
        </div>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-5 [&>button]:min-w-[140px]">
        <button type="button" className="btn-outline flex-1" onClick={runTest} disabled={!!busy || (!p.hasKey && !key)}>{busy === 'test' ? <Spinner /> : <PlugZap size={16} />}<span className="whitespace-nowrap">Test connection</span></button>
        <button type="button" className="btn-primary flex-1" onClick={() => save()} disabled={!!busy || !dirty}>{busy === 'save' ? <Spinner /> : <Save size={16} />}Save</button>
      </div>
    </div>
  );
}
