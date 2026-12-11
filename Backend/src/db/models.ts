/**
 * Mongoose schemas and models. Every collection the app uses is defined here.
 * Ids are short strings (nanoid) rather than ObjectIds so existing links (/editor/:id, /p/:shareId) keep working.
 */
import mongoose, { Schema } from 'mongoose';

const { Mixed } = Schema.Types;
const opts = { versionKey: false as const, minimize: false };

/* ───────────── Users (admins + users; `role` separates them) ───────────── */
export const USER_STATUSES = ['active', 'inactive', 'suspended'] as const;
export const PLAN_IDS = ['free', 'go', 'plus', 'pro', 'business'] as const;

const UserSchema = new Schema({
  _id: { type: String, required: true },
  /**
   * The email is never stored in plain text:
   *  - emailHash: HMAC-SHA256 of the lower-cased email (keyed, not reversible) → login and "does it exist" lookups
   *  - emailEncrypted: AES-256-GCM → decrypted on the server only, to show the address in the app / admin panel
   * `email` is a legacy field, emptied by the start-up migration (db/migrations.ts).
   */
  emailHash: { type: String },
  emailEncrypted: { type: String },
  email: { type: String },
  /** Mobile number with country code ("+91 9876543210"), AES-256-GCM encrypted like the email. null = not given yet. */
  mobileEncrypted: { type: String, default: null },
  name: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true },           // bcrypt, never the plain password
  role: { type: String, enum: ['admin', 'user'], default: 'user', index: true },
  status: { type: String, enum: USER_STATUSES, default: 'active', index: true },
  statusReason: { type: String, default: '' },              // shown to a suspended user
  permissions: {
    export: { type: Boolean, default: true },
    share: { type: Boolean, default: true },
    uploadFiles: { type: Boolean, default: true },
    importUrl: { type: Boolean, default: true },
    dailyGenerations: { type: Number, default: null },     // per-user override of the plan's presentations per period; null = the plan's limit
    dailyAiRequests: { type: Number, default: null },
  },
  plan: {
    id: { type: String, enum: PLAN_IDS, default: 'free' },
    startedAt: { type: Date, default: () => new Date() },
    expiresAt: { type: Date, default: null },               // null = no end date
  },
  /** Presentations generated in the current plan period (reset when a new period starts). */
  planUsage: {
    periodStart: { type: Date, default: null },
    decks: { type: Number, default: 0 },
  },
  /** Running totals; per-day and per-provider numbers come from the usage_logs collection. */
  usage: {
    aiRequests: { type: Number, default: 0 },
    aiFailures: { type: Number, default: 0 },
    generations: { type: Number, default: 0 },
    lastRequestAt: { type: Date, default: null },
  },
  /** AI providers this user may use. priority 0 = primary, 1.. = fallbacks. */
  aiProviders: [{ _id: false, providerId: String, priority: Number }],
  /**
   * The user's OWN API keys (set by the admin), one per provider. Used only for this user, before the shared keys.
   * Encrypted with AES-256-GCM; never sent to any browser (the admin sees the last 4 characters).
   */
  apiKeys: [{
    _id: false,
    providerId: { type: String, required: true },
    keyEncrypted: { type: String, required: true },
    keyLast4: String,
    model: { type: String, default: '' },              // '' = the provider's shared model
    dailyLimit: { type: Number, default: null },        // requests per day on this key (null = no cap)
    rpmLimit: { type: Number, default: null },          // requests per minute on this key (null = no cap)
    enabled: { type: Boolean, default: true },
    lastTestAt: { type: Date, default: null },
    lastTestOk: { type: Boolean, default: null },
    lastTestMessage: { type: String, default: null },
    updatedAt: { type: Date, default: () => new Date() },
  }],
  /** When the user's own key is missing, capped or failing, may the shared (admin) keys be used? */
  useSharedKeys: { type: Boolean, default: true },
  notes: { type: String, default: '' },
  signupSource: { type: String, enum: ['signup', 'admin', 'bootstrap', 'import'], default: 'admin' },
  mustChangePassword: { type: Boolean, default: false },  // set by the admin (new account / reset): change it at the next sign-in
  setupTokenHash: { type: String, default: null },          // SHA-256 of the one-time "set your password" link token (never the token)
  setupTokenExpires: { type: Date, default: null },
  tokenVersion: { type: Number, default: 0 },               // bump to sign the user out everywhere
  /** Self sign-ups must confirm their email with a 6-digit code before they can use the free trial.
   *  Missing on older accounts = verified (only the sign-up sets it to false). */
  emailVerified: { type: Boolean, default: true },
  otpHash: { type: String, default: null },                 // SHA-256 of the current email code (never the code itself)
  otpExpires: { type: Date, default: null },
  otpAttempts: { type: Number, default: 0 },                // wrong guesses for the current code
  otpSentAt: { type: Date, default: null },                 // for the resend cool-down
  // "Forgot password": a 6-digit code emailed to the user (only its SHA-256 is stored)
  resetHash: { type: String, default: null },
  resetExpires: { type: Date, default: null },
  resetAttempts: { type: Number, default: 0 },
  resetSentAt: { type: Date, default: null },
  lastLoginAt: { type: Date, default: null },
}, { ...opts, timestamps: true, collection: 'users' });
UserSchema.index({ emailHash: 1 }, { unique: true, partialFilterExpression: { emailHash: { $type: 'string' } } });
UserSchema.index({ createdAt: -1 });

