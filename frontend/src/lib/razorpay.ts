import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api, errMsg } from './api';
import { useApp } from '../store/app';

/**
 * Buying a plan with Razorpay Checkout. The server creates the order (it decides the price), Razorpay takes the
 * payment, and the server checks the signature before the plan is switched on and the "Congratulations" email is sent.
 */
interface RzpResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface RzpInstance { open: () => void; on: (ev: string, cb: (r: { error?: { description?: string } }) => void) => void }
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => RzpInstance } }

let enabledCache: Promise<boolean> | null = null;
export const paymentsEnabled = () =>
  (enabledCache ??= api.get<{ enabled: boolean }>('/payments/config').then((r) => !!r.enabled).catch(() => false));

/** true when online payment is switched on (Razorpay keys set on the server). */
export function usePaymentsEnabled() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { let live = true; paymentsEnabled().then((v) => live && setOn(v)); return () => { live = false; }; }, []);
  return on;
}

let scriptP: Promise<void> | null = null;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return (scriptP ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { scriptP = null; reject(new Error('Could not load the payment window. Please check your internet connection.')); };
    document.body.appendChild(s);
  }));
}

/** How a payment attempt ended: used to offer "tell the admin" with the details filled in. */
export interface PayResult { ok: boolean; planId: string; orderId?: string; paymentId?: string; reason?: string; cancelled?: boolean }

/** Opens Razorpay for this plan. Resolves ok: true once the payment is confirmed and the plan is active. */
export async function buyPlan(planId: string): Promise<PayResult> {
  let orderId: string | undefined;
  let lastError = '';
  let lastPaymentId: string | undefined;
  try {
    await loadCheckout();
    const o = await api.post<{
      keyId: string; orderId: string; amount: number; currency: string;
      plan: { id: string; label: string; term: string; price: number }; prefill: { name: string; email: string; contact: string };
    }>('/payments/order', { planId });
    orderId = o.orderId;
    return await new Promise<PayResult>((resolve) => {
      let settled = false;
      const done = (v: Omit<PayResult, 'planId' | 'orderId'>) => { if (!settled) { settled = true; resolve({ planId, orderId: o.orderId, ...v }); } };
      const rzp = new window.Razorpay!({
        key: o.keyId, order_id: o.orderId, amount: o.amount, currency: o.currency,
        name: 'PPTStudio', description: `${o.plan.label} plan · ${o.plan.term}`,
        prefill: o.prefill, notes: { planId }, theme: { color: '#6a46e0' },
        handler: async (r: RzpResponse) => {
          const t = toast.loading('Confirming your payment…');
          try {
            await api.post('/payments/verify', { orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature });
            await useApp.getState().fetchMe().catch(() => undefined);
            toast.success(`🎉 Congratulations! Your ${o.plan.label} plan is active. We emailed your receipt.`, { id: t, duration: 6000 });
            done({ ok: true, paymentId: r.razorpay_payment_id });
          } catch (e) {
            toast.error(`${errMsg(e)} Payment ID: ${r.razorpay_payment_id}`, { id: t, duration: 10000 });
            done({ ok: false, paymentId: r.razorpay_payment_id, reason: `Money may have been taken but the plan was not switched on: ${errMsg(e)}` });
          }
        },
        modal: {
          ondismiss: () => {
            if (settled) return;
            void api.post('/payments/failed', { orderId: o.orderId, reason: lastError || 'closed the payment window', cancelled: !lastError }).catch(() => undefined);
            if (!lastError) toast('Payment cancelled. Nothing was charged.');
            done({ ok: false, cancelled: !lastError, reason: lastError || 'I closed the payment window before paying', paymentId: lastPaymentId });
          },
        },
      });
      rzp.on('payment.failed', (r) => {
        lastError = r.error?.description ?? 'payment failed';
        lastPaymentId = (r.error as { metadata?: { payment_id?: string } } | undefined)?.metadata?.payment_id ?? lastPaymentId;
        void api.post('/payments/failed', { orderId: o.orderId, reason: r.error?.description ?? 'payment failed' }).catch(() => undefined);
        toast.error(`Payment failed: ${r.error?.description ?? 'please try another method.'}`);
      });
      rzp.open();
    });
  } catch (e) {
    toast.error(errMsg(e));
    return { ok: false, planId, orderId, reason: errMsg(e) };
  }
}
