import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Mail, MapPin, Menu, MessageSquareText, MousePointer2, Sparkles, X } from 'lucide-react';
import { ScaledSlide } from '../slide/SlideView';
import { BUSINESS_DECK } from '../../lib/businessDeck';
import { api } from '../../lib/api';
import { useApp } from '../../store/app';
import { DarkToggle, Logo } from '../Shell';
import { AuthModal, ContactModal, type AuthMode } from '../Popup';

interface SiteActions {
  /** Opens log in / sign up. `note` tells the visitor why (e.g. "Log in to open this template"). */
  auth: (m: AuthMode, note?: string) => void;
  contact: () => void;
}
const Ctx = createContext<SiteActions>({ auth: () => undefined, contact: () => undefined });
export const useSite = () => useContext(Ctx);

export const NAV_LINKS = [
  { to: '/gallery', label: 'Templates' },
  { to: '/#how', label: 'How it works' },
  { to: '/#features', label: 'Features' },
  { to: '/#pricing', label: 'Pricing' },
  { to: '/#contact', label: 'Contact' },
];

/** Every public page (home, template gallery, template details) shares this frame. */
export function PublicSite({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<AuthMode>(null);
  const [note, setNote] = useState<string | undefined>();
  const [contact, setContact] = useState(false);
  const auth = useCallback((m: AuthMode, n?: string) => { setNote(n); setMode(m); }, []);
  const actions = { auth, contact: () => setContact(true) };
  return (
    <Ctx.Provider value={actions}>
      <div className="site-bg flex min-h-full flex-col text-slate-900 dark:text-slate-100">
        <SiteNav />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        <AuthModal mode={mode} setMode={setMode} note={note} />
        <ContactModal open={contact} onClose={() => setContact(false)} />
      </div>
    </Ctx.Provider>
  );
}

function SiteNav() {
  const { token, user } = useApp();
  const { auth } = useSite();
  const loc = useLocation();
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dashboard = user?.role === 'admin' ? '/admin/dashboard' : '/client/dashboard';
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => setMenu(false), [loc.pathname, loc.hash]);
  const active = (to: string) => (to.startsWith('/#') ? loc.pathname === '/' && loc.hash === to.slice(1) : loc.pathname.startsWith(to));

  return (
    <>
      <header className="sticky top-0 z-50 px-3 pt-3">
        <nav aria-label="Main"
          className={`mx-auto flex max-w-7xl items-center gap-3 rounded-full px-3 py-2 transition duration-300 sm:px-4 ${scrolled
            ? 'border border-white/70 bg-white/80 shadow-[0_10px_40px_-20px_rgba(46,29,102,.35)] backdrop-blur-xl dark:border-white/10 dark:bg-[#12111c]/80'
            : 'border border-transparent'}`}>
          <Link to="/" aria-label="PPTStudio home" className="shrink-0"><Logo /></Link>
          <div className="ml-4 hidden items-center gap-0.5 lg:flex">
            {NAV_LINKS.map((n) => (
              <NavLink key={n.to} to={n.to}
                className={`rounded-full px-3.5 py-2 text-[15px] font-medium transition ${active(n.to)
                  ? 'bg-slate-900/[0.06] text-slate-900 dark:bg-white/10 dark:text-white'
                  : 'text-slate-600 hover:bg-slate-900/[0.05] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'}`}>{n.label}</NavLink>
            ))}
          </div>
          <div className="ml-auto hidden items-center gap-2 sm:flex">
            <DarkToggle />
            {token ? (
              <Link to={dashboard} className="btn-dark">Open my studio <ArrowRight size={15} /></Link>
            ) : (
              <>
                <button onClick={() => auth('login')} className="btn-ghost !rounded-full !px-4 font-semibold">Log in</button>
                <button onClick={() => auth('signup')} className="btn-dark">Sign up free</button>
              </>
            )}
          </div>
          <button className="btn-ghost ml-auto !rounded-full !p-2 sm:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Menu size={22} /></button>
        </nav>
      </header>

      <AnimatePresence>
        {menu && (
          <motion.div className="fixed inset-0 z-[60] sm:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMenu(false)} />
            <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}
              className="absolute inset-x-3 top-3 rounded-3xl bg-white p-4 shadow-2xl dark:bg-[#151522]">
              <div className="mb-3 flex items-center"><Logo /><div className="ml-auto flex items-center"><DarkToggle /><button className="btn-ghost !p-2" onClick={() => setMenu(false)} aria-label="Close menu"><X size={20} /></button></div></div>
              <div className="flex flex-col">
                {NAV_LINKS.map((n) => <Link key={n.to} to={n.to} className="rounded-xl px-3 py-3 text-lg font-semibold hover:bg-slate-100 dark:hover:bg-white/5">{n.label}</Link>)}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
                {token ? <Link to={dashboard} className="btn-dark col-span-2">Open my studio</Link> : (
                  <><button onClick={() => { setMenu(false); auth('login'); }} className="btn-soft">Log in</button><button onClick={() => { setMenu(false); auth('signup'); }} className="btn-dark">Sign up free</button></>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

const USE_CASES = [
  { label: 'Business', q: 'Business' },
  { label: 'Education', q: 'Education' },
  { label: 'Marketing', q: 'Marketing' },
  { label: 'Startups', q: 'Startup' },
  { label: 'Sales', q: 'Sales' },
  { label: 'Technology', q: 'Technology' },
];

/** Three real slides fanned out like a design board, with a cursor and a "Generated by AI" chip. */
function CtaCollage() {
  const card = 'absolute overflow-hidden rounded-xl bg-white shadow-2xl shadow-indigo-950/40 ring-1 ring-white/40';
  return (
    <div aria-hidden className="relative mx-auto hidden h-[330px] w-full max-w-[520px] sm:block">
      <motion.div className={`${card} left-0 top-10 -rotate-6`} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
        <ScaledSlide width={250} slide={BUSINESS_DECK[2]} themeId="pro-diagonal" brand={null} className="pointer-events-none" />
      </motion.div>
      <motion.div className={`${card} right-0 top-0 rotate-[5deg]`} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.1 }}>
        <ScaledSlide width={240} slide={BUSINESS_DECK[3]} themeId="corporate" brand={null} className="pointer-events-none" />
      </motion.div>
      <motion.div className={`${card} bottom-0 left-1/2 z-10 -translate-x-1/2 ring-4 ring-white`} initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.2 }}>
        <ScaledSlide width={300} slide={BUSINESS_DECK[0]} themeId="executive" brand={null} className="pointer-events-none" />
      </motion.div>
      <div className="absolute bottom-24 left-[58%] z-20 flex items-start gap-1">
        <MousePointer2 size={22} className="fill-[#00c4cc] text-white drop-shadow" />
        <span className="mt-4 rounded-full bg-[#00c4cc] px-2.5 py-1 text-[11px] font-bold text-white shadow-lg">You</span>
      </div>
      <div className="absolute left-2 top-0 z-20 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-xl">
        <Sparkles size={13} className="text-fuchsia-600" /> Made with AI in 40 seconds
      </div>
    </div>
  );
}

function SiteFooter() {
  const { auth, contact } = useSite();
  const signedIn = !!useApp((x) => x.token);
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => { api.get<{ email: string | null }>('/auth/contact-info').then((r) => setEmail(r.email)).catch(() => undefined); }, []);
  const head = 'text-sm font-semibold text-slate-900 dark:text-white';
  const col = 'mt-4 space-y-3 text-[15px] text-slate-600 dark:text-slate-400';
  const lnk = 'transition hover:text-slate-900 dark:hover:text-white';

  return (
    <footer className="relative mt-10 px-3 pb-3">
      {/* closing call to action, Canva style: words on the left, a collage of real slides on the right */}
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[linear-gradient(120deg,#00c4cc_0%,#4f46e5_45%,#7c3aed_70%,#c026d3_100%)] text-white">
        <div className="pointer-events-none absolute inset-0 opacity-[0.15] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:22px_22px]" />
        <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-pink-300/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-10 h-72 w-72 rounded-full bg-cyan-200/40 blur-3xl" />
        <div className="relative grid items-center gap-10 px-6 py-14 sm:px-12 lg:grid-cols-[1.05fr_1fr] lg:py-16">
          <div className="text-center lg:text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider ring-1 ring-white/25 backdrop-blur">
              <Sparkles size={13} /> Free to start
            </span>
            <h2 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-5xl lg:text-[3.5rem]">
              Your next great presentation is{' '}
              <span className="relative inline-block whitespace-nowrap">
                <span className="accent-serif relative z-10 text-[#fff6c2]">one sentence away.</span>
                <svg aria-hidden viewBox="0 0 300 18" preserveAspectRatio="none" className="absolute -bottom-1 left-0 h-3 w-full text-amber-300/90"><path d="M3 13C70 4 160 2 297 9" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></svg>
              </span>
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-lg text-white/85 lg:mx-0">Start free. No credit card, no design skills, no blank slides staring back at you.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
              {signedIn
                ? <Link to="/client/dashboard" className="btn !rounded-xl bg-white px-6 !py-3.5 text-base font-bold text-[#4f46e5] shadow-xl shadow-indigo-900/30 transition hover:-translate-y-0.5 hover:bg-white">Open my studio <ArrowRight size={17} /></Link>
                : <button onClick={() => auth('signup')} className="btn !rounded-xl bg-white px-6 !py-3.5 text-base font-bold text-[#4f46e5] shadow-xl shadow-indigo-900/30 transition hover:-translate-y-0.5 hover:bg-white">Start designing for free <ArrowRight size={17} /></button>}
              <Link to="/gallery" className="btn !rounded-xl bg-white/10 px-6 !py-3.5 text-base font-semibold text-white ring-1 ring-white/40 backdrop-blur transition hover:bg-white/20">Browse templates</Link>
            </div>
            <ul className="mt-7 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-medium text-white/90 lg:justify-start">
              {['No credit card', '100+ ready templates', 'Ready in under a minute'].map((t) => (
                <li key={t} className="inline-flex items-center gap-1.5"><CheckCircle2 size={16} className="text-emerald-300" />{t}</li>
              ))}
            </ul>
          </div>
          <CtaCollage />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-3 pt-16">
        <div className="grid gap-10 pb-12 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1.3fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">The easy way to make beautiful presentations. Type your idea, pick a look, and make it yours.</p>
            <p className="mt-4 text-sm text-slate-500">Made with care in Pune, India 🇮🇳</p>
          </div>
          <div>
            <h4 className={head}>Product</h4>
            <ul className={col}>
              <li><Link to="/gallery" className={lnk}>Templates</Link></li>
              <li><Link to="/#features" className={lnk}>Features</Link></li>
              <li><Link to="/#how" className={lnk}>How it works</Link></li>
              <li><Link to="/#pricing" className={lnk}>Pricing</Link></li>
            </ul>
          </div>
          <div>
            <h4 className={head}>Templates for</h4>
            <ul className={col}>{USE_CASES.map((c) => <li key={c.label}><Link to={`/gallery?cat=${encodeURIComponent(c.q)}`} className={lnk}>{c.label}</Link></li>)}</ul>
          </div>
          <div>
            <h4 className={head}>Your account</h4>
            <ul className={col}>
              {signedIn ? <li><Link to="/client/dashboard" className={lnk}>My studio</Link></li> : <>
                <li><button onClick={() => auth('signup')} className={lnk}>Create a free account</button></li>
                <li><button onClick={() => auth('login')} className={lnk}>Log in</button></li>
              </>}
              <li><button onClick={() => auth('forgot')} className={lnk}>Forgot password?</button></li>
            </ul>
          </div>
          <div>
            <h4 className={head}>Talk to us</h4>
            <ul className={col}>
              <li><button onClick={contact} className={`${lnk} inline-flex items-center gap-2`}><MessageSquareText size={15} />Send us a message</button></li>
              {email && <li><a href={`mailto:${email}`} className={`${lnk} inline-flex items-center gap-2 break-all`}><Mail size={15} className="shrink-0" />{email}</a></li>}
              <li className="inline-flex items-center gap-2"><MapPin size={15} />Pune, India</li>
            </ul>
          </div>
        </div>
        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-900/10 py-6 pb-24 text-sm text-slate-500 dark:border-white/10 sm:flex-row sm:pb-6">
          <span>© {new Date().getFullYear()} PPTStudio. All rights reserved.</span>
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="rounded-full border border-slate-900/10 px-3 py-1 transition hover:bg-white dark:border-white/10 dark:hover:bg-white/5">Back to top ↑</button>
        </div>
      </div>
    </footer>
  );
}

/** Measures an element's width (for scaling slide previews). */
export function useWidth<T extends HTMLElement>(fallback = 600) {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w] as const;
}
