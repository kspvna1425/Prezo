import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, ArrowLeft, CheckCircle2, Send, Sparkles } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import type { PayResult } from '../lib/razorpay';
import { Spinner } from './ui';

/**
 * "Payment didn't work?": the client emails the admin. AI writes the message from what happened (plan, error,
 * payment ID); the client can edit it before sending. The admin gets it in Client Requests with the payment details.
 */
export function PaymentHelp({ planId, planLabel, result, onBack, onSent }: {
  planId: string; planLabel: string; result?: PayResult | null; onBack: () => void; onSent?: () => void;
}) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [byAi, setByAi] = useState<boolean | null>(null);
  const [sent, setSent] = useState(false);
  const started = useRef(false);

  const facts = { planId, orderId: result?.orderId ?? '', paymentId: result?.paymentId ?? '', reason: result?.reason ?? '' };
  const draft = async (extra = note) => {
    setDrafting(true);
    try {
      const r = await api.post<{ subject: string; message: string; ai: boolean }>('/payments/help/draft', { ...facts, note: extra });
      setSubject(r.subject); setMessage(r.message); setByAi(r.ai);
    } catch (e) { toast.error(errMsg(e)); } finally { setDrafting(false); }
  };
  // write the first draft straight away
  useEffect(() => { if (!started.current) { started.current = true; void draft(''); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    if (message.trim().length < 10) { toast.error('Please describe the problem first.'); return; }
    setSending(true);
    try {
      await api.post('/payments/help', { ...facts, subject: subject.trim() || `Payment problem: ${planLabel} plan`, message: message.trim() });
      setSent(true); onSent?.();
    } catch (e) { toast.error(errMsg(e)); } finally { setSending(false); }
  };

  if (sent) {
    return (
      <div className="py-6 text-center" role="status">
        <CheckCircle2 className="mx-auto text-emerald-500" size={44} />
        <h3 className="mt-3 text-lg font-bold">Sent to the admin</h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">They have your message and the payment details, and will reply by email or call you. If any money was taken, it is safe: it will be either refunded or used for your plan.</p>
        <button className="btn-outline mt-5" onClick={onBack}>Close</button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-100">
        <AlertTriangle size={17} className="mt-0.5 shrink-0" />
        <div><b>Payment didn't go through?</b> Send this to the admin and they'll sort it out for you.{result?.reason && <div className="mt-0.5 text-xs opacity-80">What happened: {result.reason}</div>}</div>
      </div>

      <div className="relative">
        <label className="label" htmlFor="ph-subject">Subject</label>
        <input id="ph-subject" className="input" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} disabled={drafting} />
      </div>
      <div className="relative">
        <div className="flex items-center justify-between">
          <label className="label" htmlFor="ph-message">Message</label>
          {byAi !== null && !drafting && <span className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600">{byAi ? <><Sparkles size={11} />Written by AI. Edit anything you like</> : 'Edit anything you like'}</span>}
        </div>
        <textarea id="ph-message" className="input min-h-[170px]" maxLength={1900} value={message} onChange={(e) => setMessage(e.target.value)} disabled={drafting} />
        {drafting && <div className="absolute inset-x-0 bottom-0 top-6 grid place-items-center rounded-xl bg-white/70 text-sm font-semibold text-brand-700 dark:bg-slate-900/70"><span className="inline-flex items-center gap-2"><Spinner />AI is writing your message…</span></div>}
      </div>

      <div className="flex gap-2">
        <input className="input flex-1" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything to add? e.g. money was taken from my UPI" aria-label="Add details for the AI" />
        <button type="button" className="btn-outline shrink-0" disabled={drafting} onClick={() => void draft(note)}>{drafting ? <Spinner /> : <Sparkles size={15} />}Rewrite</button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-brand-600" onClick={onBack}><ArrowLeft size={14} />Try paying again</button>
        <button className="btn-primary" disabled={sending || drafting} onClick={send}>{sending ? <Spinner /> : <Send size={15} />}Send to admin</button>
      </div>
    </div>
  );
}
