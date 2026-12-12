import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { parseMobile } from '../utils/mobile.js';
import { ContactRequestModel, PaymentModel, PLAN_IDS, PresentationModel, USER_STATUSES, UsageLogModel, UserModel } from '../db/models.js';
import { paymentsEnabled } from '../services/payments.js';
import { daysAgo, iso } from '../db/mongo.js';
import { ah, currentUser, requireAdmin, uid } from '../middleware/auth.js';
import { AppError } from '../utils/logger.js';
import { passwordRule } from './auth.js';
import {
  PROVIDER_IDS, PermissionsSchema, storedEmail, SETUP_LINK_HOURS, countAdmins, createSetupToken, createUser, deleteUser, effectiveLimits, getAssignments, getUserById,
  listUsers, publicUser, saveUserApiKeys, setPassword, updateUser, type ProviderId, type User,
} from '../services/userService.js';
import { getSettings, planList, saveSettings } from '../services/plans.js';
import { personalKey, personalKeyHealth, providerHealthList, resetProviderHealth } from '../services/providerHealth.js';
import { listModels, listProviderConfigs, saveProviderConfig, isUsable, SUGGESTED } from '../services/providerConfigService.js';
import { testProvider, testUserKey } from '../ai/aiRouter.js';
import { decryptPII, emailLookupHash } from '../utils/crypto.js';
import { sendAccountCreatedEmail, sendContactReplyEmail, sendPasswordResetEmail, sendPlanActivatedEmail, setPasswordUrl, smtpReady } from '../services/mailService.js';
import { ActivityLogModel } from '../db/models.js';
import { PLANS, planPriceLabel } from '../services/plans.js';
import { aiRequestsToday, analytics, generationsToday, listActivity, logActivity } from '../services/usageService.js';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const page = (q: Record<string, unknown>, def = 20) => {
  const size = Math.min(100, Math.max(1, Number(q.pageSize) || def));
  const p = Math.max(1, Number(q.page) || 1);
  return { limit: size, offset: (p - 1) * size, page: p, pageSize: size };
};

/* ───────────────────────── Users ───────────────────────── */
const AssignmentsSchema = z.array(z.object({ providerId: z.enum(PROVIDER_IDS), priority: z.number().int().min(0).max(10) })).max(3);
const UserBody = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
  name: z.string().trim().min(1, 'Please enter a name.').max(80),
  role: z.enum(['admin', 'user']).default('user'),
  isActive: z.boolean().optional(),
  status: z.enum(USER_STATUSES).optional(),
  statusReason: z.string().trim().max(300).optional(),
  plan: z.enum(PLAN_IDS).default('free'),
  planExpiresAt: z.string().datetime({ offset: true }).nullable().optional().or(z.literal('').transform(() => null)),
  permissions: PermissionsSchema.partial().default({}),
  notes: z.string().max(1000).default(''),
  assignments: AssignmentsSchema.default([]),
  /** May this user fall back to the shared (admin) keys when their own keys are missing, capped or failing? */
  useSharedKeys: z.boolean().optional(),
  /** Optional for the admin: country code + 10 digits. An empty mobile removes the saved number. */
  dialCode: z.string().trim().max(5).optional(),
  mobile: z.string().trim().max(20).optional(),
});

/** undefined = not sent (leave as is), null = remove, string = checked "+91 9876543210". */
function adminMobile(b: { dialCode?: string; mobile?: string }): string | null | undefined {
  if (b.mobile === undefined) return undefined;
  if (!b.mobile.trim()) return null;
  const m = parseMobile(b);
  if (!m.ok) throw new AppError(400, m.error, { field: 'mobile' });
  return m.value;
}