/* ───────────── AI provider configuration (admin-managed; keys encrypted) ───────────── */
const ApiConfigSchema = new Schema({
  _id: { type: String, required: true },                    // 'openrouter' | 'gemini' | 'groq'
  label: String,
  sortOrder: Number,
  defaultModel: String,
  defaultBaseUrl: String,
  apiKeyEncrypted: { type: String, default: null },          // AES-256-GCM; never sent to a browser
  apiKeyLast4: { type: String, default: null },
  model: String,
  baseUrl: { type: String, default: null },
  enabled: { type: Boolean, default: false },
  dailyLimit: { type: Number, default: null },               // requests per day we allow ourselves (null = no cap)
  rpmLimit: { type: Number, default: null },                 // requests per minute (null = no cap)
  lastTestAt: { type: Date, default: null },
  lastTestOk: { type: Boolean, default: null },
  lastTestMessage: { type: String, default: null },
  updatedBy: { type: String, default: null },
}, { ...opts, timestamps: true, collection: 'api_configurations' });

/* ───────────── App-wide settings (one document, _id 'global') ───────────── */
const SettingsSchema = new Schema({
  _id: { type: String, default: 'global' },
  routingStrategy: { type: String, enum: ['balanced', 'priority'], default: 'balanced' },
  allowSignup: { type: Boolean, default: true },
  defaultPlan: { type: String, enum: PLAN_IDS, default: 'free' },
}, { ...opts, timestamps: true, collection: 'settings' });

/* ───────────── Templates ───────────── */
const TemplateSchema = new Schema({
  _id: String, name: String, category: String, description: String, emoji: String, themeId: String,
  styleGuide: String, slides: { type: [Mixed], default: [] }, sortOrder: Number, isActive: { type: Boolean, default: true },
  /** Custom formats saved from a presentation (built-in templates leave these empty). */
  custom: { type: Boolean, default: false, index: true },
  ownerId: { type: String, default: null },
  ownerName: { type: String, default: '' },
  shared: { type: Boolean, default: false },              // admin formats only: visible to every client
  brand: { type: Mixed, default: null },                   // colours + fonts of an uploaded PowerPoint / a My-Brand deck
  source: { type: String, default: 'deck' },               // 'deck' (saved from a presentation) | 'upload' (PowerPoint file)
  createdAt: { type: Date, default: () => new Date() },
}, { ...opts, collection: 'templates' });

