import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Crown, GitFork, ListOrdered, Save, Scale, UserPlus } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { PageLoader, Spinner, Toggle } from '../../components/ui';

import type { PlanId, PlanInfo } from '../../lib/plans';
import { decksLabel, periodLabel, planDescription, priceLabel } from '../../lib/plans';
export type { PlanInfo };
interface Settings { routingStrategy: 'balanced' | 'priority'; allowSignup: boolean; defaultPlan: PlanId }

export default function AdminSettings() {
  const [s, setS] = useState<Settings | null>(null);
  const [saved, setSaved] = useState<Settings | null>(null);
  const [plans, setPlans] = useState<PlanInfo[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get<{ settings: Settings; plans: PlanInfo[] }>('/admin/settings').then((r) => { setS(r.settings); setSaved(r.settings); setPlans(r.plans); }).catch((e) => toast.error(errMsg(e)));
  }, []);
  if (!s || !saved) return <PageLoader />;
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  const save = async () => {
    setBusy(true);
    try { const r = await api.put<{ settings: Settings }>('/admin/settings', s); setS(r.settings); setSaved(r.settings); toast.success('Settings saved'); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div><h1 className="page-title">Settings & Plans</h1><p className="page-sub">How AI requests are distributed, who can sign up, and what each plan includes.</p></div>
        <button className="btn-primary ml-auto" disabled={!dirty || busy} onClick={save}>{busy ? <Spinner /> : <Save size={16} />}Save changes</button>
      </div>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-bold"><GitFork size={18} />AI request routing</h2>
        <p className="mb-4 text-sm text-slate-500">Applies to every user. Providers that are rate limited, failing or over their cap are always skipped automatically.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            { id: 'balanced', icon: Scale, title: 'Balanced (recommended)', text: 'Each request goes to the provider with the most spare daily capacity — the load is spread over all three for the highest total usage.' },
            { id: 'priority', icon: ListOrdered, title: 'Priority order', text: "Always try each user's ★ primary provider first, then their fallbacks in order." },
          ] as const).map((o) => (
            <label key={o.id} className={`cursor-pointer rounded-xl border-2 p-4 transition ${s.routingStrategy === o.id ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-500/10' : 'border-slate-200 dark:border-white/10'}`}>
              <input type="radio" className="sr-only" name="routing" checked={s.routingStrategy === o.id} onChange={() => setS({ ...s, routingStrategy: o.id })} />
              <div className="flex items-center gap-2 font-semibold"><o.icon size={16} />{o.title}</div>
              <p className="mt-1 text-xs text-slate-500">{o.text}</p>
            </label>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-bold"><UserPlus size={18} />Registration</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-white/5">
            <span><span className="block text-sm font-semibold">Public sign-up</span><span className="text-xs text-slate-500">Anyone can create an account at /signup</span></span>
            <Toggle checked={s.allowSignup} onChange={(v) => setS({ ...s, allowSignup: v })} label="Allow public sign-up" />
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-white/5">
            <label className="block text-sm font-semibold" htmlFor="def-plan">Plan for new sign-ups</label>
            <select id="def-plan" className="input mt-1" value={s.defaultPlan} onChange={(e) => setS({ ...s, defaultPlan: e.target.value as Settings['defaultPlan'] })}>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="p-5 pb-3"><h2 className="flex items-center gap-2 font-bold"><Crown size={18} />Plans</h2>
          <p className="text-sm text-slate-500">Prices and presentation limits. Free is a 10-day trial; paid plans run for 1, 2 or 3 months, or 1 year, from the day you activate them (Clients → Edit → Plan). Clients request a plan from their Account page — requests appear in Client Requests.</p></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr><th className="table-head">Plan</th><th className="table-head">Price</th><th className="table-head">AI presentations</th></tr></thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id} className="border-t border-slate-100 dark:border-white/5">
                  <td className="table-cell"><div className="font-semibold">{p.label}</div><div className="text-xs text-slate-500">{planDescription(p)}</div></td>
                  <td className="table-cell tabular-nums font-semibold">{priceLabel(p)} <span className="font-normal text-slate-500">{periodLabel(p)}</span></td>
                  <td className="table-cell tabular-nums">{decksLabel(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
