import crypto from 'node:crypto';
import { PendingSignupModel, UserModel } from '../db/models.js';
import { AppError } from '../utils/logger.js';
import { decryptPII, emailLookupHash, encryptPII } from '../utils/crypto.js';
import { createUser, hashPassword, OTP_MINUTES, OTP_RESEND_SECONDS, PROVIDER_IDS, type User } from './userService.js';
import type { PlanId } from './plans.js';

/**
 * Self sign-up in two steps, so that no account exists before the email is confirmed:
 *   1. startPendingSignup: the details wait in `pendingsignups` and a 6-digit code is emailed.
 *   2. completePendingSignup: the right code creates the real user (email verified) and removes the pending entry.
 * A pending sign-up cannot log in, and is deleted automatically 24 hours after its last code.
 */
const MAX_ATTEMPTS = 5;
const KEEP_HOURS = 24;
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
const codeHash = (emailHash: string, code: string) => sha256(`pending:${emailHash}:${code}`);
const waitFor = (sentAt: Date) => Math.max(0, Math.ceil((sentAt.getTime() + OTP_RESEND_SECONDS * 1000 - Date.now()) / 1000));

const EXPIRED = () => new AppError(400, 'This sign-up has expired or was not found. Please sign up again.', { code: 'signup_expired' });

/**
 * Saves (or refreshes) the pending sign-up and returns a code to email.
 * Signing up again with the same email within the resend wait keeps the current code: `code` is then null.
 */
export async function startPendingSignup(input: { name: string; email: string; password: string; mobile: string; ip: string }) {
  const email = input.email.trim().toLowerCase();
  const id = emailLookupHash(email);
  if (await UserModel.exists({ emailHash: id })) throw new AppError(409, 'An account with this email already exists. Please log in instead.', { code: 'email_taken' });
  const existing = await PendingSignupModel.findById(id, { otpSentAt: 1 }).lean();
  const wait = existing ? waitFor(new Date(existing.otpSentAt)) : 0;
  const code = wait > 0 ? null : newCode();
  const now = new Date();
  await PendingSignupModel.updateOne({ _id: id }, { $set: {
    emailEncrypted: encryptPII(email), name: input.name.trim(), passwordHash: await hashPassword(input.password),
    mobileEncrypted: encryptPII(input.mobile), ip: input.ip,
    ...(code ? { otpHash: codeHash(id, code), otpExpires: new Date(now.getTime() + OTP_MINUTES * 60_000), otpAttempts: 0, otpSentAt: now } : {}),
    expiresAt: new Date(now.getTime() + KEEP_HOURS * 3_600_000),
  } }, { upsert: true });
  return { email, name: input.name.trim(), code, wait };
}

/** A new code for a pending sign-up (after the resend wait). */
export async function resendPendingCode(emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  const id = emailLookupHash(email);
  const r = await PendingSignupModel.findById(id).lean();
  if (!r) {
    if (await UserModel.exists({ emailHash: id })) throw new AppError(409, 'This email is already verified. Please log in.', { code: 'email_taken' });
    throw EXPIRED();
  }
  const wait = waitFor(new Date(r.otpSentAt));
  if (wait > 0) throw new AppError(429, `Please wait ${wait} seconds before asking for a new code.`, { code: 'otp_cooldown', wait });
  const code = newCode();
  const now = new Date();
  await PendingSignupModel.updateOne({ _id: id }, { $set: {
    otpHash: codeHash(id, code), otpExpires: new Date(now.getTime() + OTP_MINUTES * 60_000), otpAttempts: 0, otpSentAt: now,
    expiresAt: new Date(now.getTime() + KEEP_HOURS * 3_600_000),
  } });
  return { email, name: r.name, code };
}

/** Is there a sign-up waiting for its code? (used to give a helpful message at log in) */
export const hasPendingSignup = async (email: string) => !!(await PendingSignupModel.exists({ _id: emailLookupHash(email.trim().toLowerCase()) }));

/** Checks the code. Right → the account is created now, with the email already verified. */
export async function completePendingSignup(emailRaw: string, code: string, plan: PlanId): Promise<User> {
  const email = emailRaw.trim().toLowerCase();
  const id = emailLookupHash(email);
  const r = await PendingSignupModel.findById(id).lean();
  if (!r) {
    if (await UserModel.exists({ emailHash: id })) throw new AppError(409, 'This email is already verified. Please log in.', { code: 'email_taken' });
    throw EXPIRED();
  }
  if (new Date(r.otpExpires).getTime() < Date.now()) throw new AppError(400, 'This code has expired. Please request a new code.', { code: 'otp_expired' });
  if ((r.otpAttempts ?? 0) >= MAX_ATTEMPTS) throw new AppError(429, 'Too many wrong codes. Please request a new code.', { code: 'otp_locked' });
  const given = Buffer.from(codeHash(id, code.trim()));
  const stored = Buffer.from(r.otpHash);
  if (given.length !== stored.length || !crypto.timingSafeEqual(given, stored)) {
    await PendingSignupModel.updateOne({ _id: id }, { $inc: { otpAttempts: 1 } });
    const left = MAX_ATTEMPTS - (r.otpAttempts ?? 0) - 1;
    throw new AppError(400, left > 0 ? `That code is not correct. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong codes. Please request a new code.', { code: 'otp_wrong' });
  }
  // the right code: only now does the account exist (the free trial starts today)
  const user = await createUser({
    email, name: r.name, passwordHash: r.passwordHash, mobile: decryptPII(r.mobileEncrypted) || null,
    role: 'user', plan, signupSource: 'signup', emailVerified: true,
    // new users may use all three providers; the router picks the best available one for every request
    assignments: (['groq', 'gemini', 'openrouter'] as const).filter((x) => PROVIDER_IDS.includes(x)).map((providerId, priority) => ({ providerId, priority })),
  });
  await PendingSignupModel.deleteOne({ _id: id });
  return user;
}
