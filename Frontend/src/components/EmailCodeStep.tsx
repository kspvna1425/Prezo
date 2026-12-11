import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { MailCheck, Pencil, RotateCw } from 'lucide-react';
import { api, ApiError, errMsg } from '../lib/api';
import { Spinner } from './ui';

/**
 * Contact forms confirm the sender's email before a message is accepted:
 *   1st press of "Send": the form is checked, then a 6-digit code is emailed (POST /auth/contact/code).
 *   2nd press: the message is sent together with the code; the server checks it.
 * Changing the email address after a code was sent asks for a new code.
 */
export function useContactCode(email: string) {
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);
  const [sending, setSending] = useState(false);
  const clean = email.trim().toLowerCase();
  const ready = !!sentTo && sentTo === clean;

  useEffect(() => { if (sentTo && sentTo !== clean) { setSentTo(''); setCode(''); setError(''); } }, [clean, sentTo]);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async (name: string) => {
    setSending(true); setError('');
    try {
      const r = await api.post<{ wait?: number }>('/auth/contact/code', { name: name.trim(), email: clean });
      setSentTo(clean); setCode(''); setWait(r.wait ?? 60);
      toast.success(`We emailed a 6-digit code to ${clean}.`);
      return true;
    } catch (e) {
      const w = e instanceof ApiError ? (e.details as { wait?: number } | undefined)?.wait : undefined;
      if (w) { setWait(w); if (sentTo === clean) return true; }
      toast.error(errMsg(e));
      return false;
    } finally { setSending(false); }
  };

  /** Call with the error from the contact request: true if it was about the code (shown under the code box). */
  const takeError = (e: unknown) => {
    const d = e instanceof ApiError ? (e.details as { field?: string; code?: string } | undefined) : undefined;
    if (d?.field !== 'code') return false;
    setError(errMsg(e)); setCode('');
    if (d.code === 'contact_code_expired' || d.code === 'contact_code_locked') setWait(0);
    return true;
  };
  const reset = () => { setSentTo(''); setCode(''); setError(''); setWait(0); };

  return { ready, sentTo, code, setCode, error, setError, wait, sending, send, takeError, reset, valid: /^\d{6}$/.test(code) };
}

export type ContactCode = ReturnType<typeof useContactCode>;

/** The code box shown in the form once a code has been emailed. */
export function EmailCodeBox({ c, id, name, onChangeEmail }: { c: ContactCode; id: string; name: string; onChangeEmail: () => void }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (c.ready) box.current?.focus(); }, [c.ready]);
  if (!c.ready) return null;
  return (
    <div className="rounded-2xl border border-brand-200 bg-brand-50/70 p-4 dark:border-brand-500/30 dark:bg-brand-500/10">
      <div className="flex items-start gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-sm dark:bg-white/10"><MailCheck size={18} /></span>
        <div className="min-w-0 text-sm">
          <div className="font-semibold">Confirm your email</div>
          <div className="text-slate-600 dark:text-slate-300">We sent a 6-digit code to <b className="break-all">{c.sentTo}</b>. Enter it below to send your message.</div>
        </div>
      </div>
      <input id={id} ref={box} className={`input mt-3 !py-3 text-center font-mono text-2xl font-bold tracking-[0.5em] ${c.error ? '!border-red-400' : ''}`}
        inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" value={c.code}
        onChange={(e) => { c.setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); c.setError(''); }} aria-label="6-digit email code" aria-invalid={!!c.error} />
      {c.error && <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{c.error}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>Not there? Check spam, or{' '}
          {c.wait > 0 ? <>ask again in <b>{c.wait}s</b></>
            : <button type="button" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline" disabled={c.sending} onClick={() => void c.send(name)}>{c.sending ? <Spinner /> : <RotateCw size={11} />}send a new code</button>}
        </span>
        <button type="button" className="inline-flex items-center gap-1 font-semibold hover:text-brand-600" onClick={() => { c.reset(); onChangeEmail(); }}><Pencil size={11} />Change email</button>
      </div>
    </div>
  );
}
