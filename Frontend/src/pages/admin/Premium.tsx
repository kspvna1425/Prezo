import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, CalendarClock, CheckCircle2, Crown, IndianRupee, MailCheck, MailWarning, Phone, ReceiptIndianRupee, RefreshCw, Users, XCircle } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { Empty, Spinner, timeAgo } from '../../components/ui';

interface Client {
  id: string; name: string; email: string; mobile: string; planId: string; startedAt: string | null; expiresAt: string | null;
  active: boolean; daysLeft: number | null; decksUsed: number; status: string; lastLoginAt: string | null; totalPaid: number;
}
interface Payment {
  orderId: string; paymentId: string | null; userId: string; name: string; email: string; planId: string; amount: number;
  status: 'created' | 'paid' | 'failed'; method: string; failReason: string; emailed: boolean; at: string; paidAt: string | null;
}
interface Resp {
  paymentsEnabled: boolean;
  stats: { active: number; expired: number; revenue: number; payments: number; monthRevenue: number; monthPayments: number; byPlan: { planId: string; amount: number; count: number }[] };
  clients: Client[]; payments: Payment[];
}

const PLAN: Record<string, string> = { go: 'Go', plus: 'Plus', pro: 'Pro', business: 'Business', free: 'Free' };
const PLAN_TONE: Record<string, string> = {
  go: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200', plus: 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200',
  pro: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-500/15 dark:text-fuchsia-200', business: 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200',
};
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** Admin → Premium: clients on paid plans, online payments and revenue. */
export default function Premium() {
  const [status, setStatus] = useState<'active' | 'expired' | 'all'>('active');
  const [tab, setTab] = useState<'clients' | 'payments'>('clients');
  const [data, setData] = useState<Resp | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await api.get<Resp>(`/admin/premium?status=${status}`)); } catch (e) { toast.error(errMsg(e)); } finally { setLoading(false); }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const s = data?.stats;
  const tiles = [
    { label: 'Active premium clients', value: s ? String(s.active) : '…', icon: Crown, tone: 'from-amber-400 to-orange-500' },
    { label: 'Revenue this month', value: s ? rupees(s.monthRevenue) : '…', sub: s ? `${s.monthPayments} payment${s.monthPayments === 1 ? '' : 's'}` : '', icon: IndianRupee, tone: 'from-emerald-500 to-teal-500' },
    { label: 'Total revenue', value: s ? rupees(s.revenue) : '…', sub: s ? `${s.payments} payments in all` : '', icon: ReceiptIndianRupee, tone: 'from-brand-500 to-fuchsia-500' },
    { label: 'Expired plans', value: s ? String(s.expired) : '…', sub: 'good people to contact for renewal', icon: CalendarClock, tone: 'from-slate-400 to-slate-600' },
  ];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2"><Crown className="text-amber-500" size={26} />Premium</h1>
          <p className="page-sub">Clients on a paid plan, their end dates, and every online payment (Razorpay).</p>
        </div>
        <button className="btn-outline ml-auto" onClick={() => void load()} disabled={loading}>{loading ? <Spinner /> : <RefreshCw size={15} />}Refresh</button>
      </div>

      {data && !data.paymentsEnabled && (
        <div className="mb-5 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div><b>Online payment is off.</b> Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to the backend <code>.env</code> and restart the server. Until then clients can only send plan requests.</div>
        </div>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map(({ label, value, sub, icon: Icon, tone }) => (
          <div key={label} className="card flex items-center gap-3 p-4">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${tone} text-white shadow`}><Icon size={20} /></span>
            <div className="min-w-0"><div className="text-xs font-semibold text-slate-500">{label}</div><div className="text-2xl font-extrabold tracking-tight">{value}</div>{sub && <div className="truncate text-xs text-slate-500">{sub}</div>}</div>
          </div>
        ))}
      </div>

      {!!s?.byPlan.length && (
        <div className="mb-5 flex flex-wrap gap-2">
          {s.byPlan.map((b) => <span key={b.planId} className={`rounded-full px-3 py-1 text-xs font-bold ${PLAN_TONE[b.planId] ?? 'bg-slate-100'}`}>{PLAN[b.planId] ?? b.planId}: {b.count} × · {rupees(b.amount)}</span>)}
        </div>
      )}

      <div className="card">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-white/10">
          {(['clients', 'payments'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === t ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'}`}>
              {t === 'clients' ? 'Premium clients' : 'Payments'}
            </button>
          ))}
          {tab === 'clients' && (
            <select className="input ml-auto !w-auto !py-1.5" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Plan status">
              <option value="active">Active plans</option><option value="expired">Expired plans</option><option value="all">All paid plans</option>
            </select>
          )}
        </div>

        {!data ? <div className="flex justify-center p-10"><Spinner size={24} /></div> : tab === 'clients' ? (
          !data.clients.length ? <Empty icon={Users} title={status === 'expired' ? 'No expired plans' : 'No premium clients yet'}>When a client buys a plan, they show up here.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead><tr><th className="table-head">Client</th><th className="table-head">Plan</th><th className="table-head">Started</th><th className="table-head">Ends</th><th className="table-head">Presentations used</th><th className="table-head">Paid online</th><th className="table-head">Last sign-in</th></tr></thead>
                <tbody>
                  {data.clients.map((c) => (
                    <tr key={c.id} className="border-t border-slate-100 dark:border-white/5">
                      <td className="table-cell">
                        <Link to={`/admin/users/${c.id}`} className="font-semibold hover:text-brand-600">{c.name}</Link>
                        <div className="text-xs text-slate-500">{c.email}</div>
                        {c.mobile && <a href={`tel:${c.mobile.replace(/\s/g, '')}`} className="inline-flex items-center gap-1 text-xs text-brand-600 hover:underline"><Phone size={11} />{c.mobile}</a>}
                      </td>
                      <td className="table-cell"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${PLAN_TONE[c.planId] ?? 'bg-slate-100'}`}><Crown size={11} />{PLAN[c.planId] ?? c.planId}</span></td>
                      <td className="table-cell">{day(c.startedAt)}</td>
                      <td className="table-cell">
                        {day(c.expiresAt)}
                        <div className={`text-xs font-semibold ${!c.active ? 'text-red-600' : (c.daysLeft ?? 99) <= 7 ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {!c.active ? 'Expired' : c.daysLeft == null ? 'No end date' : `${c.daysLeft} day${c.daysLeft === 1 ? '' : 's'} left`}
                        </div>
                      </td>
                      <td className="table-cell">{c.decksUsed}</td>
                      <td className="table-cell font-semibold">{c.totalPaid ? rupees(c.totalPaid) : <span className="font-normal text-slate-400">Activated by admin</span>}</td>
                      <td className="table-cell text-slate-500">{c.lastLoginAt ? timeAgo(c.lastLoginAt) : 'Never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          !data.payments.length ? <Empty icon={ReceiptIndianRupee} title="No payments yet">Online payments appear here as soon as a client pays.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead><tr><th className="table-head">When</th><th className="table-head">Client</th><th className="table-head">Plan</th><th className="table-head">Amount</th><th className="table-head">Status</th><th className="table-head">Payment ID</th><th className="table-head">Receipt email</th></tr></thead>
                <tbody>
                  {data.payments.map((p) => (
                    <tr key={p.orderId} className="border-t border-slate-100 dark:border-white/5">
                      <td className="table-cell whitespace-nowrap">{day(p.paidAt ?? p.at)}<div className="text-xs text-slate-500">{timeAgo(p.paidAt ?? p.at)}</div></td>
                      <td className="table-cell"><Link to={`/admin/users/${p.userId}`} className="font-semibold hover:text-brand-600">{p.name}</Link><div className="text-xs text-slate-500">{p.email}</div></td>
                      <td className="table-cell">{PLAN[p.planId] ?? p.planId}</td>
                      <td className="table-cell font-semibold">{rupees(p.amount)}</td>
                      <td className="table-cell">
                        {p.status === 'paid' ? <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600"><CheckCircle2 size={13} />Paid{p.method ? ` · ${p.method}` : ''}</span>
                          : p.status === 'failed' ? <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600" title={p.failReason}><XCircle size={13} />Failed</span>
                            : <span className="text-xs font-bold text-slate-500">Not completed</span>}
                        {p.status === 'failed' && p.failReason && <div className="max-w-[200px] truncate text-xs text-slate-500" title={p.failReason}>{p.failReason}</div>}
                      </td>
                      <td className="table-cell font-mono text-xs">{p.paymentId ?? <span className="text-slate-400">—</span>}<div className="text-slate-400">{p.orderId}</div></td>
                      <td className="table-cell">{p.status !== 'paid' ? '—' : p.emailed
                        ? <span className="inline-flex items-center gap-1 text-xs text-emerald-600"><MailCheck size={13} />Sent</span>
                        : <span className="inline-flex items-center gap-1 text-xs text-amber-600"><MailWarning size={13} />Not sent</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  );
}
