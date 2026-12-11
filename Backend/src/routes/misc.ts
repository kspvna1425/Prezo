import { Router } from 'express';
import { z } from 'zod';
import { ah, currentUser, requireAuth, uid } from '../middleware/auth.js';
import { AppError } from '../utils/logger.js';
import { config } from '../config.js';
import { dbKind } from '../db/mongo.js';
import { debugPrompts } from '../ai/aiRouter.js';
import { getUsage } from '../services/usageService.js';
import { getAssignments, PROVIDER_IDS } from '../services/userService.js';
import { personalKeyState, providerPublicStatus } from '../services/providerHealth.js';
import { PLANS, planList, planPriceLabel } from '../services/plans.js';
import { ContactRequestModel, PLAN_IDS, PresentationModel, TemplateModel, UserModel } from '../db/models.js';
import { emailLookupHash, encryptPII } from '../utils/crypto.js';
import { sendContactNotification, sendPlanRequestReceivedEmail } from '../services/mailService.js';
import { logActivity } from '../services/usageService.js';
import { canUseTemplate, createFormat, deleteFormat, listFormats, listTemplates, updateFormat } from '../services/templates.js';
import { getOwnedDeck } from '../services/deckService.js';
import multer from 'multer';
import { parsePptxFormat } from '../services/pptxFormat.js';
import { imagesConfigured, searchImages } from '../services/imageService.js';
import { assertPublicUrl } from '../services/parseService.js';
import { decks, publicDeck } from '../services/deckService.js';

export const miscRouter = Router();

miscRouter.get('/health', (_req, res) => res.json({ ok: true, database: dbKind(), mock: config.ai.mock }));

/* ---------- public share (no auth, no profile) ---------- */
miscRouter.get('/share/:shareId', ah(async (req, res) => {
  const d = await decks().findOne({ shareId: String(req.params.shareId) });
  if (!d || !String(req.params.shareId)) throw new AppError(404, 'This presentation link is not available.');
  const views = (d.views ?? 0) + 1;
  await decks().update(d.id, { views });
  res.json(publicDeck({ ...d, views }));
}));

/* ---------- templates ---------- */
miscRouter.get('/templates', ah(async (_req, res) => { res.json(await listTemplates()); }));

/* ---------- plans (public: shown on the landing page) ---------- */
miscRouter.get('/public/plans', (_req, res) => res.json({ plans: planList() }));

/* ---------- live numbers for the home page (aggregates only, cached for 30 s) ---------- */
let statsCache: { at: number; data: unknown } | null = null;
miscRouter.get('/public/stats', ah(async (_req, res) => {
  if (statsCache && Date.now() - statsCache.at < 30_000) return res.json(statsCache.data);
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const [presentations, today, users, slidesAgg, shareViews, templates, last] = await Promise.all([
    PresentationModel.estimatedDocumentCount(),
    PresentationModel.countDocuments({ createdAt: { $gte: dayStart } }),
    UserModel.countDocuments({ role: 'user' }),
    PresentationModel.aggregate([{ $group: { _id: null, n: { $sum: { $size: { $ifNull: ['$slides', []] } } } } }]),
    PresentationModel.aggregate([{ $group: { _id: null, n: { $sum: { $ifNull: ['$views', 0] } } } }]),
    TemplateModel.countDocuments({ isActive: true, custom: { $ne: true } }),
    PresentationModel.findOne({}, { createdAt: 1 }).sort({ createdAt: -1 }).lean(),
  ]);
  const data = {
    presentations, presentationsToday: today, users, slides: slidesAgg[0]?.n ?? 0, shareViews: shareViews[0]?.n ?? 0, templates,
    lastCreatedAt: last?.createdAt ? new Date(last.createdAt).toISOString() : null, at: new Date().toISOString(),
  };
  statsCache = { at: Date.now(), data };
  res.json(data);
}));

/* ---------- authed below ---------- */
miscRouter.use(requireAuth);

