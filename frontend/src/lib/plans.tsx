import { useState } from 'react';
import toast from 'react-hot-toast';
import { Check, CreditCard, Crown, Mail, Send, ShieldCheck } from 'lucide-react';
import { api, errMsg } from './api';
import { Modal } from '../components/EditorParts';
import { Spinner } from '../components/ui';
import { buyPlan, usePaymentsEnabled, type PayResult } from './razorpay';
import { PaymentHelp } from '../components/PaymentHelp';

export type PlanId = 'free' | 'go' | 'plus' | 'pro' | 'business';
export interface PlanInfo {
  id: PlanId; label: string; description: string; price: number; decks: number; period: 'trial' | 'term'; days: number; term: string;
  maxSlides: number; perks: string[]; highlight?: boolean;
}

export const priceLabel = (p: Pick<PlanInfo, 'price' | 'days'>) => (p.price ? `₹${p.price}` : '₹0');
export const periodLabel = (p: Pick<PlanInfo, 'period' | 'days' | 'term'>) => (p.period === 'trial' ? `for ${p.days} days` : `/ ${p.term}`);
export const decksLabel = (p: Pick<PlanInfo, 'decks' | 'period' | 'days' | 'term'>) =>
  p.period === 'trial' ? `${p.decks} AI presentations in ${p.days} days` : `${p.decks.toLocaleString('en-IN')} AI presentations in ${p.term}`;
/** Rupees per month, for the "save" line on longer plans. */
export const perMonth = (p: Pick<PlanInfo, 'price' | 'days'>) => Math.round((p.price / p.days) * 30);

/** The voice agent was removed: never show it, even if an older server still lists it. */
const VOICE = /voice/i;
const PLAN_TEXT: Partial<Record<string, string>> = { pro: 'For power users', business: 'Advanced premium templates' };
export const planDescription = (p: { id: string; description?: string }) =>
  (p.description && VOICE.test(p.description) ? PLAN_TEXT[p.id] ?? '' : p.description ?? '');

/** Feature lines shown on every plan card. */
export function planFeatures(p: PlanInfo): string[] {
  return [
    decksLabel(p),
    ...(p.perks ?? []).filter((f) => !VOICE.test(f)),
  ];
}

