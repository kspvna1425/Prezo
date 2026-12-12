import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import type { SlideImage } from '@slidegenie/shared';

export interface ImageResult { url: string; thumb: string; alt: string; credit: string; creditUrl?: string; source: string }

/** Pluggable AI image providers. Add a free or paid model by implementing this interface. */
export interface ImageProvider {
  name: string;
  generate(prompt: string): Promise<ImageResult | null>;
}

/** Example free provider (no key). Enable with AI_IMAGE_PROVIDER=pollinations */
const pollinations: ImageProvider = {
  name: 'pollinations',
  async generate(prompt) {
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(`${prompt}, professional presentation photo, high quality`)}?width=1280&height=720&nologo=true`;
    return { url, thumb: url, alt: prompt, credit: 'AI image (Pollinations)', source: 'ai' };
  },
};
const AI_IMAGE_PROVIDERS: Record<string, ImageProvider> = { pollinations };
export function registerImageProvider(p: ImageProvider) { AI_IMAGE_PROVIDERS[p.name] = p; }

async function unsplash(q: string, n: number): Promise<ImageResult[]> {
  if (!config.images.unsplashKey) return [];
  const res = await fetch(`https://api.unsplash.com/search/photos?per_page=${n}&orientation=landscape&query=${encodeURIComponent(q)}`, {
    headers: { Authorization: `Client-ID ${config.images.unsplashKey}`, 'Accept-Version': 'v1' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Unsplash HTTP ${res.status}`);
  const j = (await res.json()) as { results: any[] };
  return j.results.map((r) => {
    // Unsplash guideline: trigger the download endpoint when a photo is used
    if (r.links?.download_location) fetch(`${r.links.download_location}&client_id=${config.images.unsplashKey}`).catch(() => undefined);
    return {
      url: `${r.urls.raw}&w=1600&q=80&fm=jpg&fit=crop`, thumb: r.urls.small, alt: r.alt_description ?? q,
      credit: `Photo by ${r.user.name} on Unsplash`, creditUrl: `${r.user.links.html}?utm_source=slidepilot&utm_medium=referral`, source: 'unsplash',
    };
  });
}

/** Openverse (WordPress.org): openly-licensed images, no API key. Used when Unsplash is not configured or finds nothing. */
async function openverse(q: string, n: number): Promise<ImageResult[]> {
  if (!config.images.openverse) return [];
  const res = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=${Math.min(n, 20)}&aspect_ratio=wide&mature=false`, {
    headers: { 'User-Agent': 'PPTStudio/1.0 (presentation maker)' }, signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
  const j = (await res.json()) as { results?: any[] };
  return (j.results ?? []).filter((r) => r.url && /^https:/.test(r.url)).map((r) => ({
    url: r.url, thumb: r.thumbnail || r.url, alt: r.title || q,
    credit: `${r.title ? `"${String(r.title).slice(0, 60)}"` : 'Photo'}${r.creator ? ` by ${r.creator}` : ''} · ${String(r.license ?? '').toUpperCase()} ${r.license_version ?? ''}`.trim(),
    creditUrl: r.foreign_landing_url, source: 'openverse',
  }));
}

export async function searchImages(q: string, n = 12): Promise<ImageResult[]> {
  for (const fn of [unsplash, openverse]) {
    try {
      const r = await fn(q, n);
      if (r.length) return r;
    } catch (e) {
      logger.warn(`[images] ${fn.name} failed: ${(e as Error).message}`);
    }
  }
  return [];
}

export function imagesConfigured() {
  return { unsplash: !!config.images.unsplashKey, openverse: config.images.openverse, ai: config.images.aiProvider || null };
}

/** Find one image for a slide. AI images if requested+configured, otherwise stock. */
export async function imageForSlide(query: string, source: string, alt: string): Promise<SlideImage | null> {
  if (!query) return null;
  if (source === 'AI images' && AI_IMAGE_PROVIDERS[config.images.aiProvider]) {
    try {
      const r = await AI_IMAGE_PROVIDERS[config.images.aiProvider].generate(query);
      if (r) return { query, url: r.url, alt, credit: r.credit };
    } catch (e) { logger.warn(`[images] AI provider failed: ${(e as Error).message}`); }
  }
  const [first] = await searchImages(query, 1);
  if (first) return { query, url: first.url, alt: alt || first.alt, credit: first.credit, creditUrl: first.creditUrl };
  return { query, url: '', alt, credit: '' }; // renderer shows a themed placeholder
}