/* ───────────── Presentations (slides embedded, in order) ───────────── */
const PresentationSchema = new Schema({
  _id: { type: String, required: true },
  userId: { type: String, required: true },
  title: { type: String, required: true },
  themeId: String,
  templateId: { type: String, default: null },
  options: { type: Mixed, default: {} },
  analysis: { type: Mixed, default: null },
  outline: { type: [Mixed], default: [] },
  brand: { type: Mixed, default: null },
  sourceText: { type: String, default: null },
  shareId: { type: String, default: null },
  views: { type: Number, default: 0 },
  providerLog: { type: [Mixed], default: [] },
  slides: { type: [Mixed], default: [] },
  createdAt: { type: Date, default: () => new Date() },
  updatedAt: { type: Date, default: () => new Date() },
}, { ...opts, collection: 'presentations' });
PresentationSchema.index({ userId: 1, updatedAt: -1 });
PresentationSchema.index({ shareId: 1 }, { unique: true, partialFilterExpression: { shareId: { $type: 'string' } } });
PresentationSchema.index({ createdAt: -1 });

/* ───────────── Personal data profile (one per user) ───────────── */
const ProfileSchema = new Schema({
  _id: String, // = userId
  data: { type: Mixed, default: {} },
  versions: { type: [Mixed], default: [] },
  source: { type: String, default: 'editor' },
  updatedAt: { type: Date, default: () => new Date() },
}, { ...opts, collection: 'profiles' });

/* ───────────── Logs ───────────── */
const UsageLogSchema = new Schema({
  userId: { type: String, default: null },
  providerId: { type: String, required: true },
  model: { type: String, default: '' },
  task: String,
  success: Boolean,
  latencyMs: { type: Number, default: null },
  error: { type: String, default: null },
  /** rate_limit | timeout | auth | server | invalid_output | network | other */
  errorKind: { type: String, default: null },
  /** 'personal' = the user's own key, 'shared' = the admin's key for everyone */
  keySource: { type: String, default: 'shared' },
  createdAt: { type: Date, default: () => new Date() },
}, { ...opts, collection: 'usage_logs' });
UsageLogSchema.index({ createdAt: -1 });
UsageLogSchema.index({ userId: 1, createdAt: -1 });
UsageLogSchema.index({ providerId: 1, createdAt: -1 });

const ActivityLogSchema = new Schema({
  userId: { type: String, default: null },
  actorEmail: { type: String, default: '' },
  action: { type: String, required: true },
  actorEmailHash: { type: String, default: null },          // HMAC of actorEmail (actorEmail itself is stored encrypted)
  target: { type: String, default: '' },
  targetHash: { type: String, default: null },              // set when the target is an email (then target is encrypted)
  details: { type: Mixed, default: {} },
  ip: { type: String, default: '' },
  createdAt: { type: Date, default: () => new Date() },
}, { ...opts, collection: 'activity_logs' });
ActivityLogSchema.index({ createdAt: -1 });
ActivityLogSchema.index({ userId: 1, action: 1, createdAt: -1 });

const ContactRequestSchema = new Schema({
  name: String,
  /** Legacy (older requests only): plain email. New requests leave this empty and use emailEncrypted. */
  email: { type: String, default: '' },
  emailEncrypted: { type: String, default: null },          // AES-256-GCM (own key), decrypted only for the admin
  emailHash: { type: String, default: null, index: true },   // HMAC-SHA256, for lookups without the plain email
  mobileEncrypted: { type: String, default: null },          // "+91 9876543210", encrypted; decrypted only for the admin
  subject: { type: String, default: '' },
  message: String,
  source: { type: String, default: 'website' },              // 'website' (Contact Us) | 'help' (contact-admin page) | 'plan' (plan request) | 'signup' (new client account)
  planId: { type: String, default: null },                   // plan requests: the plan the client chose
  emailNotified: { type: Boolean, default: false },          // the Brevo notification was accepted
  status: { type: String, enum: ['open', 'resolved'], default: 'open' },
  /** What the admin did: emailed replies and accounts created for this request. */
  replies: { type: [Mixed], default: [] },
  ip: { type: String, default: '' },
  createdAt: { type: Date, default: () => new Date() },
}, { ...opts, collection: 'contact_requests' });

