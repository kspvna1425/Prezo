import crypto from 'node:crypto';
import { config } from '../config.js';
import { ContactRequestModel, PaymentModel } from '../db/models.js';
import { AppError, logger } from '../utils/logger.js';
import { emailLookupHash } from '../utils/crypto.js';
import { applyPurchasedPlan, getUserById, type User } from './userService.js';
import { PLANS, type PlanId } from './plans.js';
import { sendContactNotification, sendPaymentFailedEmail, sendPlanPurchasedEmail } from './mailService.js';

/**
 * Razorpay payments for paid plans (Standard Checkout):
 *   1. createOrder: the server creates an order for the plan's price (the browser never decides the amount).
 *   2. The browser opens Razorpay Checkout; on success it gets payment id + signature.
 *   3. verifyPayment: HMAC-SHA256(order_id|payment_id, key secret) must equal the signature → the plan is activated,
 *      the client gets a "Congratulations" email and the admin is told. Safe to call twice (only the first activates).
 *   Optional webhook (payment.captured / order.paid) does step 3 too, in case the browser closed after paying.
 */
const API = 'https://api.razorpay.com/v1';
const rz = config.razorpay;
export const paymentsEnabled = () => !!(rz.keyId && rz.keySecret);

async function rzApi<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? 'GET',
    headers: { Authorization: `Basic ${Buffer.from(`${rz.keyId}:${rz.keySecret}`).toString('base64')}`, 'Content-Type': 'application/json' },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({})) as T & { error?: { description?: string } };
  if (!res.ok) {
    logger.error(`Razorpay ${path} failed (${res.status}):`, data?.error?.description ?? '');
    throw new AppError(502, res.status === 401 ? 'Online payment is not set up correctly (Razorpay keys). Please contact the admin.' : 'Could not reach the payment service. Please try again in a minute.');
  }
  return data;
}

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const hmac = (secret: string, data: string | Buffer) => crypto.createHmac('sha256', secret).update(data).digest('hex');

export async function createOrder(user: User, planId: PlanId) {
  if (!paymentsEnabled()) throw new AppError(503, 'Online payment is not available yet. Please send a plan request instead.', { code: 'payments_off' });
  if (user.role === 'admin') throw new AppError(400, 'Admins have no plan limits.');
  const plan = PLANS[planId];
  if (!plan || plan.price <= 0 || plan.hidden) throw new AppError(400, 'Please choose a paid plan.');
  const amount = Math.round(plan.price * 100);
  const order = await rzApi<{ id: string; amount: number; currency: string }>('/orders', { method: 'POST', body: {
    amount, currency: 'INR', receipt: `sp_${user.id}_${Date.now().toString(36)}`.slice(0, 40),
    notes: { userId: user.id, planId, plan: plan.label },
  } });
  await PaymentModel.create({ _id: order.id, userId: user.id, planId, amount, currency: order.currency ?? 'INR' });
  return {
    keyId: rz.keyId, orderId: order.id, amount, currency: order.currency ?? 'INR',
    plan: { id: plan.id, label: plan.label, term: plan.term, price: plan.price },
    prefill: { name: user.name, email: user.email, contact: user.mobile.replace(/\s/g, '') },
  };
}

/** Browser callback after Checkout. Checks the signature, then activates the plan. */
export async function verifyPayment(user: User, b: { orderId: string; paymentId: string; signature: string }) {
  if (!paymentsEnabled()) throw new AppError(503, 'Online payment is not available.');
  const pay = await PaymentModel.findById(b.orderId).lean();
  if (!pay || pay.userId !== user.id) throw new AppError(404, 'Payment not found.');
  if (!safeEqual(hmac(rz.keySecret, `${b.orderId}|${b.paymentId}`), b.signature)) {
    await PaymentModel.updateOne({ _id: b.orderId, status: 'created' }, { $set: { failReason: 'signature mismatch' } });
    throw new AppError(400, 'We could not confirm this payment. If money was taken, contact us with your payment ID.', { code: 'bad_signature' });
  }
  return markPaid(b.orderId, b.paymentId);
}

/**
 * Activates the plan for a confirmed payment, exactly once (the status change from 'created' to 'paid' is atomic,
 * so the browser callback and the webhook cannot both activate it).
 */
