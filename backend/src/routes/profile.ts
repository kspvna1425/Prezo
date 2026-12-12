import { Router } from 'express';
import { z } from 'zod';
import { checkProfileText, brandSnapshot } from '@slidegenie/shared';
import { ah, requireAuth, uid } from '../middleware/auth.js';
import { AppError } from '../utils/logger.js';
import { getProfileDoc, restoreVersion, saveProfile } from '../services/profileService.js';
import { askProfile } from '../services/generationService.js';
import { selectProfileForPrompt } from '../prompts/profileBlock.js';

export const profileRouter = Router();
profileRouter.use(requireAuth);

/** Owner-only. The profile is never included in share links or the frontend bundle. */
profileRouter.get('/', ah(async (req, res) => {
  const d = await getProfileDoc(uid(req));
  const data = d?.data ?? {};
  const text = JSON.stringify(data, null, 2);
  res.json({
    data, text,
    updatedAt: d?.updatedAt ?? null,
    source: d?.source ?? null,
    warnings: checkProfileText(text).warnings,
    brand: brandSnapshot(data),
    size: text.length,
    trimmedWhenSent: selectProfileForPrompt(data, '').trimmed,
    versions: (d?.versions ?? []).map((v) => ({ versionId: v.versionId, savedAt: v.savedAt, note: v.note, size: JSON.stringify(v.data).length })),
  });
}));

profileRouter.post('/validate', ah(async (req, res) => {
  res.json(checkProfileText(String(req.body?.text ?? '')));
}));

const SaveBody = z.object({ text: z.string().max(500_000), source: z.enum(['editor', 'upload', 'form']).default('editor') });
profileRouter.put('/', ah(async (req, res) => {
  const p = SaveBody.safeParse(req.body);
  if (!p.success) throw new AppError(400, 'Please send the profile as JSON text.');
  const { doc, warnings } = await saveProfile(uid(req), p.data.text, p.data.source);
  res.json({ ok: true, updatedAt: doc.updatedAt, warnings, versions: doc.versions.length });
}));

profileRouter.post('/restore/:versionId', ah(async (req, res) => {
  const { doc } = await restoreVersion(uid(req), String(req.params.versionId));
  res.json({ ok: true, data: doc.data });
}));

profileRouter.get('/versions/:versionId', ah(async (req, res) => {
  const d = await getProfileDoc(uid(req));
  const v = d?.versions.find((x) => x.versionId === String(req.params.versionId));
  if (!v) throw new AppError(404, 'Version not found.');
  res.json(v);
}));

profileRouter.get('/download', ah(async (req, res) => {
  const d = await getProfileDoc(uid(req));
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="my_profile.json"');
  res.send(JSON.stringify(d?.data ?? {}, null, 2));
}));

profileRouter.post('/ask', ah(async (req, res) => {
  const q = String(req.body?.question ?? '').trim();
  if (!q) throw new AppError(400, 'Type a question first.');
  res.json(await askProfile(uid(req), q));
}));
