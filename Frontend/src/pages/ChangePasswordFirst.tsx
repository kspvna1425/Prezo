import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Lock, ShieldCheck } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { useApp } from '../store/app';
import { Logo } from '../components/Shell';
import { Spinner } from '../components/ui';
import { NewPasswordFields, passwordOk } from '../components/NewPasswordFields';
import { AuthBackdrop } from './Login';

/** Shown after signing in with a password the admin set: the account can only be used after choosing your own. */
export default function ChangePasswordFirst() {
  const { user, setAuth, fetchMe, logout } = useApp();
  const [current, setCurrent] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nav = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordOk(pw, pw2)) return;
    setBusy(true); setError('');
    try {
      const r = await api.post<{ token: string }>('/auth/change-password', { currentPassword: current, newPassword: pw });
      if (user) await setAuth(r.token, { ...user, mustChangePassword: false });
      await fetchMe().catch(() => undefined);
      toast.success('Your new password is saved.');
      nav(user?.role === 'admin' ? '/admin/dashboard' : '/client/dashboard', { replace: true });
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <AuthBackdrop>
      <div className="card p-8 shadow-xl">
        <Logo className="mb-6 justify-center" />
        <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-200"><ShieldCheck size={22} /></span>
        <h1 className="mb-1 text-center text-2xl font-bold">Choose your own password</h1>
        <p className="mb-6 text-center text-sm text-slate-500">Your password was set by the admin. For your security, please replace it before you continue.</p>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label" htmlFor="cp-cur">Current password (from the admin)</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-2.5 text-slate-400" />
              <input id="cp-cur" className="input !pl-9" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
            </div>
          </div>
          <NewPasswordFields value={pw} confirm={pw2} onChange={setPw} onConfirm={setPw2} />
          {error && <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</div>}
          <button className="btn-primary w-full !py-2.5" disabled={busy || !current || !passwordOk(pw, pw2)}>{busy ? <><Spinner />Saving…</> : 'Save and continue'}</button>
        </form>
        <button className="btn-ghost mt-3 w-full" onClick={() => { logout(); nav('/client/login', { replace: true }); }}>Log out</button>
      </div>
    </AuthBackdrop>
  );
}