/** The user's OWN API keys, one per provider. apiKey empty = keep the saved key; clearKey = remove it. */
const cap = z.union([z.number().int().min(1).max(1_000_000), z.null()]).optional();
const ApiKeysSchema = z.array(z.object({
  providerId: z.enum(PROVIDER_IDS),
  apiKey: z.string().trim().max(400).optional(),
  clearKey: z.boolean().optional(),
  model: z.string().trim().max(120).optional(),
  dailyLimit: cap,
  rpmLimit: cap,
  enabled: z.boolean().optional(),
})).max(3).refine((l) => new Set(l.map((k) => k.providerId)).size === l.length, 'Only one key per provider.');

/** What the admin sees about a user's own keys: last 4 characters, caps, test result and live usage — never the key. */
const keysView = (u: User) => u.apiKeys.map((k) => ({ ...k, health: personalKeyHealth(u.id, k.providerId, k) }));

function checkAssignments(list: { providerId: ProviderId }[]) {
  const off = list.filter((a) => !isUsable(a.providerId));
  if (off.length) throw new AppError(400, `These providers are not enabled yet: ${off.map((a) => a.providerId).join(', ')}. Enable them in AI Providers first.`);
}

const genPassword = () => {
  // readable temporary password: 4 letters + 4 digits + 4 letters
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const pick = (set: string, n: number) => Array.from(crypto.randomBytes(n), (b) => set[b % set.length]).join('');
  return `${pick(letters, 4)}${pick('23456789', 4)}${pick(letters, 4)}`;
};

adminRouter.get('/users', ah(async (req, res) => {
  const pg = page(req.query);
  const status = String(req.query.status ?? '');
  const role = String(req.query.role ?? '');
  const plan = String(req.query.plan ?? '');
  const days = Number(req.query.newDays) || 0;
  const r = await listUsers({
    q: String(req.query.q ?? '').trim(), status: (USER_STATUSES as readonly string[]).includes(status) ? status as never : '',
    role: role === 'admin' || role === 'user' ? role : '', plan: (PLAN_IDS as readonly string[]).includes(plan) ? plan as never : '',
    since: days > 0 ? daysAgo(Math.min(days, 365)) : null, limit: pg.limit, offset: pg.offset,
  });
  res.json({ ...r, page: pg.page, pageSize: pg.pageSize });
}));

adminRouter.get('/users/:id', ah(async (req, res) => {
  const u = await getUserById(String(req.params.id));
  if (!u) throw new AppError(404, 'User not found.');
  const [presentations, aiCalls, aiCalls30d, byProvider, genToday, aiToday] = await Promise.all([
    PresentationModel.countDocuments({ userId: u.id }),
    UsageLogModel.countDocuments({ userId: u.id, success: true }),
    UsageLogModel.countDocuments({ userId: u.id, success: true, createdAt: { $gte: daysAgo(30) } }),
    UsageLogModel.aggregate([{ $match: { userId: u.id } }, { $group: { _id: '$providerId', calls: { $sum: 1 }, ok: { $sum: { $cond: ['$success', 1, 0] } } } }]),
    generationsToday(u.id), aiRequestsToday(u.id),
  ]);
  const stats = {
    presentations, ai_calls: aiCalls, ai_calls_30d: aiCalls30d, generationsToday: genToday, aiRequestsToday: aiToday,
    byProvider: byProvider.map((b) => ({ provider: b._id, calls: b.calls, ok: b.ok })),
  };
  res.json({
    user: { ...publicUser(u), statusReason: u.statusReason, notes: u.notes, lastLoginAt: u.lastLoginAt, createdAt: u.createdAt, usage: u.usage, signupSource: u.signupSource, limits: effectiveLimits(u) },
    assignments: await getAssignments(u.id),
    apiKeys: keysView(u), useSharedKeys: u.useSharedKeys,
    stats,
  });
}));

