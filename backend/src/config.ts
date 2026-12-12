import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// works for both src/ (tsx) and dist/ (built)
export const SERVER_ROOT = path.resolve(here, '..');
export const DATA_DIR = process.env.DATA_DIR || path.join(SERVER_ROOT, 'data');

const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);
/** An optional base-URL override: only a real http(s) address counts (a key pasted here by mistake is ignored). */
const url = (v: string | undefined) => { const t = (v || '').trim().replace(/\/+$/, ''); return /^https?:\/\//i.test(t) ? t : ''; };
/** Brevo SMTP keys start with "xsmtpsib-". Brevo's UI often copies only the part after it, which then fails
 *  with "535 Authentication failed", so the prefix is added when it is missing. */
const smtpKey = (v: string | undefined) => {
  const k = (v || '').trim();
  return /^[0-9a-f]{64}-[A-Za-z0-9]+$/.test(k) ? `xsmtpsib-${k}` : k;
};

export const config = {
  port: num(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
  publicAppUrl: process.env.PUBLIC_APP_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me',
  /** Key used to encrypt AI provider API keys at rest (AES-256-GCM). Falls back to JWT_SECRET. */
  encryptionKey: process.env.ENCRYPTION_KEY || process.env.JWT_SECRET || 'dev-only-change-me',
  db: {
    /** MongoDB connection string (Atlas or your own server). Empty = a local MongoDB started by the app
     *  itself, stored in server/data/mongodb (development only). */
    uri: process.env.MONGODB_URI || '',
    embeddedDir: process.env.EMBEDDED_DB_DIR || '',
    embeddedPort: num(process.env.EMBEDDED_DB_PORT, 27027),
  },
  /** Public sign-up at /signup. The admin can also switch it off in Admin → Settings. */
  allowSignup: process.env.ALLOW_SIGNUP !== 'false',
  /** First admin account, created on start-up when no admin exists yet. */
  bootstrapAdmin: {
    email: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD || '',
    /** Preferred over ADMIN_PASSWORD: a bcrypt hash (npm run hash-password), so the real password is never in the env. */
    passwordHash: (process.env.ADMIN_PASSWORD_HASH || '').trim().replace(/^['"]|['"]$/g, ''),
    name: process.env.ADMIN_NAME || 'Administrator',
  },
  contactAdminEmail: process.env.CONTACT_ADMIN_EMAIL || '',
  /** Razorpay online payments for paid plans. Without the two keys the website falls back to "request a plan".
   *  RAZORPAY_WEBHOOK_SECRET is optional (a backup that activates plans even if the browser closes after paying). */
  razorpay: {
    keyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
    keySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
    webhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  },
  localProfileEmail: process.env.LOCAL_PROFILE_EMAIL || '',

  /** AI provider settings. Keys/models here are only the INITIAL values: on first start they are copied
   *  (encrypted) into the database, after which the admin manages them in Admin → AI Providers. */
  ai: {
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 45_000),
    mock: process.env.AI_MOCK === 'true',
    debugPrompts: process.env.AI_DEBUG_PROMPTS === 'true',
    groq: {
      key: process.env.GROQ_API_KEY || '',
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      baseUrl: url(process.env.GROQ_BASE_URL) || 'https://api.groq.com/openai/v1',
    },
    gemini: {
      key: process.env.GEMINI_API_KEY || '',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      baseUrl: url(process.env.GEMINI_BASE_URL) || 'https://generativelanguage.googleapis.com/v1beta',
    },
    openrouter: {
      key: process.env.OPENROUTER_API_KEY || '',
      model: process.env.OPENROUTER_MODEL || 'google/gemma-4-31b-it:free',
      baseUrl: url(process.env.OPENROUTER_BASE_URL) || 'https://openrouter.ai/api/v1',
    },
  },
  images: {
    unsplashKey: process.env.UNSPLASH_ACCESS_KEY || '',
    /** Openverse (openly-licensed images, no key needed) is used when Unsplash has no results. */
    openverse: process.env.OPENVERSE_ENABLED !== 'false',
    aiProvider: process.env.AI_IMAGE_PROVIDER || '', // e.g. "pollinations"; empty = stock fallback
  },
  profile: {
    fullSendLimit: num(process.env.PROFILE_FULL_SEND_CHARS, 6000),
    maxVersions: 10,
  },
  /** Website chatbot (Groq). Its own key, separate from the slide-generation keys. Server-side only. */
  chatbot: {
    key: (process.env.CHATBOT_API_KEY || '').trim(),
    model: (process.env.CHATBOT_MODEL || 'openai/gpt-oss-20b').trim(),
    baseUrl: url(process.env.CHATBOT_BASE_URL) || 'https://api.groq.com/openai/v1',
  },
  /** Brevo SMTP (contact-form + sign-up notifications). Server-side only: never sent to a browser.
   *  Uses the 5 SMTP_* variables: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM. */
  brevo: {
    host: (process.env.SMTP_HOST || 'smtp-relay.brevo.com').trim(),
    port: num(process.env.SMTP_PORT, 587),
    user: (process.env.SMTP_USER || '').trim(),
    key: smtpKey(process.env.SMTP_PASS),
    fromEmail: (process.env.SMTP_FROM || '').trim(),
    fromName: 'PPTStudio',
    /** Notifications go to CONTACT_ADMIN_EMAIL, else to the SMTP_FROM address itself. */
    adminNotifyEmail: (process.env.CONTACT_ADMIN_EMAIL || process.env.SMTP_FROM || '').trim(),
  },
};
export type Config = typeof config;
