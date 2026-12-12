import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { ActivityLogModel, ContactRequestModel, PresentationModel, ProfileModel, TemplateModel, UsageLogModel, UserModel, USER_STATUSES } from '../db/models.js';
import { forgetFormatsOf } from './templates.js';
import { iso } from '../db/mongo.js';
import { AppError } from '../utils/logger.js';
import { decryptPII, decryptSecret, emailLookupHash, encryptPII, encryptSecret, last4 } from '../utils/crypto.js';

/** The stored form of an email: a keyed hash for lookups and an encrypted copy for display. Never plain text. */
export const emailFields = (email: string) => {
  const e = email.trim().toLowerCase();
  return { emailHash: emailLookupHash(e), emailEncrypted: encryptPII(e) };
};
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export const storedEmail = (r: any): string => (r?.emailEncrypted ? decryptPII(r.emailEncrypted) : r?.email ?? '');
import { PLANS, type PlanId } from './plans.js';

export const PROVIDER_IDS = ['openrouter', 'gemini', 'groq'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];
export type Role = 'admin' | 'user';
export type UserStatus = (typeof USER_STATUSES)[number];

const limit = z.number().int().min(1).max(1_000_000).nullable();
export const PermissionsSchema = z.object({
  export: z.boolean().default(true),          // download PPTX / PDF / PNG
  share: z.boolean().default(true),           // create public read-only links
  uploadFiles: z.boolean().default(true),     // build decks from PDF / DOCX / PPTX
  importUrl: z.boolean().default(true),       // build decks from a web link
  dailyGenerations: limit.default(null),      // per-user override; null = use the plan's limit
  dailyAiRequests: limit.default(null),
});
export type Permissions = z.infer<typeof PermissionsSchema>;
export const defaultPermissions = (): Permissions => PermissionsSchema.parse({});

export interface Plan { id: PlanId; startedAt: string; expiresAt: string | null }
export interface PlanUsage { periodStart: string | null; decks: number }
export interface UsageTotals { aiRequests: number; aiFailures: number; generations: number; lastRequestAt: string | null }
/** What the admin UI may see about a user's own API key — never the key itself. */
export interface UserApiKeyInfo {
  providerId: ProviderId; hasKey: boolean; keyLast4: string | null; model: string; dailyLimit: number | null; rpmLimit: number | null;
  enabled: boolean; lastTestAt: string | null; lastTestOk: boolean | null; lastTestMessage: string | null; updatedAt: string | null;
}
/** Server-only: the decrypted key, used by the AI router for this user's requests. */
export interface UserApiKeySecret { providerId: ProviderId; key: string; model: string; dailyLimit: number | null; rpmLimit: number | null }

export interface User {
  id: string; email: string; name: string; role: Role; status: UserStatus; statusReason: string; isActive: boolean;
  apiKeys: UserApiKeyInfo[]; useSharedKeys: boolean;
  permissions: Permissions; plan: Plan; planUsage: PlanUsage; usage: UsageTotals; notes: string; tokenVersion: number; signupSource: string; mustChangePassword: boolean;
  /** false only for a self sign-up that has not entered the emailed code yet. */
  emailVerified: boolean;
  /** "+91 9876543210", or '' when not given yet (stored encrypted). */
  mobile: string;
  lastLoginAt: string | null; createdAt: string; updatedAt: string;
}
export interface Assignment { providerId: ProviderId; priority: number }

