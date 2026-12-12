import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CheckCircle2, Crown, Inbox, KeyRound, Mail, MailCheck, Reply, RotateCcw, Send, Trash2, UserCog, UserPlus } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { Empty, Spinner, timeAgo } from '../../components/ui';
import { Modal } from '../../components/EditorParts';

interface ReplyLog { kind: 'reply' | 'account' | 'plan'; text: string; emailed: boolean; at: string }
interface Req {
  id: string; name: string; email: string; mobile?: string; subject?: string; message: string; source?: 'website' | 'help' | 'plan' | 'signup'; emailNotified?: boolean;
  status: 'open' | 'resolved'; userId: string | null; at: string; replies?: ReplyLog[]; planId?: string | null;
}

/** Ready-made answers the admin can start from (all editable before sending). */
const QUICK = [
  { label: 'Account is being created', text: 'Thank you for contacting us. We are creating your account now — you will receive a separate email with your sign-in email and password in a few minutes.' },
  { label: 'Password reset done', text: 'Your password has been reset. You will receive a separate email with your new password. Please change it after signing in (Account → Password).' },
  { label: 'Need more details', text: 'Thank you for your message. Could you please share a few more details so we can help you faster?' },
  { label: 'Request completed', text: 'Your request has been completed. Please sign in and let us know if anything else is needed.' },
];

const PLAN_LABEL: Record<string, string> = { free: 'Free trial', go: 'Go (₹99 · 1 month)', plus: 'Plus (₹199 · 2 months)', pro: 'Pro (₹299 · 3 months)', business: 'Business (₹599 · 1 year)' };

