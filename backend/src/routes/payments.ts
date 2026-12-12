import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { PLAN_IDS } from '../db/models.js';
import { ah, currentUser, requireAuth } from '../middleware/auth.js';
import { AppError } from '../utils/logger.js';
import { logActivity } from '../services/usageService.js';
import { createOrder, handleWebhook, markFailed, paymentsEnabled, verifyPayment } from '../services/payments.js';
import { publicUser } from '../services/userService.js';
import { ContactRequestModel, PaymentModel } from '../db/models.js';
import { PLANS } from '../services/plans.js';
import { callAI } from '../ai/aiRouter.js';
import { emailLookupHash, encryptPII } from '../utils/crypto.js';
import { sendContactNotification } from '../services/mailService.js';
import { iso } from '../db/mongo.js';

/** Online plan purchase with Razorpay. Mounted at /api/payments. */
export const paymentsRouter = Router();

/** Razorpay calls this (no login). Verified with the webhook secret over the raw body. */
paymentsRouter.post('/webhook', ah(async (req, res) => {
  const r = await handleWebhook((req as { rawBody?: Buffer }).rawBody, req.header('x-razorpay-signature'));
  res.json(r);
}));

/** Is online payment switched on? (public, so the pricing section can show "Buy now") */
paymentsRouter.get('/config', (_req, res) => res.json({ enabled: paymentsEnabled() }));

const payLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 40, message: { error: 'Too many payment attempts. Please wait a few minutes.' } });
paymentsRouter.use(requireAuth);

paymentsRouter.post('/order', payLimiter, ah(async (req, res) => {
  const p = z.object({ planId: z.enum(PLAN_IDS) }).safeParse(req.body);
  if (!p.success) throw new AppError(400, 'Please choose a plan.');
  const me = currentUser(req);
  if (!me.emailVerified) throw new AppError(403, 'Please verify your email before buying a plan.', { code: 'email_unverified' });
  const order = await createOrder(me, p.data.planId);
  await logActivity(req, { action: 'payment.order_created', details: { plan: p.data.planId, orderId: order.orderId } });
  res.json(order);
}));

paymentsRouter.post('/verify', payLimiter, ah(async (req, res) => {
  const p = z.object({
    orderId: z.string().trim().regex(/^order_[A-Za-z0-9]+$/),
    paymentId: z.string().trim().regex(/^pay_[A-Za-z0-9]+$/),
    signature: z.string().trim().regex(/^[a-f0-9]{64}$/),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, 'The payment details are incomplete. If money was taken, contact us with your payment ID.');
  const r = await verifyPayment(currentUser(req), p.data);
  await logActivity(req, { action: 'payment.paid', details: { plan: r.planId, orderId: p.data.orderId, paymentId: p.data.paymentId, again: r.alreadyDone } });
  res.json({ ok: true, user: publicUser(r.user), planId: r.planId, expiresAt: r.expiresAt });
}));

paymentsRouter.post('/failed', ah(async (req, res) => {
  const p = z.object({ orderId: z.string().trim().max(60), reason: z.string().trim().max(300).default('cancelled'), cancelled: z.boolean().default(false) }).safeParse(req.body);
  if (p.success) await markFailed(currentUser(req), p.data.orderId, p.data.reason, p.data.cancelled);
  res.json({ ok: true });
}));

/** The signed-in client's own payments (receipts). */
paymentsRouter.get('/mine', ah(async (req, res) => {
  const rows = await PaymentModel.find({ userId: currentUser(req).id, status: 'paid' }).sort({ paidAt: -1 }).limit(50).lean();
  res.json({ items: rows.map((r) => ({ orderId: r._id, paymentId: r.paymentId, planId: r.planId, amount: r.amount / 100, paidAt: iso(r.paidAt), until: r.planExpiresAt ? iso(r.planExpiresAt) : null })) });
}));

/* ---------- Payment did not work: the client tells the admin (message drafted by AI, editable) ---------- */
const helpLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 15, message: { error: 'Too many messages. Please wait a while and try again.' } });
const HelpFacts = z.object({
  planId: z.enum(PLAN_IDS),
  orderId: z.string().trim().max(60).optional().default(''),
  paymentId: z.string().trim().max(60).optional().default(''),
  reason: z.string().trim().max(300).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
});

