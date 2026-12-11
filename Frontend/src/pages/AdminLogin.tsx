import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { useApp, type User } from '../store/app';
import { DarkToggle } from '../components/Shell';
import { Spinner } from '../components/ui';

/** Separate sign-in for administrators. The server only issues an admin session to admin accounts. */
export default function AdminLogin() {
  const loc = useLocation() as { state?: { from?: string; email?: string } };
  const [email, setEmail] = useState(loc.state?.email ?? '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { setAuth } = useApp();
  const nav = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await api.post<{ token: string; user: User }>('/auth/admin/login', { email, password });
      await setAuth(r.token, r.user); // replaces any client session in this browser
      toast.success(`Signed in as administrator`);
      const from = loc.state?.from;
      nav(from && from.startsWith('/admin') && !/SuperAdmin/i.test(from) ? from : '/admin/dashboard', { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden bg-[#f4f3fb] p-4 text-slate-900 dark:bg-[#0b0b14] dark:text-slate-100">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(800px_400px_at_20%_0%,rgba(124,92,240,.22),transparent_60%),radial-gradient(600px_400px_at_100%_100%,rgba(16,185,129,.12),transparent_60%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:linear-gradient(#7c5cf0_1px,transparent_1px),linear-gradient(90deg,#7c5cf0_1px,transparent_1px)] [background-size:40px_40px]" />
      <Link to="/" className="absolute left-4 top-4 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-white"><ArrowLeft size={15} />Home</Link>
      <div className="absolute right-4 top-4"><DarkToggle label /></div>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="relative w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white/90 p-8 shadow-2xl shadow-brand-900/10 backdrop-blur dark:border-white/10 dark:bg-white/[0.04]">
          <div className="mb-6 flex flex-col items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-emerald-500 text-white shadow-lg"><ShieldCheck size={24} /></span>
            <div className="text-center">
              <h1 className="text-2xl font-bold">Admin console</h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Restricted area — administrators only.</p>
            </div>
          </div>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400" htmlFor="a-email">Admin email</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-2.5 text-slate-500" />
                <input id="a-email" className="input !pl-9 dark:!border-white/15 dark:!bg-white/5 dark:text-white" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoFocus />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400" htmlFor="a-pass">Password</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-2.5 text-slate-500" />
                <input id="a-pass" className="input !px-9 dark:!border-white/15 dark:!bg-white/5 dark:text-white" type={show ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                <button type="button" className="absolute right-2 top-1.5 p-1 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
            </div>
            {error && <div role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</div>}
            <button className="btn w-full bg-gradient-to-r from-brand-600 to-brand-500 !py-2.5 text-white hover:from-brand-700 hover:to-brand-600" disabled={busy}>{busy ? <><Spinner />Verifying…</> : <><ShieldCheck size={16} />Sign in to admin</>}</button>
          </form>
          <p className="mt-5 text-center text-xs text-slate-500">Every admin sign-in attempt is recorded in the activity log.</p>
        </div>
        <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">Not an administrator? <Link to="/client/login" className="font-semibold text-brand-600 hover:underline dark:text-brand-400">User sign in</Link></p>
      </motion.div>
    </div>
  );
}
