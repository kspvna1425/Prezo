import { create } from 'zustand';
import type { BrandSnapshot, Profile } from '@shared';
import { api, clearLocalSession, confirmSession, getToken } from '../lib/api';

export interface Permissions { export: boolean; share: boolean; uploadFiles: boolean; importUrl: boolean; dailyGenerations: number | null; dailyAiRequests: number | null }
export type PlanId = 'free' | 'go' | 'plus' | 'pro' | 'business';
export type UserStatus = 'active' | 'inactive' | 'suspended';
export interface User {
  id: string; email: string; name: string; role: 'admin' | 'user'; status?: UserStatus; isActive: boolean; permissions: Permissions;
  plan?: { id: PlanId; startedAt: string; expiresAt: string | null }; createdAt?: string;
  /** The admin set this password: the user must choose their own before using the app. */
  mustChangePassword?: boolean;
  /** false until a self sign-up enters the 6-digit code from the email. */
  emailVerified?: boolean;
}
type Perm = Exclude<keyof Permissions, 'dailyGenerations'>;

interface AppState {
  user: User | null;
  token: string;
  dark: boolean;
  profile: Profile | null;
  brand: BrandSnapshot | null;
  /** providers the admin assigned to this user (empty for admins = all enabled) */
  providers: string[];
  /** Call after a successful login / sign-up. The session itself is the server's HttpOnly cookie. */
  setAuth: (token: string, user: User) => Promise<void>;
  setToken: (token: string) => void;
  logout: () => void;
  toggleDark: () => void;
  setDark: (dark: boolean) => void;
  loadProfile: () => Promise<void>;
  fetchMe: () => Promise<void>;
  can: (p: Perm) => boolean;
  isAdmin: () => boolean;
}

const read = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } };

export const useApp = create<AppState>((set, get) => ({
  user: (() => { try { return JSON.parse(read('sg-user') || 'null'); } catch { return null; } })(),
  /** Not a secret: just "this browser has a session" ('1'). The real token is in an HttpOnly cookie. */
  token: read('sg-session'),
  dark: read('sg-dark') === 'true',
  profile: null,
  brand: null,
  providers: [],
  setAuth: async (token, user) => {
    await confirmSession(token);
    localStorage.setItem('sg-session', '1');
    localStorage.setItem('sg-user', JSON.stringify(user));
    set({ token: '1', user, profile: null, brand: null, providers: [] });
  },
  /** After a password change the server issues a new session; only the tab fallback (if used) needs updating. */
  setToken: (token) => { if (getToken()) sessionStorage.setItem('sg-token', token); },
  logout: () => {
    api.post('/auth/logout').catch(() => undefined); // clears the HttpOnly cookie on the server
    clearLocalSession();
    set({ token: '', user: null, profile: null, brand: null, providers: [] });
  },
  setDark: (dark: boolean) => { document.documentElement.classList.toggle('dark', dark); set({ dark }); },
  toggleDark: () => set((s) => {
    const dark = !s.dark;
    localStorage.setItem('sg-dark', String(dark));
    document.documentElement.classList.toggle('dark', dark);
    return { dark };
  }),
  loadProfile: async () => {
    const r = await api.get<{ data: Profile; brand: BrandSnapshot | null }>('/profile');
    set({ profile: r.data, brand: r.brand });
  },
  fetchMe: async () => {
    const r = await api.get<{ user: User; providers: string[] }>('/auth/me');
    localStorage.setItem('sg-user', JSON.stringify(r.user));
    set({ user: r.user, providers: r.providers });
  },
  can: (p) => { const u = get().user; return !!u && (u.role === 'admin' || u.permissions?.[p] !== false); },
  isAdmin: () => get().user?.role === 'admin',
}));
