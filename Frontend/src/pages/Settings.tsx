import { useEffect, useMemo, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import toast from 'react-hot-toast';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { linter, lintGutter, type Diagnostic } from '@codemirror/lint';
import { AlertTriangle, CheckCircle2, Download, History, Loader2, MessageCircleQuestion, Save, ShieldAlert, Upload, Plus, Trash2, RotateCcw } from 'lucide-react';
import { checkProfileText, brandSnapshot, TONES, TEXT_AMOUNTS, LANGUAGES, type Profile, type ProfileIssue, type Slide } from '@shared';
import { api, errMsg, saveBlob } from '../lib/api';
import { useApp } from '../store/app';
import { ProviderBadge } from '../components/Shell';
import { ScaledSlide } from '../components/slide/SlideView';
import { allThemes } from '../themes/themes';
import { fileToDataUrl } from '../components/EditorParts';
import type { UsageResp } from '../components/AccountOverview';
import { UpgradeModal } from '../lib/plans';

export default function Settings() {
  const tab = ({ isActive }: { isActive: boolean }) => `tab ${isActive ? 'tab-active' : ''}`;
  return (
    <div>
      <h1 className="page-title">Account</h1>
      <p className="page-sub mb-5">Your plan, your company &amp; brand, then your personal data for the AI and your sign-in details.</p>
      <nav className="mb-6 flex flex-wrap gap-1">
        <NavLink to="/account/settings" className={tab}>Account settings</NavLink>
        <NavLink to="/account/brand" className={tab}>Company &amp; brand kit</NavLink>
        <NavLink to="/account/profile" className={tab}>My Personal Data</NavLink>
      </nav>
      <Routes>
        <Route index element={<Navigate to="settings" replace />} />
        <Route path="settings" element={<AccountSettings />} />
        <Route path="profile" element={<PersonalData />} />
        <Route path="brand" element={<BrandKit />} />
      </Routes>
    </div>
  );
}

/* =============================== Account =============================== */
const PROVIDER_LABEL: Record<string, string> = { groq: 'Speed engine', gemini: 'Deep-analysis engine', openrouter: 'Backup engine' };

function AccountSettings() {
  const { user, providers, fetchMe, setToken } = useApp();
  const [name, setName] = useState(user?.name ?? '');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState('');
  const [usage, setUsage] = useState<UsageResp | null>(null);
  const [upgrade, setUpgrade] = useState(false);
  // "?buy=pro" (from the pricing section on the home page): open the payment window for that plan straight away
  const [buyId] = useState(() => new URLSearchParams(window.location.search).get('buy'));
  const loadUsage = () => api.get<typeof usage>('/usage').then(setUsage).catch(() => undefined);
  useEffect(() => { void loadUsage(); }, []);
  useEffect(() => { if (buyId && usage && user?.role !== 'admin') setUpgrade(true); }, [buyId, usage, user?.role]);

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy('name');
    try { await api.put('/auth/me', { name }); await fetchMe(); toast.success('Name updated'); }
    catch (err) { toast.error(errMsg(err)); } finally { setBusy(''); }
  };
  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.error('The new passwords do not match.');
    setBusy('pw');
    try {
      const r = await api.post<{ token: string }>('/auth/change-password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setToken(r.token);
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed. Other devices have been signed out.');
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(''); }
  };
  const L = usage?.limits ?? null;
  const aiLimit = L?.dailyAiRequests ?? null;
  const end = L?.periodEnd ? new Date(L.periodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const total14 = usage?.days.reduce((a, d) => a + d.requests, 0) ?? 0;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="card p-5 lg:col-span-2">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="font-bold">Your plan{usage?.plan ? `: ${usage.plan.label}` : ''}</h2>
          {usage?.plan && <span className="badge-brand">{usage.plan.priceLabel}</span>}
          {user?.role !== 'admin' && usage && <button type="button" className="btn-primary ml-auto !py-1.5" onClick={() => setUpgrade(true)}>{usage.pendingPlan ? 'Plan requested — change' : 'Upgrade plan'}</button>}
        </div>
        <div className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><div className="label">{L?.period === 'trial' ? 'Presentations in free trial' : 'Presentations in this plan'}</div>
            {L?.deckLimit == null ? `${L?.decksUsed ?? 0} (no limit)` : `${L.decksUsed} of ${L.deckLimit.toLocaleString('en-IN')} used`}
            <div className="mt-0.5 text-xs text-slate-500">{L?.trialEnded ? 'Your free trial has ended — please upgrade.' : end ? `${L?.period === 'trial' ? 'Trial ends' : 'Plan ends'} on ${end}` : ''}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><div className="label">AI requests today</div>{usage?.aiRequestsToday ?? '–'}{aiLimit ? ` of ${aiLimit}` : ' (unlimited)'} · {usage ? total14 : '–'} in 14 days</div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><div className="label">AI engine</div>
            {user?.role === 'admin' ? 'All enabled providers (admin)' : providers.length ? providers.map((p, i) => <span key={p} className="mr-1">{i === 0 ? '' : '→ '}{PROVIDER_LABEL[p] ?? p}</span>) : <span className="text-amber-600">None assigned — contact your admin</span>}
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Plans: Free trial (3 presentations) · Go ₹99 / 1 month (30) · Plus ₹199 / 2 months (60) · Pro ₹299 / 3 months (100) · Business ₹599 / 1 year (200, advanced premium templates). Choose “Upgrade plan” to pay online; your plan switches on straight away.</p>
        {upgrade && usage && <UpgradeModal plans={usage.plans} currentId={usage.plan.id} pendingId={usage.pendingPlan} initialId={buyId} onClose={() => setUpgrade(false)} onRequested={(id) => setUsage({ ...usage, pendingPlan: id })} onPaid={() => { void loadUsage(); void fetchMe(); }} />}
      </div>
      <form onSubmit={saveName} className="card space-y-3 p-5">
        <h2 className="font-bold">Personal information</h2>
        <div><label className="label" htmlFor="acc-name">Name</label><input id="acc-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} /></div>
        <div><label className="label">Email</label><input className="input" value={user?.email ?? ''} disabled /><p className="mt-1 text-xs text-slate-500">To change your email, contact your administrator.</p></div>
        <button className="btn-primary" disabled={busy === 'name' || !name.trim()}>{busy === 'name' ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}Save</button>
      </form>
      <form onSubmit={changePw} className="card space-y-3 p-5">
        <h2 className="font-bold">Change password</h2>
        <div><label className="label" htmlFor="pw-cur">Current password</label><input id="pw-cur" type="password" className="input" autoComplete="current-password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></div>
        <div><label className="label" htmlFor="pw-new">New password</label><input id="pw-new" type="password" className="input" autoComplete="new-password" required minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /><p className="mt-1 text-xs text-slate-500">At least 8 characters, with letters and numbers.</p></div>
        <div><label className="label" htmlFor="pw-conf">Confirm new password</label><input id="pw-conf" type="password" className="input" autoComplete="new-password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></div>
        <button className="btn-primary" disabled={busy === 'pw'}>{busy === 'pw' ? <Loader2 size={16} className="animate-spin" /> : <ShieldAlert size={16} />}Change password</button>
      </form>
    </div>
  );
}

