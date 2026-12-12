import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity, BarChart3, Cpu, Crown, Plus, FolderOpen, Inbox, LayoutDashboard, LayoutTemplate, LogOut, Menu, Moon,
  Settings2, ShieldCheck, Sparkles, Sun, UserCircle, Users, X, type LucideIcon,
} from 'lucide-react';
import { useApp } from '../store/app';
import { ADMIN_LOGIN_PATH } from '../lib/paths';
import PremiumLoader from './PremiumLoader';
import { TopProgress } from './SiteLoader';

export function Logo({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 font-bold ${className}`}>
      <img src="/logo-96.png" alt="" width={34} height={34} className="h-[34px] w-[34px] shrink-0 rounded-[9px] object-contain shadow-sm" />
      <span className="text-lg tracking-tight">Prezo</span>
    </div>
  );
}

/** Dark / light switch. The choice is saved and applies to every page (website, login, sign-up, client and admin). */
export function DarkToggle({ label = false }: { label?: boolean }) {
  const { dark, toggleDark } = useApp();
  return (
    <button className={`btn-ghost ${label ? '!rounded-full border border-slate-200 bg-white/70 !px-3 !py-1.5 text-sm font-semibold dark:border-white/10 dark:bg-white/5' : '!px-2'}`}
      onClick={toggleDark} title={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-pressed={dark}>
      {dark ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}{label && (dark ? 'Light' : 'Dark')}
    </button>
  );
}

export function ProviderBadge({ provider }: { provider?: string | null }) {
  if (!provider) return null;
  return <span className="chip" title="Which AI provider answered"><Sparkles size={12} />Powered by: {provider}</span>;
}

interface Item { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: number; short?: string }

function SideNav({ items, footer, onNavigate }: { items: Item[]; footer?: React.ReactNode; onNavigate?: () => void }) {
  const { user, logout } = useApp();
  const nav = useNavigate();
  return (
    <div className="flex h-full flex-col gap-1 p-3">
      <NavLink to={items[0].to} onClick={onNavigate} className="mb-4 px-2 pt-1"><Logo /></NavLink>
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} onClick={onNavigate}
          className={({ isActive }) => `side-link ${isActive ? 'side-link-active' : ''}`}>
          <it.icon size={18} /><span className="flex-1">{it.label}</span>
          {!!it.badge && <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">{it.badge}</span>}
        </NavLink>
      ))}
      <div className="mt-auto space-y-1 border-t border-slate-200 pt-3 dark:border-white/10">
        {footer}
        <div className="flex items-center gap-2 px-2 py-1.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-100">
            {(user?.name || user?.email || '?').slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold">{user?.name}</div>
            <div className="truncate text-xs text-slate-500">{user?.email}</div>
          </div>
          <DarkToggle />
        </div>
        <button className="side-link w-full text-red-600 dark:text-red-400" onClick={() => { const admin = user?.role === 'admin'; logout(); nav(admin ? ADMIN_LOGIN_PATH : '/client/login'); }}><LogOut size={18} />Log out</button>
      </div>
    </div>
  );
}

/** Mobile / tablet bottom tab bar (hidden on desktop, where the sidebar is shown). */
function BottomNav({ items, center }: { items: Item[]; center?: { to: string; label: string } }) {
  const half = Math.ceil(items.length / 2);
  const link = (it: Item) => (
    <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `bottom-link ${isActive ? 'bottom-link-active' : ''}`}>
      <span className="bottom-ico relative"><it.icon size={19} />
        {!!it.badge && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-4 text-white">{it.badge}</span>}
      </span>
      <span className="max-w-[72px] truncate">{it.short ?? it.label}</span>
    </NavLink>
  );
  return (
    <nav className="bottom-nav" aria-label="Quick navigation">
      {items.slice(0, half).map(link)}
      {center && (
        <NavLink to={center.to} className="-mt-7 flex flex-col items-center gap-0.5 px-1 text-[10.5px] font-semibold text-brand-700 dark:text-brand-100" aria-label={center.label}>
          <span className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-brand-600 via-brand-500 to-fuchsia-500 text-white shadow-glow ring-4 ring-[#f7f7fb] dark:ring-[#0b0b14]"><Plus size={24} /></span>
          {center.label}
        </NavLink>
      )}
      {items.slice(half).map(link)}
    </nav>
  );
}

function Layout({ items, footer, wide, bottom, center }: { items: Item[]; footer?: React.ReactNode; wide?: boolean; bottom?: Item[]; center?: { to: string; label: string } }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <div className="flex min-h-full">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200/80 bg-white/75 shadow-[1px_0_0_rgba(255,255,255,.6)] backdrop-blur-xl dark:border-white/10 dark:bg-[#0e0e18]/75 lg:block">
        <SideNav items={items} footer={footer} />
      </aside>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
            <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="absolute inset-y-0 left-0 w-72 bg-white dark:bg-[#0e0e18]">
              <button className="btn-ghost absolute right-2 top-3 !p-1.5" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
              <SideNav items={items} footer={footer} onNavigate={() => setOpen(false)} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white/80 px-3 py-2 backdrop-blur dark:border-white/10 dark:bg-[#0b0b14]/80 lg:hidden">
          <button className="btn-ghost !p-2" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <Logo />
          <div className="ml-auto"><DarkToggle label /></div>
        </header>
        <main className={`mx-auto w-full flex-1 px-4 pb-32 pt-6 sm:px-6 lg:pb-10 lg:pt-8 ${wide ? 'max-w-7xl' : 'max-w-6xl'}`}>
          <Suspense fallback={loc.pathname === '/new'
            ? <PremiumLoader title="Opening the creator…" steps={['Loading templates…', 'Preparing the AI…', 'Almost ready…']} />
            : <TopProgress />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <BottomNav items={bottom ?? items.slice(0, 4)} center={center} />
    </div>
  );
}

export function Shell() {
  const isAdmin = useApp((s) => s.user?.role === 'admin');
  const items: Item[] = [
    { to: '/client/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/presentations', label: 'My Presentations', icon: FolderOpen },
    { to: '/templates', label: 'Templates', icon: LayoutTemplate },
    { to: '/account', label: 'Account', icon: UserCircle },
  ];
  const footer = isAdmin ? <NavLink to="/admin/dashboard" className="side-link"><ShieldCheck size={18} />Admin panel</NavLink> : null;
  const bottom: Item[] = [
    { to: '/client/dashboard', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/presentations', label: 'Decks', icon: FolderOpen },
    { to: '/templates', label: 'Templates', icon: LayoutTemplate },
    { to: '/account', label: 'Account', icon: UserCircle },
  ];
  return <Layout items={items} footer={footer} bottom={bottom} center={{ to: '/new', label: 'Create' }} />;
}

export function AdminShell({ openRequests = 0 }: { openRequests?: number }) {
  const items: Item[] = [
    { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/users', label: 'Clients', icon: Users },
    { to: '/admin/premium', label: 'Premium', icon: Crown },
    { to: '/admin/providers', label: 'AI Providers', icon: Cpu },
    { to: '/admin/analytics', label: 'Usage Analytics', icon: BarChart3 },
    { to: '/admin/activity', label: 'Activity Logs', icon: Activity },
    { to: '/admin/requests', label: 'Client Requests', icon: Inbox, badge: openRequests },
    { to: '/admin/settings', label: 'Settings & Plans', icon: Settings2 },
    // admins have every feature with no limits: creating decks, all (advanced) templates
    { to: '/new', label: 'Create Presentation', icon: Plus },
    { to: '/presentations', label: 'My Presentations', icon: FolderOpen },
    { to: '/templates', label: 'All Templates', icon: LayoutTemplate },
  ];
  const footer = <NavLink to="/client/dashboard" className="side-link"><Sparkles size={18} />Open the app</NavLink>;
  const bottom: Item[] = [
    { to: '/admin/dashboard', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/admin/users', label: 'Clients', icon: Users },
    { to: '/admin/requests', label: 'Requests', icon: Inbox, badge: openRequests },
    { to: '/admin/settings', label: 'Settings', icon: Settings2 },
  ];
  return <Layout items={items} footer={footer} wide bottom={bottom} center={{ to: '/admin/users/new', label: 'Client' }} />;
}
