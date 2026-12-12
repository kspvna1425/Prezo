import { useEffect, useState } from 'react';
import { MobileField } from '../../components/MobileField';
import { DIAL_CODES, mobileError, mobilePayload } from '../../lib/validate';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowLeft, ArrowUp, Cpu, Crown, Gauge, KeyRound, MailCheck, MailWarning, Save, Star, Trash2, UserPlus } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApp, type Permissions, type PlanId, type UserStatus } from '../../store/app';
import { Modal } from '../../components/EditorParts';
import { PageLoader, SecretBox, Spinner, Toggle, timeAgo } from '../../components/ui';
import type { ProviderCfg } from './AdminDashboard';
import type { PlanInfo } from './AdminSettings';
import { decksLabel, periodLabel, priceLabel } from '../../lib/plans';
import { providerLabel } from '../../components/admin/Charts';
import UserApiKeys, { draftsFrom, draftsToBody, type KeyDraft, type SavedUserKey } from '../../components/admin/UserApiKeys';

const KEY_PROVIDERS = ['groq', 'gemini', 'openrouter'];

interface Form {
  name: string; email: string; dial: string; mobile: string; role: 'admin' | 'user'; status: UserStatus; statusReason: string; notes: string;
  plan: PlanId; planExpiresAt: string;
  passwordMode: 'generate' | 'set'; password: string;
  providers: string[]; // ordered: [primary, fallback1, fallback2]
  permissions: Permissions;
}
/** "+91 9876543210" → { dial: '+91', mobile: '9876543210' } */
const splitMobile = (m?: string) => {
  const [dial, ...rest] = (m ?? '').trim().split(' ');
  return m && DIAL_CODES.some((d) => d.code === dial) ? { dial, mobile: rest.join('') } : { dial: '+91', mobile: '' };
};
const empty: Form = {
  name: '', email: '', dial: '+91', mobile: '', role: 'user', status: 'active', statusReason: '', notes: '', plan: 'free', planExpiresAt: '',
  passwordMode: 'generate', password: '', providers: [],
  permissions: { export: true, share: true, uploadFiles: true, importUrl: true, dailyGenerations: null, dailyAiRequests: null },
};
type Lim = { deckLimit: number | null; decksUsed: number; period: string; periodEnd: string | null; trialEnded: boolean };
type Stats = { presentations: number; ai_calls: number; ai_calls_30d: number; generationsToday: number; aiRequestsToday: number; byProvider: { provider: string; calls: number; ok: number }[] };
const PERMS: { key: Exclude<keyof Permissions, 'dailyGenerations' | 'dailyAiRequests'>; label: string; hint: string }[] = [
  { key: 'export', label: 'Download / export', hint: 'PowerPoint, PDF and PNG downloads' },
  { key: 'share', label: 'Share links', hint: 'Create public read-only links' },
  { key: 'uploadFiles', label: 'Upload documents', hint: 'Build decks from PDF, Word, PowerPoint files' },
  { key: 'importUrl', label: 'Import web pages', hint: 'Build decks from a link' },
];