async function markPaid(orderId: string, paymentId: string, method = '') {
  const now = new Date();
  const pay = await PaymentModel.findOneAndUpdate({ _id: orderId, status: { $ne: 'paid' } }, { $set: { status: 'paid', paymentId, paidAt: now, ...(method ? { method } : {}), failReason: '' } }, { new: true }).lean();
  if (!pay) {
    // already paid earlier: just report the current state
    const done = await PaymentModel.findById(orderId).lean();
    const u = done ? await getUserById(done.userId) : null;
    if (!done || !u) throw new AppError(404, 'Payment not found.');
    return { user: u, alreadyDone: true, planId: done.planId as PlanId, expiresAt: done.planExpiresAt };
  }
  const planId = pay.planId as PlanId;
  const before = await getUserById(pay.userId);
  const user = await applyPurchasedPlan(pay.userId, planId);
  await PaymentModel.updateOne({ _id: orderId }, { $set: { planExpiresAt: user.plan.expiresAt ? new Date(user.plan.expiresAt) : null } });
  // open plan requests of this client are done
  await ContactRequestModel.updateMany({ source: 'plan', status: 'open', emailHash: emailLookupHash(user.email) },
    { $set: { status: 'resolved' }, $push: { replies: { kind: 'plan', text: `${PLANS[planId].label} plan paid online (${paymentId})`, at: now, emailed: true } } }).catch(() => undefined);
  const plan = PLANS[planId];
  const until = user.plan.expiresAt ? new Date(user.plan.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : plan.term;
  const amount = `₹${(pay.amount / 100).toLocaleString('en-IN')}`;
  // emails never block or undo the activation
  void sendPlanPurchasedEmail({
    name: user.name.split(' ')[0], email: user.email, plan: plan.label, decks: user.permissions.dailyGenerations ?? plan.decks, maxSlides: plan.maxSlides,
    amount, until, paymentId, orderId, renewed: before?.plan.id === planId && !!before.plan.expiresAt && new Date(before.plan.expiresAt).getTime() > now.getTime(),
  }).then((ok) => PaymentModel.updateOne({ _id: orderId }, { $set: { emailed: ok } })).catch((e) => logger.error('Plan email failed:', (e as Error).message));
  void sendContactNotification({ name: user.name, email: user.email, subject: `💰 New payment: ${plan.label} plan (${amount})`,
    message: `${user.name} paid ${amount} online for the ${plan.label} plan. It is active until ${until}.${user.mobile ? `\nMobile: ${user.mobile}` : ''}\nPayment ID: ${paymentId}\nOrder ID: ${orderId}` })
    .catch(() => undefined);
  return { user, alreadyDone: false, planId, expiresAt: user.plan.expiresAt };
}

/**
 * The browser reports a failed or cancelled payment. A real failure (the bank or Razorpay refused it) emails the
 * client what to do next and tells the admin; simply closing the payment window is recorded but sends no email.
 */
export async function markFailed(user: User, orderId: string, reason: string, cancelled = false) {
  const r = await PaymentModel.updateOne({ _id: orderId, userId: user.id, status: 'created' }, { $set: { status: 'failed', failReason: (cancelled ? `cancelled: ${reason}` : reason).slice(0, 300) } });
  if (r.modifiedCount && !cancelled) await notifyFailed(orderId);
}

/** "Payment did not go through" emails, to the client and the admin (once per order). */
async function notifyFailed(orderId: string) {
  const pay = await PaymentModel.findById(orderId).lean();
  const user = pay ? await getUserById(pay.userId) : null;
  if (!pay || !user) return;
  const plan = PLANS[pay.planId as PlanId];
  const amount = `₹${(pay.amount / 100).toLocaleString('en-IN')}`;
  const reason = pay.failReason || 'The payment was not completed.';
  void sendPaymentFailedEmail({ name: user.name.split(' ')[0], email: user.email, plan: plan.label, amount, reason, orderId })
    .catch((e) => logger.error('Payment failed email error:', (e as Error).message));
  void sendContactNotification({ name: user.name, email: user.email, subject: `❌ Payment failed: ${plan.label} plan (${amount})`,
    message: `${user.name} tried to pay ${amount} for the ${plan.label} plan, but the payment failed.\nReason: ${reason}${user.mobile ? `\nMobile: ${user.mobile}` : ''}\nOrder ID: ${orderId}\n\nThey were emailed how to try again or request the plan.` })
    .catch(() => undefined);
}

/** Razorpay webhook: verified with RAZORPAY_WEBHOOK_SECRET over the raw request body. */
export async function handleWebhook(raw: Buffer | undefined, signature: string | undefined) {
  if (!rz.webhookSecret) throw new AppError(404, 'Not found');
  if (!raw || !signature || !safeEqual(hmac(rz.webhookSecret, raw), signature)) throw new AppError(400, 'Bad signature');
  const ev = JSON.parse(raw.toString('utf8')) as { event?: string; payload?: { payment?: { entity?: { id: string; order_id: string; method?: string; error_description?: string } } } };
  const p = ev.payload?.payment?.entity;
  if (!p?.order_id) return { ignored: true };
  if (ev.event === 'payment.captured' || ev.event === 'order.paid') {
    if (await PaymentModel.exists({ _id: p.order_id })) await markPaid(p.order_id, p.id, p.method ?? '');
  } else if (ev.event === 'payment.failed') {
    const r = await PaymentModel.updateOne({ _id: p.order_id, status: 'created' }, { $set: { status: 'failed', failReason: p.error_description ?? 'failed' } });
    if (r.modifiedCount) await notifyFailed(p.order_id);
  }
  return { ok: true };
}
