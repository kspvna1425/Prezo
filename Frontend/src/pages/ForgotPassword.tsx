import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Check, Eye, EyeOff, KeyRound, Lock, Mail, MailCheck, RotateCw, X } from 'lucide-react';
import { api, ApiError, errMsg } from '../lib/api';
import { useApp, type User } from '../store/app';
import { Logo } from '../components/Shell';
import { Spinner } from '../components/ui';
import { AuthBackdrop } from './Login';
import { emailError } from '../lib/validate';
import { FieldError } from '../components/MobileField';
import { takeAfterAuth } from '../lib/afterAuth';

/**
 * Forgot password, no admin needed:
 *   1. the user types their email → a 6-digit code is emailed (if the email has an account)
 *   2. code + new password → the password changes, other devices are signed out and the user is logged in here.
 */
export function ForgotPasswordForm({ onBack, onDone, initialEmail = '' }: { onBack?: () => void; onDone?: () => void; initialEmail?: string }) {
  const { setAuth } = useApp();
  const nav = useNavigate();
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);
  const [wait, setWait] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => { if (step === 'reset') codeBox.current?.focus(); }, [step]);

  const checks = [
    { ok: password.length >= 8, label: 'At least 8 characters' },
    { ok: /[A-Za-z]/.test(password) && /\d/.test(password), label: 'Letters and numbers' },
  ];

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const err = emailError(email);
    if (err) { setTouched(true); document.getElementById('fp-email')?.focus(); return; }
    setBusy(true); setError('');
    try {
      const r = await api.post<{ wait?: number }>('/auth/forgot-password', { email: email.trim() });
      setWait(r.wait ?? 60); setStep('reset'); setCode('');
      toast.success('If this email has an account, a 6-digit code is on its way.');
    } catch (e2) {
      const w = e2 instanceof ApiError ? (e2.details as { wait?: number } | undefined)?.wait : undefined;
      if (w) setWait(w);
      setError(errMsg(e2));
    } finally { setBusy(false); }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code)) { setError('Please enter the 6-digit code from the email.'); codeBox.current?.focus(); return; }
    if (!checks.every((c) => c.ok)) { setError('Your new password needs 8+ characters with letters and numbers.'); document.getElementById('fp-pass')?.focus(); return; }
    if (password !== confirm) { setError('The two passwords do not match.'); document.getElementById('fp-confirm')?.focus(); return; }
    setBusy(true);
    try {
      const r = await api.post<{ token: string; user: User }>('/auth/reset-password', { email: email.trim(), code, password });
      await setAuth(r.token, r.user);
      toast.success('Your password is changed and you are logged in. Other devices were signed out.');
      onDone?.();
      nav(takeAfterAuth() ?? '/client/dashboard', { replace: true });
    } catch (e2) {
      setError(errMsg(e2));
      const c = e2 instanceof ApiError ? (e2.details as { code?: string } | undefined)?.code : undefined;
      if (c === 'reset_wrong' || c === 'reset_locked') { setCode(''); codeBox.current?.focus(); }
    } finally { setBusy(false); }
  };

  const back = onBack
    ? <button type="button" onClick={onBack} className="mt-5 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"><ArrowLeft size={14} />Back to log in</button>
    : <Link to="/client/login" className="mt-5 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"><ArrowLeft size={14} />Back to log in</Link>;

  return (
    <div className="glass p-8">
      <Logo className="mb-6 justify-center" />
      <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100">{step === 'email' ? <KeyRound size={22} /> : <MailCheck size={22} />}</span>

      {step === 'email' ? (
        <>
          <h1 className="mb-1 text-center text-2xl font-extrabold tracking-tight">Forgot your password?</h1>
          <p className="mb-6 text-center text-sm text-slate-500">No problem. Enter the email you log in with and we'll send you a code to set a new password.</p>
          <form onSubmit={sendCode} className="space-y-3" noValidate>
            <div>
              <label className="label" htmlFor="fp-email">Email</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-2.5 text-slate-400" />
                <input id="fp-email" className={`input !pl-9 ${touched && emailError(email) ? '!border-red-400' : ''}`} type="email" autoComplete="email" autoFocus
                  value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched(true)} placeholder="you@company.com" />
              </div>
              <FieldError msg={touched ? emailError(email) : ''} />
            </div>
            {error && <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</div>}
            <button className="btn-primary w-full !py-2.5" disabled={busy}>{busy ? <><Spinner />Sending…</> : 'Send me a code'}</button>
          </form>
        </>
      ) : (
        <>
          <h1 className="mb-1 text-center text-2xl font-extrabold tracking-tight">Check your inbox</h1>
          <p className="mb-6 text-center text-sm text-slate-500">
            If <b className="break-all text-slate-700 dark:text-slate-200">{email.trim()}</b> has an account, we've sent it a 6-digit code. Enter it below with your new password.
          </p>
          <form onSubmit={reset} className="space-y-3" noValidate>
            <div>
              <label className="label" htmlFor="fp-code">6-digit code</label>
              <input id="fp-code" ref={codeBox} className="input !py-3 text-center font-mono text-2xl font-bold tracking-[0.5em]" inputMode="numeric" autoComplete="one-time-code"
                maxLength={6} placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            </div>
            <div>
              <label className="label" htmlFor="fp-pass">New password</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-2.5 text-slate-400" />
                <input id="fp-pass" className="input !px-9" type={reveal ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Choose a new password" />
                <button type="button" className="absolute right-2 top-1.5 p-1 text-slate-400 hover:text-slate-600" onClick={() => setReveal(!reveal)} aria-label={reveal ? 'Hide password' : 'Show password'}>{reveal ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
              <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {checks.map((c) => <li key={c.label} className={`inline-flex items-center gap-1 ${c.ok ? 'text-emerald-600' : 'text-slate-500'}`}>{c.ok ? <Check size={12} /> : <X size={12} />}{c.label}</li>)}
              </ul>
            </div>
            <div>
              <label className="label" htmlFor="fp-confirm">Type it again</label>
              <input id="fp-confirm" className={`input ${confirm && confirm !== password ? '!border-red-400' : ''}`} type={reveal ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Same password again" />
              <FieldError msg={confirm && confirm !== password ? 'The two passwords do not match.' : ''} />
            </div>
            {error && <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</div>}
            <button className="btn-primary w-full !py-2.5" disabled={busy}>{busy ? <><Spinner />Saving…</> : 'Set new password & log in'}</button>
          </form>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
            <span>No email? Check spam, or{' '}
              {wait > 0 ? <>ask again in <b>{wait}s</b></>
                : <button type="button" disabled={busy} onClick={() => void sendCode()} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"><RotateCw size={13} />send a new code</button>}
            </span>
            <button type="button" className="font-semibold hover:text-brand-600" onClick={() => { setStep('email'); setError(''); }}>Change email</button>
          </div>
        </>
      )}
      {back}
    </div>
  );
}

export default function ForgotPassword() {
  return <AuthBackdrop><ForgotPasswordForm /></AuthBackdrop>;
}
