import { lazy, Suspense, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { Spinner } from './ui';
import { takeAfterAuth } from '../lib/afterAuth';

const LoginForm = lazy(() => import('../pages/Login').then((m) => ({ default: m.LoginForm })));
const SignupForm = lazy(() => import('../pages/Signup').then((m) => ({ default: m.SignupForm })));
const ContactForm = lazy(() => import('./ContactForm'));
const ForgotPasswordForm = lazy(() => import('../pages/ForgotPassword').then((m) => ({ default: m.ForgotPasswordForm })));
const ContactAdminForm = lazy(() => import('../pages/Contact').then((m) => ({ default: m.ContactAdminForm })));

/**
 * A centred popup over a blurred page. It closes ONLY with the × button or the Esc key — clicking anywhere
 * (inside the form, or while selecting text and releasing outside) never closes it by accident.
 * The page behind does not scroll while it is open.
 */
export function Popup({ open, onClose, children, label, wide, size }: { open: boolean; onClose: () => void; children: React.ReactNode; label: string; wide?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[100] overflow-y-auto" role="dialog" aria-modal="true" aria-label={label}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-md" aria-hidden />
          <div className="relative flex min-h-full items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className={`relative w-full ${size === 'sm' ? 'max-w-sm' : wide || size === 'lg' ? 'max-w-2xl' : 'max-w-md'}`}>
              <button onClick={onClose} aria-label="Close"
                className="absolute -right-2 -top-2 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-slate-600 shadow-lg ring-1 ring-black/5 transition hover:rotate-90 hover:text-slate-900 dark:bg-[#1b1b2a] dark:text-slate-300 dark:ring-white/10 dark:hover:text-white">
                <X size={18} />
              </button>
              <Suspense fallback={<div className="card grid h-72 place-items-center"><Spinner size={26} className="text-brand-600" /></div>}>
                {children}
              </Suspense>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export type AuthMode = 'login' | 'signup' | 'help' | 'forgot' | null;

/**
 * Log in / sign up in a popup; the link at the bottom switches between the two without leaving the page.
 * `note` explains why we are asking (e.g. "Log in to open this template").
 * Closing it with × / Esc forgets any "take me there afterwards" path; finishing the form keeps it.
 */
export function AuthModal({ mode, setMode, note }: { mode: AuthMode; setMode: (m: AuthMode) => void; note?: string }) {
  const cancel = () => { takeAfterAuth(); setMode(null); };
  const done = () => setMode(null);
  return (
    <Popup open={!!mode} onClose={cancel} label={mode === 'signup' ? 'Create your account' : mode === 'help' ? 'Contact your administrator' : mode === 'forgot' ? 'Reset your password' : 'Sign in'}>
      {note && mode !== 'help' && mode !== 'forgot' && (
        <div className="mb-3 rounded-2xl border border-brand-200 bg-brand-50/95 px-4 py-2.5 text-center text-sm font-medium text-brand-800 shadow-sm backdrop-blur dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-100">{note}</div>
      )}
      {mode === 'signup'
        ? <SignupForm onSwitch={() => setMode('login')} onDone={done} onHelp={() => setMode('help')} />
        : mode === 'help'
          ? <ContactAdminForm onBack={() => setMode('login')} />
          : mode === 'forgot'
            ? <ForgotPasswordForm onBack={() => setMode('login')} onDone={done} />
            : <LoginForm onSwitch={() => setMode('signup')} onDone={done} onHelp={() => setMode('help')} onForgot={() => setMode('forgot')} />}
    </Popup>
  );
}

/** The Contact Us form in a popup. */
export function ContactModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Popup open={open} onClose={onClose} label="Contact us" wide>
      <div className="card p-6 shadow-xl sm:p-8">
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-brand-600 dark:text-brand-400">Contact us</p>
        <h2 className="mt-2 text-2xl font-extrabold tracking-tight">How can we help?</h2>
        <p className="mb-5 mt-1 text-sm text-slate-500">Tell us what you need. We usually reply within one working day, by email or a call back on your mobile.</p>
        <ContactForm />
      </div>
    </Popup>
  );
}
