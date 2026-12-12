/**
 * Reads an uploaded PowerPoint (.pptx / .potx) and turns it into a PPTStudio format:
 *  - the look: theme colours (accent 1/2, text, background) and the heading / body fonts → a brand snapshot
 *    rendered by the "My Brand" theme;
 *  - the structure: every slide mapped to the closest PPTStudio layout, with its own text kept as the example.
 * Plain regex reading of the Office XML (no external service, nothing executed from the file).
 */
import JSZip from 'jszip';
import type { BrandSnapshot, Slide } from '@slidegenie/shared';
import { AppError } from '../utils/logger.js';

const MAX_SLIDES = 40;

const decode = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');

/** Paragraph texts of an XML fragment (one entry per <a:p>, empty ones dropped). */
function paragraphs(xml: string): string[] {
  return [...xml.matchAll(/<a:p[ >][\s\S]*?<\/a:p>/g)]
    .map((m) => [...m[0].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => decode(t[1])).join('').trim())
    .filter(Boolean);
}

/** Resolves a relationship target (e.g. "../slideLayouts/slideLayout2.xml") against the folder of `from`. */
function resolve(from: string, target: string) {
  const parts = from.split('/').slice(0, -1);
  for (const seg of target.split('/')) { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg); }
  return parts.join('/');
}
const relsPath = (p: string) => { const i = p.lastIndexOf('/'); return `${p.slice(0, i)}/_rels/${p.slice(i + 1)}.rels`; };
async function rels(zip: JSZip, part: string): Promise<{ id: string; type: string; target: string }[]> {
  const x = await zip.file(relsPath(part))?.async('string');
  if (!x) return [];
  return [...x.matchAll(/<Relationship\b[^>]*>/g)].map((m) => ({
    id: m[0].match(/Id="([^"]+)"/)?.[1] ?? '', type: m[0].match(/Type="([^"]+)"/)?.[1] ?? '',
    target: resolve(part, m[0].match(/Target="([^"]+)"/)?.[1] ?? ''),
  }));
}