/** What we know about this attempt: from the browser, checked against our own payment record. */
async function helpFacts(userId: string, f: z.infer<typeof HelpFacts>) {
  const pay = f.orderId ? await PaymentModel.findOne({ _id: f.orderId, userId }).lean() : null;
  const plan = PLANS[f.planId];
  return {
    plan, orderId: pay?._id ?? '', paymentId: pay?.paymentId ?? f.paymentId, status: pay?.status ?? 'not started',
    reason: pay?.failReason || f.reason || 'unknown', amount: `₹${plan.price}`, at: pay ? iso(pay.createdAt) : new Date().toISOString(),
  };
}

const fallbackDraft = (name: string, d: Awaited<ReturnType<typeof helpFacts>>, note: string) => ({
  subject: `Payment problem: ${d.plan.label} plan (${d.amount})`,
  message: `Hello,\n\nI tried to buy the ${d.plan.label} plan (${d.amount} for ${d.plan.term}) but the payment did not go through.` +
    `${d.reason && d.reason !== 'unknown' ? ` The payment page said: "${d.reason}".` : ''}` +
    `${d.paymentId ? ` My payment ID is ${d.paymentId}.` : ''}${note ? `\n\n${note}` : ''}` +
    `\n\nPlease help me activate the plan, or tell me another way to pay.\n\nThank you,\n${name}`,
});

paymentsRouter.post('/help/draft', helpLimiter, ah(async (req, res) => {
  const p = HelpFacts.safeParse(req.body);
  if (!p.success) throw new AppError(400, 'Please choose a plan.');
  const me = currentUser(req);
  const d = await helpFacts(me.id, p.data);
  const fallback = fallbackDraft(me.name, d, p.data.note);
  try {
    const r = await callAI({
      task: 'chat', userId: me.id, useProfile: false, maxTokens: 500, temperature: 0.4,
      schema: z.object({ subject: z.string().min(5).max(150), message: z.string().min(40).max(1800) }),
      prompt: [
        'Write a short, polite email from a customer to the support admin of PPTStudio (an AI presentation website) about a plan payment that did not work.',
        'Reply as JSON: {"subject": "...", "message": "..."}. Plain text only, no markdown. Write in simple English, first person, 80 to 150 words.',
        'Explain the problem clearly using ONLY these facts, ask the admin to help activate the plan or share another way to pay, and sign with the customer name.',
        'Do not invent facts, phone numbers, bank details or amounts.',
        `Customer name: ${me.name}`,
        `Plan: ${d.plan.label} (${d.amount} for ${d.plan.term})`,
        `What happened: payment ${d.status}; reason shown: ${d.reason}`,
        d.paymentId ? `Payment ID: ${d.paymentId}` : 'No payment ID (the payment did not start or was cancelled)',
        p.data.note ? `Customer's own words: ${p.data.note}` : '',
      ].filter(Boolean).join('\n'),
    });
    res.json({ ...r.data, ai: true });
  } catch {
    // AI unavailable or out of quota: a clear template still works
    res.json({ ...fallback, ai: false });
  }
}));

paymentsRouter.post('/help', helpLimiter, ah(async (req, res) => {
  const p = HelpFacts.extend({
    subject: z.string().trim().min(3, 'Please add a subject.').max(150),
    message: z.string().trim().min(10, 'Please describe the problem (at least 10 characters).').max(1900),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const me = currentUser(req);
  const d = await helpFacts(me.id, p.data);
  const subject = p.data.subject.replace(/[\r\n]+/g, ' ');
  // the admin sees the client's words plus the facts from our records
  const facts = [`Plan: ${d.plan.label} (${d.amount} / ${d.plan.term})`, `Payment status: ${d.status}`, `Reason: ${d.reason}`,
    d.orderId && `Order ID: ${d.orderId}`, d.paymentId && `Payment ID: ${d.paymentId}`, me.mobile && `Mobile: ${me.mobile}`].filter(Boolean).join('\n');
  const message = `${p.data.message}\n\n— Payment details —\n${facts}`;
  const doc = await ContactRequestModel.create({
    name: me.name, email: '', emailEncrypted: encryptPII(me.email), emailHash: emailLookupHash(me.email), mobileEncrypted: me.mobile ? encryptPII(me.mobile) : null,
    subject, message, source: 'plan', planId: d.plan.id, ip: req.ip ?? '',
  });
  const emailed = await sendContactNotification({ name: me.name, email: me.email, subject: `⚠️ ${subject}`, message });
  if (emailed) await ContactRequestModel.updateOne({ _id: doc._id }, { $set: { emailNotified: true } });
  await logActivity(req, { action: 'payment.help_sent', details: { plan: d.plan.id, orderId: d.orderId, emailed } });
  res.json({ ok: true, emailed });
}));
