import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Activity, AlertTriangle, Crown, Cpu, Inbox, Mail, Presentation, Settings2, UserCheck, UserPlus, Users } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { PageLoader, StatCard, timeAgo } from '../../components/ui';
import { DailyBars, Legend, providerColor } from '../../components/admin/Charts';
import { useApp } from '../../store/app';

export interface AnalyticsResp {
  totals: {
    totalUsers: number; activeUsers: number; inactiveUsers: number; suspendedUsers: number; newUsersToday: number; newUsers7d: number;
    activeLast7: number; totalPresentations: number; presentationsToday: number; aiCalls: number; aiFailures: number;
  };
  byProvider: { provider: string; calls: number; ok: number; failed: number; avgMs: number }[];
  daily: ({ day: string; presentations: number; signups: number } & Record<string, number | string>)[];
  plans: Record<string, number>;
  providers: ProviderHealth[];
  topUsers: { id: string; name: string; email: string; calls: number }[];
  recentActivity: ActivityItem[];
  clientRequests?: {
    open: number; openSignups: number; openPlans: number; last24h: number;
    recent: { id: string; name: string; email: string; source: string; subject: string; planId: string | null; at: string }[];
  };
}

const REQ_KIND: Record<string, { label: string; cls: string; icon: typeof Inbox }> = {
  signup: { label: 'New account', cls: 'badge-green', icon: UserPlus },
  plan: { label: 'Plan request', cls: 'badge bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200', icon: Crown },
  website: { label: 'Contact Us', cls: 'badge-brand', icon: Mail },
  help: { label: 'Account help', cls: 'badge-gray', icon: Inbox },
};
export interface ActivityItem { id: string; userId: string | null; email: string; action: string; target: string; details: Record<string, unknown>; ip: string; at: string }
export interface ProviderCfg {
  id: string; label: string; slot: number; model: string; enabled: boolean; hasKey: boolean; usable: boolean; keyLast4: string | null;
  lastTestOk: boolean | null; lastTestAt: string | null; lastTestMessage: string | null; baseUrl: string; defaultModel: string; defaultBaseUrl: string;
  dailyLimit: number | null; rpmLimit: number | null; updatedAt: string;
}
export interface ProviderHealth {
  id: string; label: string; model: string; status: 'online' | 'cooling' | 'quota' | 'disabled'; statusReason: string;
  requestsToday: number; dailyLimit: number | null; rpmLimit: number | null; remainingToday: number | null; requestsLastMinute: number;
  consecutiveFailures: number; lastError: string | null; lastErrorKind: string | null; lastErrorAt: string | null; lastSuccessAt: string | null;
  errors24h?: Record<string, number>;
}
export const HEALTH_BADGE: Record<ProviderHealth['status'], { cls: string; text: string }> = {
  online: { cls: 'badge-green', text: 'Online' },
  cooling: { cls: 'badge bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', text: 'Resting' },
  quota: { cls: 'badge bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', text: 'Daily cap reached' },
  disabled: { cls: 'badge-gray', text: 'Off' },
};
export const ERROR_KIND: Record<string, string> = { rate_limit: 'Rate limited', timeout: 'Timeouts', auth: 'Key rejected', server: 'Server errors', invalid_output: 'Bad output', network: 'Network', other: 'Other' };

export const ACTION_LABEL: Record<string, string> = {
  'auth.login': 'Signed in', 'auth.login_failed': 'Failed sign-in', 'auth.password_changed': 'Changed password',
  'auth.signup': 'Signed up', 'auth.admin_login': 'Admin signed in', 'auth.admin_login_failed': 'Failed admin sign-in', 'auth.admin_login_denied': 'Non-admin tried admin login',
  'admin.user_suspended': 'Suspended user', 'admin.settings_updated': 'Changed settings',
  'admin.user_created': 'Created user', 'admin.user_updated': 'Edited user', 'admin.user_deleted': 'Deleted user',
  'admin.user_activated': 'Activated user', 'admin.user_deactivated': 'Deactivated user', 'admin.password_reset': 'Reset password',
  'admin.provider_updated': 'Updated AI provider', 'admin.provider_tested': 'Tested AI provider',
  'admin.contact_resolved': 'Resolved contact request', 'admin.contact_open': 'Re-opened contact request',
  'presentation.generate': 'Generated presentation', 'presentation.create': 'Created presentation', 'presentation.delete': 'Deleted presentation',
  'presentation.duplicate': 'Duplicated presentation', 'presentation.rename': 'Renamed presentation', 'presentation.share': 'Shared presentation',
  'contact.request': 'Sent contact request', 'plan.requested': 'Requested a plan',
};
export const actionLabel = (a: string) => ACTION_LABEL[a] ?? a;

