import { ADMIN_LOGIN_PATH } from './paths';
export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  constructor(message: string, public status: number, public details?: unknown) { super(message); }
}

/*
 * Sessions live in an HttpOnly cookie set by the server, so page scripts never see the login token.
 * Only if the browser refuses that cookie (e.g. strict third-party-cookie blocking on a separate API domain)
 * is the token kept for this tab in sessionStorage as a fallback.
 */
try { localStorage.removeItem('sg-token'); } catch { /* old versions kept the token here */ }
export const getToken = () => { try { return sessionStorage.getItem('sg-token') ?? ''; } catch { return ''; } };

/** Headers for every API call: marks the request as coming from this app (the server's CSRF check). */
export function authHeaders(json = true): Record<string, string> {
  const h: Record<string, string> = { 'X-Requested-With': 'PPTStudio' };
  if (json) h['Content-Type'] = 'application/json';
  const t = getToken();
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}
const headers = authHeaders;

/** Clears everything this browser remembers about the session (not the HttpOnly cookie itself). */
export function clearLocalSession() {
  try { sessionStorage.removeItem('sg-token'); localStorage.removeItem('sg-session'); localStorage.removeItem('sg-user'); } catch { /* ignore */ }
}

/** After login: check the cookie works; if the browser blocked it, keep the token for this tab instead. */
export async function confirmSession(token: string) {
  try {
    sessionStorage.removeItem('sg-token');
    const r = await fetch(`${API_BASE}/api/auth/me`, { credentials: 'include', headers: authHeaders(false) });
    if (!r.ok && token) sessionStorage.setItem('sg-token', token);
  } catch { if (token) sessionStorage.setItem('sg-token', token); }
}

async function handle<T>(res: Response): Promise<T> {
  if (res.ok) {
    // a web page instead of JSON means the request never reached the API (e.g. VITE_API_URL not set on Vercel)
    try { return (await res.json()) as T; } catch { throw new ApiError('The website could not reach the server (API address not configured).', res.status); }
  }
  let body: { error?: string; details?: unknown } = {};
  try { body = await res.json(); } catch { /* not json */ }
  // session over: send the person to the right login (public pages never redirect)
  const publicPage = /^\/($|login|signup|contact|gallery|p\/|client\/login|set-password|change-password|verify-email|forgot-password)/.test(location.pathname) || decodeURIComponent(location.pathname) === ADMIN_LOGIN_PATH;
  if (res.status === 401 && !publicPage) {
    clearLocalSession();
    location.href = location.pathname.startsWith('/admin') ? ADMIN_LOGIN_PATH : '/client/login';
  }
  throw new ApiError(body.error ?? friendlyStatus(res.status), res.status, body.details);
}

function friendlyStatus(s: number) {
  if (s === 0 || s >= 502) return 'The server is not reachable right now. Is the backend running?';
  if (s === 429) return 'Too many requests — please wait a moment.';
  return `Something went wrong (error ${s}).`;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api${path}`, { method, credentials: 'include', headers: headers(), body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('Cannot reach the server. Check that the backend is running and your internet connection.', 0);
  }
  return handle<T>(res);
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
  put: <T>(p: string, b?: unknown) => request<T>('PUT', p, b ?? {}),
  del: <T>(p: string) => request<T>('DELETE', p),
  async upload<T>(p: string, file: File, fields: Record<string, string> = {}): Promise<T> {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    fd.append('file', file);
    const res = await fetch(`${API_BASE}/api${p}`, { method: 'POST', credentials: 'include', headers: headers(false), body: fd }).catch(() => {
      throw new ApiError('Cannot reach the server.', 0);
    });
    return handle<T>(res);
  },
  async download(p: string): Promise<Blob> {
    const res = await fetch(`${API_BASE}/api${p}`, { credentials: 'include', headers: headers(false) });
    if (!res.ok) throw new ApiError('Download failed.', res.status);
    return res.blob();
  },
  /** POST that returns a Server-Sent-Events stream; calls onEvent for every `data:` line. */
  async stream(p: string, body: unknown, onEvent: (ev: any) => void, signal?: AbortSignal) {
    const res = await fetch(`${API_BASE}/api${p}`, { method: 'POST', credentials: 'include', headers: headers(), body: JSON.stringify(body), signal });
    if (!res.ok || !res.body) return handle<never>(res);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i);
        buf = buf.slice(i + 2);
        for (const line of chunk.split('\n')) if (line.startsWith('data: ')) onEvent(JSON.parse(line.slice(6)));
      }
    }
  },
};

export function errMsg(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong.';
}

export function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const safeFileName = (s: string) => (s || 'presentation').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 100) || 'presentation';
