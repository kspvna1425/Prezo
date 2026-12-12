import { useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, Lock, Send } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { emailError, messageError, mobileError, mobilePayload, nameError } from '../lib/validate';
import { FieldError, MobileField } from './MobileField';
import { Spinner } from './ui';
import { EmailCodeBox, useContactCode } from './EmailCodeStep';

export const SUBJECTS = ['A question about PPTStudio', 'Upgrading my plan', 'Billing and payment', 'Something is not working', 'An idea for a new feature', 'Something else'];
const EMPTY_FORM = { name: '', email: '', dial: '+91', mobile: '', subject: SUBJECTS[0], message: '' };
type Field = 'name' | 'email' | 'mobile' | 'message';

/**
 * The website's Contact Us form (home page section and the footer popup). Messages land in Admin → Client requests.
 * Nothing is sent until every field is valid, including the mobile number.
 */
export default function ContactForm() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [trap, setTrap] = useState('');                     // honeypot: hidden from people, bots fill it
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [sent, setSent] = useState<{ name: string; email: string } | null>(null);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const touch = (k: Field) => setTouched((t) => ({ ...t, [k]: true }));
  const otp = useContactCode(form.email);

  const errors: Record<Field, string> = {
    name: nameError(form.name),
    email: emailError(form.email),
    mobile: mobileError(form.dial, form.mobile, true),
    message: messageError(form.message),
  };
  const show = (k: Field) => (touched[k] ? errors[k] : '');
  const valid = Object.values(errors).every((e) => !e);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, email: true, mobile: true, message: true });
    if (!valid) {
      const first = (Object.keys(errors) as Field[]).find((k) => errors[k])!;
      document.getElementById(`c-${first}`)?.focus();
      toast.error('Please fix the highlighted fields first.');
      return;
    }
    // step 1: confirm the email with a code; step 2: send the message with that code
    if (!otp.ready) { await otp.send(form.name); return; }
    if (!otp.valid) { otp.setError('Please enter the 6-digit code from the email.'); document.getElementById('c-code')?.focus(); return; }
    setBusy(true);
    try {
      await api.post('/auth/contact', {
        name: form.name.trim(), email: form.email.trim(), subject: form.subject,
        message: form.message.trim(), ...mobilePayload(form.dial, form.mobile), code: otp.code,
        source: 'website', website: trap, formStartedAt: startedAt,
      });
      setSent({ name: form.name.trim(), email: form.email.trim() });
      toast.success('Thanks! Your message is on its way.');
    } catch (err) { if (!otp.takeError(err)) toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  const reset = () => { setSent(null); setForm(EMPTY_FORM); setTrap(''); setTouched({}); setStartedAt(Date.now()); otp.reset(); };

  if (sent) {
    return (
      <div className="flex h-full flex-col items-center justify-center py-10 text-center" role="status" aria-live="polite">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-emerald-50 dark:bg-emerald-500/15"><CheckCircle2 size={40} className="text-emerald-500" /></span>
        <h3 className="mt-4 text-xl font-bold">Thank you, {sent.name.split(' ')[0]}!</h3>
        <p className="mt-2 max-w-sm text-sm text-slate-500">We've got your message. Someone from our team will reply to <b className="break-all">{sent.email}</b> or call you back, usually within one working day.</p>
        <button className="btn-outline mt-6" onClick={reset}>Send another message</button>
      </div>
    );
  }
  const bad = (k: Field) => (show(k) ? '!border-red-400 focus:!ring-red-500/15' : '');
  return (
    <form onSubmit={submit} className="relative space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="c-name">Your name</label>
          <input id="c-name" className={`input ${bad('name')}`} maxLength={80} autoComplete="name" placeholder="e.g. Priya Sharma" value={form.name}
            onChange={(e) => set('name', e.target.value)} onBlur={() => touch('name')} aria-invalid={!!show('name')} />
          <FieldError msg={show('name')} />
        </div>
        <div>
          <label className="label" htmlFor="c-email">Email</label>
          <input id="c-email" className={`input ${bad('email')}`} type="email" maxLength={200} autoComplete="email" placeholder="you@example.com" value={form.email}
            onChange={(e) => set('email', e.target.value)} onBlur={() => touch('email')} aria-invalid={!!show('email')} />
          <FieldError msg={show('email')} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <MobileField id="c-mobile" dial={form.dial} mobile={form.mobile} onDial={(v) => set('dial', v)} onMobile={(v) => set('mobile', v)} onBlur={() => touch('mobile')} error={show('mobile')} />
        <div><label className="label" htmlFor="c-subject">What's it about?</label>
          <select id="c-subject" className="input" value={form.subject} onChange={(e) => set('subject', e.target.value)}>
            {SUBJECTS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="c-message">Message</label>
        <textarea id="c-message" className={`input min-h-[140px] ${bad('message')}`} maxLength={1900} value={form.message}
          onChange={(e) => set('message', e.target.value)} onBlur={() => touch('message')} aria-invalid={!!show('message')}
          placeholder="Tell us a little about what you need, and we'll take it from there." />
        <div className="mt-1 flex justify-between gap-2"><FieldError msg={show('message')} /><span className="ml-auto text-xs text-slate-400">{form.message.length}/1900</span></div>
      </div>
      {/* honeypot — invisible to people and screen readers */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="c-website">Website</label>
        <input id="c-website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
      </div>
      <EmailCodeBox c={otp} id="c-code" name={form.name} onChangeEmail={() => document.getElementById('c-email')?.focus()} />
      <button className="btn-dark w-full !py-3" disabled={busy || otp.sending}>{busy || otp.sending ? <Spinner /> : <Send size={16} />}
        {busy ? 'Sending…' : otp.sending ? 'Sending code…' : otp.ready ? 'Verify email & send message' : 'Send message'}</button>
      {!otp.ready && <p className="-mt-2 text-center text-xs text-slate-500">We'll email you a 6-digit code to confirm it's really you.</p>}
      <p className="flex items-center justify-center gap-1 text-center text-xs text-slate-500"><Lock size={12} />We only use your email and mobile number to get back to you. No spam, ever.</p>
    </form>
  );
}
