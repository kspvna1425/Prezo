import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Activity, Search, Trash2 } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { Empty, Pager, Spinner } from '../../components/ui';
import { actionLabel, type ActivityItem } from './AdminDashboard';

const FILTERS: [string, string][] = [['', 'All'], ['auth.', 'Sign-ins'], ['admin.', 'Admin actions'], ['presentation.', 'Presentations'], ['contact.', 'Contact requests']];

export default function ActivityLogs() {
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: ActivityItem[]; total: number; pageSize: number } | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => setPage(1), [q, action]);
  useEffect(() => setSel(new Set()), [q, action, page, tick]);
  const reload = () => setTick((t) => t + 1);
  const del = async (body: { ids?: string[]; all?: boolean; action?: string }, what: string) => {
    if (!confirm(`Delete ${what}? This cannot be undone.`)) return;
    setBusy(true);
    try { const r = await api.post<{ deleted: number }>('/admin/activity/delete', body); toast.success(`${r.deleted} log entr${r.deleted === 1 ? 'y' : 'ies'} deleted`); reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const allOnPage = !!data?.items.length && data.items.every((i) => sel.has(i.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams({ q, action, page: String(page), pageSize: '30' });
      api.get<{ items: ActivityItem[]; total: number; pageSize: number }>(`/admin/activity?${p}`).then(setData).catch((e) => toast.error(errMsg(e)));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, action, page, tick]);

  return (
    <div>
      <h1 className="page-title">Activity Logs</h1>
      <p className="page-sub mb-5">Every sign-in, admin change and presentation action, newest first.</p>
      <div className="card">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 p-3 dark:border-white/10">
          <div className="relative min-w-[220px] flex-1">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
            <input className="input !pl-9" placeholder="Search email, action or item…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" />
          </div>
          <div className="flex flex-wrap gap-1">{FILTERS.map(([v, l]) => <button key={v} className={`tab ${action === v ? 'tab-active' : ''}`} onClick={() => setAction(v)}>{l}</button>)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-3 py-2 text-sm dark:border-white/10 dark:bg-white/[0.02]">
          <span className="text-slate-500">{sel.size ? `${sel.size} selected` : 'Select entries to delete them'}</span>
          <button className="btn-danger !py-1.5" disabled={!sel.size || busy} onClick={() => del({ ids: [...sel] }, `${sel.size} selected entr${sel.size === 1 ? 'y' : 'ies'}`)}><Trash2 size={14} />Delete selected</button>
          <button className="btn-danger ml-auto !py-1.5" disabled={busy || !data?.total} onClick={() => del({ all: true, action }, action ? `ALL “${FILTERS.find((f) => f[0] === action)?.[1]}” log entries (${data?.total ?? 0})` : `ALL ${data?.total ?? 0} log entries`)}><Trash2 size={14} />Delete all{action ? ` ${FILTERS.find((f) => f[0] === action)?.[1]}` : ''}</button>
        </div>
        {!data ? <div className="flex justify-center p-10"><Spinner size={24} /></div> : !data.items.length ? <Empty icon={Activity} title="No activity found" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr><th className="table-head w-8"><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={() => setSel(allOnPage ? new Set() : new Set(data.items.map((i) => i.id)))} /></th><th className="table-head">When</th><th className="table-head">Who</th><th className="table-head">Action</th><th className="table-head">Item</th><th className="table-head">Details</th><th className="table-head">IP</th><th className="table-head" /></tr></thead>
              <tbody>
                {data.items.map((i) => (
                  <tr key={i.id} className={`group border-t border-slate-100 dark:border-white/5 ${sel.has(i.id) ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''}`}>
                    <td className="table-cell"><input type="checkbox" aria-label="Select entry" checked={sel.has(i.id)} onChange={() => toggle(i.id)} /></td>
                    <td className="table-cell whitespace-nowrap text-slate-500">{new Date(i.at).toLocaleString()}</td>
                    <td className="table-cell">{i.email || <span className="text-slate-400">system</span>}</td>
                    <td className="table-cell"><span className={i.action.endsWith('failed') ? 'badge-red' : i.action.startsWith('admin') ? 'badge-brand' : 'badge-gray'}>{actionLabel(i.action)}</span></td>
                    <td className="table-cell max-w-[220px] truncate" title={i.target}>{i.target}</td>
                    <td className="table-cell max-w-[260px] truncate font-mono text-xs text-slate-500" title={JSON.stringify(i.details)}>{Object.keys(i.details ?? {}).length ? JSON.stringify(i.details) : ''}</td>
                    <td className="table-cell font-mono text-xs text-slate-500">{i.ip}</td>
                    <td className="table-cell"><button className="btn-ghost !p-1.5 text-slate-400 hover:!bg-red-50 hover:text-red-600 dark:hover:!bg-red-500/10" title="Delete" aria-label="Delete entry" disabled={busy} onClick={() => del({ ids: [i.id] }, 'this log entry')}><Trash2 size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}
