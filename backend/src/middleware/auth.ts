import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { getUserById, statusMessage, type Permissions, type User } from '../services/userService.js';

export interface AuthedRequest extends Request { userId: string; email: string; user: User; scope: TokenScope }

/**
 * scope 'admin' is only issued by the admin login (/api/auth/admin/login) and only to admins.
 * Admin routes need BOTH an admin-scoped token AND role 'admin' in the database.
 */
export type TokenScope = 'user' | 'admin';
export function signToken(u: Pick<User, 'id' | 'email' | 'role' | 'tokenVersion'>, scope: TokenScope = 'user') {
  return jwt.sign({ sub: u.id, role: u.role, tv: u.tokenVersion, scope: u.role === 'admin' ? scope : 'user' }, config.jwtSecret, { expiresIn: scope === 'admin' ? '12h' : '7d' });
}

/* ───────────── Session cookie (HttpOnly: the browser's JavaScript can never read it) ───────────── */
export const SESSION_COOKIE = 'sg_session';
/** The web app sends this header on every request. Cross-site forms cannot, so it doubles as CSRF protection. */
export const BROWSER_HEADER = 'x-requested-with';
/** 'PPTStudio' (current app); 'Prezo' still accepted so tabs opened before the rename keep working. */
export const isBrowserApp = (req: Request) => ['PPTStudio', 'Prezo'].includes(req.get(BROWSER_HEADER) ?? '');

function cookieOpts(req: Request) {
  // HTTPS (directly or behind Render/Vercel's proxy): Secure + SameSite=None so a separate frontend domain works.
  // Plain-HTTP local development: SameSite=Lax (the Vite dev proxy keeps it same-origin).
  const secure = req.secure;
  return { httpOnly: true, secure, sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax', path: '/api' };
}
export function setSessionCookie(req: Request, res: Response, token: string, scope: TokenScope) {
  res.cookie(SESSION_COOKIE, token, { ...cookieOpts(req), maxAge: (scope === 'admin' ? 12 : 24 * 7) * 3600_000 });
}
export function clearSessionCookie(req: Request, res: Response) {
  res.clearCookie(SESSION_COOKIE, cookieOpts(req));
}
function readCookie(req: Request, name: string) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return ''; }
    }
  }
  return '';
}

/**
 * Verifies the JWT AND re-reads the user, so deactivation, role changes and password resets
 * take effect on the very next request (the token's version must match the user's).
 * The token comes from the HttpOnly session cookie (web app) or an Authorization: Bearer header (scripts / API tests).
 */
/** Our own frontend: CLIENT_ORIGIN, the API's own address, and — in development only — any local / home-network address. */
function allowedOrigin(req: Request, origin: string) {
  const o = origin.replace(/\/+$/, '');
  if (config.clientOrigin.map((x) => x.replace(/\/+$/, '')).includes(o)) return true;
  if (o === `${req.protocol}://${req.get('host')}`) return true;
  if (config.nodeEnv === 'production') return false;
  try {
    const h = new URL(o).hostname;
    return h === 'localhost' || h === '[::1]' || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  } catch { return false; }
}

const MUST_CHANGE_ALLOWED = ['/api/auth/me', '/api/auth/change-password', '/api/auth/logout'];
/** Until a new user enters the emailed code, only these work: no free trial, templates or AI yet. */
const UNVERIFIED_ALLOWED = ['/api/auth/me', '/api/auth/logout', '/api/auth/verify-email', '/api/auth/resend-otp'];

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization ?? '';
  const bearer = h.startsWith('Bearer ') ? h.slice(7) : '';
  const token = bearer || readCookie(req, SESSION_COOKIE);
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' });
  // CSRF: a cookie is sent automatically by the browser, so changes made with it must come from our own app
  if (!bearer && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isBrowserApp(req)) {
    return res.status(403).json({ error: 'Request blocked for your security. Please reload the page and try again.' });
  }
  // a cookie session is only honoured from our own frontend (even if CLIENT_ORIGIN is ever set to '*')
  const origin = req.headers.origin;
  if (!bearer && origin && !allowedOrigin(req, origin)) {
    logger.warn(`Blocked a signed-in request from origin "${origin}" — add it to CLIENT_ORIGIN (comma separated) if this is your website.`);
    return res.status(403).json({ error: `Request blocked for your security: this site address (${origin}) is not allowed. Open the app at ${config.clientOrigin[0]} or add the address to CLIENT_ORIGIN.` });
  }
  let p: { sub: string; email: string; tv?: number; scope?: TokenScope };
  try {
    p = jwt.verify(token, config.jwtSecret) as typeof p;
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
  }
  getUserById(p.sub).then((user) => {
    if (!user || (p.tv ?? 0) !== user.tokenVersion) return res.status(401).json({ error: 'Your session has ended. Please log in again.' });
    if (!user.isActive) return res.status(403).json({ error: statusMessage(user), code: user.status });
    const a = req as AuthedRequest;
    a.userId = user.id; a.email = user.email; a.user = user;
    a.scope = user.role === 'admin' && p.scope === 'admin' ? 'admin' : 'user';
    // a password set by the admin must be replaced first: until then only "who am I", change password and log out work
    if (user.mustChangePassword && !MUST_CHANGE_ALLOWED.some((x) => req.originalUrl.split('?')[0] === x)) {
      return res.status(403).json({ error: 'Please choose your own password first.', code: 'must_change_password' });
    }
    if (!user.emailVerified && user.role !== 'admin' && !UNVERIFIED_ALLOWED.some((x) => req.originalUrl.split('?')[0] === x)) {
      return res.status(403).json({ error: 'Please verify your email first — enter the 6-digit code we sent you.', code: 'email_unverified' });
    }
    next();
  }).catch(next);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  requireAuth(req, res, (err?: unknown) => {
    if (err) return next(err);
    const a = req as AuthedRequest;
    if (a.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access only.', code: 'not_admin' });
    if (a.scope !== 'admin') return res.status(401).json({ error: 'Please sign in through the admin login.', code: 'admin_login_required' });
    next();
  });
}

/** Per-user permission set by the admin (admins always pass). Use after requireAuth. */
export const requirePermission = (perm: Exclude<keyof Permissions, 'dailyGenerations'>, what: string) =>
  (req: Request, res: Response, next: NextFunction) => {
    const u = (req as AuthedRequest).user;
    if (u.role === 'admin' || u.permissions[perm]) return next();
    res.status(403).json({ error: `Your account is not allowed to ${what}. Please contact your administrator.` });
  };

export const uid = (req: Request) => (req as AuthedRequest).userId;
export const currentUser = (req: Request) => (req as AuthedRequest).user;

/** Wrap async route handlers so thrown errors reach the error middleware. */
export const ah = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res, next).catch(next); };
