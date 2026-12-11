import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { ContactCodeModel, ContactRequestModel } from '../db/models.js';
import {
  ah, clearSessionCookie, currentUser, requireAuth, setSessionCookie, signToken, uid, type AuthedRequest, type TokenScope,
} from '../middleware/auth.js';
import type { Request, Response } from 'express';
import { AppError, logger } from '../utils/logger.js';
import { getProfileDoc } from '../services/profileService.js';
import {
  checkSetupToken, createEmailOtp, createResetCode, resetCooldown, resetPasswordWithCode, RESET_MINUTES, statusMessage, effectiveLimits, OTP_MINUTES, OTP_RESEND_SECONDS, otpCooldown, verifyEmailOtp, getAssignments, getUserByEmail, getUserById, publicUser, setPassword, touchLogin, updateUser, useSetupToken, verifyLogin,
} from '../services/userService.js';
import { logActivity } from '../services/usageService.js';
import { getSettings, PLANS } from '../services/plans.js';
import { sendContactCodeEmail, sendContactNotification, sendOtpEmail, sendPasswordCodeEmail, sendSignupNotification } from '../services/mailService.js';
import { emailLookupHash, encryptPII } from '../utils/crypto.js';
import { MobileFields, parseMobile } from '../utils/mobile.js';
import { completePendingSignup, hasPendingSignup, resendPendingCode, startPendingSignup } from '../services/pendingSignup.js';

/**
 * Users:  POST /signup (public, can be switched off by the admin), POST /login.
 * Admins: POST /admin/login only — the user login refuses admin accounts and vice versa.
 * Every check is done here on the server; the separate pages in the browser are only for convenience.
 */
export const authRouter = Router();

export const passwordRule = z.string()
  .min(8, 'Password must be at least 8 characters.')
  .max(200)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must contain letters and numbers.')
  // bcrypt only uses the first 72 bytes; refuse longer passwords instead of silently ignoring the rest
  .refine((p) => Buffer.byteLength(p, 'utf8') <= 72, 'Password is too long (max 72 bytes).');

const LoginBody = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Please enter your password.').max(200),
});

const otpLimiterEarly = rateLimit({ windowMs: 15 * 60_000, limit: 30, message: { error: 'Too many attempts. Please wait a few minutes and try again.' } });

async function login(req: Parameters<Parameters<typeof ah>[0]>[0], area: 'user' | 'admin') {
  const p = LoginBody.safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  // log in is email + password only; the mobile number is collected (and checked) at sign-up
  let user;
  try {
    user = await verifyLogin(p.data.email, p.data.password);
  } catch (e) {
    await logActivity(req, { email: p.data.email, action: area === 'admin' ? 'auth.admin_login_failed' : 'auth.login_failed', details: { reason: (e as Error).message } });
    // signed up but never entered the email code: there is no account yet, so say what to do
    if (area === 'user' && (e as AppError).status === 401 && await hasPendingSignup(p.data.email)) {
      throw new AppError(403, 'Your account is not created yet: please confirm your email first. Enter the 6-digit code we emailed you, or sign up again to get a new one.', { code: 'pending_signup', email: p.data.email });
    }
    throw e;
  }
  if (area === 'admin' && user.role !== 'admin') {
    await logActivity(req, { userId: user.id, email: user.email, action: 'auth.admin_login_denied' });
    throw new AppError(403, 'This account does not have administrator access. Please use the user login.', { code: 'not_admin' });
  }
  if (area === 'user' && user.role === 'admin') {
    throw new AppError(403, 'Administrator accounts sign in through the admin login.', { code: 'use_admin_login' });
  }
  await touchLogin(user.id);
  await logActivity(req, { userId: user.id, email: user.email, action: area === 'admin' ? 'auth.admin_login' : 'auth.login' });
  return { user, area };
}

/**
 * Starts a session: the signed token goes into an HttpOnly cookie. It is also returned once in the body so that
 * scripts / API tests can use a Bearer header, and so the web app can fall back to it only if the browser blocks the cookie.
 */
function startSession(req: Request, res: Response, user: Parameters<typeof signToken>[0], scope: TokenScope) {
  const token = signToken(user, scope);
  setSessionCookie(req, res, token, user.role === 'admin' ? scope : 'user');
  return token;
}

