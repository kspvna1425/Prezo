import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check, Eye, EyeOff, Lock, Mail, User as UserIcon, X } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { setPendingSignup } from '../lib/afterAuth';
import { Logo } from '../components/Shell';
import { Spinner } from '../components/ui';
import { AuthBackdrop } from './Login';
import { emailError, mobileError, mobilePayload, nameError } from '../lib/validate';
import { FieldError, MobileField } from '../components/MobileField';

interface SignupStatus { open: boolean; plan: { label: string; decks?: number; days?: number; period?: string } }

/** Same rules as the server: 8+ characters with letters and numbers. */
const rules = (p: string) => [
  { ok: p.length >= 8, text: 'At least 8 characters' },
  { ok: /[A-Za-z]/.test(p), text: 'Contains a letter' },
  { ok: /\d/.test(p), text: 'Contains a number' },
];

/** The sign-up form. Used on the /signup page and inside the popup on the home page. */
export function SignupForm({ onSwitch, onDone, onHelp }: { onSwitch?: () => void; onDone?: () => void; onHelp?: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<SignupStatus | null>(null);
  const nav = useNavigate();

  useEffect(() => { api.get<SignupStatus>('/auth/signup-status').then(setStatus).catch(() => setStatus({ open: true, plan: { label: 'Free', decks: 3, days: 10, period: 'trial' } })); }, []);
  const checks = useMemo(() => rules(password), [password]);
  const [dial, setDial] = useState('+91');
  const [mobile, setMobile] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const errors = {
    name: nameError(name),
    email: emailError(email),
    mobile: mobileError(dial, mobile, true),
    password: !password ? 'Please create a password.' : checks.every((c) => c.ok) ? '' : 'Your password needs 8+ characters with letters and numbers.',
    confirm: !confirm ? 'Please type your password again.' : confirm !== password ? 'The two passwords do not match.' : '',
  };
  type F = keyof typeof errors;
  const fieldId: Record<F, string> = { name: 'su-name', email: 'su-email', mobile: 'su-mobile', password: 'su-pass', confirm: 'su-confirm' };
  const showErr = (k: F) => (touched[k] ? errors[k] : '');
  const touch = (k: F) => setTouched((t) => ({ ...t, [k]: true }));
  const red = (k: F) => (showErr(k) ? '!border-red-400' : '');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // nothing is sent until every field, including the mobile number, is valid
    setTouched({ name: true, email: true, mobile: true, password: true, confirm: true });
    const first = (Object.keys(errors) as F[]).find((k) => errors[k]);
    if (first) { document.getElementById(fieldId[first])?.focus(); setError(''); return; }
    setBusy(true); setError('');
    try {
      // the account is NOT created yet: it is created only when the 6-digit code from the email is entered
      const r = await api.post<{ pending: true; email: string; emailed?: boolean; wait?: number }>('/auth/signup', { name: name.trim(), email: email.trim(), password, ...mobilePayload(dial, mobile) });
      setPendingSignup({ email: r.email, name: name.trim(), sentAt: Date.now() - (60 - (r.wait ?? 60)) * 1000 });
      if (r.emailed === false) toast.error('We could not send the email right now. Tap "send a new code" in a minute.');
      else toast.success(`We sent a 6-digit code to ${r.email}. Enter it to create your account.`);
      onDone?.();
      nav('/verify-email', { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally { setBusy(false); }
  };

  if (status && !status.open) {
    return (
      <>
        <div className="glass p-8 text-center">
          <Logo className="mb-6 justify-center" />
          <h1 className="text-2xl font-bold">Sign-ups are closed</h1>
          <p className="mt-2 text-sm text-slate-500">New accounts are not being created right now. If you need access, please contact the administrator.</p>
          <div className="mt-6 flex flex-col gap-2">{onHelp ? <button type="button" onClick={onHelp} className="btn-primary">Contact the admin</button> : <Link to="/contact" onClick={onDone} className="btn-primary">Contact the admin</Link>}
            {onSwitch ? <button type="button" onClick={onSwitch} className="btn-outline">I already have an account</button> : <Link to="/client/login" className="btn-outline">I already have an account</Link>}</div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="glass p-8">
        <Logo className="mb-6 justify-center" />
        <h1 className="mb-1 text-center text-2xl font-extrabold tracking-tight">Create your free account</h1>
        <p className="mb-6 text-center text-sm text-slate-500">
          It's free to start{status?.plan.decks ? `: ${status.plan.decks} AI presentations${status.plan.period === 'trial' ? ` during your ${status.plan.days}-day trial` : ' every month'}` : ''}. No credit card needed. We'll email you a 6-digit code to confirm it's really you.
        </p>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div>
            <label className="label" htmlFor="su-name">Full name</label>
            <div className="relative">
              <UserIcon size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <input id="su-name" className={`input !pl-9 ${red('name')}`} required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => touch('name')} placeholder="Your name" autoComplete="name" autoFocus />
            </div>
            <FieldError msg={showErr('name')} />
          </div>
          <div>
            <label className="label" htmlFor="su-email">Email</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <input id="su-email" className={`input !pl-9 ${red('email')}`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => touch('email')} placeholder="you@company.com" autoComplete="email" />
            </div>
            <FieldError msg={showErr('email')} />
          </div>
          <MobileField id="su-mobile" dial={dial} mobile={mobile} onDial={setDial} onMobile={setMobile} onBlur={() => touch('mobile')} error={showErr('mobile')} />
          <div>
            <label className="label" htmlFor="su-pass">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <input id="su-pass" onBlur={() => touch('password')} className={`input !px-9 ${red('password')}`} type={show ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a password" autoComplete="new-password" />
              <button type="button" className="absolute right-2 top-1.5 p-1 text-slate-400 hover:text-slate-600" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
            {password && (
              <ul className="mt-2 grid grid-cols-1 gap-1 text-xs sm:grid-cols-3">
                {checks.map((c) => (
                  <li key={c.text} className={`flex items-center gap-1 ${c.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>{c.ok ? <Check size={12} /> : <X size={12} />}{c.text}</li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <label className="label" htmlFor="su-confirm">Confirm password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <input id="su-confirm" onBlur={() => touch('confirm')} className={`input !pl-9 ${red('confirm')}`} type={show ? 'text' : 'password'} required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Type it again" autoComplete="new-password" />
            </div>
            <FieldError msg={showErr('confirm') || (confirm && confirm !== password ? 'The passwords do not match yet.' : '')} />
          </div>
          {error && <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</div>}
          <button className="btn-primary w-full !py-2.5" disabled={busy}>{busy ? <><Spinner />Creating your account…</> : 'Create account and send my code'}</button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-500">We never store your password itself, only a secure scrambled version of it.</p>
      </div>
      <p className="mt-4 text-center text-sm text-slate-500">
        Already have an account?{' '}
        {onSwitch
          ? <button type="button" onClick={onSwitch} className="font-semibold text-brand-600 hover:underline">Sign in</button>
          : <Link to="/client/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link>}
      </p>
    </>
  );
}

export default function Signup() {
  return <AuthBackdrop><SignupForm /></AuthBackdrop>;
}
