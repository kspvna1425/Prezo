import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AnalysisSchema, GenerateOptionsSchema, OutlineItemSchema, brandSnapshot, type GenerateOptions } from '@slidegenie/shared';
import { ah, currentUser, requireAuth, requirePermission, uid } from '../middleware/auth.js';
import { assertAiQuota, logActivity } from '../services/usageService.js';
import { bumpUsage, countDeck, effectiveLimits } from '../services/userService.js';
import { assertTemplateAllowed, canUseTemplate, getTemplate } from '../services/templates.js';
import { AppError, logger } from '../utils/logger.js';
import { extractFromFile, extractFromUrl } from '../services/parseService.js';
import { analyzeContent, buildOutline, generateSlides } from '../services/generationService.js';
import { decks, newDeck, type DeckDoc } from '../services/deckService.js';
import { getEffectiveProfile } from '../services/profileService.js';
import type { Deck } from '@slidegenie/shared';

export const generateRouter = Router();
generateRouter.use(requireAuth);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

/** "ignore my profile for this deck" in the content/instructions turns the profile off for that deck only. */
function resolveOptions(raw: unknown, content: string, userId: string, lim: { premiumTemplates: boolean; advancedTemplates: boolean } = { premiumTemplates: true, advancedTemplates: true }): GenerateOptions {
  const p = GenerateOptionsSchema.safeParse(raw);
  if (!p.success) throw new AppError(400, `Some options are invalid: ${p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  const o = p.data;
  if (o.templateId && (!getTemplate(o.templateId) || !canUseTemplate(userId, o.templateId))) o.templateId = '';
  if (o.templateId) assertTemplateAllowed(o.templateId, lim);
  if (/ignore my profile/i.test(`${content} ${o.audience}`)) o.useProfile = false;
  return o;
}

const MAX_CONTENT = 200_000;
const ContentBody = z.object({
  content: z.string().min(3, 'Please enter a topic or some text first.').max(MAX_CONTENT),
  sourceKind: z.string().default('topic'),
  options: z.unknown(),
});

generateRouter.post('/extract/file', requirePermission('uploadFiles', 'upload documents'), upload.single('file'), ah(async (req, res) => {
  if (!req.file) throw new AppError(400, 'No file was uploaded.');
  res.json(await extractFromFile(req.file));
}));

generateRouter.post('/extract/url', requirePermission('importUrl', 'import web pages'), ah(async (req, res) => {
  const url = String(req.body?.url ?? '').trim();
  if (!url) throw new AppError(400, 'Please paste a link first.');
  res.json(await extractFromUrl(url));
}));

generateRouter.post('/analyze', ah(async (req, res) => {
  const p = ContentBody.safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const options = resolveOptions(p.data.options, p.data.content, uid(req), effectiveLimits(currentUser(req)));
  const content = p.data.sourceKind === 'topic' ? `Topic: ${p.data.content}` : p.data.content;
  const r = await analyzeContent(uid(req), content, p.data.sourceKind, options);
  res.json({ ...r, useProfile: options.useProfile });
}));

generateRouter.post('/outline', ah(async (req, res) => {
  const p = ContentBody.extend({ analysis: AnalysisSchema.nullable().optional() }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const options = resolveOptions(p.data.options, p.data.content, uid(req), effectiveLimits(currentUser(req)));
  const cap = effectiveLimits(currentUser(req)).maxSlides;
  if (cap != null && options.slideCount > cap) options.slideCount = cap; // plan limit: slides per presentation
  const r = await buildOutline(uid(req), p.data.content, p.data.analysis ?? null, options);
  res.json(r);
}));

/** STEP D: streams slides as Server-Sent Events over a POST response. */
generateRouter.post('/slides', ah(async (req, res) => {
  const body = z.object({
    title: z.string().default(''),
    content: z.string().max(MAX_CONTENT).default(''),
    outline: z.array(OutlineItemSchema).min(1, 'The outline is empty.').max(40),
    options: z.unknown(),
    analysis: AnalysisSchema.nullable().optional(),
  }).safeParse(req.body);
  if (!body.success) throw new AppError(400, body.error.issues[0].message);
  const { outline, content, analysis } = body.data;
  const options = resolveOptions({ ...(body.data.options as object), slideCount: outline.length }, content, uid(req), effectiveLimits(currentUser(req)));
  const userId = uid(req);
  const me = currentUser(req);
  const lim = effectiveLimits(me);
  if (lim.trialEnded) {
    throw new AppError(403, 'Your 10-day free trial has ended. Choose a plan (Account → Upgrade plan) and the admin will activate it for you.', { code: 'quota' });
  }
  if (lim.deckLimit != null && lim.decksUsed >= lim.deckLimit) {
    const when = lim.periodEnd ? new Date(lim.periodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
    throw new AppError(429, lim.period === 'trial'
      ? `You have used all ${lim.deckLimit} presentations of your free trial. Choose a plan (Account → Upgrade plan) to continue.`
      : `You have used all ${lim.deckLimit} presentations of your ${lim.planLabel} plan. It ends on ${when} — upgrade your plan to get more.`, { code: 'quota' });
  }
  if (lim.maxSlides != null && outline.length > lim.maxSlides) {
    throw new AppError(403, `Your ${lim.planLabel} plan allows up to ${lim.maxSlides} slides per presentation. Remove some slides from the outline or upgrade your plan.`, { code: 'quota' });
  }
  await assertAiQuota(me);
  const profile = options.useProfile ? await getEffectiveProfile(userId) : null;

  const deck: Deck = newDeck(userId, body.data.title || analysis?.title || outline[0].title, options);
  deck.outline = outline.map((o, i) => ({ ...o, slideNumber: i + 1 }));
  deck.analysis = analysis ?? null;
  deck.sourceText = content.slice(0, 50_000);
  deck.brand = options.useProfile ? brandSnapshot(profile) : null;
  const fmtBrand = getTemplate(options.templateId)?.brand;
  if (fmtBrand) { deck.brand = { ...(deck.brand ?? {}), ...fmtBrand }; deck.themeId = 'my-brand'; }
  else if (!options.useProfile && deck.themeId === 'my-brand') deck.themeId = 'gradient-glass';
  await decks().insert(deck as unknown as DeckDoc);
  void bumpUsage(userId, 'generation');
  await countDeck(me);
  await logActivity(req, { action: 'presentation.generate', target: deck.title, details: { id: deck.id, slides: outline.length, template: options.templateId || null } });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  const send = (data: unknown) => res.write(`data: ${JSON.stringify(data)}\n\n`);
  const ping = setInterval(() => res.write(': ping\n\n'), 15_000);
  let closed = false;
  res.on('close', () => { closed = true; clearInterval(ping); });

  send({ type: 'deck', deck: { ...deck, sourceText: undefined } });
  try {
    const slides = await generateSlides(userId, deck, content || JSON.stringify(analysis ?? {}), (ev) => { if (!closed) send(ev); });
    deck.slides = slides;
    deck.updatedAt = new Date().toISOString();
    await decks().update(deck.id, { slides, providerLog: deck.providerLog, updatedAt: deck.updatedAt });
    if (!closed) send({ type: 'done', deck: { ...deck, sourceText: undefined } });
    logger.info(`[generate] deck ${deck.id}: ${slides.length} slides (requested ${outline.length})`);
  } catch (e) {
    const msg = e instanceof AppError ? e.message : 'Something went wrong while generating slides. Please try again.';
    logger.error('[generate] failed', e);
    if (!closed) send({ type: 'error', error: msg, deckId: deck.id });
  } finally {
    clearInterval(ping);
    res.end();
  }
}));
