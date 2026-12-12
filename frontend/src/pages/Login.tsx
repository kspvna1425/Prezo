import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowLeft, Eye, EyeOff, Lock, LifeBuoy, Mail, ShieldCheck } from 'lucide-react';
import { api, ApiError, errMsg } from '../lib/api';
import { useApp, type User } from '../store/app';
import { DarkToggle, Logo } from '../components/Shell';
import { Spinner } from '../components/ui';
import { takeAfterAuth, setPendingSignup } from '../lib/afterAuth';
import { emailError } from '../lib/validate';
import { FieldError } from '../components/MobileField';

export function AuthBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-bg relative grid min-h-full lg:grid-cols-[1fr_minmax(420px,0.9fr)]">
      <div className="relative flex min-h-full flex-col px-4 py-4 sm:px-8">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5"><ArrowLeft size={15} />Back to home</Link>
          <DarkToggle label />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="relative w-full max-w-md">
            {children}
          </motion.div>
        </div>
      </div>
      <AuthShowcase />
    </div>
  );
}

/** Right-hand panel on large screens: a peek at what people make with PPTStudio. */
function AuthShowcase() {
  const cards = [
    { t: 'Quarterly review', c: 'from-indigo-500 to-sky-400', r: '-rotate-6', p: 'left-[6%] top-[14%]' },
    { t: 'Startup pitch', c: 'from-fuchsia-500 to-orange-400', r: 'rotate-3', p: 'right-[6%] top-[30%]' },
    { t: 'Science lesson', c: 'from-emerald-500 to-teal-400', r: '-rotate-2', p: 'left-[14%] bottom-[16%]' },
  ];
  return (
    <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#2a1366] via-[#5b21b6] to-[#c026d3] lg:block" aria-hidden>
      <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-orange-300/30 blur-3xl" />
      <div className="absolute -bottom-24 left-0 h-80 w-80 rounded-full bg-sky-300/25 blur-3xl" />
      <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:22px_22px]" />
      {cards.map((k, i) => (
        <motion.div key={k.t} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.6 }}
          className={`absolute ${k.p} w-[58%] ${k.r}`}>
          <div className="aspect-video overflow-hidden rounded-2xl bg-white p-[6%] shadow-2xl ring-1 ring-white/30">
            <div className={`h-full w-full rounded-xl bg-gradient-to-br ${k.c} p-[8%] text-white`}>
              <div className="text-[clamp(12px,1.4vw,20px)] font-extrabold leading-tight">{k.t}</div>
              <div className="mt-[6%] h-1.5 w-1/2 rounded-full bg-white/70" />
              <div className="mt-2 h-1.5 w-1/3 rounded-full bg-white/50" />
              <div className="mt-[10%] flex items-end gap-1.5">{[40, 65, 50, 85, 70].map((h, j) => <span key={j} className="w-[10%] rounded-sm bg-white/80" style={{ height: `${h / 3}px` }} />)}</div>
            </div>
          </div>
        </motion.div>
      ))}
      <div className="absolute inset-x-10 bottom-10 text-white">
        <p className="accent-serif text-3xl leading-snug">“I typed one line and had a deck I was proud to present.”</p>
        <p className="mt-3 text-sm text-white/70">Join thousands of students, teachers and teams who make their slides with PPTStudio.</p>
      </div>
    </aside>
  );
}

