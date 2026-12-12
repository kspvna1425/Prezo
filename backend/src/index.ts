import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import fs from 'node:fs';
import path from 'node:path';
import rateLimit from 'express-rate-limit';
import { config, SERVER_ROOT } from './config.js';
import { closeDb, initDb } from './db/mongo.js';
import { UserModel } from './db/models.js';
import { loadProviderCounters } from './services/providerHealth.js';
import { AppError, logger } from './utils/logger.js';
import { paymentsRouter } from './routes/payments.js';
import { authRouter } from './routes/auth.js';
import { chatbotRouter } from './routes/chatbot.js';
import { adminRouter } from './routes/admin.js';
import { seedProvidersFromEnv } from './services/providerConfigService.js';
import { seedTemplates } from './services/templates.js';
import { countAdmins, createUser, getUserByEmail } from './services/userService.js';
import { profileRouter } from './routes/profile.js';
import { generateRouter } from './routes/generate.js';
import { decksRouter } from './routes/decks.js';
import { miscRouter } from './routes/misc.js';
import { applyLocalProfileTo, getProfileDoc, readLocalProfileFile } from './services/profileService.js';
import { providerStatus } from './ai/aiRouter.js';
import { verifyMailOnStartup } from './services/mailService.js';

async function main() {
  if (config.nodeEnv === 'production' && (config.jwtSecret === 'dev-only-change-me' || config.jwtSecret.length < 32)) {
    throw new Error('Set JWT_SECRET to a long random value (32+ characters) before running in production.');
  }
  await initDb();
  await seedTemplates();
  await seedProvidersFromEnv();
  await loadProviderCounters();
  await bootstrapAdmin();

  readLocalProfileFile();
  // apply my_profile.json to the local user on start (if that user exists and has no profile yet)
  const target = config.localProfileEmail
    ? await getUserByEmail(config.localProfileEmail)
    : await UserModel.findOne({}, { _id: 1 }).sort({ createdAt: 1 }).lean().then((u) => (u ? { id: u._id } : null));
  if (target) {
    const existing = await getProfileDoc(target.id);
    if (!existing || existing.source === 'local-file') await applyLocalProfileTo(target.id);
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
  app.use(cors({ origin: (origin, cb) => {
    const ok = !origin || config.clientOrigin.includes(origin.replace(/\/+$/, '')) || config.clientOrigin.includes('*');
    if (!ok) logger.warn(`CORS: blocked "${origin}". Add it to CLIENT_ORIGIN (comma separated, no trailing slash) if this is your website.`);
    cb(null, ok);
  }, credentials: true }));
  // the raw body is kept only for the Razorpay webhook, whose signature is computed over the exact bytes
  app.use(express.json({ limit: '25mb', verify: (req, _res, buf) => { if ((req as { url?: string }).url?.startsWith('/api/payments/webhook')) (req as unknown as { rawBody: Buffer }).rawBody = Buffer.from(buf); } }));
  app.use(morgan(config.nodeEnv === 'production' ? 'tiny' : 'dev', { skip: (req) => req.url === '/api/health' }));

  const aiLimiter = rateLimit({ windowMs: 60_000, limit: 40, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many AI requests in a minute. Please slow down a little.' } });
  const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, message: { error: 'Too many login attempts. Try again in a few minutes.' } });

  const adminLimiter = rateLimit({ windowMs: 60_000, limit: 120, message: { error: 'Too many requests. Please slow down.' } });
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/admin/login', authLimiter);
  app.use('/api/auth', authRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/chatbot', chatbotRouter);
  app.use('/api/admin', adminLimiter, adminRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/generate', aiLimiter, generateRouter);
  app.use('/api/decks/:id/ai', aiLimiter);
  app.use('/api/decks', decksRouter);
  app.use('/api', miscRouter);

  // Optional: serve the built client from the same server (single-service deploys)
  // Only in production: in development the website is the Vite server (PUBLIC_APP_URL, e.g. http://localhost:5173),
  // so an old frontend/dist build is never shown by mistake — opening the API port sends you to the real site.
  const clientDist = path.resolve(SERVER_ROOT, '../frontend/dist');
  const serveClient = process.env.SERVE_CLIENT === 'true' || (config.nodeEnv === 'production' && process.env.SERVE_CLIENT !== 'false');
  if (serveClient && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  } else if (config.nodeEnv !== 'production') {
    app.get(/^(?!\/api).*/, (req, res) => res.redirect(302, `${config.publicAppUrl.replace(/\/$/, '')}${req.originalUrl}`));
  }

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: err.message, details: err.details });
    const e = err as { type?: string; code?: string; message?: string };
    if (e?.type === 'entity.too.large') return res.status(413).json({ error: 'That is too much content for one request.' });
    if (e?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File is too large (max 25 MB).' });
    logger.error(err);
    res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
  });

  app.listen(config.port, () => {
    logger.info(`PPTStudio API on http://localhost:${config.port}`);
    const ps = providerStatus();
    logger.info(`AI providers: ${ps.map((p) => `${p.label}=${p.configured ? p.model : 'off'}`).join(', ')}`);
    void verifyMailOnStartup();
    if (!ps.some((p) => p.configured)) logger.warn('No AI provider is enabled. Log in as admin → AI Providers to add keys (or set AI_MOCK=true to try the app offline).');
  });

  const shutdown = () => { closeDb().finally(() => process.exit(0)); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

/** First start: create the administrator from ADMIN_EMAIL / ADMIN_PASSWORD when no admin exists yet. */
async function bootstrapAdmin() {
  if ((await countAdmins(false)) > 0) return;
  const { email, password, passwordHash, name } = config.bootstrapAdmin;
  if (passwordHash && !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(passwordHash)) throw new Error('ADMIN_PASSWORD_HASH is not a bcrypt hash. Create one with: npm run hash-password');
  if (!email || (!password && !passwordHash)) {
    logger.warn('No administrator account exists. Set ADMIN_EMAIL and ADMIN_PASSWORD_HASH (or ADMIN_PASSWORD) in backend/.env and restart, or run: npm run create-admin');
    return;
  }
  const existing = await getUserByEmail(email);
  if (existing) {
    await UserModel.updateOne({ _id: existing.id }, { $set: { role: 'admin', status: 'active' } });
    logger.info(`Administrator: promoted an existing account to admin.`);
    return;
  }
  if (!passwordHash && password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters.');
  await createUser({ email, name, role: 'admin', plan: 'business', signupSource: 'bootstrap', ...(passwordHash ? { passwordHash } : { password }) });
  logger.info(`Administrator account created${passwordHash ? ' from ADMIN_PASSWORD_HASH' : ''}. You can now remove ADMIN_PASSWORD / ADMIN_PASSWORD_HASH from the environment.`);
}

main().catch((e) => { logger.error('Fatal startup error', e); process.exit(1); });