/* ── theme: colours + fonts ── */
function schemeColor(theme: string, name: string): string | undefined {
  const block = theme.match(new RegExp(`<a:${name}>([\\s\\S]*?)</a:${name}>`))?.[1] ?? '';
  return block.match(/srgbClr val="([0-9A-Fa-f]{6})"/)?.[1] ?? block.match(/lastClr="([0-9A-Fa-f]{6})"/)?.[1];
}
const SCHEME_MAP: Record<string, string> = { bg1: 'lt1', bg2: 'lt2', tx1: 'dk1', tx2: 'dk2', accent1: 'accent1', accent2: 'accent2', lt1: 'lt1', dk1: 'dk1', lt2: 'lt2', dk2: 'dk2' };
/** The background colour of a slide / layout / master <p:bg>, if it is a solid fill. */
function bgColor(xml: string, theme: string): string | undefined {
  const bg = xml.match(/<p:bg>([\s\S]*?)<\/p:bg>/)?.[1];
  if (!bg) return undefined;
  const fill = bg.match(/<a:solidFill>([\s\S]*?)<\/a:solidFill>/)?.[1] ?? bg.match(/<a:gradFill[\s\S]*?<a:gs [^>]*>([\s\S]*?)<\/a:gs>/)?.[1] ?? '';
  const rgb = fill.match(/srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
  if (rgb) return rgb;
  const sch = fill.match(/schemeClr val="(\w+)"/)?.[1] ?? bg.match(/<p:bgRef[^>]*>[\s\S]*?schemeClr val="(\w+)"/)?.[1];
  return sch && SCHEME_MAP[sch] ? schemeColor(theme, SCHEME_MAP[sch]) : undefined;
}
const lum = (hex: string) => {
  const n = parseInt(hex, 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/* ── slides ── */
interface Shape { ph: string; paras: string[] }
function shapes(xml: string): Shape[] {
  return [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map((m) => ({
    ph: m[0].match(/<p:ph\b[^>]*type="(\w+)"/)?.[1] ?? (/<p:ph\b/.test(m[0]) ? 'body' : 'shape'),
    paras: paragraphs(m[0]),
  }));
}
function table(xml: string): string[][] {
  const tbl = xml.match(/<a:tbl>[\s\S]*?<\/a:tbl>/)?.[0];
  if (!tbl) return [];
  return [...tbl.matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)].slice(0, 8)
    .map((r) => [...r[0].matchAll(/<a:tc\b[\s\S]*?<\/a:tc>/g)].slice(0, 5).map((c) => paragraphs(c[0]).join(' ').slice(0, 80)));
}

const clip = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const baseSlide = (layout: Slide['layout'], title: string, blocks: Slide['blocks'] = [], extra: Partial<Slide> = {}): Slide =>
  ({ id: '', layout, title: clip(title, 90), blocks, speakerNotes: '', image: null, ...extra });
const img = (q: string) => ({ image: { query: q.slice(0, 60) || 'presentation', url: '', alt: q.slice(0, 80), credit: '' } });

function toSlide(xml: string, layoutName: string, i: number, total: number): Slide {
  const sh = shapes(xml);
  let title = sh.filter((s) => s.ph === 'title' || s.ph === 'ctrTitle').flatMap((s) => s.paras).join(' ');
  const subtitle = sh.filter((s) => s.ph === 'subTitle').flatMap((s) => s.paras).join(' ');
  let bodies = sh.filter((s) => !['title', 'ctrTitle', 'subTitle', 'sldNum', 'dt', 'ftr', 'hdr'].includes(s.ph) && s.paras.length);
  // decks built from plain text boxes have no title placeholder: the first text box is the title
  if (!title && bodies.length) {
    const [first, ...others] = bodies;
    title = first.paras[0];
    bodies = first.paras.length > 1 ? [{ ...first, paras: first.paras.slice(1) }, ...others] : others;
  }
  const body = bodies.flatMap((s) => s.paras).map((p) => clip(p));
  const pics = (xml.match(/<p:pic>/g) ?? []).length;
  const hasChart = /c:chart\b|\/chart"/.test(xml);
  const tbl = table(xml);
  const ln = layoutName.toLowerCase();
  const t = title || body[0] || `Slide ${i + 1}`;
  const rest = body;

  if (i === 0 || /title slide/.test(ln) || sh.some((s) => s.ph === 'ctrTitle')) return baseSlide('title', t, [], { subtitle: clip(subtitle || rest[0] || '', 120) });
  if (i === total - 1 && /thank|question|contact|q\s*&\s*a|dhanyavad|shukriya/i.test(`${t} ${rest.join(' ')}`)) return baseSlide('closing', t, rest.length ? [{ type: 'paragraph', text: rest.slice(0, 2).join(' · ') }] : []);
  if (/section/.test(ln)) return baseSlide('section-header', t, [], { subtitle: clip(rest[0] ?? '', 120) });
  if (hasChart) return baseSlide('chart', t, [{ type: 'chart', chartType: 'bar', title: '', labels: ['[A]', '[B]', '[C]'], values: [1, 2, 3] }, { type: 'callout', text: '[Replace with your numbers]', tone: 'info' }]);
  if (tbl.length > 1) return baseSlide('comparison', t, [{ type: 'table', headers: tbl[0], rows: tbl.slice(1).map((r) => tbl[0].map((_, k) => r[k] ?? '')) }]);
  if (/^[“"«]/.test(rest[0] ?? '') && rest.length <= 2) return baseSlide('quote', t, [{ type: 'quote', text: rest[0].replace(/^[“"«]|[”"»]$/g, ''), author: rest[1] ?? '' }]);
  if (pics && !rest.length) return baseSlide('full-bleed', t, [], img(t));
  if (pics) return baseSlide(i % 2 ? 'image-right' : 'image-left', t, [{ type: 'bulletList', items: rest.slice(0, 6) }], img(t));
  if ((/two content|comparison/.test(ln) || bodies.length === 2) && bodies.length >= 2) {
    const col = (s: Shape) => ({ heading: '', items: s.paras.slice(0, 6).map((p) => clip(p)) });
    return baseSlide('two-column', t, [{ type: 'twoColumn', left: col(bodies[0]), right: col(bodies[1]) }]);
  }
  if (bodies.length >= 3 && bodies.length <= 4) {
    return baseSlide('three-cards', t, [{ type: 'cards', cards: bodies.slice(0, 4).map((b, k) => ({ icon: ['✨', '🎯', '🚀', '💡'][k], title: clip(b.paras[0] ?? '', 40), text: clip(b.paras.slice(1).join(' '), 90) })) }]);
  }
  if (!rest.length) return baseSlide('section-header', t, []);
  return baseSlide('title-bullets', t, [{ type: 'bulletList', items: rest.slice(0, 7) }]);
}

export interface ParsedFormat { slides: Slide[]; brand: BrandSnapshot; title: string }

export async function parsePptxFormat(buf: Buffer): Promise<ParsedFormat> {
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new AppError(400, 'This file is not a valid PowerPoint file (.pptx / .potx).'); }
  const pres = await zip.file('ppt/presentation.xml')?.async('string');
  if (!pres) throw new AppError(400, 'This file is not a valid PowerPoint file (.pptx / .potx).');

  // slide order comes from presentation.xml
  const presRels = await rels(zip, 'ppt/presentation.xml');
  const byId = new Map(presRels.map((r) => [r.id, r]));
  const order = [...pres.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map((m) => byId.get(m[1])?.target).filter((x): x is string => !!x);

  // theme (via the first master) + master background
  const masterPath = presRels.find((r) => r.type.endsWith('/slideMaster'))?.target ?? 'ppt/slideMasters/slideMaster1.xml';
  const master = (await zip.file(masterPath)?.async('string')) ?? '';
  const themePath = (await rels(zip, masterPath)).find((r) => r.type.endsWith('/theme'))?.target ?? 'ppt/theme/theme1.xml';
  const theme = (await zip.file(themePath)?.async('string')) ?? '';
  const accent1 = schemeColor(theme, 'accent1') ?? '4F46E5';
  const accent2 = schemeColor(theme, 'accent2') ?? 'F59E0B';
  const dk1 = schemeColor(theme, 'dk1') ?? '111827';
  const lt1 = schemeColor(theme, 'lt1') ?? 'FFFFFF';
  const font = (kind: 'major' | 'minor') => theme.match(new RegExp(`<a:${kind}Font>[\\s\\S]*?<a:latin typeface="([^"]+)"`))?.[1];

  const slides: Slide[] = [];
  let firstContentBg: string | undefined;
  for (const [i, path] of order.slice(0, MAX_SLIDES).entries()) {
    const xml = await zip.file(path)?.async('string');
    if (!xml) continue;
    const layoutPath = (await rels(zip, path)).find((r) => r.type.endsWith('/slideLayout'))?.target;
    const layoutXml = layoutPath ? (await zip.file(layoutPath)?.async('string')) ?? '' : '';
    const layoutName = layoutXml.match(/<p:cSld\b[^>]*name="([^"]*)"/)?.[1] ?? '';
    if (i > 0 && !firstContentBg) firstContentBg = bgColor(xml, theme) ?? bgColor(layoutXml, theme);
    slides.push(toSlide(xml, layoutName, i, Math.min(order.length, MAX_SLIDES)));
  }
  if (!slides.length) {
    // a template file (.potx) often has no slides: build a starter structure from its layouts
    slides.push(baseSlide('title', '[Presentation title]', [], { subtitle: '[Subtitle]' }),
      baseSlide('title-bullets', '[Key point]', [{ type: 'bulletList', items: ['[Point]', '[Point]', '[Point]'] }]),
      baseSlide('two-column', '[Compare]', [{ type: 'twoColumn', left: { heading: '[Left]', items: ['[Point]'] }, right: { heading: '[Right]', items: ['[Point]'] } }]),
      baseSlide('image-right', '[Visual]', [{ type: 'bulletList', items: ['[Point]', '[Point]'] }], img('presentation')),
      baseSlide('closing', 'Thank you', [{ type: 'paragraph', text: '[Contact]' }]));
  }

  const bg = firstContentBg ?? bgColor(master, theme) ?? lt1;
  // text colour: whichever theme colour reads best on the background
  const text = [dk1, lt1, '111827', 'FFFFFF'].sort((a, b) => contrast(b, bg) - contrast(a, bg))[0];
  const brand: BrandSnapshot = {
    primaryColor: `#${accent1}`, secondaryColor: `#${accent2}`, bgColor: `#${bg}`, textColor: `#${text}`,
    fontHeading: font('major'), fontBody: font('minor'),
  };
  return { slides, brand, title: slides[0]?.title ?? 'Uploaded format' };
}
