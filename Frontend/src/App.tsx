import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './store/app';
import { AdminShell, Shell } from './components/Shell';
import { api } from './lib/api';
import { ADMIN_LOGIN_PATH } from './lib/paths';
import { SplashHold, useSplashReady } from './components/SiteLoader';

const Landing = lazy(() => import('./pages/Landing'));
const ChatWidget = lazy(() => import('./components/ChatWidget'));
const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const AdminLogin = lazy(() => import('./pages/AdminLogin'));
const SetPassword = lazy(() => import('./pages/SetPassword'));
const ChangePasswordFirst = lazy(() => import('./pages/ChangePasswordFirst'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const Contact = lazy(() => import('./pages/Contact'));
const Home = lazy(() => import('./pages/Home'));
const Presentations = lazy(() => import('./pages/Dashboard'));
const NewDeck = lazy(() => import('./pages/NewDeck'));
const Editor = lazy(() => import('./pages/Editor'));
const Present = lazy(() => import('./pages/Present'));
const PresenterView = lazy(() => import('./pages/PresenterView'));
const ShareView = lazy(() => import('./pages/ShareView'));
const Templates = lazy(() => import('./pages/Templates'));
const Gallery = lazy(() => import('./pages/Gallery'));
const TemplateDetail = lazy(() => import('./pages/TemplateDetail'));
const Account = lazy(() => import('./pages/Settings'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));
const AdminUserForm = lazy(() => import('./pages/admin/UserForm'));
const AdminProviders = lazy(() => import('./pages/admin/Providers'));
const AdminAnalytics = lazy(() => import('./pages/admin/Analytics'));
const AdminActivity = lazy(() => import('./pages/admin/ActivityLogs'));
const AdminRequests = lazy(() => import('./pages/admin/ContactRequests'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AdminPremium = lazy(() => import('./pages/admin/Premium'));

function Protected({ children }: { children: JSX.Element }) {
  const token = useApp((s) => s.token);
  const mustChange = useApp((s) => !!s.user?.mustChangePassword);
  const unverified = useApp((s) => s.user?.emailVerified === false && s.user?.role !== 'admin');
  const loc = useLocation();
  if (!token) return <Navigate to="/client/login" state={{ from: loc.pathname }} replace />;
  if (mustChange) return <Navigate to="/change-password" replace />;
  // a new account gets no free trial until the email code is entered
  if (unverified) return <Navigate to="/verify-email" replace />;
  return children;
}

/**
 * The server checks admin rights on every /api/admin call (admin role AND a token from the admin login);
 * this only keeps everyone else out of the admin screens.
 */
function AdminOnly({ children }: { children: JSX.Element }) {
  const { token, user } = useApp();
  const loc = useLocation();
  // signed out → home page (never reveal the private admin sign-in address); a signed-in client → their dashboard
  if (!token || user?.role !== 'admin') return <Navigate to={token ? '/client/dashboard' : '/'} state={{ from: loc.pathname }} replace />;
  return children;
}

function AdminArea() {
  const [open, setOpen] = useState(0);
  const loc = useLocation();
  const refresh = useCallback(() => {
    api.get<{ open: number }>('/admin/contact-requests?status=open').then((r) => setOpen(r.open)).catch(() => undefined);
  }, []);
  useEffect(() => { refresh(); }, [refresh, loc.pathname]);
  // new client sign-ups and messages show up without reloading the page
  useEffect(() => { const t = setInterval(refresh, 30_000); return () => clearInterval(t); }, [refresh]);
  return <AdminShell openRequests={open} />;
}

/** Visiting a login page while signed in: go to the right dashboard for the role. */
function SignedInRedirect({ area }: { area: 'user' | 'admin' }) {
  const role = useApp((s) => s.user?.role);
  const from = (useLocation().state as { from?: string } | null)?.from;
  if (area === 'admin' && role !== 'admin') return <AdminLogin />;
  const home = role === 'admin' ? '/admin/dashboard' : '/client/dashboard';
  return <Navigate to={from && !/login|signup|SuperAdmin/i.test(from) ? from : home} replace />;
}

/** Redirect that keeps the "where was I going" state (old /login links). */
function KeepState({ to }: { to: string }) {
  return <Navigate to={to} state={useLocation().state} replace />;
}

export default function App() {
  const { token, loadProfile, fetchMe } = useApp();
  useEffect(() => {
    if (token) { fetchMe().catch(() => undefined); loadProfile().catch(() => undefined); }
  }, [token, fetchMe, loadProfile]);
  useSplashReady();

  return (
    <Suspense fallback={<SplashHold />}>
      <Routes>
        {/* public */}
        <Route path="/" element={<Landing />} />
        {/* clients (all client accounts share one login URL) */}
        <Route path="/client/login" element={token ? <SignedInRedirect area="user" /> : <Login />} />
        <Route path="/login" element={<KeepState to="/client/login" />} />
        <Route path="/client" element={<Navigate to="/client/dashboard" replace />} />
        <Route path="/signup" element={token ? <SignedInRedirect area="user" /> : <Signup />} />
        <Route path={ADMIN_LOGIN_PATH} element={token ? <SignedInRedirect area="admin" /> : <AdminLogin />} />
        <Route path="/contact" element={<Contact />} />
        {/* public template gallery: anyone can browse and open a template; using it asks to log in */}
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/gallery/:id" element={<TemplateDetail />} />
        <Route path="/set-password" element={<SetPassword />} />
        <Route path="/change-password" element={token ? <ChangePasswordFirst /> : <Navigate to="/client/login" replace />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={token ? <Navigate to="/client/dashboard" replace /> : <ForgotPassword />} />
        <Route path="/p/:shareId" element={<ShareView />} />

        {/* signed-in, full screen */}
        <Route path="/present/:id" element={<Protected><Present /></Protected>} />
        <Route path="/presenter/:id" element={<Protected><PresenterView /></Protected>} />
        <Route path="/editor/:id" element={<Protected><Editor /></Protected>} />

        {/* user area */}
        <Route element={<Protected><Shell /></Protected>}>
          <Route path="/client/dashboard" element={<Home />} />
          <Route path="/dashboard" element={<Navigate to="/client/dashboard" replace />} />
          <Route path="/new" element={<NewDeck />} />
          <Route path="/presentations" element={<Presentations />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/templates/:id" element={<TemplateDetail inApp />} />
          <Route path="/account/*" element={<Account />} />
          <Route path="/settings/*" element={<Navigate to="/account" replace />} />
        </Route>

        {/* admin area */}
        <Route path="/admin" element={<AdminOnly><Protected><AdminArea /></Protected></AdminOnly>}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="users/new" element={<AdminUserForm />} />
          <Route path="users/:id" element={<AdminUserForm />} />
          <Route path="providers" element={<AdminProviders />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="activity" element={<AdminActivity />} />
          <Route path="requests" element={<AdminRequests />} />
          <Route path="premium" element={<AdminPremium />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>

        <Route path="/home" element={<Navigate to="/client/dashboard" replace />} />
        <Route path="*" element={<Navigate to={token ? '/client/dashboard' : '/'} replace />} />
      </Routes>
      <Suspense fallback={null}><ChatWidget /></Suspense>
    </Suspense>
  );
}
