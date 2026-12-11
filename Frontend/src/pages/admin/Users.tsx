import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Ban, CheckCircle2, KeyRound, MoreVertical, Pencil, PauseCircle, Search, ShieldCheck, Trash2, UserPlus, Users as UsersIcon } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApp } from '../../store/app';
import { Modal } from '../../components/EditorParts';
import { Empty, Pager, SecretBox, Spinner, timeAgo } from '../../components/ui';
import { providerLabel } from '../../components/admin/Charts';

interface Row {
  id: string; email: string; mobile?: string; name: string; role: 'admin' | 'user'; isActive: boolean; status: 'active' | 'inactive' | 'suspended'; statusReason?: string;
  lastLoginAt: string | null; createdAt: string; signupSource: string; emailVerified?: boolean; plan: { id: string; expiresAt: string | null };
  usage: { aiRequests: number; generations: number }; limits: { dailyGenerations: number | null; dailyAiRequests: number | null; deckLimit?: number | null; decksUsed?: number; trialEnded?: boolean };
  presentationCount: number; providers: string[]; ownKeys?: string[]; useSharedKeys?: boolean;
}
const STATUS_BADGE = { active: 'badge-green', inactive: 'badge-gray', suspended: 'badge-red' } as const;
const PLAN_LABEL: Record<string, string> = { free: 'Free trial', go: 'Go', plus: 'Plus', pro: 'Pro', business: 'Business' };