authRouter.post('/login', ah(async (req, res) => {
  const { user } = await login(req, 'user');
  res.json({ token: startSession(req, res, user, 'user'), user: publicUser(user) });
}));
authRouter.post('/admin/login', ah(async (req, res) => {
  const { user } = await login(req, 'admin');
  res.json({ token: startSession(req, res, user, 'admin'), user: publicUser(user) });
}));
/** Ends the session on this device (clears the HttpOnly cookie). */
authRouter.post('/logout', (req, res) => { clearSessionCookie(req, res); res.json({ ok: true }); });

/* ---------- Public sign-up ---------- */
const signupLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 10, message: { error: 'Too many sign-ups from this network. Please try again later.' } });

authRouter.get('/signup-status', ah(async (_req, res) => {
  const s = await getSettings();
  res.json({ open: config.allowSignup && s.allowSignup, plan: PLANS[s.defaultPlan] });
}));

/**
 * Step 1 of a sign-up: checks everything and emails a 6-digit code. NO account is created here: the details wait
 * as a pending sign-up (deleted automatically after 24 hours) until the code is entered at POST /signup/verify.
 */
authRouter.post('/signup', signupLimiter, ah(async (req, res) => {
  const settings = await getSettings();
  if (!config.allowSignup || !settings.allowSignup) throw new AppError(403, 'New sign-ups are closed right now. Please contact the administrator.');
  const p = z.object({
    name: z.string().trim().min(2, 'Please enter your full name.').max(80),
    email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(200),
    password: passwordRule,
    ...MobileFields,
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const m = parseMobile(p.data);
  if (!m.ok) throw new AppError(400, m.error, { field: 'mobile' });
  const pending = await startPendingSignup({ name: p.data.name, email: p.data.email, password: p.data.password, mobile: m.value, ip: req.ip ?? '' });
  const emailed = pending.code ? await sendCode(pending.email, pending.name, pending.code) : true;
  await logActivity(req, { email: pending.email, action: 'auth.signup_started', details: { emailed, resent: !!pending.code } });
  res.status(202).json({ pending: true, email: pending.email, emailed, wait: pending.wait || OTP_RESEND_SECONDS, minutes: OTP_MINUTES });
}));

/** Step 2: the right code creates the account (email already verified), signs the user in and tells the admin. */
authRouter.post('/signup/verify', otpLimiterEarly, ah(async (req, res) => {
  const p = z.object({
    email: z.string().trim().toLowerCase().email('Please sign up again.'),
    code: z.string().trim().regex(/^\d{6}$/, 'Please enter the 6-digit code from the email.'),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const settings = await getSettings();
  const user = await completePendingSignup(p.data.email, p.data.code, settings.defaultPlan);
  await touchLogin(user.id);
  await logActivity(req, { userId: user.id, email: user.email, action: 'auth.signup', details: { plan: user.plan.id, emailVerified: true } });
  await announceNewClient(req, user);
  res.status(201).json({ token: startSession(req, res, user, 'user'), user: publicUser(user) });
}));

/** A new code for a sign-up that is still waiting (60-second wait between codes). */
authRouter.post('/signup/resend', otpLimiterEarly, ah(async (req, res) => {
  const p = z.object({ email: z.string().trim().toLowerCase().email('Please sign up again.') }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const r = await resendPendingCode(p.data.email);
  const emailed = await sendCode(r.email, r.name, r.code);
  await logActivity(req, { email: r.email, action: 'auth.otp_resent', details: { emailed, pending: true } });
  res.json({ ok: true, emailed, wait: OTP_RESEND_SECONDS });
}));

async function sendCode(email: string, name: string, code: string) {
  const ok = await sendOtpEmail({ name: name.split(' ')[0], email, code, minutes: OTP_MINUTES });
  if (!ok && config.nodeEnv !== 'production') logger.warn(`[dev] Email not sent — sign-up code for ${email}: ${code}`);
  return ok;
}

/** Emails a new 6-digit code. Without working email (local development) the code is printed in the server log instead. */
async function sendVerificationCode(user: { id: string; name: string; email: string }) {
  const code = await createEmailOtp(user.id);
  const ok = await sendOtpEmail({ name: user.name.split(' ')[0], email: user.email, code, minutes: OTP_MINUTES });
  if (!ok && config.nodeEnv !== 'production') logger.warn(`[dev] Email not sent — verification code for ${user.email}: ${code}`);
  return ok;
}

/** Runs once, when the new client has confirmed their email: admin request + notification email. */
async function announceNewClient(req: Request, user: Awaited<ReturnType<typeof verifyEmailOtp>>) {
  // the new client shows up straight away in the admin's Client Requests (dashboard + Requests page)
  const plan = PLANS[user.plan.id];
  await ContactRequestModel.create({
    name: user.name, email: '', emailEncrypted: encryptPII(user.email), emailHash: emailLookupHash(user.email),
    mobileEncrypted: user.mobile ? encryptPII(user.mobile) : null,
    subject: 'New client account', source: 'signup', planId: user.plan.id, ip: req.ip ?? '',
    message: `${user.name} created a new account on the website and verified their email (${plan?.label ?? user.plan.id} plan${plan?.period === 'trial' ? `, ${plan.days}-day free trial` : ''}).`,
  }).catch((e) => logger.error('Could not record the sign-up request:', (e as Error).message));
  // Not awaited: a slow or failing SMTP server never delays the verification; failures are logged by the mail service.
  void sendSignupNotification({
    name: user.name, email: user.email, createdAt: new Date(user.createdAt),
    plan: `${plan?.label ?? user.plan.id}${user.plan.expiresAt ? ` (trial until ${user.plan.expiresAt.slice(0, 10)})` : ''}`,
    status: 'Registered and email verified',
  }).then((ok) => logActivity(req, { userId: user.id, email: user.email, action: 'auth.signup_admin_notified', details: { emailed: ok } }))
    .catch((e) => logger.error('Sign-up notification error:', (e as Error).message));
}

/* ---------- Email verification (6-digit code) ---------- */
const otpLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, message: { error: 'Too many attempts. Please wait a few minutes and try again.' } });

authRouter.post('/verify-email', otpLimiter, requireAuth, ah(async (req, res) => {
  const p = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Please enter the 6-digit code from the email.') }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const before = currentUser(req);
  const user = await verifyEmailOtp(before.id, p.data.code);
  if (!before.emailVerified) {
    await logActivity(req, { userId: user.id, email: user.email, action: 'auth.email_verified' });
    await announceNewClient(req, user);
  }
  res.json({ ok: true, user: publicUser(user) });
}));

authRouter.post('/resend-otp', otpLimiter, requireAuth, ah(async (req, res) => {
  const user = currentUser(req);
  if (user.emailVerified) return res.json({ ok: true, alreadyVerified: true });
  const wait = await otpCooldown(user.id);
  if (wait > 0) throw new AppError(429, `Please wait ${wait} seconds before asking for a new code.`, { code: 'otp_cooldown', wait });
  const emailed = await sendVerificationCode(user);
  await logActivity(req, { userId: user.id, email: user.email, action: 'auth.otp_resent', details: { emailed } });
  res.json({ ok: true, emailed });
}));

authRouter.get('/me', requireAuth, ah(async (req, res) => {
  const user = currentUser(req);
  const prof = await getProfileDoc(user.id);
  const providers = user.role === 'admin' ? [] : (await getAssignments(user.id)).map((a) => a.providerId);
  res.json({
    user: publicUser(user), scope: (req as AuthedRequest).scope, limits: effectiveLimits(user),
    hasProfile: !!prof && Object.keys(prof.data).length > 0, providers,
  });
}));

authRouter.put('/me', requireAuth, ah(async (req, res) => {
  const p = z.object({ name: z.string().trim().min(1, 'Please enter your name.').max(80) }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const u = await updateUser(uid(req), { name: p.data.name });
  res.json({ user: publicUser(u) });
}));

authRouter.post('/change-password', requireAuth, ah(async (req, res) => {
  const p = z.object({ currentPassword: z.string().min(1, 'Enter your current password.'), newPassword: passwordRule }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const full = await getUserByEmail(currentUser(req).email);
  if (!full || !(await bcrypt.compare(p.data.currentPassword, full.passwordHash))) throw new AppError(400, 'Your current password is not correct.');
  if (p.data.currentPassword === p.data.newPassword) throw new AppError(400, 'Please choose a new password that is different from the current one.');
  await setPassword(full.id, p.data.newPassword, true);
  await logActivity(req, { action: 'auth.password_changed', target: full.email });
  // the old token is now invalid everywhere; hand back a fresh one for this device
  res.json({ ok: true, token: startSession(req, res, (await getUserById(full.id))!, (req as AuthedRequest).scope) });
}));

/* ---------- "Set your password" link (from the account-created / password-reset email) ---------- */
const setupLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, message: { error: 'Too many attempts. Please wait a few minutes and try again.' } });

authRouter.post('/set-password/check', setupLimiter, ah(async (req, res) => {
  const u = await checkSetupToken(String(req.body?.token ?? ''));
  if (!u) throw new AppError(400, 'This link is not valid any more. It may be used already or older than 48 hours — ask the admin for a new one.');
  res.json({ name: u.name.split(' ')[0] });
}));

authRouter.post('/set-password', setupLimiter, ah(async (req, res) => {
  const p = z.object({ token: z.string().min(1).max(100), password: passwordRule }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const u = await useSetupToken(p.data.token, p.data.password);
  if (!u) throw new AppError(400, 'This link is not valid any more. It may be used already or older than 48 hours — ask the admin for a new one.');
  await logActivity(req, { userId: u.id, email: u.email, action: 'auth.password_set' });
  res.json({ ok: true });
}));

/* ---------- Forgot password: the user resets it themselves with a code sent to their email ---------- */
const resetLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, message: { error: 'Too many attempts. Please wait a few minutes and try again.' } });

/**
 * Step 1: emails a 6-digit code if the address belongs to a client account. The answer is the same either way,
 * so the form never reveals which emails have accounts.
 */
authRouter.post('/forgot-password', resetLimiter, ah(async (req, res) => {
  const p = z.object({ email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(200) }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const user = await getUserByEmail(p.data.email);
  if (user && user.role === 'user') {
    // a code was sent less than a minute ago: keep it (same answer as always, so nothing is revealed)
    if (await resetCooldown(user.id) > 0) return res.json({ ok: true, wait: OTP_RESEND_SECONDS, minutes: RESET_MINUTES });
    const code = await createResetCode(user.id);
    const ok = await sendPasswordCodeEmail({ name: user.name.split(' ')[0], email: user.email, code, minutes: RESET_MINUTES });
    if (!ok && config.nodeEnv !== 'production') logger.warn(`[dev] Email not sent — password reset code for ${user.email}: ${code}`);
    await logActivity(req, { userId: user.id, email: user.email, action: 'auth.password_reset_requested', details: { emailed: ok } });
  } else {
    await logActivity(req, { action: 'auth.password_reset_unknown_email' });
  }
  res.json({ ok: true, wait: OTP_RESEND_SECONDS, minutes: RESET_MINUTES });
}));

/** Step 2: the right code sets the new password, signs out every other device and logs the user in here. */
authRouter.post('/reset-password', resetLimiter, ah(async (req, res) => {
  const p = z.object({
    email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(200),
    code: z.string().trim().regex(/^\d{6}$/, 'Please enter the 6-digit code from the email.'),
    password: passwordRule,
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const user = await resetPasswordWithCode(p.data.email, p.data.code, p.data.password);
  if (!user.isActive) throw new AppError(403, statusMessage(user));
  await touchLogin(user.id);
  await logActivity(req, { userId: user.id, email: user.email, action: 'auth.password_reset' });
  res.json({ token: startSession(req, res, user, 'user'), user: publicUser(user) });
}));

/* ---------- Contact admin (public, for people who cannot log in) ---------- */
// failed tries (e.g. a mistyped email code) do not count towards the 5 messages per hour
const contactLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 5, skipFailedRequests: true, message: { error: 'You have sent several messages already. Please wait before sending another.' } });
const contactCodeLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 10, message: { error: 'Too many codes requested. Please wait a while and try again.' } });

/* ---------- Contact forms: the sender confirms their email with a 6-digit code first ---------- */
const CONTACT_CODE_MINUTES = 15;
const contactCodeHash = (id: string, code: string) => crypto.createHash('sha256').update(`contact:${id}:${code}`).digest('hex');

/** Emails a code to the address typed on the contact form (60 seconds between codes for one address). */
authRouter.post('/contact/code', contactCodeLimiter, ah(async (req, res) => {
  const p = z.object({
    name: z.string().trim().min(2, 'Please enter your name.').max(100),
    email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(200),
  }).safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const id = emailLookupHash(p.data.email);
  const prev = await ContactCodeModel.findById(id, { sentAt: 1 }).lean();
  const wait = prev ? Math.ceil((new Date(prev.sentAt).getTime() + OTP_RESEND_SECONDS * 1000 - Date.now()) / 1000) : 0;
  if (wait > 0) throw new AppError(429, `Please wait ${wait} seconds before asking for a new code.`, { code: 'otp_cooldown', wait });
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const now = Date.now();
  await ContactCodeModel.updateOne({ _id: id }, { $set: { otpHash: contactCodeHash(id, code), attempts: 0, sentAt: new Date(now), expiresAt: new Date(now + CONTACT_CODE_MINUTES * 60_000) } }, { upsert: true });
  const emailed = await sendContactCodeEmail({ name: clean(p.data.name).split(' ')[0], email: p.data.email, code, minutes: CONTACT_CODE_MINUTES });
  if (!emailed && config.nodeEnv !== 'production') logger.warn(`[dev] Email not sent — contact code for ${p.data.email}: ${code}`);
  await logActivity(req, { action: 'contact.code_sent', details: { emailed } });
  if (!emailed) throw new AppError(502, 'We could not send the code to this email right now. Please check the address and try again.');
  res.json({ ok: true, wait: OTP_RESEND_SECONDS, minutes: CONTACT_CODE_MINUTES });
}));

/** Checks (and uses up) the contact code for this email. */
async function useContactCode(email: string, code: string) {
  const id = emailLookupHash(email);
  const r = await ContactCodeModel.findById(id).lean();
  if (!r || new Date(r.expiresAt).getTime() < Date.now()) throw new AppError(400, 'The email code has expired. Please ask for a new code.', { code: 'contact_code_expired', field: 'code' });
  if ((r.attempts ?? 0) >= 5) throw new AppError(429, 'Too many wrong codes. Please ask for a new code.', { code: 'contact_code_locked', field: 'code' });
  const a = Buffer.from(contactCodeHash(id, code.trim())), b = Buffer.from(r.otpHash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await ContactCodeModel.updateOne({ _id: id }, { $inc: { attempts: 1 } });
    const left = 5 - (r.attempts ?? 0) - 1;
    throw new AppError(400, left > 0 ? `That code is not correct. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong codes. Please ask for a new code.', { code: 'contact_code_wrong', field: 'code' });
  }
  await ContactCodeModel.deleteOne({ _id: id });
}

authRouter.get('/contact-info', (_req, res) => res.json({ email: config.contactAdminEmail || null }));

/** No control characters except normal line breaks / tabs in free text. */
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

const ContactBody = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(100)
    .refine((v) => !/[<>{}\r\n]|https?:\/\//i.test(v), 'Please enter a valid name.'),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(200),
  subject: z.string().trim().max(150).optional().default(''),
  message: z.string().trim().min(10, 'Please write a little more (at least 10 characters).').max(2000),
  source: z.enum(['website', 'help']).optional().default('website'),
  ...MobileFields,
  /** The 6-digit code emailed by POST /contact/code: proves the sender owns this email. */
  code: z.string().trim().regex(/^\d{6}$/, 'Please enter the 6-digit code we emailed you.').optional(),
  /** Spam traps: a hidden field real visitors never fill, and when the form was first shown (ms since epoch). */
  website: z.string().max(500).optional().default(''),
  formStartedAt: z.number().int().positive().optional(),
});

authRouter.post('/contact', contactLimiter, ah(async (req, res) => {
  const p = ContactBody.safeParse(req.body);
  if (!p.success) throw new AppError(400, p.error.issues[0].message);
  const d = p.data;

  // Bots: honeypot filled, form sent faster than a human can type, or a message stuffed with links.
  // Answer like a success so the bot learns nothing, but store / send nothing.
  const tooFast = d.formStartedAt !== undefined && Date.now() - d.formStartedAt < 3000;
  const links = (d.message.match(/https?:\/\/|www\./gi) ?? []).length;
  if (d.website.trim() || tooFast || links > 3) {
    await logActivity(req, { action: 'contact.spam_blocked', details: { honeypot: !!d.website.trim(), tooFast, links } });
    return res.json({ ok: true });
  }

  const mob = parseMobile(d);
  if (!mob.ok) throw new AppError(400, mob.error, { field: 'mobile' });
  if (!d.code) throw new AppError(400, 'Please confirm your email first: enter the 6-digit code we email you.', { code: 'contact_code_required', field: 'code' });
  await useContactCode(d.email, d.code);
  const subject = clean(d.subject).replace(/[\r\n]+/g, ' ') || (d.source === 'help' ? 'Account help request' : 'Website inquiry');
  const message = clean(d.message);
  const name = clean(d.name);
  const doc = await ContactRequestModel.create({
    name, email: '', emailEncrypted: encryptPII(d.email), emailHash: emailLookupHash(d.email), mobileEncrypted: encryptPII(mob.value),
    subject, message, source: d.source, ip: req.ip ?? '',
  });
  const emailed = await sendContactNotification({ name, email: d.email, subject, message: `Mobile: ${mob.value}\n\n${message}` });
  if (emailed) await ContactRequestModel.updateOne({ _id: doc._id }, { $set: { emailNotified: true } });
  // the activity log keeps no plain email address — only the request id
  await logActivity(req, { action: 'contact.request', target: String(doc._id), details: { source: d.source, emailed } });
  res.json({ ok: true });
}));