adminRouter.post('/users', ah(async (req, res) => {
  const p = UserBody.extend({
    password: passwordRule.optional(), apiKeys: ApiKeysSchema.optional(),
    /** Email the sign-in details to the new client (default on). */
    notifyUser: z.boolean().default(true),
    /** Contact request this account answers: it is marked resolved. */
    contactRequestId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
    emailNote: z.string().trim().max(1000).optional(),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  checkAssignments(p.data.assignments);
  for (const k of p.data.apiKeys ?? []) if (k.apiKey && (k.apiKey.length < 8 || /\s/.test(k.apiKey))) throw new AppError(400, `The ${k.providerId} API key does not look valid.`);
  const { apiKeys, notifyUser, contactRequestId, emailNote, password: typed, dialCode: _d, mobile: _m, ...rest } = p.data;
  const mobile = adminMobile(p.data);
  // emailed accounts get a one-time "set your password" link; otherwise a password the admin hands over.
  // Either way the client must choose their own password at the first sign-in.
  let password = typed || (notifyUser ? undefined : genPassword());
  const u = await createUser({ ...rest, mobile, password, signupSource: 'admin', mustChangePassword: true });
  if (p.data.planExpiresAt) await updateUser(u.id, { planExpiresAt: p.data.planExpiresAt });
  const keysSet = apiKeys?.length ? await saveUserApiKeys(u.id, apiKeys) : [];
  await logActivity(req, { action: 'admin.user_created', target: u.email, details: { role: u.role, providers: p.data.assignments.map((a) => a.providerId), ownKeys: keysSet } });
  const emailed = notifyUser
    ? await sendAccountCreatedEmail({ name: u.name, email: u.email, link: setPasswordUrl(await createSetupToken(u.id)), hours: SETUP_LINK_HOURS, note: emailNote })
    : false;
  if (notifyUser && !emailed && !password) { password = genPassword(); await setPassword(u.id, password, false, true); } // email failed: show one to the admin
  if (contactRequestId) await ContactRequestModel.updateOne({ _id: contactRequestId }, { $set: { status: 'resolved' }, $push: { replies: { kind: 'account', at: new Date(), emailed } } });
  await logActivity(req, { action: 'admin.account_email', target: u.email, details: { emailed, requested: notifyUser } });
  // a generated password is returned ONCE (only when no email link was sent) so the admin can hand it over; it is stored hashed
  res.status(201).json({ user: publicUser(u), password: !typed && password ? password : undefined, emailed, linkSent: emailed, mailReady: smtpReady() });
}));

adminRouter.put('/users/:id', ah(async (req, res) => {
  const id = String(req.params.id);
  const p = UserBody.partial().extend({ apiKeys: ApiKeysSchema.optional() }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const before = await getUserById(id);
  if (!before) throw new AppError(404, 'User not found.');
  const disabling = p.data.isActive === false || (!!p.data.status && p.data.status !== 'active');
  if (id === uid(req) && (p.data.role === 'user' || disabling)) throw new AppError(400, 'You cannot remove your own admin access or deactivate yourself.');
  if (before.role === 'admin' && (p.data.role === 'user' || disabling) && (await countAdmins()) <= 1) {
    throw new AppError(400, 'This is the last active administrator. Create another admin first.');
  }
  if (p.data.assignments) {
    // only newly added providers must be enabled; keeping an existing (now disabled) one is allowed
    const existing = new Set((await getAssignments(id)).map((a) => a.providerId));
    checkAssignments(p.data.assignments.filter((a) => !existing.has(a.providerId)));
  }
  const { apiKeys, dialCode: _d, mobile: _m, ...rest } = p.data;
  const mobile = adminMobile(p.data);
  const keysChanged = apiKeys?.length ? await saveUserApiKeys(id, apiKeys) : [];
  for (const k of keysChanged) resetProviderHealth(personalKey(id, k));
  const u = await updateUser(id, { ...rest, mobile });
  let planEmailed: boolean | undefined;
  if (rest.plan && rest.plan !== before.plan.id && u.role === 'user' && rest.plan !== 'free') {
    const pl = PLANS[rest.plan];
    planEmailed = await sendPlanActivatedEmail({ name: u.name, email: u.email, plan: pl.label, decks: u.permissions.dailyGenerations ?? pl.decks, price: planPriceLabel(pl),
      until: u.plan.expiresAt ? new Date(u.plan.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null });
    // the client's open plan requests are done
    await ContactRequestModel.updateMany({ source: 'plan', status: 'open', emailHash: emailLookupHash(u.email) }, { $set: { status: 'resolved' }, $push: { replies: { kind: 'plan', text: `${pl.label} plan activated`, at: new Date(), emailed: planEmailed } } });
  }
  await logActivity(req, { action: 'admin.user_updated', target: u.email, details: { fields: Object.keys(rest), ...(keysChanged.length ? { ownKeysChanged: keysChanged } : {}) } });
  if (keysChanged.length) await logActivity(req, { action: 'admin.user_keys_updated', target: u.email, details: { providers: keysChanged } });
  res.json({ user: publicUser(u), assignments: await getAssignments(id), apiKeys: keysView(u), useSharedKeys: u.useSharedKeys, planEmailed });
}));

/** Test one user's own key: the saved one, or a typed key/model that is not saved yet. The key is never returned. */
adminRouter.post('/users/:id/api-keys/:provider/test', ah(async (req, res) => {
  const id = String(req.params.id);
  const prov = z.enum(PROVIDER_IDS).safeParse(req.params.provider);
  if (!prov.success) throw new AppError(404, 'Unknown provider.');
  const body = z.object({ apiKey: z.string().trim().max(400).optional(), model: z.string().trim().max(120).optional() }).parse(req.body ?? {});
  const u = await getUserById(id);
  if (!u) throw new AppError(404, 'User not found.');
  const r = await testUserKey(id, prov.data, { key: body.apiKey || undefined, model: body.model || undefined });
  await logActivity(req, { action: 'admin.user_key_tested', target: u.email, details: { provider: prov.data, ok: r.ok } });
  res.json(r);
}));

/** Activate, deactivate or suspend. Body: { status } (or the older { isActive }), optional { reason }. */
adminRouter.post('/users/:id/status', ah(async (req, res) => {
  const id = String(req.params.id);
  const body = z.object({ status: z.enum(USER_STATUSES).optional(), isActive: z.boolean().optional(), reason: z.string().trim().max(300).optional() }).parse(req.body ?? {});
  const status = body.status ?? (body.isActive === false ? 'inactive' : 'active');
  const u = await getUserById(id);
  if (!u) throw new AppError(404, 'User not found.');
  if (id === uid(req) && status !== 'active') throw new AppError(400, 'You cannot deactivate yourself.');
  if (u.role === 'admin' && status !== 'active' && (await countAdmins()) <= 1) throw new AppError(400, 'This is the last active administrator.');
  const updated = await updateUser(id, { status, statusReason: body.reason ?? '' });
  await logActivity(req, { action: `admin.user_${status === 'active' ? 'activated' : status === 'suspended' ? 'suspended' : 'deactivated'}`, target: u.email, details: body.reason ? { reason: body.reason } : {} });
  res.json({ user: publicUser(updated) });
}));

adminRouter.post('/users/:id/reset-password', ah(async (req, res) => {
  const id = String(req.params.id);
  const p = z.object({ password: passwordRule.optional(), notifyUser: z.boolean().default(true) }).safeParse(req.body ?? {});
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const u = await getUserById(id);
  if (!u) throw new AppError(404, 'User not found.');
  const link = p.data.notifyUser && !p.data.password;
  const password = p.data.password || genPassword();
  await setPassword(id, password, true, true); // signs the user out everywhere; they must choose their own password next
  const emailed = link ? await sendPasswordResetEmail({ name: u.name, email: u.email, link: setPasswordUrl(await createSetupToken(id)), hours: SETUP_LINK_HOURS }) : false;
  await logActivity(req, { action: 'admin.password_reset', target: u.email, details: { emailed } });
  // with an email link the admin never sees a password; if the email could not be sent, the generated one is shown instead
  res.json({ ok: true, password: p.data.password || (link && emailed) ? undefined : password, emailed, linkSent: emailed });
}));

adminRouter.delete('/users/:id', ah(async (req, res) => {
  const id = String(req.params.id);
  if (id === uid(req)) throw new AppError(400, 'You cannot delete your own account.');
  const u = await getUserById(id);
  if (!u) throw new AppError(404, 'User not found.');
  if (u.role === 'admin' && (await countAdmins(false)) <= 1) throw new AppError(400, 'You cannot delete the last administrator.');
  await deleteUser(id); // removes the user and all of their data from the database
  // no email or name in the log: nothing about the deleted client stays in the database
  await logActivity(req, { action: 'admin.user_deleted', target: 'client account', details: { role: u.role } });
  res.json({ ok: true });
}));

/* ───────────────────────── AI providers ───────────────────────── */
adminRouter.get('/providers', (_req, res) => res.json({ providers: listProviderConfigs(), health: providerHealthList(), suggestedModels: SUGGESTED }));

adminRouter.put('/providers/:id', ah(async (req, res) => {
  const id = z.enum(PROVIDER_IDS).parse(req.params.id);
  const p = z.object({
    apiKey: z.string().max(500).optional(),
    clearKey: z.boolean().optional(),
    model: z.string().trim().max(200).optional(),
    baseUrl: z.string().trim().url('Base URL must be a full https:// address.').max(300).nullable().optional().or(z.literal('')),
    enabled: z.boolean().optional(),
    dailyLimit: z.number().int().min(1, 'Daily limit must be at least 1.').max(10_000_000).nullable().optional(),
    rpmLimit: z.number().int().min(1, 'Per-minute limit must be at least 1.').max(100_000).nullable().optional(),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const saved = await saveProviderConfig(id, { ...p.data, baseUrl: p.data.baseUrl === '' ? null : p.data.baseUrl }, uid(req));
  resetProviderHealth(id);
  await logActivity(req, {
    action: 'admin.provider_updated', target: id,
    details: { keyChanged: !!p.data.apiKey || !!p.data.clearKey, model: saved.model, enabled: saved.enabled, dailyLimit: saved.dailyLimit, rpmLimit: saved.rpmLimit },
  });
  res.json({ provider: saved });
}));

adminRouter.post('/providers/:id/test', ah(async (req, res) => {
  const id = z.enum(PROVIDER_IDS).parse(req.params.id);
  const p = z.object({ apiKey: z.string().max(500).optional(), model: z.string().max(200).optional() }).parse(req.body ?? {});
  const r = await testProvider(id, { key: p.apiKey?.trim() || undefined, model: p.model?.trim() || undefined });
  await logActivity(req, { action: 'admin.provider_tested', target: id, details: { ok: r.ok, model: r.model } });
  res.json({ ...r, provider: listProviderConfigs().find((x) => x.id === id) });
}));

adminRouter.post('/providers/:id/models', ah(async (req, res) => {
  const id = z.enum(PROVIDER_IDS).parse(req.params.id);
  const apiKey = z.string().max(500).optional().parse(req.body?.apiKey);
  res.json({ models: await listModels(id, apiKey) });
}));

/* ───────────────────────── Analytics & logs ───────────────────────── */
adminRouter.get('/analytics', ah(async (req, res) => {
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 14));
  const [base, open, openSignups, openPlans, today, recent] = await Promise.all([
    analytics(days),
    ContactRequestModel.countDocuments({ status: 'open' }),
    ContactRequestModel.countDocuments({ status: 'open', source: 'signup' }),
    ContactRequestModel.countDocuments({ status: 'open', source: 'plan' }),
    ContactRequestModel.countDocuments({ createdAt: { $gte: daysAgo(1) } }),
    ContactRequestModel.find({ status: 'open' }).sort({ createdAt: -1 }).limit(6).lean(),
  ]);
  // Client requests: new sign-ups, plan requests and contact messages, newest first
  const clientRequests = {
    open, openSignups, openPlans, last24h: today,
    recent: recent.map((r) => ({
      id: String(r._id), name: r.name ?? '', email: (r.emailEncrypted ? decryptPII(r.emailEncrypted) : r.email ?? '').toLowerCase(),
      mobile: decryptPII((r as { mobileEncrypted?: string | null }).mobileEncrypted),
      source: r.source ?? 'help', subject: r.subject ?? '', planId: (r as { planId?: string | null }).planId ?? null, at: iso(r.createdAt),
    })),
  };
  res.json({ ...base, clientRequests });
}));

adminRouter.get('/activity', ah(async (req, res) => {
  const pg = page(req.query, 30);
  const r = await listActivity({ q: String(req.query.q ?? '').trim(), action: String(req.query.action ?? ''), userId: String(req.query.userId ?? '') || undefined, ...pg });
  res.json({ ...r, page: pg.page, pageSize: pg.pageSize });
}));

adminRouter.get('/contact-requests', ah(async (req, res) => {
  const status = req.query.status === 'resolved' ? 'resolved' : req.query.status === 'all' ? '' : 'open';
  const rows = await ContactRequestModel.find(status ? { status } : {}).sort({ createdAt: -1 }).limit(200).lean();
  // new requests store the email encrypted; older ones still have it in plain text
  const emailOf = (r: (typeof rows)[number]) => (r.emailEncrypted ? decryptPII(r.emailEncrypted) : r.email ?? '').toLowerCase();
  const emails = rows.map(emailOf);
  const users = await UserModel.find({ emailHash: { $in: emails.filter(Boolean).map(emailLookupHash) } }, { emailHash: 1 }).lean();
  const byHash = new Map(users.map((u) => [u.emailHash, u._id]));
  const byEmail = { get: (e: string) => (e ? byHash.get(emailLookupHash(e)) : undefined) };
  const open = await ContactRequestModel.countDocuments({ status: 'open' });
  res.json({
    open,
    items: rows.map((r, i) => ({
      id: String(r._id), name: r.name, email: emails[i], mobile: decryptPII((r as { mobileEncrypted?: string | null }).mobileEncrypted), subject: r.subject ?? '', message: r.message, source: r.source ?? 'help',
      emailNotified: !!r.emailNotified, status: r.status, userId: byEmail.get(emails[i]) ?? null, at: iso(r.createdAt), planId: (r as { planId?: string | null }).planId ?? null,
      replies: ((r as { replies?: { kind: string; text?: string; at: Date; emailed: boolean }[] }).replies ?? []).map((x) => ({ kind: x.kind, text: x.text ?? '', emailed: !!x.emailed, at: iso(x.at) })),
    })),
  });
}));

adminRouter.put('/contact-requests/:id', ah(async (req, res) => {
  const status = z.enum(['open', 'resolved']).parse(req.body?.status);
  const id = String(req.params.id);
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new AppError(404, 'Request not found.');
  await ContactRequestModel.updateOne({ _id: id }, { $set: { status } });
  await logActivity(req, { action: 'admin.contact_' + status, target: id });
  res.json({ ok: true });
}));

/* ── Deleting: contact requests and activity log entries (one, several, or everything matching a filter) ── */
const IdsBody = z.object({ ids: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).max(500).optional(), all: z.boolean().optional() });

adminRouter.post('/contact-requests/delete', ah(async (req, res) => {
  const p = IdsBody.extend({ status: z.enum(['open', 'resolved', 'all']).optional() }).safeParse(req.body);
  if (!p.success) throw new AppError(400, 'Nothing selected.');
  const filter = p.data.all ? (p.data.status && p.data.status !== 'all' ? { status: p.data.status } : {}) : { _id: { $in: p.data.ids ?? [] } };
  if (!p.data.all && !p.data.ids?.length) throw new AppError(400, 'Nothing selected.');
  const r = await ContactRequestModel.deleteMany(filter);
  await logActivity(req, { action: 'admin.contact_deleted', details: { count: r.deletedCount, all: !!p.data.all } });
  res.json({ ok: true, deleted: r.deletedCount });
}));

adminRouter.post('/activity/delete', ah(async (req, res) => {
  const p = IdsBody.extend({ action: z.string().max(80).optional() }).safeParse(req.body);
  if (!p.success) throw new AppError(400, 'Nothing selected.');
  if (!p.data.all && !p.data.ids?.length) throw new AppError(400, 'Nothing selected.');
  // "all" with an action prefix (e.g. "admin.") deletes only those entries; the prefix is matched literally
  const prefix = (p.data.action ?? '').replace(/[^a-z0-9._-]/gi, '');
  const filter = p.data.all ? (prefix ? { action: new RegExp(`^${prefix.replace(/\./g, '[.]')}`) } : {}) : { _id: { $in: p.data.ids ?? [] } };
  const r = await ActivityLogModel.deleteMany(filter);
  res.json({ ok: true, deleted: r.deletedCount });
}));

/** The admin answers a request: the reply is emailed to the client and kept with the request. */
adminRouter.post('/contact-requests/:id/reply', ah(async (req, res) => {
  const id = String(req.params.id);
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new AppError(404, 'Request not found.');
  const p = z.object({ message: z.string().trim().min(2, 'Please write a reply.').max(5000), resolve: z.boolean().default(true) }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const r = await ContactRequestModel.findById(id).lean();
  if (!r) throw new AppError(404, 'Request not found.');
  const email = (r.emailEncrypted ? decryptPII(r.emailEncrypted) : r.email ?? '').toLowerCase();
  if (!email) throw new AppError(400, 'This request has no email address to reply to.');
  if (!smtpReady()) throw new AppError(503, 'Email is not configured on the server (SMTP_USER, SMTP_PASS, SMTP_FROM).');
  const emailed = await sendContactReplyEmail({ name: r.name ?? '', email, subject: r.subject ?? '', reply: p.data.message, original: r.message ?? '' });
  if (!emailed) throw new AppError(502, 'The email could not be sent. Check the server log for the SMTP error.');
  await ContactRequestModel.updateOne({ _id: id }, {
    ...(p.data.resolve ? { $set: { status: 'resolved' } } : {}),
    $push: { replies: { kind: 'reply', text: p.data.message, at: new Date(), emailed } },
  });
  await logActivity(req, { action: 'admin.contact_replied', target: id, details: { resolved: p.data.resolve } });
  res.json({ ok: true, emailed });
}));

/* ───────────────────────── Settings & plans ───────────────────────── */
adminRouter.get('/settings', ah(async (_req, res) => res.json({ settings: await getSettings(), plans: planList() })));

adminRouter.put('/settings', ah(async (req, res) => {
  const p = z.object({
    routingStrategy: z.enum(['balanced', 'priority']).optional(),
    allowSignup: z.boolean().optional(),
    defaultPlan: z.enum(PLAN_IDS).optional(),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const settings = await saveSettings(p.data);
  await logActivity(req, { action: 'admin.settings_updated', details: p.data });
  res.json({ settings });
}));

adminRouter.get('/me', (req, res) => res.json({ user: publicUser(currentUser(req)) }));

/**
 * Premium section: every client on a paid plan (active or expired) and all online payments, with revenue totals.
 * ?status=active|expired|all (clients), payments are always the latest 200.
 */
adminRouter.get('/premium', ah(async (req, res) => {
  const now = new Date();
  const status = String(req.query.status ?? 'active');
  const paid = (PLAN_IDS as readonly string[]).filter((id) => PLANS[id as keyof typeof PLANS]?.price > 0);
  const filter: Record<string, unknown> = { role: 'user', 'plan.id': { $in: paid } };
  if (status === 'active') filter.$or = [{ 'plan.expiresAt': null }, { 'plan.expiresAt': { $gt: now } }];
  if (status === 'expired') filter['plan.expiresAt'] = { $lte: now };
  const [rows, payments, totals] = await Promise.all([
    UserModel.find(filter, { name: 1, email: 1, emailEncrypted: 1, mobileEncrypted: 1, plan: 1, planUsage: 1, status: 1, lastLoginAt: 1, createdAt: 1 }).sort({ 'plan.startedAt': -1 }).limit(500).lean(),
    PaymentModel.find({}).sort({ createdAt: -1 }).limit(200).lean(),
    PaymentModel.aggregate<{ _id: string; amount: number; n: number }>([{ $match: { status: 'paid' } }, { $group: { _id: '$planId', amount: { $sum: '$amount' }, n: { $sum: 1 } } }]),
  ]);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [month] = await PaymentModel.aggregate<{ amount: number; n: number }>([{ $match: { status: 'paid', paidAt: { $gte: monthStart } } }, { $group: { _id: null, amount: { $sum: '$amount' }, n: { $sum: 1 } } }]);
  const paidBy = new Map<string, number>();
  for (const p of payments) if (p.status === 'paid') paidBy.set(p.userId, (paidBy.get(p.userId) ?? 0) + p.amount);
  const users = await UserModel.find({ _id: { $in: [...new Set(payments.map((p) => p.userId))] } }, { name: 1, email: 1, emailEncrypted: 1 }).lean();
  const who = new Map(users.map((u) => [u._id, { name: u.name, email: storedEmail(u) }]));
  const [activeCount, expiredCount] = await Promise.all([
    UserModel.countDocuments({ role: 'user', 'plan.id': { $in: paid }, $or: [{ 'plan.expiresAt': null }, { 'plan.expiresAt': { $gt: now } }] } as Record<string, unknown>),
    UserModel.countDocuments({ role: 'user', 'plan.id': { $in: paid }, 'plan.expiresAt': { $lte: now } } as Record<string, unknown>),
  ]);
  res.json({
    paymentsEnabled: paymentsEnabled(),
    stats: {
      active: activeCount, expired: expiredCount,
      revenue: totals.reduce((s, t) => s + t.amount, 0) / 100, payments: totals.reduce((s, t) => s + t.n, 0),
      monthRevenue: (month?.amount ?? 0) / 100, monthPayments: month?.n ?? 0,
      byPlan: totals.map((t) => ({ planId: t._id, amount: t.amount / 100, count: t.n })),
    },
    clients: rows.map((r) => {
      const exp = r.plan?.expiresAt ? new Date(r.plan.expiresAt) : null;
      return {
        id: r._id, name: r.name, email: storedEmail(r), mobile: decryptPII((r as { mobileEncrypted?: string | null }).mobileEncrypted),
        planId: r.plan?.id, startedAt: r.plan?.startedAt ? iso(r.plan.startedAt) : null, expiresAt: exp ? iso(exp) : null,
        active: !exp || exp > now, daysLeft: exp ? Math.max(0, Math.ceil((exp.getTime() - now.getTime()) / 86_400_000)) : null,
        decksUsed: r.planUsage?.decks ?? 0, status: r.status, lastLoginAt: r.lastLoginAt ? iso(r.lastLoginAt) : null,
        totalPaid: (paidBy.get(r._id) ?? 0) / 100,
      };
    }),
    payments: payments.map((p) => ({
      orderId: p._id, paymentId: p.paymentId, userId: p.userId, name: who.get(p.userId)?.name ?? '(deleted user)', email: who.get(p.userId)?.email ?? '',
      planId: p.planId, amount: p.amount / 100, status: p.status, method: p.method, failReason: p.failReason, emailed: p.emailed,
      at: iso(p.createdAt), paidAt: p.paidAt ? iso(p.paidAt) : null,
    })),
  });
}));