/* eslint-disable @typescript-eslint/no-explicit-any */
const toKeyInfo = (k: any): UserApiKeyInfo => ({
  providerId: k.providerId, hasKey: !!k.keyEncrypted, keyLast4: k.keyLast4 ?? null, model: k.model ?? '',
  dailyLimit: k.dailyLimit ?? null, rpmLimit: k.rpmLimit ?? null, enabled: k.enabled !== false,
  lastTestAt: k.lastTestAt ? iso(k.lastTestAt) : null, lastTestOk: k.lastTestOk ?? null, lastTestMessage: k.lastTestMessage ?? null,
  updatedAt: k.updatedAt ? iso(k.updatedAt) : null,
});
const toUser = (r: any): User => ({
  id: r._id, email: storedEmail(r), name: r.name, role: r.role, status: r.status ?? 'active', statusReason: r.statusReason ?? '',
  apiKeys: (r.apiKeys ?? []).filter((k: any) => PROVIDER_IDS.includes(k.providerId)).map(toKeyInfo),
  useSharedKeys: r.useSharedKeys !== false,
  isActive: (r.status ?? 'active') === 'active',
  permissions: PermissionsSchema.parse(r.permissions ?? {}),
  plan: { id: PLANS[r.plan?.id as PlanId] ? r.plan.id : 'free', startedAt: iso(r.plan?.startedAt ?? r.createdAt), expiresAt: r.plan?.expiresAt ? iso(r.plan.expiresAt) : null },
  planUsage: { periodStart: r.planUsage?.periodStart ? iso(r.planUsage.periodStart) : null, decks: r.planUsage?.decks ?? 0 },
  usage: {
    aiRequests: r.usage?.aiRequests ?? 0, aiFailures: r.usage?.aiFailures ?? 0, generations: r.usage?.generations ?? 0,
    lastRequestAt: r.usage?.lastRequestAt ? iso(r.usage.lastRequestAt) : null,
  },
  notes: r.notes ?? '', tokenVersion: r.tokenVersion ?? 0, mustChangePassword: !!r.mustChangePassword, signupSource: r.signupSource ?? 'admin', emailVerified: r.emailVerified !== false,
  mobile: r.mobileEncrypted ? decryptPII(r.mobileEncrypted) : '',
  lastLoginAt: r.lastLoginAt ? iso(r.lastLoginAt) : null, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt),
});
/* eslint-enable @typescript-eslint/no-explicit-any */

/** What the API returns about a user — never the password hash. */
export const publicUser = (u: User) => ({
  id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, isActive: u.isActive,
  permissions: u.permissions, plan: u.plan, createdAt: u.createdAt, mustChangePassword: u.mustChangePassword, emailVerified: u.emailVerified,
  mobile: u.mobile,
});

/** The plan's limits with the user's own overrides applied. Admins have no limits. An expired plan falls back to Free. */
export interface Limits {
  planId: PlanId; planLabel: string;
  /** Presentations allowed in the current period (null = unlimited, e.g. admins). */
  deckLimit: number | null;
  decksUsed: number;
  period: 'trial' | 'term' | 'none';
  /** Most slides in one AI presentation (null = no cap). */
  maxSlides: number | null;
  /** May use the advanced premium templates (Business plan). */
  advancedTemplates: boolean;
  /** May use the premium template library (any active paid plan). Free trial users get the basic templates only. */
  premiumTemplates: boolean;
  periodStart: string | null; periodEnd: string | null;
  /** The free trial is over (or a paid plan ran out): no new AI presentations until a plan is activated. */
  trialEnded: boolean;
  dailyAiRequests: number | null;
  /** Old name kept for older screens: same as deckLimit. */
  dailyGenerations: number | null;
}
const DAY = 86_400_000;

/** The plan's limits for the current period, with the user's own overrides applied. Admins have no limits.
 *  An expired paid plan falls back to Free, whose 10-day trial counts from the account's creation. */
export function effectiveLimits(u: User): Limits {
  if (u.role === 'admin') {
    return { planId: u.plan.id, planLabel: 'Admin', deckLimit: null, decksUsed: 0, period: 'none', maxSlides: null, advancedTemplates: true, premiumTemplates: true, periodStart: null, periodEnd: null, trialEnded: false, dailyAiRequests: null, dailyGenerations: null };
  }
  const now = Date.now();
  const cur = PLANS[u.plan.id] ?? PLANS.free;
  // a paid plan ends on its expiry date; older activations without one end after the plan's term
  const ends = u.plan.expiresAt ? new Date(u.plan.expiresAt).getTime()
    : cur.period === 'term' ? new Date(u.plan.startedAt).getTime() + cur.days * DAY : null;
  const expired = ends != null && ends < now;
  const planId: PlanId = expired ? 'free' : u.plan.id;
  const plan = PLANS[planId] ?? PLANS.free;
  const anchor = new Date(planId === 'free' && (expired || u.plan.id !== 'free') ? u.createdAt : u.plan.startedAt).getTime();
  let start = anchor;
  if (plan.period === 'term') start = anchor + Math.max(0, Math.floor((now - anchor) / (plan.days * DAY))) * plan.days * DAY;
  const end = start + plan.days * DAY;
  const trialEnded = plan.period === 'trial' && now >= end;
  const used = u.planUsage.periodStart && Math.abs(new Date(u.planUsage.periodStart).getTime() - start) < 1000 ? u.planUsage.decks : 0;
  const deckLimit = u.permissions.dailyGenerations ?? plan.decks;
  return {
    planId, planLabel: plan.label, deckLimit, decksUsed: used, period: plan.period, maxSlides: plan.maxSlides, advancedTemplates: !!plan.advancedTemplates, premiumTemplates: plan.price > 0,
    periodStart: new Date(start).toISOString(), periodEnd: new Date(end).toISOString(), trialEnded,
    dailyAiRequests: u.permissions.dailyAiRequests ?? null, dailyGenerations: deckLimit,
  };
}

