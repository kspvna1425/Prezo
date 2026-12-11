import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MailCheck, RotateCw } from 'lucide-react';
import { api, ApiError, errMsg } from '../lib/api';
import { useApp, type User } from '../store/app';
import { Logo } from '../components/Shell';
import { Spinner } from '../components/ui';
import { AuthBackdrop } from './Login';
import { clearPendingSignup, getPendingSignup, takeAfterAuth } from '../lib/afterAuth';

const RESEND_SECONDS = 60;

/**
 * Sign-up step 2: the account is created only when the 6-digit code from the email is entered here.
 * - New sign-ups (not logged in): the email waits in sessionStorage; the right code creates the account and logs in.
 * - Older accounts made before this change (logged in, email not verified yet): the code confirms the email.
 */
export default function VerifyEmail() {
  const { user, token, fetchMe, logout, setAuth } = useApp();
  const [pending] = useState(() => (token ? null : getPendingSignup()));
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(() => (pending ? Math.max(0, Math.ceil((pending.sentAt + RESEND_SECONDS * 1000 - Date.now()) / 1000)) : RESEND_SECONDS));
  const [sending, setSending] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const nav = useNavigate();

  useEffect(() => { if (token) fetchMe().catch(() => undefined); }, [fetchMe, token]);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!token && !pending) return <Navigate to="/client/signup" replace />;
  if (token && user && (user.emailVerified !== false || user.role === 'admin')) return <Navigate to="/client/dashboard" replace />;

  const shownEmail = pending?.email ?? user?.email ?? 'your email';
  const code = digits.join('');
  const submit = async (value = code) => {
    if (!/^\d{6}$/.test(value) || busy) return;
    setBusy(true); setError('');
    try {
      if (pending) {
        // the right code creates the account now
        const r = await api.post<{ token: string; user: User }>('/auth/signup/verify', { email: pending.email, code: value });
        clearPendingSignup();
        await setAuth(r.token, r.user);
        toast.success(`Welcome, ${r.user.name.split(' ')[0]}! Your account is ready and your free trial has started.`);
      } else {
        await api.post<{ user: User }>('/auth/verify-email', { code: value });
        await fetchMe();
        toast.success('Your email is verified and your free trial has started!');
      }
      nav(takeAfterAuth() ?? '/client/dashboard', { replace: true });
    } catch (e) {
      const c = e instanceof ApiError ? (e.details as { code?: string } | undefined)?.code : undefined;
      if (pending && (c === 'signup_expired' || c === 'email_taken')) {
        clearPendingSignup();
        toast.error(errMsg(e));
        nav(c === 'email_taken' ? '/client/login' : '/client/signup', { replace: true });
        return;
      }
      setError(errMsg(e));
      setDigits(Array(6).fill(''));
      boxes.current[0]?.focus();
    } finally { setBusy(false); }
  };

  const resend = async () => {
    setSending(true); setError('');
    try {
      const r = pending
        ? await api.post<{ emailed?: boolean }>('/auth/signup/resend', { email: pending.email })
        : await api.post<{ emailed?: boolean }>('/auth/resend-otp');
      toast.success(r.emailed === false ? 'New code created, but the email could not be sent. Please try again in a minute.' : 'A new code is on its way.');
      setWait(RESEND_SECONDS);
    } catch (e) {
      const w = e instanceof ApiError ? (e.details as { wait?: number } | undefined)?.wait : undefined;
      if (w) setWait(w);
      setError(errMsg(e));
    } finally { setSending(false); }
  };

  const startOver = () => {
    if (pending) { clearPendingSignup(); nav('/client/signup', { replace: true }); }
    else { logout(); nav('/client/login', { replace: true }); }
  };

  const setAt = (i: number, v: string) => {
    const only = v.replace(/\D/g, '');
    if (only.length > 1) { // pasted the whole code
      const next = only.slice(0, 6).split('');
      const filled = [...next, ...Array(6 - next.length).fill('')];
      setDigits(filled);
      boxes.current[Math.min(next.length, 5)]?.focus();
      if (next.length === 6) void submit(next.join(''));
      return;
    }
    const next = [...digits]; next[i] = only;
    setDigits(next);
    if (only && i < 5) boxes.current[i + 1]?.focus();
    if (next.every((d) => d)) void submit(next.join(''));
  };

  return (
    <AuthBackdrop>
      <div className="glass p-8">
        <Logo className="mb-6 justify-center" />
        <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100"><MailCheck size={22} /></span>
        <h1 className="mb-1 text-center text-2xl font-extrabold tracking-tight">Check your inbox</h1>
        <p className="mb-6 text-center text-sm text-slate-500">
          We sent a 6-digit code to <b className="text-slate-700 dark:text-slate-200">{shownEmail}</b>. {pending ? 'Your free account is created as soon as you enter it.' : 'Type it below to confirm your email. Your free trial starts as soon as it is verified.'}
        </p>
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="flex justify-center gap-2">
            {digits.map((d, i) => (
              <input key={i} ref={(el) => { boxes.current[i] = el; }} value={d} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'}
                aria-label={`Digit ${i + 1}`} autoFocus={i === 0} maxLength={6} disabled={busy}
                onChange={(e) => setAt(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Backspace' && !digits[i] && i > 0) boxes.current[i - 1]?.focus(); }}
                className="h-14 w-11 rounded-xl border border-slate-300 bg-white text-center text-2xl font-bold outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/20 dark:border-white/15 dark:bg-white/5 sm:w-12" />
            ))}
          </div>
          {error && <div role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</div>}
          <button className="btn-primary mt-5 w-full !py-2.5" disabled={busy || code.length !== 6}>{busy ? <><Spinner />Checking…</> : (pending ? 'Verify and create my account' : 'Verify and continue')}</button>
        </form>
        <div className="mt-4 text-center text-sm text-slate-500">
          Didn't get it? Check your spam folder, or{' '}
          {wait > 0
            ? <span>request a new code in <b>{wait}s</b></span>
            : <button type="button" disabled={sending} onClick={resend} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">{sending ? <Spinner /> : <RotateCw size={13} />}send a new code</button>}
        </div>
        <button className="btn-ghost mt-4 w-full" onClick={startOver}>{pending ? 'Wrong email? Sign up again' : 'Use another account / log out'}</button>
      </div>
    </AuthBackdrop>
  );
}