export default function Users() {
  const me = useApp((s) => s.user);
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [plan, setPlan] = useState('');
  const [newDays, setNewDays] = useState(() => new URLSearchParams(window.location.search).get('new') ?? '');
  const [suspend, setSuspend] = useState<{ user: Row; reason: string } | null>(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ users: Row[]; total: number; pageSize: number } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [reset, setReset] = useState<{ user: Row; password?: string; emailed?: boolean; busy?: boolean; done?: boolean } | null>(null);
  const [del, setDel] = useState<Row | null>(null);

  const load = useCallback(() => {
    const p = new URLSearchParams({ q, status, role, plan, newDays, page: String(page), pageSize: '20' });
    api.get<{ users: Row[]; total: number; pageSize: number }>(`/admin/users?${p}`).then(setData).catch((e) => toast.error(errMsg(e)));
  }, [q, status, role, plan, newDays, page]);
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => setPage(1), [q, status, role, plan, newDays]);
  const filtered = !!(q || status || role || plan || newDays);

  const setStatusOf = async (u: Row, next: Row['status'], reason = '') => {
    setMenu(null);
    try {
      await api.post(`/admin/users/${u.id}/status`, { status: next, reason });
      toast.success(`${u.name} ${next === 'active' ? 'activated' : next === 'suspended' ? 'suspended' : 'deactivated'}`);
    } catch (e) { toast.error(errMsg(e)); }
    load();
  };
  const doReset = async () => {
    if (!reset) return;
    setReset({ ...reset, busy: true });
    try { const r = await api.post<{ password?: string; emailed: boolean }>(`/admin/users/${reset.user.id}/reset-password`, { notifyUser: true }); setReset({ user: reset.user, password: r.password, emailed: r.emailed, done: true }); }
    catch (e) { toast.error(errMsg(e)); setReset(null); }
  };
  const doDelete = async () => {
    if (!del) return;
    try { await api.del(`/admin/users/${del.id}`); toast.success(`${del.name} deleted`); setDel(null); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div onClick={() => setMenu(null)}>
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div><h1 className="page-title">Clients</h1><p className="page-sub">Every client account (created here or at /signup) — they all sign in at /client/login. Create clients, edit details, reset passwords, activate / deactivate and manage access.</p></div>
        <Link to="/admin/users/new" className="btn-primary ml-auto"><UserPlus size={16} />Create client</Link>
      </div>

      <div className="card">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 p-3 dark:border-white/10">
          <div className="relative min-w-[220px] flex-1">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
            <input className="input !pl-9" placeholder="Search name, email or mobile…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
          </div>
          <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
            <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="suspended">Suspended</option>
          </select>
          <select className="input !w-auto" value={plan} onChange={(e) => setPlan(e.target.value)} aria-label="Plan filter">
            <option value="">All plans</option><option value="free">Free trial</option><option value="go">Go ₹99</option><option value="plus">Plus ₹199</option><option value="pro">Pro ₹299</option><option value="business">Business ₹599</option>
          </select>
          <select className="input !w-auto" value={newDays} onChange={(e) => setNewDays(e.target.value)} aria-label="Registration date filter">
            <option value="">Any sign-up date</option><option value="1">New today</option><option value="7">New in 7 days</option><option value="30">New in 30 days</option>
          </select>
          <select className="input !w-auto" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role filter">
            <option value="">All roles</option><option value="user">Clients</option><option value="admin">Admins</option>
          </select>
        </div>

        {!data ? <div className="flex justify-center p-10"><Spinner size={24} /></div> : !data.users.length ? (
          <Empty icon={UsersIcon} title={filtered ? 'No users match' : 'No users yet'}>
            {filtered ? 'Try a different search or filter.' : <Link to="/admin/users/new" className="font-semibold text-brand-600">Create the first user</Link>}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead><tr>
                <th className="table-head">User</th><th className="table-head">Plan</th><th className="table-head">AI providers</th><th className="table-head">Usage</th>
                <th className="table-head">Joined</th><th className="table-head">Last sign-in</th><th className="table-head">Status</th><th className="table-head" />
              </tr></thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50/60 dark:border-white/5 dark:hover:bg-white/[0.02]">
                    <td className="table-cell">
                      <button className="flex items-center gap-3 text-left" onClick={() => nav(`/admin/users/${u.id}`)}>
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-100">{u.name.slice(0, 1).toUpperCase()}</span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-semibold">{u.name}{u.role === 'admin' && <span className="badge-brand"><ShieldCheck size={11} />Admin</span>}{u.id === me?.id && <span className="badge-gray">You</span>}</span>
                          <span className="block truncate text-xs text-slate-500">{u.email}</span>{u.mobile && <span className="block truncate text-xs text-slate-500">{u.mobile}</span>}
                        </span>
                      </button>
                    </td>
                    <td className="table-cell">{u.role === 'admin' ? <span className="text-xs text-slate-500">—</span> : <span className="badge-brand">{PLAN_LABEL[u.plan?.id] ?? u.plan?.id}</span>}</td>
                    <td className="table-cell">
                      {u.role === 'admin' ? <span className="text-xs text-slate-500">All enabled</span>
                        : <div className="flex flex-wrap gap-1">
                          {(u.ownKeys ?? []).map((p) => <span key={`own-${p}`} className="badge-green" title="This user's own API key"><KeyRound size={10} />{providerLabel(p)}</span>)}
                          {u.useSharedKeys !== false && u.providers.map((p, i) => <span key={p} className={i === 0 ? 'badge-brand' : 'badge-gray'} title={i === 0 ? 'Shared · primary' : `Shared · fallback ${i}`}>{i === 0 ? '★ ' : ''}{providerLabel(p)}</span>)}
                          {!(u.ownKeys ?? []).length && (u.useSharedKeys === false || !u.providers.length) && <span className="badge-red">None assigned</span>}
                        </div>}
                    </td>
                    <td className="table-cell text-xs tabular-nums text-slate-600 dark:text-slate-300"><div>{u.presentationCount} decks</div><div className="text-slate-500">{u.usage?.aiRequests ?? 0} AI requests</div></td>
                    <td className="table-cell text-xs text-slate-500"><div>{new Date(u.createdAt).toLocaleDateString()}</div><div>{u.signupSource === 'signup' ? 'Self sign-up' : u.signupSource === 'admin' ? 'By admin' : u.signupSource}</div></td>
                    <td className="table-cell text-slate-500">{timeAgo(u.lastLoginAt)}</td>
                    <td className="table-cell"><span className={STATUS_BADGE[u.status] ?? 'badge-gray'} title={u.statusReason || undefined}>{u.status}</span>{u.emailVerified === false && <div className="mt-1 text-[11px] font-semibold text-amber-600">Email not verified</div>}</td>
                    <td className="table-cell text-right">
                      <div className="relative inline-block">
                        <button className="btn-ghost !p-1.5" aria-label={`Actions for ${u.name}`} onClick={(e) => { e.stopPropagation(); setMenu(menu === u.id ? null : u.id); }}><MoreVertical size={16} /></button>
                        {menu === u.id && (
                          <div className="card absolute right-0 top-8 z-20 w-48 p-1 text-left text-sm" onClick={(e) => e.stopPropagation()}>
                            <button className="btn-ghost w-full !justify-start" onClick={() => nav(`/admin/users/${u.id}`)}><Pencil size={14} />Edit user</button>
                            <button className="btn-ghost w-full !justify-start" onClick={() => { setReset({ user: u }); setMenu(null); }}><KeyRound size={14} />Reset password</button>
                            {u.id !== me?.id && u.status !== 'active' && <button className="btn-ghost w-full !justify-start" onClick={() => setStatusOf(u, 'active')}><CheckCircle2 size={14} />Activate</button>}
                            {u.id !== me?.id && u.status !== 'inactive' && <button className="btn-ghost w-full !justify-start" onClick={() => setStatusOf(u, 'inactive')}><PauseCircle size={14} />Deactivate</button>}
                            {u.id !== me?.id && u.status !== 'suspended' && <button className="btn-ghost w-full !justify-start" onClick={() => { setSuspend({ user: u, reason: '' }); setMenu(null); }}><Ban size={14} />Suspend…</button>}
                            {u.id !== me?.id && <button className="btn-danger w-full !justify-start" onClick={() => { setDel(u); setMenu(null); }}><Trash2 size={14} />Delete user</button>}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </div>
        )}
      </div>

      {reset && (
        <Modal title={`Reset password — ${reset.user.name}`} onClose={() => setReset(null)}>
          {reset.done ? (
            <div className="space-y-3">
              {reset.password && <SecretBox label={`Temporary password for ${reset.user.email}`} value={reset.password} />}
              <p className="text-sm text-slate-500">{reset.emailed
                ? `A secure link to choose a new password was emailed to ${reset.user.email} (valid 48 hours). No password was sent or shown. `
                : 'The email could not be sent — share this temporary password yourself; they must change it at their next sign-in. '}{reset.user.name} has been signed out of every device.</p>
              <button className="btn-primary w-full" onClick={() => setReset(null)}>Done</button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm"><b>{reset.user.email}</b> gets an email with a secure one-time link to choose a new password. Their current password stops working and they are signed out everywhere.</p>
              <div className="flex justify-end gap-2"><button className="btn-outline" onClick={() => setReset(null)}>Cancel</button><button className="btn-primary" disabled={reset.busy} onClick={doReset}>{reset.busy ? <Spinner /> : <KeyRound size={16} />}Reset password</button></div>
            </div>
          )}
        </Modal>
      )}
      {suspend && (
        <Modal title={`Suspend ${suspend.user.name}?`} onClose={() => setSuspend(null)}>
          <p className="text-sm">They are signed out everywhere and cannot sign in until you activate them again. The reason is shown to them when they try.</p>
          <label className="label mt-4" htmlFor="sus-reason">Reason (optional)</label>
          <input id="sus-reason" className="input" maxLength={300} value={suspend.reason} onChange={(e) => setSuspend({ ...suspend, reason: e.target.value })} placeholder="e.g. Violation of the terms of use" />
          <div className="mt-4 flex justify-end gap-2"><button className="btn-outline" onClick={() => setSuspend(null)}>Cancel</button>
            <button className="btn bg-red-600 text-white hover:bg-red-700" onClick={() => { setStatusOf(suspend.user, 'suspended', suspend.reason); setSuspend(null); }}><Ban size={16} />Suspend</button></div>
        </Modal>
      )}
      {del && (
        <Modal title="Delete user?" onClose={() => setDel(null)}>
          <p className="text-sm">This permanently deletes <b>{del.name}</b> ({del.email}) and their <b>{del.presentationCount} presentation{del.presentationCount === 1 ? '' : 's'}</b> — plus their profile, saved formats, usage history, activity logs and contact requests. Everything is removed from the database. This cannot be undone. To block access but keep their work, deactivate them instead.</p>
          <div className="mt-4 flex justify-end gap-2"><button className="btn-outline" onClick={() => setDel(null)}>Cancel</button><button className="btn bg-red-600 text-white hover:bg-red-700" onClick={doDelete}><Trash2 size={16} />Delete permanently</button></div>
        </Modal>
      )}
    </div>
  );
}
