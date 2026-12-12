import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Presentation, UserCheck, Users, Zap } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApp } from '../../store/app';
import { PageLoader, StatCard } from '../../components/ui';
import { DailyBars, Legend, providerColor, providerLabel } from '../../components/admin/Charts';
import type { AnalyticsResp } from './AdminDashboard';

export default function Analytics() {
  const [days, setDays] = useState(14);
  const [a, setA] = useState<AnalyticsResp | null>(null);
  const dark = useApp((s) => s.dark);
  useEffect(() => { setA(null); api.get<AnalyticsResp>(`/admin/analytics?days=${days}`).then(setA).catch((e) => toast.error(errMsg(e))); }, [days]);

  const t = a?.totals;
  const keys = a ? ['groq', 'gemini', 'openrouter', 'mock'].filter((k) => a.daily.some((d) => Number(d[k]) > 0) || a.byProvider.some((p) => p.provider === k)) : [];
  const maxCalls = Math.max(1, ...(a?.byProvider.map((p) => p.calls) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div><h1 className="page-title">Usage Analytics</h1><p className="page-sub">Who is using PPTStudio and which AI providers are doing the work.</p></div>
        <div className="ml-auto flex gap-1">
          {[7, 14, 30, 90].map((d) => <button key={d} className={`tab ${days === d ? 'tab-active' : ''}`} onClick={() => setDays(d)}>{d} days</button>)}
        </div>
      </div>
      {!a || !t ? <PageLoader /> : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Total users" value={t.totalUsers} icon={Users} hint={`${t.activeUsers} active`} />
            <StatCard label="Signed in (7 days)" value={t.activeLast7} icon={UserCheck} tone="green" />
            <StatCard label="Presentations" value={t.totalPresentations} icon={Presentation} tone="sky" hint={`${t.presentationsToday} today`} />
            <StatCard label="AI requests (all time)" value={t.aiCalls} icon={Zap} tone="amber" hint={`${t.aiFailures} failed attempts (then fell back)`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">AI requests per day</h2><Legend keys={keys.length ? keys : ['groq', 'gemini', 'openrouter']} /></div>
              <DailyBars rows={a.daily} keys={keys} />
            </div>
            <div className="card p-5">
              <h2 className="mb-3 font-bold">Presentations created per day</h2>
              <DailyBars rows={a.daily} keys={[]} single={{ key: 'presentations', label: 'Presentations', color: dark ? '#9887ef' : '#6a4ce2' }} />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="card overflow-x-auto">
              <h2 className="p-5 pb-2 font-bold">Provider-wise usage (all time)</h2>
              <table className="w-full text-sm">
                <thead><tr><th className="table-head">Provider</th><th className="table-head">Requests</th><th className="table-head text-right">Succeeded</th><th className="table-head text-right">Failed</th><th className="table-head text-right">Avg. time</th></tr></thead>
                <tbody>
                  {a.byProvider.map((p) => (
                    <tr key={p.provider} className="border-t border-slate-100 dark:border-white/5">
                      <td className="table-cell"><span className="inline-flex items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: providerColor(p.provider, dark) }} />{providerLabel(p.provider)}</span></td>
                      <td className="table-cell">
                        <div className="flex items-center gap-2"><div className="h-2 flex-1 rounded-full bg-slate-100 dark:bg-white/5"><div className="h-2 rounded-full" style={{ width: `${(p.calls / maxCalls) * 100}%`, background: providerColor(p.provider, dark) }} /></div><span className="w-10 text-right tabular-nums">{p.calls}</span></div>
                      </td>
                      <td className="table-cell text-right tabular-nums">{p.ok} <span className="text-xs text-slate-500">({p.calls ? Math.round((p.ok / p.calls) * 100) : 0}%)</span></td>
                      <td className="table-cell text-right tabular-nums">{p.failed}</td>
                      <td className="table-cell text-right tabular-nums">{p.avgMs ? `${(p.avgMs / 1000).toFixed(1)} s` : '—'}</td>
                    </tr>
                  ))}
                  {!a.byProvider.length && <tr><td colSpan={5} className="table-cell text-center text-slate-500">No AI requests yet.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="card">
              <h2 className="p-5 pb-2 font-bold">Most active users (30 days)</h2>
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {a.topUsers.map((u, i) => (
                  <li key={u.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <span className="w-5 text-slate-400">{i + 1}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{u.name}</span><span className="block truncate text-xs text-slate-500">{u.email}</span></span>
                    <span className="tabular-nums">{u.calls} <span className="text-xs text-slate-500">requests</span></span>
                  </li>
                ))}
                {!a.topUsers.length && <li className="px-5 py-6 text-center text-sm text-slate-500">No usage yet.</li>}
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