export default function ContactRequests({ onChange }: { onChange?: () => void }) {
  const [status, setStatus] = useState<'open' | 'resolved' | 'all'>('open');
  const [items, setItems] = useState<Req[] | null>(null);
  const [replying, setReplying] = useState<Req | null>(null);
  const [text, setText] = useState('');
  const [resolve, setResolve] = useState(true);
  const [sending, setSending] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState('');
  useEffect(() => setSel(new Set()), [status]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const del = async (body: { ids?: string[]; all?: boolean; status?: string }, what: string) => {
    if (!confirm(`Delete ${what}? This cannot be undone.`)) return;
    setBusy('del');
    try {
      const r = await api.post<{ deleted: number }>('/admin/contact-requests/delete', body);
      toast.success(`${r.deleted} request${r.deleted === 1 ? '' : 's'} deleted`); setSel(new Set()); load(); onChange?.();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(''); }
  };
  const activate = async (r: Req) => {
    if (!r.userId || !r.planId) return;
    if (!confirm(`Activate the ${PLAN_LABEL[r.planId] ?? r.planId} plan for ${r.name}? Do this after you received the payment. The client gets an email.`)) return;
    setBusy(r.id);
    try {
      const res = await api.put<{ planEmailed?: boolean }>(`/admin/users/${r.userId}`, { plan: r.planId });
      toast.success(`${PLAN_LABEL[r.planId] ?? r.planId} plan activated${res.planEmailed ? ' · client emailed' : ''}`); load(); onChange?.();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(''); }
  };

  const load = useCallback(() => {
    api.get<{ items: Req[] }>(`/admin/contact-requests?status=${status}`).then((r) => setItems(r.items)).catch((e) => toast.error(errMsg(e)));
  }, [status]);
  useEffect(() => { setItems(null); load(); }, [load]);

  const setReq = async (r: Req, s: Req['status']) => {
    try { await api.put(`/admin/contact-requests/${r.id}`, { status: s }); toast.success(s === 'resolved' ? 'Marked as resolved' : 'Re-opened'); load(); onChange?.(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const openReply = (r: Req) => { setReplying(r); setText(''); setResolve(true); };
  const sendReply = async () => {
    if (!replying) return;
    setSending(true);
    try {
      await api.post(`/admin/contact-requests/${replying.id}/reply`, { message: text, resolve });
      toast.success(`Reply emailed to ${replying.email}`);
      setReplying(null); load(); onChange?.();
    } catch (e) { toast.error(errMsg(e)); } finally { setSending(false); }
  };
  const newAccountLink = (r: Req) => `/admin/users/new?${new URLSearchParams({ name: r.name, email: r.email, request: r.id })}`;

  return (
    <div>
      <h1 className="page-title">Client Requests</h1>
      <p className="page-sub mb-5">New client accounts from the website, plan requests, and messages from the Contact Us form and the “Contact admin” page. Reply here and the client gets an email; creating an account from a request emails the sign-in details automatically.</p>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1">{(['open', 'resolved', 'all'] as const).map((s) => <button key={s} className={`tab capitalize ${status === s ? 'tab-active' : ''}`} onClick={() => setStatus(s)}>{s}</button>)}</div>
        {!!items?.length && <>
          <label className="ml-auto flex items-center gap-1.5 text-sm text-slate-500"><input type="checkbox" checked={items.every((r) => sel.has(r.id))} onChange={(e) => setSel(e.target.checked ? new Set(items.map((r) => r.id)) : new Set())} />Select all</label>
          <button className="btn-danger !py-1.5" disabled={!sel.size || !!busy} onClick={() => del({ ids: [...sel] }, `${sel.size} selected request${sel.size === 1 ? '' : 's'}`)}><Trash2 size={14} />Delete selected{sel.size ? ` (${sel.size})` : ''}</button>
          <button className="btn-danger !py-1.5" disabled={!!busy} onClick={() => del({ all: true, status }, `ALL ${status === 'all' ? '' : status + ' '}requests`)}><Trash2 size={14} />Delete all {status === 'all' ? '' : status}</button>
        </>}
      </div>
      {!items ? <div className="flex justify-center p-10"><Spinner size={24} /></div> : !items.length ? (
        <div className="card"><Empty icon={Inbox} title={status === 'open' ? 'No open requests' : 'Nothing here'}>{status === 'open' ? "You're all caught up." : ''}</Empty></div>
      ) : (
        <div className="space-y-3">
          {items.map((r) => (
            <div key={r.id} className={`card p-4 sm:p-5 ${sel.has(r.id) ? 'ring-2 ring-brand-400' : ''}`}>
              <div className="flex flex-wrap items-center gap-2">
                <input type="checkbox" aria-label="Select request" checked={sel.has(r.id)} onChange={() => toggle(r.id)} />
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-fuchsia-500 text-sm font-bold text-white">{(r.name || '?').slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0"><b>{r.name}</b><div className="truncate text-sm text-slate-500">{r.email}</div>{r.mobile && <a href={`tel:${r.mobile.replace(/\s/g, '')}`} className="block truncate text-sm text-brand-600 hover:underline">{r.mobile}</a>}</div>
                {r.userId ? <span className="badge-green">Has an account</span> : <span className="badge-gray">No account</span>}
                {r.source === 'signup'
                  ? <span className="badge-green"><UserPlus size={11} />New account{r.planId ? ` · ${PLAN_LABEL[r.planId] ?? r.planId}` : ''}</span>
                  : r.source === 'plan'
                  ? <span className="badge bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"><Crown size={11} />Plan request</span>
                  : <span className={r.source === 'website' ? 'badge-brand' : 'badge-gray'}>{r.source === 'website' ? 'Contact Us' : 'Account help'}</span>}
                <span className={r.status === 'open' ? 'badge-brand' : 'badge-gray'}>{r.status}</span>
                <span className="ml-auto text-xs text-slate-500" title={new Date(r.at).toLocaleString()}>{timeAgo(r.at)}</span>
              </div>
              {r.subject && <div className="mt-3 text-sm font-semibold">{r.subject}</div>}
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{r.message}</p>
              {!!r.replies?.length && (
                <ul className="mt-3 space-y-1.5 border-l-2 border-brand-200 pl-3 dark:border-brand-500/30">
                  {r.replies.map((x, i) => (
                    <li key={i} className="text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                        {x.kind === 'account' ? <UserPlus size={12} /> : x.kind === 'plan' ? <Crown size={12} /> : <Reply size={12} />}{x.kind === 'account' ? 'Account created' : x.kind === 'plan' ? 'Plan activated' : 'Replied'}
                      </span>
                      {x.emailed ? <span className="ml-1.5 inline-flex items-center gap-0.5 text-emerald-600"><MailCheck size={12} />emailed</span> : <span className="ml-1.5 text-amber-600">not emailed</span>}
                      <span className="ml-1.5">· {timeAgo(x.at)}</span>
                      {x.text && <div className="mt-0.5 line-clamp-2 whitespace-pre-wrap">{x.text}</div>}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {r.source === 'plan' && r.userId && r.planId && r.status === 'open' && (
                  <button className="btn !py-1.5 bg-amber-500 text-white hover:bg-amber-600" disabled={busy === r.id} onClick={() => activate(r)}>{busy === r.id ? <Spinner /> : <Crown size={14} />}Activate {PLAN_LABEL[r.planId] ?? r.planId}</button>
                )}
                <button className="btn-primary !py-1.5" onClick={() => openReply(r)}><Send size={14} />Reply to client</button>
                {r.userId
                  ? <Link to={`/admin/users/${r.userId}`} className="btn-outline !py-1.5"><KeyRound size={14} />Open user · reset password</Link>
                  : <Link to={newAccountLink(r)} className="btn-outline !py-1.5"><UserCog size={14} />Create account &amp; email details</Link>}
                <a href={`mailto:${r.email}?subject=${encodeURIComponent(r.subject ? `Re: ${r.subject}` : 'Your PPTStudio account')}`} className="btn-ghost !py-1.5"><Mail size={14} />Open in mail app</a>
                {r.status === 'open'
                  ? <button className="btn-ghost !py-1.5" onClick={() => setReq(r, 'resolved')}><CheckCircle2 size={14} />{r.source === 'signup' ? 'Mark as seen' : 'Mark resolved'}</button>
                  : <button className="btn-ghost !py-1.5" onClick={() => setReq(r, 'open')}><RotateCcw size={14} />Re-open</button>}
                <button className="btn-danger ml-auto !py-1.5" disabled={!!busy} onClick={() => del({ ids: [r.id] }, `the request from ${r.name}`)}><Trash2 size={14} />Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {replying && (
        <Modal title={`Reply to ${replying.name}`} onClose={() => setReplying(null)}>
          <div className="space-y-3">
            <p className="text-sm text-slate-500">The reply is emailed to <b>{replying.email}</b>, with their original message quoted below it.</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK.map((q) => <button key={q.label} type="button" className="chip-select hover:border-brand-400" onClick={() => setText(q.text)}>{q.label}</button>)}
            </div>
            <textarea className="input min-h-[140px]" autoFocus maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your reply…" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={resolve} onChange={(e) => setResolve(e.target.checked)} />Mark the request as resolved</label>
            <div className="flex justify-end gap-2">
              <button className="btn-outline" onClick={() => setReplying(null)}>Cancel</button>
              <button className="btn-primary" disabled={sending || text.trim().length < 2} onClick={sendReply}>{sending ? <Spinner /> : <Send size={15} />}Send email</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