export default function UserForm() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const nav = useNavigate();
  const me = useApp((s) => s.user);
  const [qs] = useSearchParams();
  const requestId = isNew ? qs.get('request') ?? '' : '';
  const [f, setF] = useState<Form>(() => (isNew ? { ...empty, name: qs.get('name') ?? '', email: qs.get('email') ?? '' } : empty));
  const [notifyUser, setNotifyUser] = useState(true);
  const [emailNote, setEmailNote] = useState('');
  const [providers, setProviders] = useState<ProviderCfg[] | null>(null);
  const [meta, setMeta] = useState<{ lastLoginAt: string | null; createdAt: string; signupSource: string; stats: Stats; limits?: Lim } | null>(null);
  const [plans, setPlans] = useState<PlanInfo[]>([]);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ email: string; password?: string; emailed: boolean; notify: boolean } | null>(null);
  const [resetPw, setResetPw] = useState<{ password?: string; emailed: boolean } | null>(null);
  const [keys, setKeys] = useState<KeyDraft[]>(draftsFrom(KEY_PROVIDERS));
  const [useShared, setUseShared] = useState(true);

  useEffect(() => {
    api.get<{ providers: ProviderCfg[] }>('/admin/providers').then((r) => {
      setProviders(r.providers);
      // new user: pre-select every enabled provider, Groq first (fastest)
      if (isNew) {
        const order = ['groq', 'gemini', 'openrouter'].filter((p) => r.providers.find((x) => x.id === p)?.usable);
        setF((x) => ({ ...x, providers: order }));
      }
    }).catch((e) => toast.error(errMsg(e)));
    api.get<{ plans: PlanInfo[] }>('/admin/settings').then((r) => setPlans(r.plans)).catch(() => undefined);
    if (!isNew) {
      type U = { name: string; email: string; mobile?: string; role: Form['role']; status: UserStatus; statusReason?: string; notes?: string; permissions: Permissions; plan: { id: PlanId; expiresAt: string | null }; lastLoginAt: string | null; createdAt: string; signupSource: string; limits?: Lim };
      api.get<{ user: U; assignments: { providerId: string; priority: number }[]; stats: Stats; apiKeys: SavedUserKey[]; useSharedKeys: boolean }>(`/admin/users/${id}`)
        .then((r) => {
          setF({
            ...empty, name: r.user.name, email: r.user.email, ...splitMobile(r.user.mobile), role: r.user.role, status: r.user.status, statusReason: r.user.statusReason ?? '',
            notes: r.user.notes ?? '', permissions: { ...empty.permissions, ...r.user.permissions }, providers: r.assignments.map((a) => a.providerId),
            plan: r.user.plan?.id ?? 'free', planExpiresAt: r.user.plan?.expiresAt ? r.user.plan.expiresAt.slice(0, 10) : '',
          });
          setMeta({ lastLoginAt: r.user.lastLoginAt, createdAt: r.user.createdAt, signupSource: r.user.signupSource, stats: r.stats, limits: r.user.limits });
          setKeys(draftsFrom(KEY_PROVIDERS, r.apiKeys));
          setUseShared(r.useSharedKeys);
          setLoading(false);
        })
        .catch((e) => { toast.error(errMsg(e)); nav('/admin/users'); });
    }
  }, [id, isNew, nav]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const setPerm = <K extends keyof Permissions>(k: K, v: Permissions[K]) => setF((x) => ({ ...x, permissions: { ...x.permissions, [k]: v } }));
  const toggleProvider = (p: string) => set('providers', f.providers.includes(p) ? f.providers.filter((x) => x !== p) : [...f.providers, p]);
  const move = (i: number, d: -1 | 1) => { const a = [...f.providers]; [a[i], a[i + d]] = [a[i + d], a[i]]; set('providers', a); };
  const makePrimary = (p: string) => set('providers', [p, ...f.providers.filter((x) => x !== p)]);
  const isSelf = !isNew && id === me?.id;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const keyBody = draftsToBody(keys);
    const ownKeys = keyBody.filter((k) => !('clearKey' in k)).length;
    if (f.role === 'user' && !ownKeys && (f.providers.length === 0 || !useShared) && !confirm('This user has no own API key and no shared provider, so they will not be able to generate presentations. Save anyway?')) return;
    setSaving(true);
    const mErr = mobileError(f.dial, f.mobile, false);
    if (mErr) { toast.error(mErr); document.getElementById('u-mobile')?.focus(); return; }
    const body = {
      name: f.name, email: f.email, ...mobilePayload(f.dial, f.mobile), role: f.role, status: f.status, statusReason: f.statusReason, notes: f.notes, permissions: f.permissions,
      plan: f.plan, planExpiresAt: f.planExpiresAt ? new Date(`${f.planExpiresAt}T23:59:59`).toISOString() : null,
      assignments: f.providers.map((providerId, priority) => ({ providerId, priority })),
      ...(f.role === 'user' ? { apiKeys: keyBody, useSharedKeys: useShared } : {}),
      ...(isNew && f.passwordMode === 'set' ? { password: f.password } : {}),
      ...(isNew ? { notifyUser, emailNote: emailNote.trim() || undefined, contactRequestId: requestId || undefined } : {}),
    };
    try {
      if (isNew) {
        const r = await api.post<{ user: { id: string }; password?: string; emailed: boolean }>('/admin/users', body);
        toast.success(r.emailed ? 'Client created · set-password link emailed' : 'Client created');
        if (notifyUser && !r.emailed) toast.error('The email could not be sent — share the temporary password yourself.');
        setCreated({ email: f.email, password: r.password, emailed: r.emailed, notify: notifyUser });
      } else {
        const r2 = await api.put<{ planEmailed?: boolean }>(`/admin/users/${id}`, body);
        toast.success(r2.planEmailed ? 'Changes saved · plan activation emailed to the client' : 'Changes saved');
        nav('/admin/users');
      }
    } catch (err) { toast.error(errMsg(err)); } finally { setSaving(false); }
  };

  const reset = async () => {
    if (!confirm(`Email ${f.email} a secure link to choose a new password? Their current password stops working and they are signed out everywhere.`)) return;
    try { const r = await api.post<{ password?: string; emailed: boolean }>(`/admin/users/${id}/reset-password`, { notifyUser: true }); setResetPw(r); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async () => {
    if (!confirm(`Delete ${f.name} completely? Their presentations, profile, formats, usage history, activity logs and contact requests are removed from the database. This cannot be undone.`)) return;
    try { await api.del(`/admin/users/${id}`); toast.success('User deleted'); nav('/admin/users'); }
    catch (e) { toast.error(errMsg(e)); }
  };

  if (loading || !providers) return <PageLoader />;

  return (
    <form onSubmit={submit} className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/admin/users" className="btn-ghost !p-1.5" aria-label="Back to users"><ArrowLeft size={18} /></Link>
        <div><h1 className="page-title">{isNew ? 'Create client' : `Edit ${f.name}`}</h1>
          {meta && <p className="page-sub">{meta.signupSource === 'signup' ? 'Signed up' : 'Created'} {new Date(meta.createdAt).toLocaleDateString()} · last sign-in {timeAgo(meta.lastLoginAt)} · {meta.stats.presentations} presentations · {meta.stats.ai_calls_30d} AI requests in 30 days</p>}
        </div>
      </div>

      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-bold sm:col-span-2">Account</h2>
        <div><label className="label" htmlFor="u-name">Full name</label><input id="u-name" className="input" required maxLength={80} value={f.name} onChange={(e) => set('name', e.target.value)} /></div>
        <div><label className="label" htmlFor="u-email">Email (used to sign in)</label><input id="u-email" className="input" type="email" required value={f.email} onChange={(e) => set('email', e.target.value)} /></div>
        <div className="sm:col-span-2 sm:max-w-md"><MobileField id="u-mobile" label="Mobile number" dial={f.dial} mobile={f.mobile} onDial={(v) => set('dial', v)} onMobile={(v) => set('mobile', v)}
          error={f.mobile ? mobileError(f.dial, f.mobile, false) || undefined : undefined} hint="Optional here. The client must log in with this number; leave it empty to let them set it at their next log in." /></div>
        <div><label className="label" htmlFor="u-role">Role</label>
          <select id="u-role" className="input" value={f.role} disabled={isSelf} onChange={(e) => set('role', e.target.value as Form['role'])}>
            <option value="user">User — creates presentations</option><option value="admin">Admin — full control of the platform</option>
          </select>
        </div>
        <div><label className="label" htmlFor="u-status">Account status</label>
          <select id="u-status" className="input" value={f.status} disabled={isSelf} onChange={(e) => set('status', e.target.value as UserStatus)}>
            <option value="active">Active — can sign in</option><option value="inactive">Inactive — deactivated</option><option value="suspended">Suspended — blocked, reason shown</option>
          </select>
        </div>
        {f.status === 'suspended' && (
          <div className="sm:col-span-2"><label className="label" htmlFor="u-reason">Suspension reason (shown to the user)</label>
            <input id="u-reason" className="input" maxLength={300} value={f.statusReason} onChange={(e) => set('statusReason', e.target.value)} placeholder="e.g. Unusual activity — please contact support" /></div>
        )}
        {isNew && (
          <div className="sm:col-span-2">
            <span className="label">Password</span>
            <div className="flex flex-wrap gap-2">
              {notifyUser && f.passwordMode === 'generate' && <p className="w-full text-xs text-slate-500">Recommended: the client receives a secure link and chooses their own password — nobody else ever sees it.</p>}
              {(['generate', 'set'] as const).map((m) => (
                <label key={m} className={`btn-outline cursor-pointer ${f.passwordMode === m ? '!border-brand-500 !bg-brand-50 dark:!bg-brand-500/10' : ''}`}>
                  <input type="radio" className="sr-only" checked={f.passwordMode === m} onChange={() => set('passwordMode', m)} />{m === 'generate' ? (notifyUser ? 'Client sets it via email link' : 'Generate a secure password') : 'Set a temporary password myself'}
                </label>
              ))}
            </div>
            {f.passwordMode === 'set' && (
              <input className="input mt-2" type="text" autoComplete="new-password" required minLength={8} placeholder="At least 8 characters, letters and numbers" value={f.password} onChange={(e) => set('password', e.target.value)} />
            )}
          </div>
        )}
        {isNew && (
          <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 dark:border-brand-500/30 dark:bg-brand-500/10 sm:col-span-2">
            <label className="flex items-center justify-between gap-3">
              <span><span className="block text-sm font-semibold">Email the client a link to set their password</span>
                <span className="text-xs text-slate-500">No password is ever sent by email. The link works once for 48 hours{requestId ? ' — and the contact request is marked resolved' : ''}. Any password set by an admin must be changed at the first sign-in.</span></span>
              <Toggle checked={notifyUser} onChange={setNotifyUser} label="Email sign-in details" />
            </label>
            {notifyUser && <textarea className="input mt-3 min-h-[56px]" maxLength={1000} value={emailNote} onChange={(e) => setEmailNote(e.target.value)} placeholder="Optional personal message added to the email, e.g. “Welcome aboard! Your Pro plan is active until March.”" />}
          </div>
        )}
        <div className="sm:col-span-2"><label className="label" htmlFor="u-notes">Admin notes (only admins see this)</label><textarea id="u-notes" className="input min-h-[60px]" maxLength={1000} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="e.g. Marketing team, contract until March" /></div>
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-bold"><Crown size={17} />Subscription & usage limits</h2>
        <p className="mb-4 text-sm text-slate-500">{f.role === 'admin' ? 'Admins have no usage limits.' : 'Free = 10-day trial with 3 presentations. Paid plans run for their term (Go ₹99 · 1 month · 30 decks, Plus ₹199 · 2 months · 60, Pro ₹299 · 3 months · 100, Business ₹599 · 1 year · 200 + advanced templates) from the day you activate them — the client gets an email when you activate a paid plan.'}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="u-plan">Plan</label>
            <select id="u-plan" className="input" value={f.plan} disabled={f.role === 'admin'} onChange={(e) => set('plan', e.target.value as PlanId)}>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.label} — {priceLabel(p)} {periodLabel(p)} · {decksLabel(p)}</option>)}
            </select>
          </div>
          <div><label className="label" htmlFor="u-exp">Plan ends on (optional)</label>
            <input id="u-exp" className="input" type="date" value={f.planExpiresAt} disabled={f.role === 'admin'} onChange={(e) => set('planExpiresAt', e.target.value)} />
            <p className="mt-1 text-xs text-slate-500">Optional end date — leave empty to use the plan term (1, 2 or 3 months, or 1 year from activation). After it the client can no longer generate until you renew the plan.</p>
          </div>
          {(['dailyGenerations', 'dailyAiRequests'] as const).map((k) => {
            const pl = plans.find((p) => p.id === f.plan);
            const planVal = k === 'dailyGenerations' ? pl?.decks ?? null : null;
            const v = f.permissions[k];
            return (
              <div key={k} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 dark:bg-white/5">
                <span><span className="block text-sm font-semibold">{k === 'dailyGenerations' ? (pl?.period === 'trial' ? 'Presentations in trial' : 'Presentations in the plan term') : 'AI requests per day'}</span>
                  <span className="text-xs text-slate-500">Plan default: {planVal ?? 'unlimited'}</span></span>
                <div className="flex items-center gap-2">
                  <select className="input !w-auto" disabled={f.role === 'admin'} value={v === null ? 'plan' : 'custom'} aria-label="Limit source"
                    onChange={(e) => setPerm(k, e.target.value === 'plan' ? null : planVal ?? 100)}>
                    <option value="plan">Use plan</option><option value="custom">Custom…</option>
                  </select>
                  {v !== null && <input type="number" className="input !w-24" min={1} value={v} disabled={f.role === 'admin'} aria-label="Custom limit"
                    onChange={(e) => setPerm(k, Math.max(1, Math.floor(Number(e.target.value)) || 1))} />}
                </div>
              </div>
            );
          })}
        </div>
        {meta && f.role === 'user' && (
          <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-white/10 sm:grid-cols-3">
            <div className="flex items-center gap-2"><Gauge size={15} className="text-slate-400" />
              {meta.limits ? <span>This {meta.limits.period === 'trial' ? 'trial' : 'period'}: <b>{meta.limits.decksUsed}</b>{meta.limits.deckLimit != null ? ` / ${meta.limits.deckLimit}` : ''} decks{meta.limits.trialEnded ? ' · trial ended' : meta.limits.periodEnd ? ` · until ${new Date(meta.limits.periodEnd).toLocaleDateString('en-IN')}` : ''} · <b>{meta.stats.aiRequestsToday}</b> AI requests today</span>
                : <span>Today: <b>{meta.stats.generationsToday}</b> decks · <b>{meta.stats.aiRequestsToday}</b> AI requests</span>}</div>
            <div className="sm:col-span-2 flex flex-wrap gap-2">{meta.stats.byProvider.map((b) => <span key={b.provider} className="badge-gray">{providerLabel(b.provider)}: {b.ok}/{b.calls} ok</span>)}{!meta.stats.byProvider.length && <span className="text-slate-500">No AI requests yet</span>}</div>
          </div>
        )}
      </section>

      <UserApiKeys drafts={keys} setDrafts={setKeys} providers={providers} userId={isNew ? undefined : id}
        useShared={useShared} setUseShared={setUseShared} disabled={f.role === 'admin'} />

      <section className={`card p-5 ${f.role === 'user' && !useShared ? 'opacity-60' : ''}`}>
        <h2 className="font-bold">Shared AI providers</h2>
        <p className="mb-4 text-sm text-slate-500">{f.role === 'admin' ? 'Admins can use every enabled provider.' : !useShared ? 'Shared keys are switched off for this user (see above).' : "The admin's shared keys (AI Providers page) this user may use after their own keys. The ★ primary is tried first; if it fails or is rate-limited, the fallbacks are tried in order."}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {providers.map((p) => {
            const on = f.providers.includes(p.id);
            const pos = f.providers.indexOf(p.id);
            return (
              <label key={p.id} className={`relative cursor-pointer rounded-xl border-2 p-4 transition ${on ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-500/10' : 'border-slate-200 dark:border-white/10'} ${!p.usable && !on ? 'opacity-60' : ''}`}>
                <input type="checkbox" className="sr-only" checked={on} disabled={(!p.usable && !on) || f.role === 'admin'} onChange={() => toggleProvider(p.id)} />
                <div className="flex items-center gap-2 font-semibold"><Cpu size={16} />{p.label}
                  {on && <span className={pos === 0 ? 'badge-brand ml-auto' : 'badge-gray ml-auto'}>{pos === 0 ? '★ Primary' : `Fallback ${pos}`}</span>}
                </div>
                <div className="mt-1 truncate text-xs text-slate-500">{p.model}</div>
                <div className="mt-2 text-xs">{p.usable ? <span className="text-emerald-600">Enabled</span> : <span className="text-amber-600">{p.hasKey ? 'Disabled' : 'No API key'} — <Link to="/admin/providers" className="underline">set up</Link></span>}</div>
              </label>
            );
          })}
        </div>
        {f.role === 'user' && f.providers.length > 1 && (
          <div className="mt-4">
            <div className="label">Order (primary first)</div>
            <ol className="space-y-1.5">
              {f.providers.map((p, i) => (
                <li key={p} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-white/5">
                  <span className="w-5 font-bold text-brand-600">{i + 1}</span>
                  <span className="flex-1 font-medium">{providers.find((x) => x.id === p)?.label ?? p}{i === 0 && <Star size={13} className="ml-1 inline text-amber-500" />}</span>
                  {i > 0 && <button type="button" className="btn-ghost !px-2 !py-1 text-xs" onClick={() => makePrimary(p)}>Make primary</button>}
                  <button type="button" className="btn-ghost !p-1" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp size={14} /></button>
                  <button type="button" className="btn-ghost !p-1" disabled={i === f.providers.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown size={14} /></button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section className="card p-5">
        <h2 className="mb-1 font-bold">Permissions</h2>
        <p className="mb-4 text-sm text-slate-500">{f.role === 'admin' ? 'Admins always have every permission.' : 'Turn features on or off for this user.'}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {PERMS.map((p) => (
            <div key={p.key} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-white/5">
              <span><span className="block text-sm font-semibold">{p.label}</span><span className="text-xs text-slate-500">{p.hint}</span></span>
              <Toggle checked={f.role === 'admin' || f.permissions[p.key]} disabled={f.role === 'admin'} onChange={(v) => setPerm(p.key, v)} label={p.label} />
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {!isNew && <button type="button" className="btn-outline" onClick={reset}><KeyRound size={16} />Reset password</button>}
        {!isNew && !isSelf && <button type="button" className="btn-danger" onClick={remove}><Trash2 size={16} />Delete user</button>}
        <div className="ml-auto flex gap-2">
          <Link to="/admin/users" className="btn-outline">Cancel</Link>
          <button className="btn-primary !px-5" disabled={saving}>{saving ? <Spinner /> : isNew ? <UserPlus size={16} /> : <Save size={16} />}{isNew ? 'Create client' : 'Save changes'}</button>
        </div>
      </div>

      {created && (
        <Modal title="Client created" onClose={() => nav(requestId ? '/admin/requests' : '/admin/users')}>
          <div className="space-y-3">
            {created.emailed
              ? <p className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"><MailCheck size={18} className="shrink-0" />A secure link to set their password was emailed to {created.email}. They choose their own password — you never see it.</p>
              : created.notify
                ? <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200"><MailWarning size={18} className="shrink-0" />The email could not be sent. Please share this temporary password yourself — they must change it at the first sign-in.</p>
                : <p className="text-sm">Send these sign-in details to the client. They must choose their own password at the first sign-in.</p>}
            <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/5"><span className="label">Email</span>{created.email}</div>
            {created.password ? <SecretBox label="Temporary password" value={created.password} /> : !created.emailed && <p className="text-xs text-slate-500">Password: the temporary one you set.</p>}
            <button type="button" className="btn-primary w-full" onClick={() => nav(requestId ? '/admin/requests' : '/admin/users')}>Done</button>
          </div>
        </Modal>
      )}
      {resetPw && (
        <Modal title="Password reset" onClose={() => setResetPw(null)}>
          <div className="space-y-3">{resetPw.emailed ? <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300"><MailCheck size={16} />A set-password link was emailed to {f.email}. No password was sent or shown.</p> : <p className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300"><MailWarning size={16} />Email not sent — share this temporary password yourself.</p>}{resetPw.password && <SecretBox label={`Temporary password for ${f.email}`} value={resetPw.password} />}<button type="button" className="btn-primary w-full" onClick={() => setResetPw(null)}>Done</button></div>
        </Modal>
      )}
    </form>
  );
}
