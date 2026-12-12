import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { KeyRound } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { Logo } from '../components/Shell';
import { Spinner } from '../components/ui';
import { NewPasswordFields, passwordOk } from '../components/NewPasswordFields';
import { AuthBackdrop } from './Login';

/** Opened from the "Set my password" link in the account / reset email. The link works once and for 48 hours. */
export default function SetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'checking' | 'ok' | 'bad'>('checking');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  useEffect(() => {
    // the token is not needed in the address bar any more (keeps it out of history / screenshots)
    window.history.replaceState(null, '', '/set-password');
    if (!token) { setState('bad'); setError('This link is incomplete. Please open it again from your email.'); return; }
    api.post<{ name: string }>('/auth/set-password/check', { token })
      .then((r) => { setName(r.name); setState('ok'); })
      .catch((e) => { setError(errMsg(e)); setState('bad'); });
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordOk(pw, pw2)) return;
    setBusy(true); setError('');
    try {
      await api.post('/auth/set-password', { token, password: pw });
      toast.success('Password saved. Please sign in.');
      nav('/client/login', { replace: true });
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <AuthBackdrop>
      <div className="card p-8 shadow-xl">
        <Logo className="mb-6 justify-center" />
        {state === 'checking' && <div className="flex justify-center p-6"><Spinner size={24} /></div>}
        {state === 'bad' && (
          <div className="text-center">
            <h1 className="text-2xl font-bold">Link not valid</h1>
            <p className="mt-2 text-sm text-slate-500">{error}</p>
            <div className="mt-6 flex flex-col gap-2"><Link to="/contact" className="btn-primary">Ask for a new link</Link><Link to="/client/login" className="btn-outline">Go to sign in</Link></div>
          </div>
        )}
        {state === 'ok' && (
          <>
            <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-100"><KeyRound size={22} /></span>
            <h1 className="mb-1 text-center text-2xl font-bold">Hi {name}, choose your password</h1>
            <p className="mb-6 text-center text-sm text-slate-500">Only you will know it — it is stored encrypted (hashed) and never emailed.</p>
            <form onSubmit={submit} className="space-y-3">
              <NewPasswordFields value={pw} confirm={pw2} onChange={setPw} onConfirm={setPw2} />
              {error && <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{error}</div>}
              <button className="btn-primary w-full !py-2.5" disabled={busy || !passwordOk(pw, pw2)}>{busy ? <><Spinner />Saving…</> : 'Save password'}</button>
            </form>
          </>
        )}
      </div>
    </AuthBackdrop>
  );
}
