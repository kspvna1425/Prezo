/**
 * Remembers where a visitor was heading before they had to log in or sign up
 * (e.g. "use this template", or the idea they typed on the home page), so we can take them there afterwards.
 * Kept in sessionStorage: it lives only in this tab and is cleared once used.
 */
const PATH_KEY = 'sg-after-auth';
const PROMPT_KEY = 'sg-pending-prompt';

const safe = <T,>(fn: () => T, fallback: T): T => { try { return fn(); } catch { return fallback; } };

/** Only same-site paths are accepted, never a full URL. */
export function setAfterAuth(path: string) {
  if (path.startsWith('/') && !path.startsWith('//')) safe(() => sessionStorage.setItem(PATH_KEY, path), undefined);
}

/** Reads and clears the saved path. */
export function takeAfterAuth(): string | null {
  return safe(() => {
    const p = sessionStorage.getItem(PATH_KEY);
    sessionStorage.removeItem(PATH_KEY);
    return p && p.startsWith('/') && !p.startsWith('//') ? p : null;
  }, null);
}

export function peekAfterAuth(): string | null {
  return safe(() => sessionStorage.getItem(PATH_KEY), null);
}

export function setPendingPrompt(text: string) { safe(() => sessionStorage.setItem(PROMPT_KEY, text.slice(0, 2000)), undefined); }

/** Reads the idea typed on the home page (call clearPendingPrompt once it has been used). */
export function peekPendingPrompt(): string { return safe(() => sessionStorage.getItem(PROMPT_KEY) ?? '', ''); }
export function clearPendingPrompt() { safe(() => sessionStorage.removeItem(PROMPT_KEY), undefined); }

/* A sign-up waiting for its email code. No account exists until the code is entered on /verify-email. */
const PENDING_KEY = 'sg-pending-signup';
export interface PendingSignup { email: string; name?: string; sentAt: number }
export function setPendingSignup(p: { email: string; name?: string; sentAt?: number }) {
  safe(() => sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...p, sentAt: p.sentAt ?? Date.now() })), undefined);
}
export function getPendingSignup(): PendingSignup | null {
  return safe(() => {
    const v = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as PendingSignup | null;
    return v && typeof v.email === 'string' && v.email.includes('@') ? v : null;
  }, null);
}
export function clearPendingSignup() { safe(() => sessionStorage.removeItem(PENDING_KEY), undefined); }