/* ---------- plan request: the client picks a plan, the admin activates it after payment ---------- */
miscRouter.post('/plan-request', ah(async (req, res) => {
  const p = z.object({ planId: z.enum(PLAN_IDS), message: z.string().trim().max(1000).default('') }).safeParse(req.body);
  if (!p.success) throw new AppError(400, 'Please choose a plan.');
  const me = currentUser(req);
  if (me.role === 'admin') throw new AppError(400, 'Admins have no plan limits.');
  const plan = PLANS[p.data.planId];
  if (plan.price === 0) throw new AppError(400, 'Please choose a paid plan.');
  const hash = emailLookupHash(me.email);
  const subject = `Plan request: ${plan.label} — ${planPriceLabel(plan)}`;
  const message = `${me.name} wants the ${plan.label} plan (${plan.decks} presentations for ${plan.term}, up to ${plan.maxSlides} slides each, ${planPriceLabel(plan)}). Current plan: ${PLANS[me.plan.id]?.label ?? me.plan.id}.` +
    (p.data.message ? `

Message: ${p.data.message}` : '');
  // one open plan request per client: a new choice replaces the old one
  const existing = await ContactRequestModel.findOne({ source: 'plan', status: 'open', emailHash: hash });
  if (existing) await ContactRequestModel.updateOne({ _id: existing._id }, { $set: { planId: plan.id, subject, message, createdAt: new Date() } });
  else await ContactRequestModel.create({ name: me.name, email: '', emailEncrypted: encryptPII(me.email), emailHash: hash, mobileEncrypted: me.mobile ? encryptPII(me.mobile) : null, subject, message, source: 'plan', planId: plan.id, ip: req.ip ?? '' });
  const emailed = await sendContactNotification({ name: me.name, email: me.email, subject, message: me.mobile ? `Mobile: ${me.mobile}\n\n${message}` : message });
  // the client gets a confirmation too
  void sendPlanRequestReceivedEmail({ name: me.name.split(' ')[0], email: me.email, plan: plan.label, price: planPriceLabel(plan) }).catch(() => undefined);
  await logActivity(req, { action: 'plan.requested', details: { plan: plan.id } });
  res.json({ ok: true, emailed });
}));

/* ---------- custom formats ("save this presentation as a format", reuse it for new decks) ---------- */
miscRouter.get('/formats', (req, res) => { res.json(listFormats(uid(req))); });

miscRouter.post('/formats', ah(async (req, res) => {
  const p = z.object({
    deckId: z.string().min(1).max(60),
    name: z.string().trim().min(2, 'Please give the format a name.').max(80),
    description: z.string().trim().max(300).default(''),
    shared: z.boolean().default(false),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const me = currentUser(req);
  const deck = await getOwnedDeck(me.id, p.data.deckId);
  const f = await createFormat({ id: me.id, name: me.name, role: me.role }, deck, p.data);
  res.status(201).json({ id: f.id, name: f.name, shared: f.shared });
}));

const formatUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024 } });
/** Upload your own PowerPoint (.pptx / .potx): its colours, fonts and slide structure become a format. */
miscRouter.post('/formats/upload', formatUpload.single('file'), ah(async (req, res) => {
  const file = req.file;
  if (!file) throw new AppError(400, 'Please choose a PowerPoint file.');
  if (!/\.(pptx|potx)$/i.test(file.originalname)) throw new AppError(400, 'Please upload a PowerPoint file (.pptx or .potx). Old .ppt files: open them in PowerPoint and “Save as” .pptx first.');
  const parsed = await parsePptxFormat(file.buffer);
  const me = currentUser(req);
  const base = file.originalname.replace(/\.(pptx|potx)$/i, '').slice(0, 70);
  const name = String(req.body?.name ?? '').trim().slice(0, 80) || base || 'My PowerPoint format';
  const shared = req.body?.shared === 'true';
  const f = await createFormat({ id: me.id, name: me.name, role: me.role },
    { title: base || parsed.title, themeId: 'my-brand', slides: parsed.slides, brand: parsed.brand },
    { name, description: '', shared }, 'upload');
  res.status(201).json({ id: f.id, name: f.name, slideCount: f.slides.length, themeId: f.themeId, brand: f.brand, shared: f.shared });
}));