/** Counts one AI presentation in the user's current plan period (starting a new count when the period changed). */
export async function countDeck(u: User) {
  const lim = effectiveLimits(u);
  if (!lim.periodStart) return;
  const start = new Date(lim.periodStart);
  const r = await UserModel.updateOne({ _id: u.id, 'planUsage.periodStart': start }, { $inc: { 'planUsage.decks': 1 } });
  if (!r.matchedCount) await UserModel.updateOne({ _id: u.id }, { $set: { planUsage: { periodStart: start, decks: 1 } } });
}

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
let dummyHash: string | undefined;

export async function getUserById(id: string): Promise<User | null> {
  const r = await UserModel.findById(id).lean();
  return r ? toUser(r) : null;
}
export async function getUserByEmail(email: string): Promise<(User & { passwordHash: string }) | null> {
  const r = await UserModel.findOne({ emailHash: emailLookupHash(email) }).lean();
  return r ? { ...toUser(r), passwordHash: r.passwordHash } : null;
}

export function statusMessage(u: Pick<User, 'status' | 'statusReason'>) {
  if (u.status === 'suspended') return `Your account is suspended${u.statusReason ? `: ${u.statusReason}` : ''}. Please contact support.`;
  return 'Your account is deactivated. Please contact your administrator.';
}

export async function verifyLogin(email: string, password: string): Promise<User> {
  const u = await getUserByEmail(email);
  // compare against a dummy hash when the user is missing, so timing does not reveal which emails exist
  dummyHash ??= await bcrypt.hash('not-a-real-password', 12);
  const ok = await bcrypt.compare(password, u?.passwordHash ?? dummyHash);
  if (!u || !ok) throw new AppError(401, 'Wrong email or password.');
  if (!u.isActive) throw new AppError(403, statusMessage(u));
  return u;
}
/**
 * A paid plan bought online. Buying the plan that is already running adds its term after the current end date
 * (a renewal); any other plan starts today. Returns the updated user.
 */
export async function applyPurchasedPlan(id: string, planId: PlanId): Promise<User> {
  const u = await getUserById(id);
  if (!u) throw new AppError(404, 'User not found.');
  const pl = PLANS[planId];
  const now = Date.now();
  const curEnd = u.plan.expiresAt ? new Date(u.plan.expiresAt).getTime() : 0;
  const renew = u.plan.id === planId && curEnd > now;
  const set: Record<string, unknown> = renew
    ? { 'plan.expiresAt': new Date(curEnd + pl.days * DAY) }
    : { 'plan.id': planId, 'plan.startedAt': new Date(now), 'plan.expiresAt': new Date(now + pl.days * DAY) };
  await UserModel.updateOne({ _id: id }, { $set: set });
  return (await getUserById(id))!;
}

/** Saves a (checked, formatted) mobile number on the account. */
export const setUserMobile = (id: string, mobile: string) => UserModel.updateOne({ _id: id }, { $set: { mobileEncrypted: encryptPII(mobile) } });
export const touchLogin = (id: string) => UserModel.updateOne({ _id: id }, { $set: { lastLoginAt: new Date() } });

function cleanAssignments(list: Assignment[]) {
  const seen = new Set<string>();
  return [...list].sort((a, b) => a.priority - b.priority)
    .filter((a) => PROVIDER_IDS.includes(a.providerId) && !seen.has(a.providerId) && seen.add(a.providerId))
    .map((a, i) => ({ providerId: a.providerId, priority: i }));
}

