import { Router } from 'express';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { SlideSchema, SLIDE_ACTIONS, GenerateOptionsSchema, brandSnapshot, type Deck } from '@slidegenie/shared';
import { ah, currentUser, requireAuth, requirePermission, uid } from '../middleware/auth.js';
import { effectiveLimits } from '../services/userService.js';
import { AppError } from '../utils/logger.js';
import { decks, getOwnedDeck, listDeckSummaries, newDeck, withId, type DeckDoc } from '../services/deckService.js';
import { applyPatch, chatEdit, editSlide } from '../services/generationService.js';
import { assertTemplateAllowed, canUseTemplate, getTemplate } from '../services/templates.js';
import { getEffectiveProfile } from '../services/profileService.js';
import { logActivity } from '../services/usageService.js';

export const decksRouter = Router();
decksRouter.use(requireAuth);

const summary = (d: Deck) => ({
  id: d.id, title: d.title, themeId: d.themeId, slideCount: d.slides.length, createdAt: d.createdAt, updatedAt: d.updatedAt,
  firstSlide: d.slides[0] ?? null, brand: d.brand ?? null, shareId: d.shareId ?? null, views: d.views ?? 0,
});

decksRouter.get('/', ah(async (req, res) => {
  res.json(await listDeckSummaries(uid(req)));
}));

decksRouter.get('/:id', ah(async (req, res) => {
  const d = await getOwnedDeck(uid(req), String(req.params.id));
  res.json({ ...d, sourceText: undefined });
}));

decksRouter.post('/', ah(async (req, res) => {
  const title = String(req.body?.title ?? 'Untitled presentation');
  const templateId = req.body?.templateId as string | undefined;
  assertTemplateAllowed(templateId, effectiveLimits(currentUser(req)));
  const tpl = canUseTemplate(uid(req), templateId) ? getTemplate(templateId) : undefined;
  if (templateId && !tpl) throw new AppError(404, 'Template not found.');
  const profile = await getEffectiveProfile(uid(req));
  const slides = tpl ? structuredClone(tpl.slides) : [{ id: '', layout: 'title' as const, title, subtitle: 'Click to edit', blocks: [], speakerNotes: '' }];
  const deck = newDeck(uid(req), tpl ? (templateId?.startsWith('fmt_') ? `${tpl.name} — new` : tpl.name) : title, { themeId: tpl?.themeId ?? 'my-brand', templateId: tpl?.id ?? '' }, slides);
  deck.brand = tpl?.brand ? { ...(brandSnapshot(profile) ?? {}), ...tpl.brand } : brandSnapshot(profile);
  if (tpl?.brand) deck.themeId = 'my-brand';
  await decks().insert(deck as unknown as DeckDoc);
  await logActivity(req, { action: 'presentation.create', target: deck.title, details: { id: deck.id, template: tpl?.id ?? null } });
  res.json(deck);
}));

const SaveBody = z.object({
  title: z.string().max(300).optional(),
  themeId: z.string().max(60).optional(),
  slides: z.array(SlideSchema).max(200).optional(),
  options: GenerateOptionsSchema.partial().optional(),
});
decksRouter.put('/:id', ah(async (req, res) => {
  const d = await getOwnedDeck(uid(req), String(req.params.id));
  const p = SaveBody.safeParse(req.body);
  if (!p.success) throw new AppError(400, `Could not save: ${p.error.issues[0].path.join('.')} ${p.error.issues[0].message}`);
  const patch: Partial<Deck> = { updatedAt: new Date().toISOString() };
  if (p.data.title !== undefined) patch.title = p.data.title;
  if (p.data.themeId !== undefined) patch.themeId = p.data.themeId;
  if (p.data.slides) patch.slides = p.data.slides.map(withId);
  if (p.data.options) patch.options = { ...d.options, ...p.data.options };
  const updated = await decks().update(d.id, patch);
  if (p.data.title !== undefined && p.data.title !== d.title) await logActivity(req, { action: 'presentation.rename', target: p.data.title, details: { id: d.id, from: d.title } });
  res.json({ ok: true, updatedAt: updated?.updatedAt });
}));

decksRouter.delete('/:id', ah(async (req, res) => {
  const d = await getOwnedDeck(uid(req), String(req.params.id));
  await decks().remove(d.id);
  await logActivity(req, { action: 'presentation.delete', target: d.title, details: { id: d.id } });
  res.json({ ok: true });
}));

decksRouter.post('/:id/duplicate', ah(async (req, res) => {
  const d = await getOwnedDeck(uid(req), String(req.params.id));
  const now = new Date().toISOString();
  const copy: Deck = { ...structuredClone(d), id: nanoid(12), title: `${d.title} (copy)`, shareId: null, views: 0, createdAt: now, updatedAt: now };
  copy.slides = copy.slides.map((s) => ({ ...s, id: nanoid(10) }));
  await decks().insert(copy as unknown as DeckDoc);
  await logActivity(req, { action: 'presentation.duplicate', target: copy.title, details: { id: copy.id, from: d.id } });
  res.json(summary(copy));
}));

decksRouter.post('/:id/share', requirePermission('share', 'create share links'), ah(async (req, res) => {
  const d = await getOwnedDeck(uid(req), String(req.params.id));
  const shareId = d.shareId || nanoid(10);
  await decks().update(d.id, { shareId });
  await logActivity(req, { action: 'presentation.share', target: d.title, details: { id: d.id } });
  res.json({ shareId });
}));
decksRouter.delete('/:id/share', ah(async (req, res) => {
  const d = await getOwnedDeck(uid(req), String(req.params.id));
  await decks().update(d.id, { shareId: null });
  res.json({ ok: true });
}));

/* ---------- AI: per-slide actions ---------- */
decksRouter.post('/:id/ai/slide', ah(async (req, res) => {
  const d = await getOwnedDeck(uid(req), String(req.params.id));
  const p = z.object({
    index: z.number().int().min(0),
    action: z.enum(SLIDE_ACTIONS),
    extra: z.string().max(2000).optional(),
    targetLanguage: z.string().max(40).optional(),
    slides: z.array(SlideSchema).optional(), // current unsaved client state
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  if (p.data.slides) d.slides = p.data.slides;
  if (!d.slides[p.data.index]) throw new AppError(400, 'That slide does not exist.');
  res.json(await editSlide(uid(req), d, p.data.index, p.data.action, p.data.extra, p.data.targetLanguage));
}));

/* ---------- AI: global chat → JSON patch ---------- */
decksRouter.post('/:id/ai/chat', ah(async (req, res) => {
  const d = await getOwnedDeck(uid(req), String(req.params.id));
  const p = z.object({
    message: z.string().min(1).max(4000),
    history: z.array(z.object({ role: z.string(), text: z.string() })).max(20).default([]),
    slides: z.array(SlideSchema).optional(),
    title: z.string().optional(),
    themeId: z.string().max(60).optional(),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  if (p.data.slides) d.slides = p.data.slides;
  if (p.data.title) d.title = p.data.title;
  if (p.data.themeId) d.themeId = p.data.themeId;
  const r = await chatEdit(uid(req), d, p.data.message, p.data.history);
  const applied = applyPatch(d.slides, r.patch);
  res.json({ reply: r.reply, patch: r.patch, slides: applied.slides, title: applied.title ?? d.title, themeId: applied.themeId ?? null, provider: r.provider });
}));
