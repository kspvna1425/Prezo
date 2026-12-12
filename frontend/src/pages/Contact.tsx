import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, CheckCircle2, Mail, Send, X } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { Logo } from '../components/Shell';
import { Spinner } from '../components/ui';
import { AuthBackdrop } from './Login';
import { FieldError, MobileField } from '../components/MobileField';
import { emailError, messageError, mobileError, mobilePayload, nameError } from '../lib/validate';
import { EmailCodeBox, useContactCode } from '../components/EmailCodeStep';

/** "Contact your administrator" (account help; a forgotten password is reset on /forgot-password). Used on /contact and in the login popup. */
export function ContactAdminForm({ onBack }: { onBack?: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', dial: '+91', mobile: '', message: '', topic: 'My account is deactivated' });
  const [busy, setBusy] = useState(false);
  const [trap, setTrap] = useState('');
  const [startedAt] = useState(() => Date.now());
  const [sent, setSent] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  useEffect(() => { api.get<{ email: string | null }>('/auth/contact-info').then((r) => setAdminEmail(r.email)).catch(() => undefined); }, []);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const errors = { name: nameError(form.name), email: emailError(form.email), mobile: mobileError(form.dial, form.mobile, true), message: messageError(form.message) };
  type F = keyof typeof errors;
  const show = (k: F) => (touched[k] ? errors[k] : '');
  const bad = (k: F) => (show(k) ? '!border-red-400' : '');
  const otp = useContactCode(form.email);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, email: true, mobile: true, message: true });
    const first = (Object.keys(errors) as F[]).find((k) => errors[k]);
    if (first) { document.getElementById(`ca-${first}`)?.focus(); toast.error('Please fix the highlighted fields first.'); return; }
    // step 1: confirm the email with a code; step 2: send the message with that code
    if (!otp.ready) { await otp.send(form.name); return; }
    if (!otp.valid) { otp.setError('Please enter the 6-digit code from the email.'); document.getElementById('ca-code')?.focus(); return; }
    setBusy(true);
    try {
      await api.post('/auth/contact', { name: form.name.trim(), email: form.email.trim(), subject: form.topic, message: form.message.trim(), ...mobilePayload(form.dial, form.mobile), code: otp.code, source: 'help', website: trap, formStartedAt: startedAt });
      setSent(true);
    } catch (err) { if (!otp.takeError(err)) toast.error(errMsg(err)); } finally { setBusy(false); }
  };

  return (
      <div className="glass relative p-8">
        <Logo className="mb-6 justify-center" />
        {sent ? (
          <div className="text-center">
            <CheckCircle2 className="mx-auto mb-3 text-emerald-500" size={44} />
            <h1 className="text-xl font-bold">Message sent</h1>
            <p className="mt-2 text-sm text-slate-500">Your administrator will get back to you at <b>{form.email}</b>. For a password problem they will reset it and send you a new one.</p>
            {onBack ? <button onClick={onBack} className="btn-primary mt-6 w-full">Back to sign in</button> : <Link to="/client/login" className="btn-primary mt-6 w-full">Back to sign in</Link>}
          </div>
        ) : (
          <>
            <h1 className="mb-1 text-center text-2xl font-bold">Contact your administrator</h1>
            <p className="mb-3 text-center text-sm text-slate-500">Locked out or need access? Send us a quick note and we'll sort it out.</p>
            <p className="mb-6 rounded-xl bg-brand-50 px-3 py-2 text-center text-sm text-brand-800 dark:bg-brand-500/10 dark:text-brand-100">Forgot your password? <Link to="/forgot-password" className="font-semibold underline">Reset it yourself</Link> with a code sent to your email.</p>
            <form onSubmit={submit} className="relative space-y-3" noValidate>
              <div><label className="label" htmlFor="ca-topic">I need help with</label>
                <select id="ca-topic" className="input" value={form.topic} onChange={(e) => set('topic', e.target.value)}>
                  <option>My account is deactivated</option>
                  <option>I need an account</option>
                  <option>Something else</option>
                </select>
              </div>
              <div><label className="label" htmlFor="ca-name">Your name</label>
                <input id="ca-name" className={`input ${bad('name')}`} maxLength={80} autoComplete="name" value={form.name} onChange={(e) => set('name', e.target.value)} onBlur={() => setTouched((t) => ({ ...t, name: true }))} />
                <FieldError msg={show('name')} /></div>
              <div><label className="label" htmlFor="ca-email">Your email</label>
                <input id="ca-email" className={`input ${bad('email')}`} type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} onBlur={() => setTouched((t) => ({ ...t, email: true }))} placeholder="The email you log in with" />
                <FieldError msg={show('email')} /></div>
              <MobileField id="ca-mobile" dial={form.dial} mobile={form.mobile} onDial={(v) => set('dial', v)} onMobile={(v) => set('mobile', v)} onBlur={() => setTouched((t) => ({ ...t, mobile: true }))} error={show('mobile')} hint="So the admin can call you if email doesn't reach you." />
              <div><label className="label" htmlFor="ca-message">Message</label>
                <textarea id="ca-message" className={`input min-h-[96px] ${bad('message')}`} maxLength={1900} value={form.message} onChange={(e) => set('message', e.target.value)} onBlur={() => setTouched((t) => ({ ...t, message: true }))} placeholder="Tell the admin what you need" />
                <FieldError msg={show('message')} /></div>
              <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden"><label htmlFor="ca-website">Website</label><input id="ca-website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></div>
              <EmailCodeBox c={otp} id="ca-code" name={form.name} onChangeEmail={() => document.getElementById('ca-email')?.focus()} />
              <button className="btn-primary w-full !py-2.5" disabled={busy || otp.sending}>{busy || otp.sending ? <Spinner /> : <Send size={16} />}{otp.sending ? 'Sending code…' : otp.ready ? 'Verify email & send message' : 'Send message'}</button>
              {!otp.ready && <p className="text-center text-xs text-slate-500">We'll email you a 6-digit code to confirm it's you.</p>}
            </form>
            {adminEmail && <p className="mt-4 flex items-center justify-center gap-1.5 text-sm text-slate-500"><Mail size={14} />Or email <a className="font-semibold text-brand-600" href={`mailto:${adminEmail}`}>{adminEmail}</a></p>}
            {onBack
              ? <button onClick={onBack} className="mt-5 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"><ArrowLeft size={14} />Back to sign in</button>
              : <Link to="/client/login" className="mt-5 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"><ArrowLeft size={14} />Back to sign in</Link>}
          </>
        )}
      </div>
  );
}

export default function Contact() {
  const nav = useNavigate();
  const close = () => (window.history.length > 1 ? nav(-1) : nav('/'));
  return (
    <AuthBackdrop>
      <div className="relative">
        <button onClick={close} aria-label="Close"
          className="absolute -right-2 -top-2 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-slate-600 shadow-lg ring-1 ring-black/5 transition hover:rotate-90 hover:text-slate-900 dark:bg-[#1b1b2a] dark:text-slate-300 dark:ring-white/10 dark:hover:text-white">
          <X size={18} />
        </button>
        <ContactAdminForm />
      </div>
    </AuthBackdrop>
  );
}