export async function createUser(input: {
  email: string; name: string; password?: string; passwordHash?: string; mustChangePassword?: boolean; role?: Role; status?: UserStatus; isActive?: boolean;
  permissions?: Partial<Permissions>; notes?: string; assignments?: Assignment[]; plan?: PlanId;
  signupSource?: 'signup' | 'admin' | 'bootstrap'; useSharedKeys?: boolean; emailVerified?: boolean;
  /** Already checked and formatted ("+91 9876543210"). */
  mobile?: string | null;
}): Promise<User> {
  const email = input.email.trim().toLowerCase();
  if (await UserModel.exists({ emailHash: emailLookupHash(email) })) throw new AppError(409, 'An account with this email already exists.');
  const id = nanoid(12);
  try {
    await UserModel.create({
      _id: id, ...emailFields(email), name: input.name.trim() || email.split('@')[0], passwordHash: input.passwordHash ?? await hashPassword(input.password ?? crypto.randomBytes(24).toString('base64url')),
      mustChangePassword: !!input.mustChangePassword,
      role: input.role ?? 'user',
      status: input.status ?? (input.isActive === false ? 'inactive' : 'active'),
      permissions: PermissionsSchema.parse(input.permissions ?? {}),
      plan: { id: input.plan ?? 'free', startedAt: new Date(), expiresAt: null },
      aiProviders: cleanAssignments(input.assignments ?? []),
      notes: input.notes ?? '', signupSource: input.signupSource ?? 'admin', useSharedKeys: input.useSharedKeys ?? true,
      emailVerified: input.emailVerified ?? true,
      mobileEncrypted: input.mobile ? encryptPII(input.mobile) : null,
    });
  } catch (e) {
    // two sign-ups racing with the same email: the unique index decides
    if ((e as { code?: number }).code === 11000) throw new AppError(409, 'An account with this email already exists.');
    throw e;
  }
  return (await getUserById(id))!;
}

export async function updateUser(id: string, patch: {
  email?: string; name?: string; role?: Role; status?: UserStatus; statusReason?: string; isActive?: boolean;
  permissions?: Partial<Permissions>; notes?: string; assignments?: Assignment[];
  plan?: PlanId; planExpiresAt?: string | null; useSharedKeys?: boolean;
  /** Checked and formatted mobile number; null removes it; undefined leaves it as it is. */
  mobile?: string | null;
}): Promise<User> {
  const u = await getUserById(id);
  if (!u) throw new AppError(404, 'User not found.');
  const email = patch.email?.trim().toLowerCase();
  if (email && email !== u.email && (await UserModel.exists({ emailHash: emailLookupHash(email), _id: { $ne: id } }))) {
    throw new AppError(409, 'Another user already has this email.');
  }
  const status: UserStatus = patch.status ?? (patch.isActive === undefined ? u.status : patch.isActive ? 'active' : 'inactive');
  // deactivating / suspending, or changing role, signs the user out of every device
  const bump = (status !== 'active' && u.status === 'active') || (patch.role && patch.role !== u.role) ? 1 : 0;
  const set: Record<string, unknown> = {
    ...(email && email !== u.email ? emailFields(email) : {}), name: patch.name?.trim() || u.name, role: patch.role ?? u.role, status,
    statusReason: status === 'active' ? '' : patch.statusReason ?? u.statusReason,
    permissions: patch.permissions ? PermissionsSchema.parse({ ...u.permissions, ...patch.permissions }) : u.permissions,
    notes: patch.notes ?? u.notes,
  };
  if (patch.plan && patch.plan !== u.plan.id) {
    set['plan.id'] = patch.plan; set['plan.startedAt'] = new Date();
    // a paid plan runs for its term (1 month / 3 months / 1 year) unless the admin typed another end date
    const pl = PLANS[patch.plan];
    if (pl && pl.period === 'term' && !patch.planExpiresAt) set['plan.expiresAt'] = new Date(Date.now() + pl.days * DAY);
    if (pl && pl.period === 'trial') set['plan.expiresAt'] = null;
  }
  if (patch.planExpiresAt !== undefined && (patch.planExpiresAt || !set['plan.expiresAt'])) set['plan.expiresAt'] = patch.planExpiresAt ? new Date(patch.planExpiresAt) : null;
  if (patch.assignments) set.aiProviders = cleanAssignments(patch.assignments);
  if (patch.useSharedKeys !== undefined) set.useSharedKeys = patch.useSharedKeys;
  if (patch.mobile !== undefined) set.mobileEncrypted = patch.mobile ? encryptPII(patch.mobile) : null;
  try {
    await UserModel.updateOne({ _id: id }, { $set: set, $inc: { tokenVersion: bump } });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw new AppError(409, 'Another user already has this email.');
    throw e;
  }
  return (await getUserById(id))!;
}

