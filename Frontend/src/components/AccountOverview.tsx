import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, ArrowUpRight, CalendarDays, Crown, Gauge, LogOut, Presentation, Settings, ShieldCheck, Zap } from 'lucide-react';
import { UpgradeModal, planDescription, type PlanInfo } from '../lib/plans';
import { api } from '../lib/api';
import { useApp } from '../store/app';
import { DailyBars, providerColor } from './admin/Charts';

/** Users see neutral engine names; the real provider names are only shown in the admin area. */
const ENGINE_LABEL: Record<string, string> = { groq: 'Speed engine', gemini: 'Deep-analysis engine', openrouter: 'Backup engine' };
const engineLabel = (id: string) => ENGINE_LABEL[id] ?? 'AI engine';

export interface UsageResp {
  days: { date: string; requests: number }[];
  generationsToday: number;
  aiRequestsToday: number;
  limits: { deckLimit: number | null; decksUsed: number; period: 'trial' | 'term' | 'none'; periodStart: string | null; periodEnd: string | null; trialEnded: boolean; dailyAiRequests: number | null; dailyGenerations: number | null } | null;
  remaining: { generations: number | null; aiRequests: number | null };
  totals: { aiRequests: number; aiFailures: number; generations: number; lastRequestAt: string | null } | null;
  byProvider: { provider: string; calls: number; ok: number }[];
  plan: { id: string; label: string; description: string; startedAt: string; expiresAt: string | null; price: number; decks: number; period: string; priceLabel: string };
  plans: PlanInfo[]; pendingPlan: string | null;
  providers: { id: string; label: string; status: 'online' | 'cooling' | 'quota' | 'disabled'; ownKey?: boolean; dailyLimit?: number | null; usedToday?: number }[];
}

const STATUS: Record<UsageResp['providers'][number]['status'], { text: string; dot: string }> = {
  online: { text: 'Online', dot: 'bg-emerald-500' },
  cooling: { text: 'Busy — others take over', dot: 'bg-amber-500' },
  quota: { text: 'Daily capacity used', dot: 'bg-amber-500' },
  disabled: { text: 'Offline', dot: 'bg-slate-400' },
};

function Meter({ used, limit, label, icon: Icon, left = 'left today', foot }: { used: number; limit: number | null; label: string; icon: typeof Zap; left?: string; foot?: string }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const tone = !limit ? 'bg-emerald-500' : pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-brand-600';
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between text-sm font-medium text-slate-500"><span>{label}</span><Icon size={16} /></div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-3xl font-bold tabular-nums">{limit == null ? used : Math.max(0, limit - used)}</span>
        <span className="text-sm text-slate-500">{limit == null ? 'used · unlimited' : `of ${limit.toLocaleString('en-IN')} ${left}`}</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: limit ? `${pct}%` : '100%', opacity: limit ? 1 : 0.35 }} />
      </div>
      <div className="mt-1.5 text-xs text-slate-500">{foot ?? (limit == null ? 'No daily limit on your plan' : `${used} used today · resets at midnight`)}</div>
    </div>
  );
}