export const UserModel = mongoose.model('User', UserSchema);
export const ApiConfigModel = mongoose.model('ApiConfiguration', ApiConfigSchema);
export const SettingsModel = mongoose.model('Settings', SettingsSchema);
export const TemplateModel = mongoose.model('Template', TemplateSchema);
export const PresentationModel = mongoose.model('Presentation', PresentationSchema);
export const ProfileModel = mongoose.model('Profile', ProfileSchema);
export const UsageLogModel = mongoose.model('UsageLog', UsageLogSchema);
export const ActivityLogModel = mongoose.model('ActivityLog', ActivityLogSchema);
export const ContactRequestModel = mongoose.model('ContactRequest', ContactRequestSchema);

/**
 * A sign-up that has not entered its email code yet. It is NOT an account: nobody can log in with it, and the
 * real user is created only when the right code is entered. MongoDB deletes it by itself 24 hours after the last
 * code was sent (TTL index on expiresAt). Personal data is stored like on users: hashed email for lookups,
 * encrypted email and mobile, bcrypt password hash, SHA-256 of the code.
 */
const PendingSignupSchema = new Schema({
  _id: { type: String, required: true },                     // = emailHash (one pending sign-up per email)
  emailEncrypted: { type: String, required: true },
  name: { type: String, required: true },
  passwordHash: { type: String, required: true },
  mobileEncrypted: { type: String, default: null },
  otpHash: { type: String, required: true },
  otpExpires: { type: Date, required: true },
  otpAttempts: { type: Number, default: 0 },
  otpSentAt: { type: Date, required: true },
  ip: { type: String, default: '' },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, versionKey: false });
PendingSignupSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const PendingSignupModel = mongoose.model('PendingSignup', PendingSignupSchema);

/** A Razorpay payment for a paid plan. Created with the order; marked paid once the signature is verified. */
const PaymentSchema = new Schema({
  _id: { type: String, required: true },                     // Razorpay order id (order_...)
  userId: { type: String, required: true, index: true },
  planId: { type: String, enum: PLAN_IDS, required: true },
  amount: { type: Number, required: true },                  // in paise (₹1 = 100)
  currency: { type: String, default: 'INR' },
  status: { type: String, enum: ['created', 'paid', 'failed'], default: 'created', index: true },
  paymentId: { type: String, default: null },                // pay_...
  method: { type: String, default: '' },
  failReason: { type: String, default: '' },
  paidAt: { type: Date, default: null, index: true },
  planExpiresAt: { type: Date, default: null },              // the plan's end date after this payment
  emailed: { type: Boolean, default: false },
}, { timestamps: true, versionKey: false });
export const PaymentModel = mongoose.model('Payment', PaymentSchema);

/** A 6-digit code that proves the sender owns the email before a contact message is accepted. Deleted after 30 minutes. */
const ContactCodeSchema = new Schema({
  _id: { type: String, required: true },                     // = emailHash
  otpHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, required: true },
  verifiedUntil: { type: Date, default: null },              // after the right code: messages allowed until this time
  expiresAt: { type: Date, required: true },
}, { versionKey: false });
ContactCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const ContactCodeModel = mongoose.model('ContactCode', ContactCodeSchema);

export async function ensureIndexes() {
  await Promise.all([UserModel, ApiConfigModel, SettingsModel, TemplateModel, PresentationModel, ProfileModel,
    UsageLogModel, ActivityLogModel, ContactRequestModel, PendingSignupModel, PaymentModel, ContactCodeModel].map((m) => m.createIndexes()));
}