export function PlanCard({ p, current, pending, action }: { p: PlanInfo; current?: boolean; pending?: boolean; action?: React.ReactNode }) {
  const hi = !!p.highlight;
  return (
    <div className={`relative flex flex-col rounded-3xl border p-6 transition duration-300 hover:-translate-y-1 ${hi
      ? 'border-transparent bg-gradient-to-b from-brand-700 via-brand-600 to-fuchsia-600 text-white shadow-[0_30px_60px_-25px_rgba(106,70,224,.8)]'
      : 'border-slate-200 bg-white shadow-soft hover:shadow-xl dark:border-white/10 dark:bg-white/[0.04]'}`}>
      {hi && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-3 py-0.5 text-xs font-bold text-amber-950 shadow">Most popular</span>}
      <div className="flex items-center gap-2">
        <h3 className="text-lg font-bold">{p.label}</h3>
        {current && <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${hi ? 'bg-white/20' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'}`}>Current</span>}
        {!current && pending && <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Requested</span>}
      </div>
      <p className={`mt-1 text-sm ${hi ? 'text-white/80' : 'text-slate-500'}`}>{planDescription(p)}</p>
      <div className="mt-5 flex items-baseline gap-1">
        <span className="text-4xl font-extrabold tracking-tight">{priceLabel(p)}</span>
        <span className={`text-sm ${hi ? 'text-white/75' : 'text-slate-500'}`}>{periodLabel(p)}</span>
      </div>
      <p className={`mt-1 h-4 text-xs font-semibold ${hi ? 'text-amber-200' : 'text-emerald-600 dark:text-emerald-400'}`}>
        {p.price > 0 && p.days > 31 ? `Just ₹${perMonth(p)} / month` : p.price === 0 ? 'No card needed' : ''}
      </p>
      <ul className="mt-5 flex-1 space-y-2.5 text-sm">
        {planFeatures(p).map((f) => (
          <li key={f} className="flex gap-2"><Check size={16} className={`mt-0.5 shrink-0 ${hi ? 'text-amber-300' : 'text-emerald-500'}`} />{f}</li>
        ))}
      </ul>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/**
 * Lets a signed-in client choose a paid plan. With online payment switched on, "Pay" opens Razorpay and the plan
 * is active straight after payment; otherwise (or if the client prefers) a request goes to the admin.
 */
export function UpgradeModal({ plans, currentId, pendingId, initialId, onClose, onRequested, onPaid }: {
  plans: PlanInfo[]; currentId: string; pendingId?: string | null; initialId?: string | null; onClose: () => void;
  onRequested?: (id: PlanId) => void; onPaid?: (id: PlanId) => void;
}) {
  const paid = plans.filter((p) => p.price > 0);
  const [sel, setSel] = useState<PlanId>((paid.find((p) => p.id === initialId) ?? paid.find((p) => p.id === pendingId) ?? paid.find((p) => p.highlight) ?? paid[0])?.id ?? 'go');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [asRequest, setAsRequest] = useState(false);
  // after a failed / cancelled payment: the last result, and whether the "tell the admin" panel is open
  const [last, setLast] = useState<PayResult | null>(null);
  const [help, setHelp] = useState(false);
  const online = usePaymentsEnabled();
  const chosen = plans.find((p) => p.id === sel);
  const send = async () => {
    setBusy(true);
    try {
      await api.post('/plan-request', { planId: sel, message: msg });
      toast.success('Request sent! The admin will contact you for payment and activate your plan.');
      onRequested?.(sel); onClose();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const pay = async () => {
    setPaying(true);
    const r = await buyPlan(sel);
    setPaying(false);
    if (r.ok) { onClose(); if (onPaid) onPaid(sel); else window.location.reload(); return; }
    setLast(r);
    if (!r.cancelled) setHelp(true); // a real failure: offer to email the admin straight away
  };
  const payMode = online && !asRequest;
  if (help && chosen) {
    return (
      <Modal title="Tell the admin about the payment" onClose={onClose}>
        <PaymentHelp planId={chosen.id} planLabel={chosen.label} result={last && last.planId === chosen.id ? last : { ok: false, planId: chosen.id }}
          onBack={() => setHelp(false)} onSent={() => onRequested?.(chosen.id)} />
      </Modal>
    );
  }
  return (
    <Modal title="Upgrade your plan" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">{payMode
          ? 'Choose a plan and pay securely with UPI, card, net banking or wallet. Your plan switches on straight away and we email you a receipt.'
          : 'Choose a plan and send the request. The admin contacts you for payment and activates the plan. You get an email as soon as it is active.'}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {paid.map((p) => (
            <label key={p.id} className={`relative cursor-pointer rounded-2xl border-2 p-3 transition ${sel === p.id ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-slate-200 hover:border-brand-300 dark:border-white/10'}`}>
              <input type="radio" className="sr-only" checked={sel === p.id} onChange={() => setSel(p.id)} />
              <div className="flex items-center gap-1.5 font-bold"><Crown size={14} className="text-brand-600" />{p.label}
                {p.id === currentId && <span className="badge-green ml-auto !text-[10px]">Current</span>}
              </div>
              <div className="mt-1 text-xl font-extrabold">{priceLabel(p)}<span className="text-xs font-medium text-slate-500"> / {p.term}</span></div>
              <div className="text-xs text-slate-500">{p.decks.toLocaleString('en-IN')} presentations · up to {p.maxSlides} slides each</div>
            </label>
          ))}
        </div>
        {payMode ? (
          <>
            {last && !last.ok && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                <span className="flex-1">{last.cancelled ? 'Payment was cancelled. Nothing was charged.' : 'The payment did not go through.'} Having trouble?</span>
                <button type="button" className="btn !bg-amber-500 !px-3 !py-1.5 text-xs font-bold text-white hover:!bg-amber-600" onClick={() => setHelp(true)}><Mail size={13} />Email the admin</button>
              </div>
            )}
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
              <ShieldCheck size={15} className="shrink-0" />Secure payment by Razorpay. {sel === currentId ? 'Buying your current plan adds another term after it ends.' : 'Your new plan starts today.'}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col items-start gap-0.5">
                <button type="button" className="text-xs font-semibold text-slate-500 hover:text-brand-600 hover:underline" onClick={() => setHelp(true)}>Payment not working? Email the admin</button>
                <button type="button" className="text-xs font-semibold text-slate-500 hover:text-brand-600 hover:underline" onClick={() => setAsRequest(true)}>Prefer to pay the admin directly?</button>
              </div>
              <div className="flex gap-2">
                <button className="btn-outline" onClick={onClose}>Cancel</button>
                <button className="btn-primary" disabled={paying} onClick={pay}>{paying ? <Spinner /> : <CreditCard size={15} />}Pay {chosen ? priceLabel(chosen) : ''} &amp; activate</button>
              </div>
            </div>
          </>
        ) : (
          <>
            <textarea className="input min-h-[60px]" maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Message for the admin (optional), e.g. a good time to call you" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              {online ? <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setAsRequest(false)}>← Pay online instead</button> : <span />}
              <div className="flex gap-2">
                <button className="btn-outline" onClick={onClose}>Cancel</button>
                <button className="btn-primary" disabled={busy} onClick={send}>{busy ? <Spinner /> : <Send size={15} />}Request {chosen?.label} plan</button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