export default function AdminDashboard() {
  const [a, setA] = useState<AnalyticsResp | null>(null);
  const dark = useApp((st) => st.dark);
  useEffect(() => {
    const load = () => api.get<AnalyticsResp>('/admin/analytics?days=14').then(setA).catch((e) => toast.error(errMsg(e)));
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);
  if (!a) return <PageLoader />;
  const t = a.totals;
  const keys = ['groq', 'gemini', 'openrouter'].filter((k) => a.daily.some((d) => Number(d[k]) > 0));
  const cr = a.clientRequests ?? { open: 0, openSignups: 0, openPlans: 0, last24h: 0, recent: [] };
  const planTotal = Object.values(a.plans).reduce((x, y) => x + y, 0) || 1;
  const PLAN_COLORS: Record<string, string> = { free: 'bg-slate-400', go: 'bg-sky-500', plus: 'bg-fuchsia-500', pro: 'bg-brand-500', business: 'bg-amber-500' };
  const PLAN_NAMES: Record<string, string> = { free: 'Free trial', go: 'Go ₹99', plus: 'Plus ₹199', pro: 'Pro ₹299', business: 'Business ₹599' };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div><h1 className="page-title">Admin Dashboard</h1><p className="page-sub">Users, AI providers, quotas and activity — refreshed every 30 seconds.</p></div>
        <div className="ml-auto flex gap-2">
          <Link to="/admin/settings" className="btn-outline"><Settings2 size={16} />Settings</Link>
          <Link to="/admin/users/new" className="btn-primary"><UserPlus size={16} />Create user</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Link to="/admin/users"><StatCard label="Registered users" value={t.totalUsers} icon={Users} hint={`${t.activeUsers} active · ${t.inactiveUsers} inactive · ${t.suspendedUsers} suspended`} /></Link>
        <Link to="/admin/users?new=7"><StatCard label="New registrations" value={t.newUsers7d} icon={UserPlus} tone="green" hint={`last 7 days · ${t.newUsersToday} today`} /></Link>
        <StatCard label="Presentations" value={t.totalPresentations} icon={Presentation} tone="sky" hint={`${t.presentationsToday} created today · ${t.activeLast7} users active this week`} />
        <Link to="/admin/requests"><StatCard label="Client requests" value={cr.open} icon={Inbox} tone="amber" hint={`${cr.openSignups} new accounts · ${cr.openPlans} plan requests · ${cr.last24h} in 24 h`} /></Link>
      </div>

      <div className="card">
        <div className="flex items-center justify-between p-5 pb-2">
          <h2 className="flex items-center gap-2 font-bold">Client requests{cr.open > 0 && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">{cr.open} open</span>}</h2>
          <Link to="/admin/requests" className="text-sm font-semibold text-brand-600">Open all requests</Link>
        </div>
        {cr.recent.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {cr.recent.map((r) => {
              const k = REQ_KIND[r.source] ?? REQ_KIND.help;
              return (
                <li key={r.id}>
                  <Link to="/admin/requests" className="flex items-center gap-3 px-5 py-2.5 text-sm transition hover:bg-slate-50 dark:hover:bg-white/5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-fuchsia-500 text-xs font-bold text-white">{(r.name || '?').slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1"><b className="font-semibold">{r.name}</b><span className="block truncate text-xs text-slate-500">{r.email}{r.subject ? ` · ${r.subject}` : ''}</span></span>
                    <span className={`${k.cls} shrink-0`}><k.icon size={11} />{k.label}</span>
                    <span className="shrink-0 text-xs text-slate-500" title={new Date(r.at).toLocaleString()}>{timeAgo(r.at)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <div className="p-6 text-center text-sm text-slate-500"><Inbox className="mx-auto mb-2 text-slate-400" />No open client requests — new sign-ups and messages appear here.</div>}
      </div>

      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">API providers — status & quota</h2><Link to="/admin/providers" className="text-sm font-semibold text-brand-600">Configure</Link></div>
        <div className="grid gap-4 md:grid-cols-3">
          {a.providers.map((p, i) => {
            const errs = Object.entries(p.errors24h ?? {});
            return (
              <div key={p.id} className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg text-white" style={{ background: providerColor(p.id, dark) }}><Cpu size={15} /></span>
                  <div className="min-w-0 flex-1"><div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Provider {i + 1}</div><div className="truncate font-semibold leading-tight">{p.label}</div></div>
                  <span className={HEALTH_BADGE[p.status].cls} title={p.statusReason}>{HEALTH_BADGE[p.status].text}</span>
                </div>
                <div className="mt-3 flex items-baseline justify-between text-sm"><span className="text-slate-500">Requests today</span><b className="tabular-nums">{p.requestsToday}{p.dailyLimit ? ` / ${p.dailyLimit}` : ''}</b></div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <div className="h-full rounded-full" style={{ width: p.dailyLimit ? `${Math.min(100, (p.requestsToday / p.dailyLimit) * 100)}%` : '0%', background: providerColor(p.id, dark) }} />
                </div>
                <div className="mt-1 text-xs text-slate-500">{p.remainingToday == null ? 'No daily cap set' : `${p.remainingToday} remaining today`}</div>
                <div className="mt-3 text-xs">
                  {errs.length ? (
                    <div className="flex flex-wrap gap-1">{errs.map(([k, n]) => <span key={k} className="badge-red"><AlertTriangle size={10} />{ERROR_KIND[k] ?? k}: {n}</span>)}<span className="text-slate-500">in 24 h</span></div>
                  ) : <span className="text-emerald-600 dark:text-emerald-400">No errors in the last 24 h</span>}
                  {p.statusReason && <div className="mt-1 text-amber-700 dark:text-amber-300">{p.statusReason}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">AI requests per day, by provider</h2>
            <Legend keys={keys.length ? keys : ['groq', 'gemini', 'openrouter']} />
          </div>
          <DailyBars rows={a.daily} keys={keys} />
          <Link to="/admin/analytics" className="mt-2 inline-block text-sm font-semibold text-brand-600 hover:underline">Full analytics →</Link>
        </div>
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">New registrations per day</h2><UserCheck size={16} className="text-slate-400" /></div>
          <DailyBars rows={a.daily} keys={[]} single={{ key: 'signups', label: 'Sign-ups', color: dark ? '#34d399' : '#059669' }} />
          <div className="mt-4">
            <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold"><Crown size={14} />Users by plan</div>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
              {Object.entries(a.plans).map(([k, n]) => <div key={k} className={PLAN_COLORS[k] ?? 'bg-slate-300'} style={{ width: `${(n / planTotal) * 100}%` }} title={`${PLAN_NAMES[k] ?? k}: ${n}`} />)}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-500">
              {['free', 'go', 'plus', 'pro', 'business'].map((k) => <span key={k} className="inline-flex items-center gap-1"><span className={`h-2 w-2 rounded-sm ${PLAN_COLORS[k]}`} />{PLAN_NAMES[k]}: {a.plans[k] ?? 0}</span>)}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="flex items-center justify-between p-5 pb-2"><h2 className="font-bold">Recent activity</h2><Link to="/admin/activity" className="text-sm font-semibold text-brand-600">All logs</Link></div>
        <ActivityList items={a.recentActivity} />
      </div>
    </div>
  );
}

export function ActivityList({ items }: { items: ActivityItem[] }) {
  if (!items.length) return <div className="p-6 text-center text-sm text-slate-500"><Activity className="mx-auto mb-2 text-slate-400" />No activity yet.</div>;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-white/5">
      {items.map((i) => (
        <li key={i.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
          <span className={`h-2 w-2 shrink-0 rounded-full ${i.action.endsWith('failed') ? 'bg-red-500' : i.action.startsWith('admin') ? 'bg-brand-500' : 'bg-slate-300 dark:bg-white/30'}`} />
          <span className="min-w-0 flex-1 truncate"><b className="font-semibold">{i.email || 'system'}</b> · {actionLabel(i.action)}{i.target && <span className="text-slate-500"> — {i.target}</span>}</span>
          <span className="shrink-0 text-xs text-slate-500" title={new Date(i.at).toLocaleString()}>{timeAgo(i.at)}</span>
        </li>
      ))}
    </ul>
  );
}