/** The sign-in form. Used on the /client/login page and inside the popup on the home page. */
export function LoginForm({ onSwitch, onDone, onHelp, onForgot }: { onSwitch?: () => void; onDone?: () => void; onHelp?: () => void; onForgot?: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [adminHint, setAdminHint] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const { setAuth } = useApp();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const errors = {
    email: emailError(email),
    password: password ? '' : 'Please enter your password.',
  };
  type F = keyof typeof errors;
  const show = (k: F) => (touched[k] ? errors[k] : '');
  const touch = (k: F) => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // nothing is sent until the email and password are filled in correctly
    setTouched({ email: true, password: true });
    const first = (Object.keys(errors) as F[]).find((k) => errors[k]);
    if (first) { document.getElementById(first)?.focus(); setError(''); return; }
    setBusy(true); setError(''); setAdminHint(false); setPendingEmail('');
    try {
      const r = await api.post<{ token: string; user: User }>('/auth/login', { email: email.trim(), password });
      await setAuth(r.token, r.user);
      toast.success(`Welcome back, ${r.user.name.split(' ')[0]}!`);
      const next = takeAfterAuth();
      onDone?.();
      const from = loc.state?.from;
      nav(next ?? (from && !/login|signup|admin/.test(from) ? from : '/client/dashboard'), { replace: true });
    } catch (err) {
      setError(errMsg(err));
      const code = err instanceof ApiError ? (err.details as { code?: string } | undefined)?.code : undefined;
      setAdminHint(code === 'use_admin_login');
      if (code === 'pending_signup') setPendingEmail(email.trim().toLowerCase());
    } finally { setBusy(false); }
  };

  return (
    <>
      <div className="glass p-8">
        <Logo className="mb-6 justify-center" />
        <h1 className="mb-1 text-center text-2xl font-extrabold tracking-tight">Welcome back</h1>
        <p className="mb-6 text-center text-sm text-slate-500">Log in with your email and password.</p>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <input id="email" className={`input !pl-9 ${show('email') ? '!border-red-400' : ''}`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => touch('email')} aria-invalid={!!show('email')} placeholder="you@company.com" autoComplete="email" autoFocus />
            </div>
            <FieldError msg={show('email')} />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <input id="password" className="input !px-9" type={reveal ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} onBlur={() => touch('password')} placeholder="Your password" autoComplete="current-password" />
              <button type="button" className="absolute right-2 top-1.5 p-1 text-slate-400 hover:text-slate-600" onClick={() => setReveal(!reveal)} aria-label={reveal ? 'Hide password' : 'Show password'}>{reveal ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
            <FieldError msg={show('password')} />
          </div>
          {error && (
            <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
              {error}
              {adminHint && <span className="mt-1 flex items-center gap-1 font-semibold"><ShieldCheck size={14} />Please use your private admin sign-in address.</span>}
              {pendingEmail && (
                <button type="button" className="mt-2 inline-flex items-center gap-1 font-semibold underline"
                  onClick={() => { setPendingSignup({ email: pendingEmail, sentAt: 0 }); onDone?.(); nav('/verify-email'); }}>
                  Enter my email code
                </button>
              )}
            </div>
          )}
          <button className="btn-primary w-full !py-2.5" disabled={busy}>{busy ? <><Spinner />Logging you in…</> : 'Log in'}</button>
        </form>
        <div className="mt-5 flex items-center justify-between text-sm">
          {onHelp ? <>
            {onForgot
              ? <button type="button" onClick={onForgot} className="font-semibold text-brand-600 hover:underline">Forgot password?</button>
              : <Link to="/forgot-password" onClick={onDone} className="font-semibold text-brand-600 hover:underline">Forgot password?</Link>}
            <button type="button" onClick={onHelp} className="inline-flex items-center gap-1 text-slate-500 hover:text-brand-600"><LifeBuoy size={14} />Contact admin</button>
          </> : <>
            <Link to="/forgot-password" className="font-semibold text-brand-600 hover:underline">Forgot password?</Link>
            <Link to="/contact" className="inline-flex items-center gap-1 text-slate-500 hover:text-brand-600"><LifeBuoy size={14} />Contact admin</Link>
          </>}
        </div>
      </div>
      <p className="mt-4 text-center text-sm text-slate-500">
        New to PPTStudio?{' '}
        {onSwitch
          ? <button type="button" onClick={onSwitch} className="font-semibold text-brand-600 hover:underline">Create a free account</button>
          : <Link to="/signup" className="font-semibold text-brand-600 hover:underline">Create a free account</Link>}
      </p>
    </>
  );
}

export default function Login() {
  return <AuthBackdrop><LoginForm /></AuthBackdrop>;
}