/** Sets a new password. `mustChange` = the user has to pick their own at the next sign-in (admin reset).
 *  Any open "set your password" link stops working. */
export async function setPassword(id: string, password: string, signOutEverywhere = true, mustChange = false) {
  await UserModel.updateOne({ _id: id }, {
    $set: { passwordHash: await hashPassword(password), mustChangePassword: mustChange, setupTokenHash: null, setupTokenExpires: null },
    $inc: { tokenVersion: signOutEverywhere ? 1 : 0 },
  });
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const SETUP_LINK_HOURS = 48;

/** A one-time link token for "set your password". Only its SHA-256 is stored; a new one replaces the old one. */
export async function createSetupToken(id: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  await UserModel.updateOne({ _id: id }, { $set: { setupTokenHash: sha256(token), setupTokenExpires: new Date(Date.now() + SETUP_LINK_HOURS * 3600_000) } });
  return token;
}

/** Who a valid link belongs to (for the page greeting), or null if it is wrong, used or expired. */
export async function checkSetupToken(token: string): Promise<User | null> {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const r = await UserModel.findOne({ setupTokenHash: sha256(token), setupTokenExpires: { $gt: new Date() } }).lean();
  return r ? toUser(r) : null;
}

/** Uses the link once: sets the password, clears "must change", signs out old sessions. */
export async function useSetupToken(token: string, password: string): Promise<User | null> {
  const u = await checkSetupToken(token);
  if (!u) return null;
  await setPassword(u.id, password, true, false);
  return getUserById(u.id);
}

/* ---------- forgot password: a 6-digit code emailed to the account's address ---------- */
export const RESET_MINUTES = 15;
const RESET_MAX_ATTEMPTS = 5;
const resetHash = (id: string, code: string) => sha256(`reset:${id}:${code}`);

/** Seconds before another reset code may be sent to this user (0 = now). */
export async function resetCooldown(id: string): Promise<number> {
  const r = await UserModel.findById(id, { resetSentAt: 1 }).lean();
  const sent = r?.resetSentAt ? new Date(r.resetSentAt).getTime() : 0;
  return Math.max(0, Math.ceil((sent + OTP_RESEND_SECONDS * 1000 - Date.now()) / 1000));
}

/** A fresh reset code for this user (replaces any older one). */
export async function createResetCode(id: string): Promise<string> {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await UserModel.updateOne({ _id: id }, { $set: { resetHash: resetHash(id, code), resetExpires: new Date(Date.now() + RESET_MINUTES * 60_000), resetAttempts: 0, resetSentAt: new Date() } });
  return code;
}

/**
 * Checks the code and sets the new password. The same message for "no such user" and "wrong code", so the form
 * never tells a stranger which emails have accounts. Right code → new password, old sessions signed out,
 * the email counts as verified (the person just proved they own it).
 */
export async function resetPasswordWithCode(email: string, code: string, password: string): Promise<User> {
  const bad = () => new AppError(400, 'That code is not correct or has expired. Please check the email or ask for a new code.', { code: 'reset_wrong' });
  const r = await UserModel.findOne({ emailHash: emailLookupHash(email) }, { resetHash: 1, resetExpires: 1, resetAttempts: 1, role: 1, status: 1 }).lean();
  if (!r || r.role !== 'user' || !r.resetHash || !r.resetExpires || new Date(r.resetExpires).getTime() < Date.now()) throw bad();
  if ((r.resetAttempts ?? 0) >= RESET_MAX_ATTEMPTS) throw new AppError(429, 'Too many wrong codes. Please ask for a new code.', { code: 'reset_locked' });
  const given = Buffer.from(resetHash(r._id, code.trim()));
  const stored = Buffer.from(r.resetHash);
  if (given.length !== stored.length || !crypto.timingSafeEqual(given, stored)) {
    await UserModel.updateOne({ _id: r._id }, { $inc: { resetAttempts: 1 } });
    const left = RESET_MAX_ATTEMPTS - (r.resetAttempts ?? 0) - 1;
    throw new AppError(400, left > 0 ? `That code is not correct. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong codes. Please ask for a new code.', { code: 'reset_wrong' });
  }
  await setPassword(r._id, password, true, false);
  await UserModel.updateOne({ _id: r._id }, { $set: { resetHash: null, resetExpires: null, resetAttempts: 0, emailVerified: true } });
  return (await getUserById(r._id))!;
}

/* ---------- email verification code (self sign-up) ---------- */
export const OTP_MINUTES = 10;
export const OTP_RESEND_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

/** A fresh 6-digit code for this user (replaces any older one). Only its SHA-256 is stored. */
export async function createEmailOtp(id: string): Promise<string> {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await UserModel.updateOne({ _id: id }, { $set: {
    otpHash: sha256(`${id}:${code}`), otpExpires: new Date(Date.now() + OTP_MINUTES * 60_000), otpAttempts: 0, otpSentAt: new Date(),
  } });
  return code;
}

/** Seconds until another code may be sent (0 = now). */
export async function otpCooldown(id: string): Promise<number> {
  const r = await UserModel.findById(id, { otpSentAt: 1 }).lean();
  const sent = r?.otpSentAt ? new Date(r.otpSentAt).getTime() : 0;
  return Math.max(0, Math.ceil((sent + OTP_RESEND_SECONDS * 1000 - Date.now()) / 1000));
}

/** Checks the code. Right → the email is verified and the free trial starts now. Wrong → AppError with a clear message. */
export async function verifyEmailOtp(id: string, code: string): Promise<User> {
  const r = await UserModel.findById(id, { otpHash: 1, otpExpires: 1, otpAttempts: 1, emailVerified: 1 }).lean();
  if (!r) throw new AppError(404, 'User not found.');
  if (r.emailVerified !== false) return (await getUserById(id))!;
  if (!r.otpHash || !r.otpExpires || new Date(r.otpExpires).getTime() < Date.now()) {
    throw new AppError(400, 'This code has expired. Please request a new code.', { code: 'otp_expired' });
  }
  if ((r.otpAttempts ?? 0) >= OTP_MAX_ATTEMPTS) {
    throw new AppError(429, 'Too many wrong codes. Please request a new code.', { code: 'otp_locked' });
  }
  const given = Buffer.from(sha256(`${id}:${code.trim()}`));
  const ok = given.length === Buffer.from(r.otpHash).length && crypto.timingSafeEqual(given, Buffer.from(r.otpHash));
  if (!ok) {
    await UserModel.updateOne({ _id: id }, { $inc: { otpAttempts: 1 } });
    const left = OTP_MAX_ATTEMPTS - (r.otpAttempts ?? 0) - 1;
    throw new AppError(400, left > 0 ? `That code is not correct. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong codes. Please request a new code.', { code: 'otp_wrong' });
  }
  // the free trial counts from the moment the email is confirmed, not from the sign-up
  await UserModel.updateOne({ _id: id }, { $set: {
    emailVerified: true, otpHash: null, otpExpires: null, otpAttempts: 0, 'plan.startedAt': new Date(), planUsage: { periodStart: null, decks: 0 },
  } });
  return (await getUserById(id))!;
}

/** Deletes the user and everything they own. Logs keep the (now dangling) user id for history. */
/** Deletes the user and EVERYTHING stored about them from the database: presentations, profile, saved formats,
 *  AI usage logs, activity logs (theirs and any entry naming their email) and their contact requests. */
export async function deleteUser(id: string) {
  const r = await UserModel.findById(id, { emailHash: 1, email: 1, emailEncrypted: 1 }).lean();
  const email = r ? storedEmail(r).toLowerCase() : '';
  const h = r?.emailHash ?? (email ? emailLookupHash(email) : null);
  await Promise.all([
    PresentationModel.deleteMany({ userId: id }),
    ProfileModel.deleteOne({ _id: id }),
    TemplateModel.deleteMany({ custom: true, ownerId: id }),
    UsageLogModel.deleteMany({ userId: id }),
    ActivityLogModel.deleteMany({ $or: [{ userId: id }, ...(h ? [{ actorEmailHash: h }, { targetHash: h }] : [])] }),
    ...(h ? [ContactRequestModel.deleteMany({ $or: [{ emailHash: h }, ...(email ? [{ email }] : [])] })] : []),
  ]);
  forgetFormatsOf(id);
  await UserModel.deleteOne({ _id: id });
}

export async function countAdmins(activeOnly = true) {
  return UserModel.countDocuments({ role: 'admin', ...(activeOnly ? { status: 'active' } : {}) });
}

/** Count usage: one AI request, or one presentation generated. */
export async function bumpUsage(userId: string, kind: 'ai' | 'aiFail' | 'generation') {
  if (!userId) return;
  const inc = kind === 'ai' ? { 'usage.aiRequests': 1 } : kind === 'aiFail' ? { 'usage.aiFailures': 1 } : { 'usage.generations': 1 };
  await UserModel.updateOne({ _id: userId }, { $inc: inc, ...(kind === 'ai' ? { $set: { 'usage.lastRequestAt': new Date() } } : {}) }).catch(() => undefined);
}

/* ---------- provider assignments ---------- */
export async function getAssignments(userId: string): Promise<Assignment[]> {
  const r = await UserModel.findById(userId, { aiProviders: 1 }).lean();
  return (r?.aiProviders ?? []).map((a) => ({ providerId: a.providerId as ProviderId, priority: a.priority ?? 0 }))
    .sort((a, b) => a.priority - b.priority);
}

/* ---------- admin listing ---------- */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function listUsers(opts: {
  q?: string; status?: UserStatus | ''; role?: Role | ''; plan?: PlanId | ''; since?: Date | null; limit: number; offset: number;
}) {
  const filter: Record<string, unknown> = {};
  if (opts.status) filter.status = opts.status;
  if (opts.role) filter.role = opts.role;
  if (opts.plan) filter['plan.id'] = opts.plan;
  if (opts.since) filter.createdAt = { $gte: opts.since };
  if (opts.q) {
    // emails are encrypted at rest, so a partial search decrypts them here on the server (names are searched in the DB too)
    const q = opts.q.toLowerCase();
    const re = new RegExp(escapeRe(opts.q), 'i');
    const cands = await UserModel.find(filter, { name: 1, email: 1, emailEncrypted: 1, mobileEncrypted: 1 }).lean();
    // the mobile number can be searched too (digits only, e.g. "98765")
    const qDigits = q.replace(/\D/g, '');
    const mobileHit = (r: { mobileEncrypted?: string | null }) => qDigits.length >= 3 && !!r.mobileEncrypted && decryptPII(r.mobileEncrypted).replace(/\D/g, '').includes(qDigits);
    filter._id = { $in: cands.filter((r) => re.test(r.name ?? '') || storedEmail(r).toLowerCase().includes(q) || mobileHit(r)).map((r) => r._id) };
  }
  const [total, rows] = await Promise.all([
    UserModel.countDocuments(filter),
    UserModel.find(filter, { passwordHash: 0, emailHash: 0 }).sort({ createdAt: -1 }).skip(opts.offset).limit(opts.limit).lean(),
  ]);
  const counts = await PresentationModel.aggregate<{ _id: string; n: number }>([
    { $match: { userId: { $in: rows.map((r) => r._id) } } }, { $group: { _id: '$userId', n: { $sum: 1 } } },
  ]);
  const byUser = new Map(counts.map((c) => [c._id, c.n]));
  return {
    total,
    users: rows.map((r) => {
      const u = toUser(r);
      return {
        ...publicUser(u), notes: u.notes, statusReason: u.statusReason, lastLoginAt: u.lastLoginAt, usage: u.usage,
        signupSource: u.signupSource, limits: effectiveLimits(u), presentationCount: byUser.get(u.id) ?? 0,
        providers: (r.aiProviders ?? []).slice().sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0)).map((a) => a.providerId as ProviderId),
        ownKeys: u.apiKeys.filter((k) => k.enabled).map((k) => k.providerId), useSharedKeys: u.useSharedKeys,
      };
    }),
  };
}

