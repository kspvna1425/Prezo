import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/dm-serif-display/400.css';
import '@fontsource/dm-serif-display/400-italic.css';
import '@fontsource/merriweather/400.css';
import '@fontsource/merriweather/700.css';
import '@fontsource/lora/400.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import './index.css';
import App from './App';
import { useApp } from './store/app';
import { hideSplash, splashStage } from './components/SiteLoader';

splashStage(72, 'Starting the app…');

// one theme everywhere: apply the saved choice, and follow changes made in other tabs
document.documentElement.classList.toggle('dark', useApp.getState().dark);
window.addEventListener('storage', (e) => { if (e.key === 'sg-dark') useApp.getState().setDark(e.newValue === 'true'); });

/** Last line of defence: an unexpected error shows a friendly message with Reload — never a blank white page. */
class AppBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(e: unknown) { console.error('App error:', e); hideSplash(); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'Inter, system-ui, sans-serif' }}>
        <div style={{ textAlign: 'center', maxWidth: 420 }}>
          <div style={{ fontSize: 40 }}>✨</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: '8px 0' }}>Something went wrong</h1>
          <p style={{ color: '#64748b', fontSize: 14 }}>Please reload the page. If it keeps happening, go back to the home page.</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
            <button onClick={() => window.location.reload()} style={{ background: '#6a46e0', color: '#fff', border: 0, borderRadius: 10, padding: '8px 16px', fontWeight: 600, cursor: 'pointer' }}>Reload</button>
            <button onClick={() => { window.location.href = '/'; }} style={{ background: 'transparent', border: '1px solid #cbd5e1', borderRadius: 10, padding: '8px 16px', fontWeight: 600, cursor: 'pointer' }}>Home</button>
          </div>
        </div>
      </div>
    );
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppBoundary><App /></AppBoundary>
      <Toaster position="bottom-right" toastOptions={{ className: '!bg-white !text-slate-900 dark:!bg-slate-800 dark:!text-white !text-sm' }} />
    </BrowserRouter>
  </React.StrictMode>,
);