/* =============================== Personal data =============================== */
interface ProfileResp { data: Profile; text: string; updatedAt: string | null; source: string | null; warnings: ProfileIssue[]; size: number; trimmedWhenSent: boolean; versions: { versionId: string; savedAt: string; note: string; size: number }[] }

function useProfileDoc() {
  const [doc, setDoc] = useState<ProfileResp | null>(null);
  const reload = () => api.get<ProfileResp>('/profile').then(setDoc).catch((e) => toast.error(errMsg(e)));
  useEffect(() => { reload(); }, []);
  return { doc, reload };
}

async function saveProfileText(rawText: string, source: 'editor' | 'upload' | 'form') {
  let text = rawText;
  if (source === 'form') {
    // drop the empty trailing lines the form keeps while typing
    const p = JSON.parse(rawText) as Record<string, unknown>;
    for (const k of ['facts', 'rules', 'doNotMention']) if (Array.isArray(p[k])) p[k] = (p[k] as string[]).filter((x) => x.trim());
    text = JSON.stringify(p, null, 2);
  }
  const r = await api.put<{ warnings: ProfileIssue[] }>('/profile', { text, source });
  await useApp.getState().loadProfile();
  return r;
}

function PersonalData() {
  const { doc, reload } = useProfileDoc();
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'json' | 'form'>('form');
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');
  const [ans, setAns] = useState<{ answer: string; source: string; provider: string; corrected: boolean } | null>(null);
  const [asking, setAsking] = useState(false);
  const dark = useApp((s) => s.dark);

  useEffect(() => { if (doc) setText(doc.text === '{}' ? EXAMPLE_HINT : doc.text); }, [doc]);
  const check = useMemo(() => checkProfileText(text), [text]);
  const dirty = doc && text !== doc.text;

  const lint = useMemo(() => linter((view) => {
    const c = checkProfileText(view.state.doc.toString());
    const diags: Diagnostic[] = [];
    for (const [arr, severity] of [[c.errors, 'error'], [c.warnings, 'warning']] as const) {
      for (const e of arr) {
        const line = view.state.doc.line(Math.min(Math.max(1, e.line ?? 1), view.state.doc.lines));
        diags.push({ from: line.from, to: line.to, severity, message: e.message });
      }
    }
    return diags;
  }), []);

  const save = async (source: 'editor' | 'upload' | 'form' = mode === 'json' ? 'editor' : 'form', t = text) => {
    const c = checkProfileText(t);
    if (!c.ok) return toast.error('Fix the problems shown in red before saving.');
    setSaving(true);
    try {
      const r = await saveProfileText(t, source);
      toast.success('Profile saved — it will be used in every AI generation');
      if (r.warnings.length) toast(`⚠️ ${r.warnings.length} value(s) look sensitive — please review`, { duration: 6000 });
      reload();
    } catch (e) {
      const details = (e as { details?: { errors?: ProfileIssue[] } }).details;
      toast.error(details?.errors?.[0]?.message ?? errMsg(e));
    } finally { setSaving(false); }
  };

  const upload = async (f?: File | null) => {
    if (!f) return;
    const t = await f.text();
    const c = checkProfileText(t);
    setText(t); setMode('json');
    if (!c.ok) return toast.error(`This file has a problem: ${c.errors[0].message}`);
    await save('upload', t);
  };

  const ask = async () => {
    if (!q.trim()) return;
    if (dirty) toast('Note: unsaved changes are not used until you save.');
    setAsking(true);
    try { setAns(await api.post('/profile/ask', { question: q })); } catch (e) { toast.error(errMsg(e)); } finally { setAsking(false); }
  };

  const restore = async (vid: string) => {
    if (!confirm('Restore this version? The current profile will be kept in history.')) return;
    try { await api.post(`/profile/restore/${vid}`); await useApp.getState().loadProfile(); toast.success('Restored'); reload(); } catch (e) { toast.error(errMsg(e)); }
  };

  if (!doc) return <div className="skeleton h-96" />;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
          <ShieldAlert size={18} className="mt-0.5 shrink-0" />
          <span>Your profile is stored only on your own backend, but its text is sent to the selected AI provider when generating — don’t put passwords, bank, card or ID numbers in it.</span>
        </div>
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button className={`tab ${mode === 'form' ? 'tab-active' : ''}`} onClick={() => { if (mode === 'json' && !check.ok) return toast.error('Fix the JSON errors first.'); setMode('form'); }}>Simple form</button>
            <button className={`tab ${mode === 'json' ? 'tab-active' : ''}`} onClick={() => setMode('json')}>JSON editor</button>
            <div className="ml-auto flex flex-wrap gap-2">
              <label className="btn-outline cursor-pointer"><Upload size={15} />Upload .json<input type="file" accept=".json,application/json" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
              <button className="btn-outline" onClick={async () => saveBlob(await api.download('/profile/download'), 'my_profile.json')}><Download size={15} />Download my profile</button>
              <button className="btn-primary" onClick={() => save()} disabled={saving || !check.ok || !dirty}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Save</button>
            </div>
          </div>
          {mode === 'json' ? (
            <CodeMirror className="overflow-hidden rounded-lg border border-slate-200 dark:border-white/10" value={text} height="520px" theme={dark ? 'dark' : 'light'} extensions={[json(), lint, lintGutter()]} onChange={setText} aria-label="Profile JSON" />
          ) : check.ok ? (
            <ProfileForm profile={check.profile!} onChange={(p) => setText(JSON.stringify(p, null, 2))} />
          ) : <p className="text-sm text-red-600">The JSON has errors — switch to the JSON editor to fix them.</p>}

          {check.errors.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-200">
              {check.errors.map((e, i) => <li key={i}>❌ {e.line ? <b>Line {e.line}: </b> : null}{e.message}</li>)}
            </ul>
          )}
          {check.warnings.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              {check.warnings.map((e, i) => <li key={i}>⚠️ {e.line ? <b>Line {e.line}: </b> : null}{e.message}</li>)}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-500">
            {doc.updatedAt ? `Last saved ${new Date(doc.updatedAt).toLocaleString()}${doc.source ? ` (${doc.source})` : ''}` : 'Not saved yet'} · {doc.size.toLocaleString()} characters ·{' '}
            {doc.trimmedWhenSent ? 'Large profile: core sections are always sent; facts and extra keys are sent when relevant.' : 'Small profile: the whole profile is sent with every AI call.'}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="card p-4">
          <h3 className="mb-1 flex items-center gap-2 font-bold"><MessageCircleQuestion size={18} />Ask my profile</h3>
          <p className="mb-3 text-xs text-slate-500">Test that your data is used correctly. The AI answers only from your saved profile.</p>
          <div className="flex gap-2">
            <input className="input" placeholder="e.g. What is my email?" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()} />
            <button className="btn-primary" onClick={ask} disabled={asking}>{asking ? <Loader2 size={15} className="animate-spin" /> : 'Ask'}</button>
          </div>
          {ans && (
            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-white/5" data-testid="ask-answer">
              <p className="font-medium">{ans.answer}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                {ans.source && <span>from: {ans.source}</span>}<ProviderBadge provider={ans.provider} />
              </div>
            </div>
          )}
        </div>
        <div className="card p-4">
          <h3 className="mb-3 flex items-center gap-2 font-bold"><History size={18} />Version history</h3>
          {doc.versions.length === 0 ? <p className="text-sm text-slate-500">Older versions appear here after you save changes (last 10 kept).</p> : (
            <ul className="space-y-2 text-sm">
              {doc.versions.map((v) => (
                <li key={v.versionId} className="flex items-center gap-2">
                  <div className="flex-1"><div>{new Date(v.savedAt).toLocaleString()}</div><div className="text-xs text-slate-500">{v.note} · {v.size} chars</div></div>
                  <button className="btn-outline !py-1 text-xs" onClick={() => restore(v.versionId)}><RotateCcw size={12} />Restore</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

const EXAMPLE_HINT = JSON.stringify({
  aboutMe: { name: '', role: '', company: '', city: '', experience: '', skills: [], bio: '' },
  contact: { email: '', phone: '', website: '', linkedin: '' },
  brand: { logoUrl: '', primaryColor: '', secondaryColor: '', fontHeading: '', fontBody: '', tagline: '' },
  facts: [], fixedAnswers: [{ whenAsked: 'Who made this presentation?', answerExactly: 'This presentation was made by <my name>.' }],
  rules: ['Always write in simple English'], preferredStyle: { tone: 'Professional', textAmount: 'Medium', language: 'English', slideCountDefault: 10, themeName: 'my-brand' },
  terms: {}, doNotMention: [],
}, null, 2);

/* ---------- form view: edits the same JSON, keeps unknown keys ---------- */
const KNOWN = ['aboutMe', 'contact', 'brand', 'facts', 'fixedAnswers', 'rules', 'preferredStyle', 'terms', 'doNotMention'];

function ProfileForm({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const p = profile;
  const setSec = (sec: string, key: string, v: unknown) => onChange({ ...p, [sec]: { ...((p as Record<string, Record<string, unknown>>)[sec] ?? {}), [key]: v } });
  const field = (sec: 'aboutMe' | 'contact', key: string, label: string, ph = '') => (
    <div><label className="label">{label}</label><input className="input" placeholder={ph} value={String((p[sec] as Record<string, unknown> | undefined)?.[key] ?? '')} onChange={(e) => setSec(sec, key, e.target.value)} /></div>
  );
  const lines = (key: 'facts' | 'rules' | 'doNotMention', label: string, help: string) => (
    <div><label className="label">{label}</label><p className="-mt-0.5 mb-1 text-xs text-slate-500">{help}</p>
      <textarea className="input min-h-[90px]" value={(p[key] ?? []).join('\n')} onChange={(e) => onChange({ ...p, [key]: e.target.value.split('\n').filter((x, i, a) => x.trim() || i === a.length - 1) })} />
    </div>
  );
  const extra = Object.keys(p).filter((k) => !KNOWN.includes(k));
  const ps = p.preferredStyle ?? {};
  return (
    <div className="space-y-6">
      <section><h4 className="mb-2 font-semibold">1 · Company &amp; website information</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('aboutMe', 'company', 'Company / organisation')}{field('contact', 'website', 'Website', 'https://…')}{field('aboutMe', 'role', 'Role / designation')}{field('aboutMe', 'city', 'City')}
        </div>
      </section>
      <section><h4 className="mb-2 font-semibold">2 · Personal information</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('aboutMe', 'name', 'Name')}{field('aboutMe', 'experience', 'Experience')}
          <div><label className="label">Skills (comma separated)</label><input className="input" value={(p.aboutMe?.skills ?? []).join(', ')} onChange={(e) => setSec('aboutMe', 'skills', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} /></div>
          <div className="sm:col-span-2"><label className="label">Bio</label><textarea className="input" value={p.aboutMe?.bio ?? ''} onChange={(e) => setSec('aboutMe', 'bio', e.target.value)} /></div>
        </div>
      </section>
      <section><h4 className="mb-2 font-semibold">3 · Personal contact</h4>
        <div className="grid gap-3 sm:grid-cols-2">{field('contact', 'email', 'Email')}{field('contact', 'phone', 'Phone')}{field('contact', 'linkedin', 'LinkedIn')}</div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        {lines('facts', 'Facts', 'One fact per line. The AI treats these as true.')}
        {lines('rules', 'Rules', 'One rule per line, e.g. Never use the word \'leverage\'')}
        {lines('doNotMention', 'Do not mention', 'Things the AI must never mention (one per line).')}
        <div><label className="label">Terms</label><p className="-mt-0.5 mb-1 text-xs text-slate-500">One per line: SHORT = meaning</p>
          <textarea className="input min-h-[90px]" value={Object.entries(p.terms ?? {}).map(([k, v]) => `${k} = ${v}`).join('\n')}
            onChange={(e) => onChange({ ...p, terms: Object.fromEntries(e.target.value.split('\n').map((l) => l.split('=')).filter((x) => x[0]?.trim()).map(([k, ...v]) => [k.trim(), v.join('=').trim()])) })} />
        </div>
      </section>
      <section><h4 className="mb-2 font-semibold">Fixed answers</h4>
        <p className="mb-2 text-xs text-slate-500">When someone asks this, the AI answers exactly word for word.</p>
        <div className="space-y-2">
          {(p.fixedAnswers ?? []).map((fa, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
              <input className="input" placeholder="When asked…" value={fa.whenAsked} onChange={(e) => onChange({ ...p, fixedAnswers: p.fixedAnswers!.map((x, k) => (k === i ? { ...x, whenAsked: e.target.value } : x)) })} />
              <input className="input" placeholder="Answer exactly…" value={fa.answerExactly} onChange={(e) => onChange({ ...p, fixedAnswers: p.fixedAnswers!.map((x, k) => (k === i ? { ...x, answerExactly: e.target.value } : x)) })} />
              <button className="btn-danger !p-2" onClick={() => onChange({ ...p, fixedAnswers: p.fixedAnswers!.filter((_, k) => k !== i) })} aria-label="Remove"><Trash2 size={14} /></button>
            </div>
          ))}
          <button className="btn-outline" onClick={() => onChange({ ...p, fixedAnswers: [...(p.fixedAnswers ?? []), { whenAsked: '', answerExactly: '' }] })}><Plus size={14} />Add fixed answer</button>
        </div>
      </section>
      <section><h4 className="mb-2 font-semibold">Preferred style (pre-fills the create screen)</h4>
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="label">Tone</label><select className="input" value={ps.tone ?? ''} onChange={(e) => setSec('preferredStyle', 'tone', e.target.value)}><option value="">—</option>{TONES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label className="label">Text amount</label><select className="input" value={ps.textAmount ?? ''} onChange={(e) => setSec('preferredStyle', 'textAmount', e.target.value)}><option value="">—</option>{TEXT_AMOUNTS.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label className="label">Language</label><select className="input" value={ps.language ?? ''} onChange={(e) => setSec('preferredStyle', 'language', e.target.value)}><option value="">—</option>{LANGUAGES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label className="label">Default slide count</label><input type="number" min={1} max={40} className="input" value={ps.slideCountDefault ?? ''} onChange={(e) => setSec('preferredStyle', 'slideCountDefault', e.target.value ? Math.max(1, Math.min(40, Number(e.target.value))) : undefined)} /></div>
          <div><label className="label">Theme</label><select className="input" value={ps.themeName ?? ''} onChange={(e) => setSec('preferredStyle', 'themeName', e.target.value)}><option value="">—</option>{allThemes(brandSnapshot(p)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        </div>
      </section>
      {extra.length > 0 && <p className="text-xs text-slate-500">Your extra keys are kept and also sent to the AI: <b>{extra.join(', ')}</b> (edit them in the JSON editor).</p>}
    </div>
  );
}

/* =============================== Brand kit =============================== */
const FONTS = ['Inter', 'Poppins', 'Space Grotesk', 'Playfair Display', 'DM Serif Display', 'Merriweather', 'Lora', 'JetBrains Mono', 'Noto Sans Devanagari'];

function BrandKit() {
  const { doc, reload } = useProfileDoc();
  const [brand, setBrand] = useState<NonNullable<Profile['brand']>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (doc) setBrand(doc.data.brand ?? {}); }, [doc]);
  if (!doc) return <div className="skeleton h-96" />;
  const set = (k: string, v: string) => setBrand((b) => ({ ...b, [k]: v }));
  const snap = brandSnapshot({ brand });
  const sample: Slide[] = [
    { id: 'a', layout: 'title', title: doc.data.aboutMe?.company || 'Your Company', subtitle: brand.tagline || 'Your tagline here', blocks: [], speakerNotes: '', showLogo: true },
    { id: 'b', layout: 'three-cards', title: 'What we do', blocks: [{ type: 'cards', cards: [{ icon: '📊', title: 'Insight', text: 'Clear dashboards' }, { icon: '⚙️', title: 'Automation', text: 'Less manual work' }, { icon: '🚀', title: 'Speed', text: 'Faster decisions' }] }], speakerNotes: '', showLogo: false },
  ];
  const save = async () => {
    setSaving(true);
    try {
      const data = { ...doc.data, brand: Object.fromEntries(Object.entries(brand).filter(([, v]) => v !== '' && v != null)) };
      await saveProfileText(JSON.stringify(data, null, 2), 'form');
      toast.success('Brand saved — “My Brand” theme updated');
      reload();
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="card space-y-3 p-5">
        <p className="text-xs text-slate-500">These values live in the “brand” section of your personal profile. They create the “My Brand” theme (selected by default) and put your logo on title and closing slides.</p>
        <div><label className="label">Logo</label>
          <div className="flex items-center gap-2">
            {brand.logoUrl && <img src={brand.logoUrl} alt="logo" className="h-10 max-w-[120px] rounded bg-white object-contain p-1" />}
            <label className="btn-outline cursor-pointer"><Upload size={14} />Upload<input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) set('logoUrl', await fileToDataUrl(f, 600)); }} /></label>
            {brand.logoUrl && <button className="btn-danger !p-2" onClick={() => set('logoUrl', '')} aria-label="Remove logo"><Trash2 size={14} /></button>}
          </div>
          <input className="input mt-2" placeholder="…or logo URL (https://…)" value={brand.logoUrl?.startsWith('data:') ? '' : brand.logoUrl ?? ''} onChange={(e) => set('logoUrl', e.target.value)} />
        </div>
        {(['primaryColor', 'secondaryColor'] as const).map((k) => (
          <div key={k}><label className="label">{k === 'primaryColor' ? 'Primary color' : 'Secondary color'}</label>
            <div className="flex gap-2"><input type="color" className="h-10 w-12 rounded border-0 bg-transparent" value={/^#[0-9a-f]{6}$/i.test(brand[k] ?? '') ? brand[k] : '#4f46e5'} onChange={(e) => set(k, e.target.value)} />
              <input className="input" value={brand[k] ?? ''} placeholder="#0F4C81" onChange={(e) => set(k, e.target.value)} /></div>
          </div>
        ))}
        {(['fontHeading', 'fontBody'] as const).map((k) => (
          <div key={k}><label className="label">{k === 'fontHeading' ? 'Heading font' : 'Body font'}</label>
            <select className="input" value={brand[k] ?? ''} onChange={(e) => set(k, e.target.value)}><option value="">Default</option>{FONTS.map((f) => <option key={f}>{f}</option>)}</select></div>
        ))}
        <div><label className="label">Tagline</label><input className="input" value={brand.tagline ?? ''} onChange={(e) => set('tagline', e.target.value)} /></div>
        <button className="btn-primary w-full" onClick={save} disabled={saving}>{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Save brand</button>
      </div>
      <div className="space-y-4">
        <div className="label">Live preview — “My Brand” theme</div>
        {sample.map((s) => <div key={s.id} className="overflow-hidden rounded-xl shadow-lg"><ScaledSlide width={640} slide={s} themeId="my-brand" brand={snap} /></div>)}
      </div>
    </div>
  );
}