/* ---------- the user's own API keys (admin-managed) ---------- */
export interface UserApiKeyInput {
  providerId: ProviderId; apiKey?: string; clearKey?: boolean; model?: string;
  dailyLimit?: number | null; rpmLimit?: number | null; enabled?: boolean;
}

/** Add, replace or remove this user's own keys. A key is only ever stored encrypted. Returns the providers changed. */
export async function saveUserApiKeys(userId: string, inputs: UserApiKeyInput[]) {
  const r = await UserModel.findById(userId, { apiKeys: 1 }).lean();
  if (!r) throw new AppError(404, 'User not found.');
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const list: any[] = (r.apiKeys ?? []).map((k) => ({ ...k }));
  const changed: string[] = [];
  for (const inp of inputs) {
    const i = list.findIndex((k) => k.providerId === inp.providerId);
    const cur = i >= 0 ? list[i] : null;
    if (inp.clearKey) { if (cur) { list.splice(i, 1); changed.push(inp.providerId); } continue; }
    const newKey = inp.apiKey?.trim();
    if (!cur && !newKey) continue; // nothing to save for a provider without a key
    if (newKey && (newKey.length < 8 || /\s/.test(newKey))) throw new AppError(400, `The ${inp.providerId} API key does not look valid.`);
    const model = inp.model !== undefined ? inp.model.trim() : cur?.model ?? '';
    const retest = !!newKey || model !== (cur?.model ?? '');
    const next = {
      providerId: inp.providerId,
      keyEncrypted: newKey ? encryptSecret(newKey) : cur.keyEncrypted,
      keyLast4: newKey ? last4(newKey) : cur.keyLast4,
      model,
      dailyLimit: inp.dailyLimit !== undefined ? inp.dailyLimit : cur?.dailyLimit ?? null,
      rpmLimit: inp.rpmLimit !== undefined ? inp.rpmLimit : cur?.rpmLimit ?? null,
      enabled: inp.enabled ?? cur?.enabled ?? true,
      // a new key or model makes the last test result meaningless
      lastTestAt: retest ? null : cur?.lastTestAt ?? null,
      lastTestOk: retest ? null : cur?.lastTestOk ?? null,
      lastTestMessage: retest ? null : cur?.lastTestMessage ?? null,
      updatedAt: new Date(),
    };
    if (JSON.stringify({ ...cur, updatedAt: 0 }) !== JSON.stringify({ ...next, updatedAt: 0 })) changed.push(inp.providerId);
    if (cur) list[i] = next; else list.push(next);
  }
  await UserModel.updateOne({ _id: userId }, { $set: { apiKeys: list } });
  return changed;
}

