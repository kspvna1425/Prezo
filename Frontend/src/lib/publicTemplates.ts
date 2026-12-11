import { useEffect, useState } from 'react';
import type { Slide } from '@shared';
import { api } from './api';
import type { Tpl } from '../pages/Home';
import { fillSample } from './sampleContent';

/** The built-in template library (public, no login needed). Loaded once per visit and shared by every page. */
let cache: Promise<Tpl[]> | null = null;
export function loadPublicTemplates(): Promise<Tpl[]> {
  if (!cache) cache = api.get<Tpl[]>('/templates').catch((e) => { cache = null; throw e; });
  return cache;
}

/** `null` while loading, `[]` if the server could not be reached. */
export function usePublicTemplates() {
  const [tpls, setTpls] = useState<Tpl[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadPublicTemplates().then((t) => live && setTpls(t)).catch(() => { if (live) { setTpls([]); setFailed(true); } });
    return () => { live = false; };
  }, []);
  return { tpls, failed };
}

/**
 * How a template slide looks in previews: the cover shows the template's name, and every [placeholder]
 * is replaced with realistic sample content so the slide looks like a finished, professional deck.
 */
export const showcaseSlide = (t: { name: string; description?: string; category?: string }, s: Slide, index = 0): Slide => {
  const filled = fillSample(s, t, index);
  return s.layout === 'title'
    ? { ...filled, title: t.name, subtitle: s.subtitle && !s.subtitle.includes('[') ? s.subtitle : filled.subtitle || t.description }
    : filled;
};

export const previewSlidesOf = (t: Tpl): Slide[] => (t.previewSlides?.length ? t.previewSlides : t.firstSlide ? [t.firstSlide] : []);

export function tierOf(t: Tpl): { label: string; className: string; hint: string } {
  if (t.tier === 'advanced' || t.advanced) return { label: 'Business', className: 'bg-slate-900 text-amber-300 ring-1 ring-amber-300/50', hint: 'Included in the Business plan.' };
  if (!t.tier) return { label: '', className: '', hint: 'Open it to see what your plan includes.' };
  if (t.tier === 'free') return { label: 'Free', className: 'bg-emerald-500 text-white', hint: 'Free for everyone, including the free trial.' };
  return { label: 'Premium', className: 'bg-gradient-to-r from-amber-300 to-orange-400 text-amber-950', hint: 'Included in every paid plan (from ₹99 a month).' };
}

/** Friendly words for slide layouts, for the "what's inside" list. */
export const LAYOUT_NAMES: Record<string, string> = {
  title: 'Cover slide', 'section-header': 'Section divider', 'title-bullets': 'Key points', 'image-left': 'Picture with text',
  'image-right': 'Text with picture', 'full-bleed': 'Full-screen picture', 'two-column': 'Two columns', 'three-cards': 'Three cards',
  'big-stat': 'Big number', quote: 'Quote', timeline: 'Timeline', comparison: 'Side-by-side comparison', chart: 'Chart', closing: 'Thank-you slide',
};
export const layoutName = (l: string) => LAYOUT_NAMES[l] ?? l.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
