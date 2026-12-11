import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, CreditCard, Crown, Lock, Mail, RotateCw, Send, ShieldCheck } from 'lucide-react';
import { api, errMsg } from '../lib/api';
import { useApp } from '../store/app';
import { perMonth, planFeatures, priceLabel, type PlanId, type PlanInfo } from '../lib/plans';
import { buyPlan, usePaymentsEnabled, type PayResult } from '../lib/razorpay';
import { Modal } from './EditorParts';
import { PaymentHelp } from './PaymentHelp';
import { Spinner } from './ui';

/**
 * Shown when a client clicks a paid template: every plan with its price. Picking a plan opens Razorpay straight
 * away; when it is paid, `onPaid` runs (e.g. the template opens). If the payment fails, the client can try again,
 * request the plan from the admin, or email the admin (message written by AI).
 * need = 'business': advanced templates, only the Business plan unlocks them; 'paid': any paid plan does.
 */
export function PlanPicker({ need = 'paid', templateName, onClose, onPaid }: {
  need?: 'paid' | 'business'; templateName?: string; onClose: () => void; onPaid: (planId: PlanId) => void;
}) {
  const [plans, setPlans] = useState<PlanInfo[] | null>(null);
  const [busy, setBusy] = useState<PlanId | ''>('');
  const [failed, setFailed] = useState<{ plan: PlanInfo; result: PayResult } | null>(null);
  const [view, setView] = useState<'plans' | 'failed' | 'help' | 'requested'>('plans');
  const [requesting, setRequesting] = useState(false);
  const online = usePaymentsEnabled();
  const currentId = useApp((x) => x.user?.plan?.id);

  useEffect(() => { api.get<{ plans: PlanInfo[] }>('/public/plans').then((r) => setPlans(r.plans.filter((p) => p.price > 0))).catch(() => setPlans([])); }, []);
  const fits = (p: PlanInfo) => need !== 'business' || p.id === 'business';

  const request = async (p: PlanInfo, why?: string) => {
    setRequesting(true);
    try {
      await api.post('/plan-request', { planId: p.id, message: [templateName && `I want to use the "${templateName}" template.`, why && `Online payment did not work: ${why}`].filter(Boolean).join(' ') });
      setFailed((f) => f ?? { plan: p, result: { ok: false, planId: p.id } });
      setView('requested');
    } catch (e) { toast.error(errMsg(e)); } finally { setRequesting(false); }
  };

  const pick = async (p: PlanInfo) => {
    if (!online) { setFailed({ plan: p, result: { ok: false, planId: p.id } }); await request(p); return; }
    setBusy(p.id);
    const r = await buyPlan(p.id);
    setBusy('');
    if (r.ok) { onClose(); onPaid(p.id); return; }
    setFailed({ plan: p, result: r }); setView('failed');
  };

  const title = templateName ? `Unlock “${templateName}”` : 'Choose your plan';

  if (view === 'help' && failed) {
    return (
      <Modal title="Email the admin about the payment" onClose={onClose}>
        <PaymentHelp planId={failed.plan.id} planLabel={failed.plan.label} result={failed.result} onBack={() => setView('failed')} />
      </Modal>
    );
  }

  if (view === 'requested' && failed) {
    return (
      <Modal title="Request sent" onClose={onClose}>
        <div className="py-4 text-center" role="status">
          <CheckCircle2 className="mx-auto text-emerald-500" size={46} />
          <h3 className="mt-3 text-lg font-bold">We got your request for the {failed.plan.label} plan</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">We've emailed you a confirmation. Our team will contact you to help you pay and switch the plan on, and {templateName ? `“${templateName}” unlocks` : 'everything unlocks'} as soon as it's active.</p>
          <button className="btn-primary mt-5" onClick={onClose}>Done</button>
        </div>
      </Modal>
    );
  }

  if (view === 'failed' && failed) {
    const { plan, result } = failed;
    return (
      <Modal title="Payment didn't go through" onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
            <AlertTriangle size={20} className="mt-0.5 shrink-0" />
            <div>
              <b>{result.cancelled ? 'The payment was cancelled.' : `Your ${priceLabel(plan)} payment for the ${plan.label} plan failed.`}</b>
              {result.reason && !result.cancelled && <div className="mt-0.5 opacity-80">Reason: {result.reason}</div>}
              <div className="mt-1 opacity-80">{result.cancelled ? 'Nothing was charged.' : 'If money was taken, it is safe: it is returned by your bank or used for your plan. We emailed you the details.'}</div>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <button className="btn-primary !py-3" disabled={!!busy} onClick={() => void pick(plan)}>{busy ? <Spinner /> : <RotateCw size={15} />}Try again</button>
            <button className="btn-outline !py-3" disabled={requesting} onClick={() => void request(plan, result.reason)}>{requesting ? <Spinner /> : <Send size={15} />}Request this plan</button>
            <button className="btn-outline !py-3" onClick={() => setView('help')}><Mail size={15} />Email the admin</button>
          </div>
          <p className="text-center text-xs text-slate-500">“Request this plan” sends your request to our team (you and the admin both get an email). They'll help you pay another way and switch the plan on.</p>
          <button className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-brand-600" onClick={() => setView('plans')}><ArrowLeft size={14} />Choose another plan</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-500">
          {need === 'business'
            ? 'This is an advanced premium template, included in the Business plan.'
            : 'This template is part of our paid plans. Pick any plan below.'}{' '}
          {online === false ? 'Choosing a plan sends a request; our team helps you pay and switches it on.' : 'Payment opens right away, and the template opens as soon as it\'s paid.'}
        </p>
        {!plans ? (
          <div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-56 !rounded-2xl" />)}</div>
        ) : (
          <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
            {plans.map((p) => {
              const ok = fits(p);
              const best = need === 'business' ? p.id === 'business' : !!p.highlight;
              return (
                <div key={p.id} className={`relative flex flex-col rounded-2xl border-2 p-4 transition ${!ok ? 'border-slate-200 opacity-55 dark:border-white/10'
                  : best ? 'border-brand-500 bg-brand-50/60 shadow-lg dark:bg-brand-500/10' : 'border-slate-200 hover:border-brand-300 dark:border-white/10'}`}>
                  {best && ok && <span className="absolute -top-2.5 left-4 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-950 shadow">{need === 'business' ? 'Unlocks this template' : 'Most popular'}</span>}
                  <div className="flex items-center gap-1.5 font-bold"><Crown size={15} className="text-brand-600" />{p.label}
                    {p.id === currentId && <span className="badge-green ml-auto !text-[10px]">Current</span>}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1"><span className="text-3xl font-extrabold tracking-tight">{priceLabel(p)}</span><span className="text-xs text-slate-500">/ {p.term}</span></div>
                  <div className="h-4 text-xs font-semibold text-emerald-600">{p.days > 31 ? `Just ₹${perMonth(p)} / month` : ''}</div>
                  <ul className="mt-2 flex-1 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {planFeatures(p).slice(0, 4).map((f) => <li key={f} className="flex gap-1.5"><Check size={13} className="mt-0.5 shrink-0 text-emerald-500" />{f}</li>)}
                  </ul>
                  {ok ? (
                    <button className={`btn mt-3 w-full !py-2.5 font-bold ${best ? 'btn-primary' : 'btn-outline'}`} disabled={!!busy || requesting || online === null} onClick={() => void pick(p)}>
                      {busy === p.id || (requesting && failed?.plan.id === p.id) ? <Spinner /> : online ? <CreditCard size={15} /> : <Send size={15} />}
                      {online ? `Pay ${priceLabel(p)}` : `Request ${p.label}`}
                    </button>
                  ) : (
                    <div className="mt-3 flex items-center justify-center gap-1 rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-500 dark:bg-white/5"><Lock size={12} />Doesn't include this template</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {online && <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500"><ShieldCheck size={13} className="text-emerald-600" />Secure payment by Razorpay: UPI, cards, net banking and wallets. Receipt by email.</p>}
      </div>
    </Modal>
  );
}