/** User dashboard: plan, remaining limits, AI engines and account — everything the user needs at a glance. */
export default function AccountOverview() {
  const { user, logout, dark } = useApp();
  const nav = useNavigate();
  const [u, setU] = useState<UsageResp | null>(null);
  const [err, setErr] = useState(false);
  const [upgrade, setUpgrade] = useState(false);
  useEffect(() => { api.get<UsageResp>('/usage').then(setU).catch(() => setErr(true)); }, []);

  if (err) return null;
  if (!u) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-32" />)}</div>;

  const rows = [...Array(14)].map((_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86_400_000);
    const key = new Intl.DateTimeFormat('en-CA').format(d);
    return { day: key, requests: u.days.find((x) => x.date === key)?.requests ?? 0 };
  });
  const totalCalls = u.byProvider.reduce((a, b) => a + b.calls, 0);
  const expires = u.plan.expiresAt ? new Date(u.plan.expiresAt) : null;
  const L = u.limits;
  const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
  const deckFoot = !L || L.deckLimit == null ? 'No limit' : L.trialEnded ? 'Your free trial has ended — upgrade to continue'
    : L.period === 'trial' ? `${L.decksUsed} used · trial ends ${fmtDate(L.periodEnd)}` : `${L.decksUsed} used · plan ends ${fmtDate(L.periodEnd)}`;
  const isClient = user?.role !== 'admin';

  return (
    <section aria-labelledby="overview-h" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h2 id="overview-h" className="text-lg font-bold">Your account & usage</h2><p className="text-sm text-slate-500">Plan, remaining limits and the AI engines working for you.</p></div>
        <Link to="/account" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline"><Settings size={14} />Account settings</Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card relative overflow-hidden bg-gradient-to-br from-brand-600 to-fuchsia-600 p-4 text-white">
          <div className="flex items-center justify-between text-sm font-medium text-white/80"><span>Current plan</span><Crown size={16} /></div>
          <div className="mt-2 text-3xl font-bold">{u.plan.label}</div>
          <div className="mt-1 text-xs text-white/80">{planDescription(u.plan)}</div>
          <div className="mt-1 text-sm font-semibold">{u.plan.priceLabel}</div>
          <div className="mt-2 text-xs text-white/70">Since {new Date(u.plan.startedAt).toLocaleDateString()}{expires ? ` · ends ${expires.toLocaleDateString()}` : ''}</div>
          {isClient && (
            <button onClick={() => setUpgrade(true)} className="relative z-10 mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-brand-700 shadow transition hover:-translate-y-0.5">
              <ArrowUpRight size={14} />{u.pendingPlan ? `${u.plans.find((p) => p.id === u.pendingPlan)?.label ?? ''} requested` : 'Upgrade plan'}
            </button>
          )}
          <div className="pointer-events-none absolute -bottom-10 -right-10 h-32 w-32 rounded-full bg-white/10" />
        </motion.div>
        <Meter used={L?.decksUsed ?? 0} limit={L?.trialEnded ? 0 : L?.deckLimit ?? null} label={L?.period === 'trial' ? 'Presentations in trial' : 'Presentations in this plan'} icon={Presentation} left="left" foot={deckFoot} />
        <Meter used={u.aiRequestsToday} limit={L?.dailyAiRequests ?? null} label="AI requests today" icon={Zap} foot={L?.dailyAiRequests == null ? 'AI editing is unlimited on your plan' : undefined} />
        <div className="card p-4">
          <div className="flex items-center justify-between text-sm font-medium text-slate-500"><span>All-time</span><Activity size={16} /></div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{u.totals?.generations ?? 0}</div>
          <div className="text-sm text-slate-500">presentations generated</div>
          <div className="mt-2 text-xs text-slate-500">{u.totals?.aiRequests ?? 0} successful AI requests</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr_1fr]">
        <div className="card p-5">
          <div className="mb-2 flex items-center justify-between"><h3 className="font-bold">AI requests · last 14 days</h3><Gauge size={16} className="text-slate-400" /></div>
          <DailyBars rows={rows} keys={[]} single={{ key: 'requests', label: 'Requests', color: dark ? '#9b87f5' : '#6a46e0' }} height={150} />
        </div>

        <div className="card p-5">
          <h3 className="font-bold">Your AI engines</h3>
          <p className="mb-3 text-xs text-slate-500">Requests are shared across your engines for more capacity; if one is busy the next takes over.</p>
          <ul className="space-y-3">
            {u.providers.map((p, idx) => {
              const calls = u.byProvider.find((b) => b.provider === p.id)?.calls ?? 0;
              const share = totalCalls ? Math.round((calls / totalCalls) * 100) : 0;
              return (
                <li key={`${p.ownKey ? 'own' : 'shared'}-${p.id}-${idx}`}>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: providerColor(p.id, dark) }} />
                    <span className="font-semibold">{engineLabel(p.id)}</span>
                    {p.ownKey && <span className="badge-green !text-[10px]">Your key</span>}
                    <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-slate-500"><span className={`h-2 w-2 rounded-full ${STATUS[p.status].dot}`} />{STATUS[p.status].text}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"><div className="h-full rounded-full" style={{ width: `${share}%`, background: providerColor(p.id, dark) }} /></div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{p.ownKey ? `${p.usedToday ?? 0}${p.dailyLimit ? ` of ${p.dailyLimit}` : ''} requests today on your key` : `${calls} requests in 30 days`}</div>
                </li>
              );
            })}
            {!u.providers.length && <li className="text-sm text-slate-500">No AI engine is assigned to your account. Please contact the administrator.</li>}
          </ul>
        </div>

        <div className="card p-5">
          <h3 className="font-bold">Profile</h3>
          <div className="mt-3 flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-fuchsia-500 text-lg font-bold text-white">{(user?.name || '?').slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0"><div className="truncate font-semibold">{user?.name}</div><div className="truncate text-xs text-slate-500">{user?.email}</div></div>
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd><span className="badge-green"><ShieldCheck size={11} />Active</span></dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Member since</dt><dd className="inline-flex items-center gap-1"><CalendarDays size={13} />{user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Role</dt><dd className="capitalize">{user?.role}</dd></div>
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link to="/account" className="btn-outline !text-xs"><Settings size={14} />Settings</Link>
            <button className="btn-danger !text-xs border border-red-200 dark:border-red-500/30" onClick={() => { logout(); nav('/client/login'); }}><LogOut size={14} />Log out</button>
          </div>
        </div>
      </div>
      {upgrade && <UpgradeModal plans={u.plans} currentId={u.plan.id} pendingId={u.pendingPlan} onClose={() => setUpgrade(false)}
        onRequested={(id) => setU({ ...u, pendingPlan: id })} />}
    </section>
  );
}