miscRouter.put('/formats/:id', ah(async (req, res) => {
  const p = z.object({ name: z.string().trim().min(2).max(80).optional(), description: z.string().trim().max(300).optional(), shared: z.boolean().optional() }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const me = currentUser(req);
  const f = await updateFormat({ id: me.id, role: me.role }, String(req.params.id), p.data);
  res.json({ id: f.id, name: f.name, shared: f.shared });
}));

miscRouter.delete('/formats/:id', ah(async (req, res) => {
  const me = currentUser(req);
  await deleteFormat({ id: me.id, role: me.role }, String(req.params.id));
  res.json({ ok: true });
}));

miscRouter.get('/formats/:id/check', (req, res) => { res.json({ ok: canUseTemplate(uid(req), String(req.params.id)) }); });

/** The signed-in user's usage, limits and the status of the AI providers they can use (never keys). */
miscRouter.get('/usage', ah(async (req, res) => {
  const me = currentUser(req);
  const ids = me.role === 'admin' ? [...PROVIDER_IDS] : (await getAssignments(me.id)).map((a) => a.providerId);
  const plan = PLANS[me.plan.id] ?? PLANS.free;
  // the user's own keys (set by the admin) — only status, never the key
  const own = me.role === 'admin' ? [] : me.apiKeys.map((k) => ({
    id: k.providerId, label: k.providerId, ownKey: true as const,
    status: !k.enabled ? 'disabled' as const : personalKeyState(me.id, k.providerId, k).state,
    dailyLimit: k.dailyLimit, usedToday: personalKeyState(me.id, k.providerId, k).today,
  }));
  const shared = me.role === 'admin' || me.useSharedKeys ? providerPublicStatus(ids).map((p) => ({ ...p, ownKey: false as const })) : [];
  const pending = me.role === 'admin' ? null : await ContactRequestModel.findOne({ source: 'plan', status: 'open', emailHash: emailLookupHash(me.email) }, { planId: 1 }).lean();
  res.json({
    ...(await getUsage(uid(req))),
    plan: { ...me.plan, label: me.role === 'admin' ? 'Admin' : plan.label, description: me.role === 'admin' ? 'No limits' : plan.description, price: plan.price, decks: plan.decks, period: plan.period, priceLabel: planPriceLabel(plan) },
    plans: planList(), pendingPlan: pending?.planId ?? null, providers: [...own, ...shared],
  });
}));


miscRouter.get('/images/search', ah(async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (!q) throw new AppError(400, 'Type something to search for.');
  const results = await searchImages(q, 18);
  res.json({ results, configured: imagesConfigured() });
}));

/** Image proxy used by exports so remote images can be embedded (CORS-safe). Public hosts only. */
miscRouter.get('/images/proxy', ah(async (req, res) => {
  const u = assertPublicUrl(String(req.query.url ?? ''));
  const r = await fetch(u, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r || !r.ok) throw new AppError(502, 'Could not load that image.');
  const type = r.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) throw new AppError(400, 'That link is not an image.');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 10 * 1024 * 1024) throw new AppError(413, 'Image is too large.');
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(buf);
}));

/** Dev only (AI_DEBUG_PROMPTS=true): the caller's own recent prompts. */
miscRouter.get('/debug/prompts', (req, res) => {
  if (!config.ai.debugPrompts) return res.status(404).json({ error: 'Not enabled' });
  res.json(debugPrompts.filter((d) => d.userId === uid(req)).slice(-Number(req.query.n ?? 10)));
});
