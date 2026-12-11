import { useEffect, useLayoutEffect, useState } from 'react';

/*
 * The Prezo loading screen (#sp-splash in index.html) shows instantly and its percentage follows real progress:
 * files downloaded, the app starting, fonts ready, and the first page drawn. It stays up while a top-level page
 * is still downloading (<SplashHold /> is the Suspense fallback) and fades out once the page is on screen.
 * Later page changes show a thin progress bar along the top instead.
 */
declare global {
  interface Window { __spStage?: (percent: number, text?: string) => void; __spDone?: () => void }
}

const MIN_VISIBLE_MS = 500;
const startedAt = performance.now();
let holds = 0;
let done = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Reports a loading step to the loading screen (does nothing once it has gone). */
export function splashStage(percent: number, text?: string) {
  if (!done) window.__spStage?.(percent, text);
}

export function hideSplash() {
  if (done) return;
  done = true;
  if (window.__spDone) { window.__spDone(); return; }
  document.getElementById('sp-splash')?.remove();
}

function schedule() {
  if (done) return;
  clearTimeout(timer);
  const wait = Math.max(30, MIN_VISIBLE_MS - (performance.now() - startedAt));
  timer = setTimeout(() => { if (holds === 0) hideSplash(); }, wait);
}

/** Suspense fallback: keeps the loading screen up while a page is downloading; afterwards shows the top bar. */
export function SplashHold() {
  useLayoutEffect(() => {
    holds++;
    splashStage(88, 'Opening the page…');
    return () => { holds--; schedule(); };
  }, []);
  return done ? <TopProgress /> : null;
}

/** Call once from the root component: hides the loading screen if nothing is loading. */
export function useSplashReady() {
  useEffect(() => {
    splashStage(80, 'Starting the studio…');
    let live = true;
    // fonts are part of what makes the page look right: wait for them (but never longer than ~1.5 s)
    const fonts = document.fonts?.ready ?? Promise.resolve();
    Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]).then(() => { if (live) { splashStage(92, 'Almost ready…'); schedule(); } });
    return () => { live = false; };
  }, []);
}

/** Thin gradient bar along the top of the screen while a page loads (the style most websites use). */
export function TopProgress() {
  const [w, setW] = useState(8);
  useEffect(() => {
    const t = setInterval(() => setW((x) => (x < 90 ? x + (90 - x) * 0.12 : x)), 120);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      <div className="fixed inset-x-0 top-0 z-[9999] h-[3px]" role="progressbar" aria-label="Loading page" aria-valuenow={Math.round(w)}>
        <div className="h-full bg-gradient-to-r from-violet-600 via-pink-500 to-amber-400 shadow-[0_0_10px_rgba(217,70,239,.6)] transition-[width] duration-200" style={{ width: `${w}%` }} />
      </div>
      <div className="flex min-h-[50vh] items-center justify-center">
        <img src="/logo-96.png" alt="" width={48} height={48} className="h-12 w-12 animate-pulse rounded-xl object-contain shadow-lg" />
      </div>
    </>
  );
}

/** Kept for pages that want a small in-page loader. */
export const InlineLoader = TopProgress;
