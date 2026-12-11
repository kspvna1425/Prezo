import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { BrandSnapshot, Slide } from '@shared';
import { SlideView } from '../components/slide/SlideView';
import { API_BASE, authHeaders } from '../lib/api';

export interface ExportDeck { title: string; themeId: string; slides: Slide[]; brand?: BrandSnapshot | null }

const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(b); });

/** Fetch every remote image as a data URL (through the backend proxy so CORS never taints canvases). */
export async function inlineImages(deck: ExportDeck): Promise<Record<string, string>> {
  const urls = new Set<string>();
  for (const s of deck.slides) if (s.image?.url && /^https?:/.test(s.image.url)) urls.add(s.image.url);
  if (deck.brand?.logoUrl && /^https?:/.test(deck.brand.logoUrl)) urls.add(deck.brand.logoUrl);
  const out: Record<string, string> = {};
  await Promise.all([...urls].map(async (u) => {
    try {
      const r = await fetch(`${API_BASE}/api/images/proxy?url=${encodeURIComponent(u)}`, { credentials: 'include', headers: authHeaders(false) });
      if (!r.ok) throw new Error(String(r.status));
      out[u] = await blobToDataUrl(await r.blob());
    } catch {
      try {
        const r = await fetch(u, { mode: 'cors' });
        out[u] = await blobToDataUrl(await r.blob());
      } catch { out[u] = ''; /* placeholder instead of a broken / tainted image */ }
    }
  }));
  return out;
}

/** Render slides off-screen at full 1280×720 so they can be captured. Call cleanup() afterwards. */
export async function renderOffscreen(deck: ExportDeck, override: Record<string, string>, only?: number[]) {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-30000px;top:0;width:1280px;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);
  const idx = only ?? deck.slides.map((_, i) => i);
  flushSync(() => {
    root.render(
      <div>{idx.map((i) => (
        <div key={i} style={{ marginBottom: 20 }}>
          <SlideView slide={deck.slides[i]} themeId={deck.themeId} brand={deck.brand} imageOverride={override} pageNumber={i + 1} />
        </div>
      ))}</div>,
    );
  });
  await document.fonts.ready;
  const imgs = [...host.querySelectorAll('img')];
  await Promise.all(imgs.map((im) => (im.complete ? Promise.resolve() : new Promise((r) => { im.onload = r; im.onerror = r; }))));
  await new Promise((r) => setTimeout(r, 120));
  const els = [...host.querySelectorAll<HTMLElement>('.sg-slide')];
  return { els, cleanup: () => { root.unmount(); host.remove(); } };
}