/** Server-only: this user's enabled own keys, decrypted. */
export async function getUserApiKeySecrets(userId: string): Promise<UserApiKeySecret[]> {
  const r = await UserModel.findById(userId, { apiKeys: 1 }).lean();
  return (r?.apiKeys ?? [])
    .filter((k) => k.enabled !== false && PROVIDER_IDS.includes(k.providerId as ProviderId))
    .map((k) => ({ providerId: k.providerId as ProviderId, key: decryptSecret(k.keyEncrypted), model: k.model ?? '', dailyLimit: k.dailyLimit ?? null, rpmLimit: k.rpmLimit ?? null }))
    .filter((k) => k.key); // a key that cannot be decrypted (ENCRYPTION_KEY changed) is skipped
}

export async function getUserApiKeySecret(userId: string, providerId: ProviderId) {
  const r = await UserModel.findById(userId, { apiKeys: 1 }).lean();
  const k = (r?.apiKeys ?? []).find((x) => x.providerId === providerId);
  return k ? { key: decryptSecret(k.keyEncrypted), model: k.model ?? '' } : null;
}

export async function recordUserKeyTest(userId: string, providerId: ProviderId, ok: boolean, message: string) {
  await UserModel.updateOne({ _id: userId, 'apiKeys.providerId': providerId }, {
    $set: { 'apiKeys.$.lastTestAt': new Date(), 'apiKeys.$.lastTestOk': ok, 'apiKeys.$.lastTestMessage': message.slice(0, 300) },
  });
}
