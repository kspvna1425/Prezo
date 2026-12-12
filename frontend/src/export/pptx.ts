/**
 * Native PPTX export with pptxgenjs: real editable text boxes, native tables and charts,
 * images, theme colors + fonts, and speaker notes. Coordinates in inches on a 13.333×7.5 slide.
 */
import PptxGenJS from 'pptxgenjs';
import type { Block, Slide } from '@shared';
import { getTheme, firstFont, hexNoHash, type Theme } from '../themes/themes';
import { inlineImages, type ExportDeck } from './render';
import { plainText } from '../components/slide/EditableText';
import { chartPalette } from '../components/slide/Chart';
import { safeFileName } from '../lib/api';

type Pptx = InstanceType<typeof PptxGenJS>;
type PSlide = ReturnType<Pptx['addSlide']>;
type Run = { text: string; options?: Record<string, unknown> };

const W = 13.333, H = 7.5, M = 0.75;
const pt = (px: number) => Math.round(px * 0.75); // css px (on 1280 canvas) -> points

/** <b>/<i>/<u>/<br> html -> pptxgenjs text runs */
function runs(html: string, base: Record<string, unknown> = {}): Run[] {
  const out: Run[] = [];
  const re = /<(\/?)(b|i|u|br)\s*\/?>|([^<]+)/gi;
  let b = 0, i = 0, u = 0, m: RegExpExecArray | null;
  while ((m = re.exec(html ?? ''))) {
    if (m[3] !== undefined) {
      out.push({ text: plainText(m[3]), options: { ...base, bold: b > 0 || base.bold, italic: i > 0 || base.italic, underline: u > 0 ? { style: 'sng' } : undefined } });
      continue;
    }
    const tag = m[2].toLowerCase(), close = m[1] === '/';
    if (tag === 'br') out.push({ text: '', options: { ...base, breakLine: true } });
    else if (tag === 'b') b += close ? -1 : 1;
    else if (tag === 'i') i += close ? -1 : 1;
    else if (tag === 'u') u += close ? -1 : 1;
  }
  return out.length ? out : [{ text: '', options: base }];
}

const hx = (c: string) => hexNoHash(c);
const isLight = (t: Theme) => !t.dark;

class Builder {
  constructor(private pptx: Pptx, private s: PSlide, private t: Theme, private imgs: Record<string, string>) {}
  get head() { return firstFont(this.t.headingFont); }
  get body() { return firstFont(this.t.bodyFont); }

  text(html: string, x: number, y: number, w: number, h: number, o: Record<string, unknown> = {}) {
    const base = { fontFace: this.body, color: hx(this.t.text), ...o };
    this.s.addText(runs(html, base) as never, { x, y, w, h, valign: 'top', margin: 2, fit: 'shrink', ...base } as never);
  }
  title(html: string, x: number, y: number, w: number, h: number, size: number, align: 'left' | 'center' = 'left', color?: string) {
    const len = plainText(html).length;
    const sz = len > 60 ? size * 0.72 : len > 38 ? size * 0.86 : size;
    this.text(this.t.titleTransform === 'uppercase' ? html.toUpperCase() : html, x, y, w, h, {
      fontFace: this.head, fontSize: pt(sz), bold: this.t.titleWeight >= 600, align, valign: 'middle', color: color ?? hx(this.t.text),
    });
  }
  accentBar(x: number, y: number) {
    this.s.addShape(this.pptx.ShapeType.rect, { x, y, w: 0.75, h: 0.07, fill: { color: hx(this.t.accent) }, line: { type: 'none' } } as never);
  }
  card(x: number, y: number, w: number, h: number, topColor?: string) {
    this.s.addShape(this.pptx.ShapeType.roundRect, {
      x, y, w, h, rectRadius: Math.min(0.25, this.t.radius / 96),
      fill: { color: hx(this.t.surface.startsWith('#') ? this.t.surface : `#${this.t.surfaceHex}`) },
      line: { color: hx(this.t.border.startsWith('#') ? this.t.border : (isLight(this.t) ? '#DDDDDD' : '#444444')), width: 0.75 },
    } as never);
    if (topColor) this.s.addShape(this.pptx.ShapeType.rect, { x: x + 0.05, y, w: w - 0.1, h: 0.06, fill: { color: hx(topColor) }, line: { type: 'none' } } as never);
  }
  image(url: string | undefined, x: number, y: number, w: number, h: number, credit?: string) {
    const data = url ? this.imgs[url] ?? (url.startsWith('data:') ? url : '') : '';
    if (data) this.s.addImage({ data, x, y, w, h, sizing: { type: 'cover', w, h } } as never);
    else this.s.addShape(this.pptx.ShapeType.rect, { x, y, w, h, fill: { color: hx(this.t.accent), transparency: 70 }, line: { type: 'none' } } as never);
    if (data && credit) this.text(credit, x + 0.1, y + h - 0.35, w - 0.2, 0.3, { fontSize: 8, color: 'FFFFFF' });
  }

  /** Lay out blocks inside a box. */
  blocks(blocks: Block[], x: number, y: number, w: number, h: number, fs = 26, row = false, align: 'left' | 'center' | 'right' = 'left') {
    if (!blocks.length) return;
    if (row) {
      const gap = 0.3, bw = (w - gap * (blocks.length - 1)) / blocks.length;
      blocks.forEach((b, i) => this.block(b, x + i * (bw + gap), y, bw, h, fs, align));
      return;
    }
    const weight = (b: Block) => (['chart', 'cards', 'twoColumn', 'table', 'timeline', 'process'].includes(b.type) ? 3 : b.type === 'bulletList' || b.type === 'numberedList' ? Math.max(1.2, b.items.length * 0.55) : b.type === 'callout' ? 0.8 : 1.2);
    const total = blocks.reduce((a, b) => a + weight(b), 0);
    const gap = 0.2;
    let cy = y;
    for (const b of blocks) {
      const bh = ((h - gap * (blocks.length - 1)) * weight(b)) / total;
      this.block(b, x, cy, w, bh, fs, align);
      cy += bh + gap;
    }
  }

  block(b: Block, x: number, y: number, w: number, h: number, fs: number, align: 'left' | 'center' | 'right') {
    const t = this.t, muted = hx(t.muted), accent = hx(t.accent);
    switch (b.type) {
      case 'paragraph': {
        const head = b.level === 'h2' || b.level === 'h3';
        this.text(b.text, x, y, w, h, { fontSize: pt(b.level === 'h2' ? fs * 1.45 : b.level === 'h3' ? fs * 1.15 : fs), color: head ? hx(t.text) : muted, bold: head, fontFace: head ? this.head : this.body, align });
        break;
      }
      case 'bulletList':
      case 'numberedList': {
        const items = b.items.flatMap((it, i) => runs(it, {
          fontSize: pt(fs), color: hx(t.text), paraSpaceAfter: 6,
          bullet: align === 'center' ? false : b.type === 'numberedList' ? { type: 'number' } : { code: '25C6' }, indentLevel: 0,
        }).map((r, k, arr) => (k === arr.length - 1 && i < b.items.length - 1 ? { ...r, options: { ...r.options, breakLine: true } } : r)));
        this.s.addText(items as never, { x, y, w, h, valign: 'top', fit: 'shrink', fontFace: this.body, align } as never);
        break;
      }
      case 'quote':
        this.text(`“${b.text}”`, x + 0.3, y, w - 0.6, h * 0.75, { fontSize: pt(fs * 1.45), italic: true, fontFace: this.head, align: 'center', valign: 'middle' });
        if (b.author) this.text(`— ${b.author}`, x, y + h * 0.75, w, h * 0.25, { fontSize: pt(fs * 0.8), color: accent, bold: true, align: 'center' });
        break;
      case 'stat':
        this.card(x, y, w, h);
        this.text(b.value, x, y + h * 0.12, w, h * 0.5, { fontSize: pt(fs * 3), bold: true, color: accent, fontFace: this.head, align: 'center', valign: 'middle' });
        this.text(b.label, x + 0.2, y + h * 0.62, w - 0.4, h * 0.3, { fontSize: pt(fs * 0.85), color: muted, align: 'center' });
        break;
      case 'twoColumn': {
        const cw = (w - 0.35) / 2;
        (['left', 'right'] as const).forEach((side, i) => {
          const cx = x + i * (cw + 0.35);
          this.card(cx, y, cw, h, i === 0 ? t.accent : t.accent2);
          this.text(b[side].heading, cx + 0.25, y + 0.2, cw - 0.5, 0.55, { fontSize: pt(fs * 1.1), bold: true, fontFace: this.head });
          this.block({ type: 'bulletList', items: b[side].items }, cx + 0.25, y + 0.85, cw - 0.5, h - 1.0, fs * 0.9, 'left');
        });
        break;
      }
      case 'table': {
        const head = b.headers.map((c) => ({ text: plainText(c), options: { bold: true, color: t.dark ? '111111' : 'FFFFFF', fill: { color: accent } } }));
        const rows = b.rows.map((r, ri) => r.map((c, ci) => ({ text: plainText(c), options: { bold: ci === 0, fill: { color: ri % 2 ? hx(`#${t.surfaceHex}`) : hx(`#${t.bgHex}`) } } })));
        const n = Math.max(1, b.headers.length);
        this.s.addTable([head, ...rows] as never, {
          x, y, w, colW: Array(n).fill(w / n), fontFace: this.body, fontSize: Math.max(10, Math.min(pt(fs * 0.85), 18)), color: hx(t.text),
          border: { type: 'solid', color: hx(t.border.startsWith('#') ? t.border : '#888888'), pt: 0.5 }, valign: 'middle', autoPage: false,
        } as never);
        break;
      }
      case 'timeline':
      case 'process': {
        const n = Math.max(1, b.steps.length), gap = b.type === 'process' ? 0.45 : 0.25;
        const sw = (w - gap * (n - 1)) / n;
        if (b.type === 'timeline') this.s.addShape(this.pptx.ShapeType.rect, { x, y: y + 0.22, w, h: 0.05, fill: { color: accent }, line: { type: 'none' } } as never);
        b.steps.forEach((st, i) => {
          const sx = x + i * (sw + gap);
          if (b.type === 'timeline') {
            this.s.addShape(this.pptx.ShapeType.ellipse, { x: sx, y: y + 0.08, w: 0.32, h: 0.32, fill: { color: accent }, line: { color: t.dark ? '000000' : 'FFFFFF', width: 2 } } as never);
            this.text(st.label, sx, y + 0.55, sw, 0.5, { fontSize: pt(fs), bold: true, color: accent, fontFace: this.head });
            this.text(st.text, sx, y + 1.05, sw, h - 1.1, { fontSize: pt(fs * 0.85), color: muted });
          } else {
            this.card(sx, y, sw, h);
            this.text(st.label, sx + 0.15, y + 0.15, sw - 0.3, 0.5, { fontSize: pt(fs), bold: true, color: accent, fontFace: this.head });
            this.text(st.text, sx + 0.15, y + 0.7, sw - 0.3, h - 0.85, { fontSize: pt(fs * 0.85), color: muted });
            if (i < n - 1) this.text('→', sx + sw, y + h / 2 - 0.3, gap, 0.6, { fontSize: pt(fs * 1.4), color: accent, bold: true, align: 'center' });
          }
        });
        break;
      }
      case 'cards': {
        const n = Math.max(1, b.cards.length), gap = 0.3, cw = (w - gap * (n - 1)) / n;
        const cfs = Math.min(fs, 22);
        b.cards.forEach((c, i) => {
          const cx = x + i * (cw + gap);
          this.card(cx, y, cw, h);
          this.text(c.icon, cx + 0.25, y + 0.25, 0.8, 0.7, { fontSize: pt(cfs * 2) });
          this.text(c.title, cx + 0.25, y + 1.05, cw - 0.5, 0.6, { fontSize: pt(cfs * 1.15), bold: true, fontFace: this.head });
          this.text(c.text, cx + 0.25, y + 1.65, cw - 0.5, h - 1.8, { fontSize: pt(cfs * 0.88), color: muted });
        });
        break;
      }
      case 'chart': {
        const type = b.chartType === 'line' ? this.pptx.ChartType.line : b.chartType === 'pie' ? this.pptx.ChartType.pie : this.pptx.ChartType.bar;
        const colors = chartPalette(t).map(hx);
        this.s.addChart(type, [{ name: plainText(b.title) || 'Series 1', labels: b.labels.map(plainText), values: b.values }], {
          x, y, w, h, chartColors: b.chartType === 'pie' ? colors : [colors[0]],
          showTitle: !!b.title, title: plainText(b.title), titleColor: hx(t.text), titleFontFace: this.head, titleFontSize: 16,
          catAxisLabelColor: muted, valAxisLabelColor: muted, catAxisLabelFontFace: this.body, valAxisLabelFontFace: this.body,
          dataLabelColor: hx(t.text), showValue: b.chartType !== 'line', showLegend: b.chartType === 'pie', legendPos: 'r', legendColor: hx(t.text),
          valGridLine: { color: hx(t.border.startsWith('#') ? t.border : '#888888'), style: 'dash', size: 0.5 }, catGridLine: { style: 'none' },
          lineSize: 3, lineDataSymbolSize: 8, barGapWidthPct: 60,
        } as never);
        break;
      }
      case 'callout': {
        const c = b.tone === 'success' ? '10B981' : b.tone === 'warning' ? 'F59E0B' : accent;
        this.s.addShape(this.pptx.ShapeType.rect, { x, y, w, h, fill: { color: c, transparency: 85 }, line: { type: 'none' } } as never);
        this.s.addShape(this.pptx.ShapeType.rect, { x, y, w: 0.07, h, fill: { color: c }, line: { type: 'none' } } as never);
        this.text(`${b.tone === 'success' ? '✅' : b.tone === 'warning' ? '⚠️' : '💡'}  ${b.text}`, x + 0.25, y, w - 0.4, h, { fontSize: pt(fs * 0.9), valign: 'middle' });
        break;
      }
    }
  }
}

/** Simple version of the on-screen Canva-style decoration (shapes in slide corners). */
function pptxDeco(pptx: PptxGenJS, s: PptxGenJS.Slide, t: ReturnType<typeof getTheme>, layout: Slide['layout']) {
  if (!t.deco || ['full-bleed', 'image-left', 'image-right'].includes(layout)) return;
  const px = (v: number) => v / 96;                       // slide pixels (1280 × 720) → inches
  const shape = (type: 'ellipse' | 'rect' | 'triangle', x: number, y: number, w: number, h: number, color: string, transparency = 0) =>
    s.addShape(pptx.ShapeType[type], { x: px(x), y: px(y), w: px(w), h: px(h), fill: { color: hx(color), transparency }, line: { type: 'none' } } as never);
  const hero = ['title', 'section-header', 'closing', 'quote'].includes(layout);
  const a = t.accent, b2 = t.accent2, c = t.deco3 ?? t.accent2;
  if (!hero) { shape('ellipse', 1180, 620, 200, 200, a, 40); return; }
  switch (t.deco) {
    case 'frame': shape('rect', 1060, 0, 220, 220, a); shape('rect', 0, 600, 120, 120, b2, 15); break;
    case 'diagonal': shape('rect', 1170, 0, 110, 720, a); shape('triangle', 1130, 0, 150, 300, b2, 10); break;
    case 'waves': shape('rect', 0, 660, 1280, 60, a); shape('ellipse', 1106, 46, 128, 128, b2); break;
    case 'arch': shape('rect', 1050, 470, 230, 250, a, 15); shape('ellipse', 1050, 355, 230, 230, a, 15); shape('ellipse', 1100, 60, 100, 100, b2, 20); break;
    default: shape('ellipse', 1055, -105, 350, 350, a, t.deco === 'geo' ? 0 : 35); shape('ellipse', -120, 560, 300, 300, c, 40); shape('ellipse', 1110, 580, 140, 140, b2, 30);
  }
}

export async function exportPptx(deck: ExportDeck) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = deck.title;
  pptx.author = 'PPTStudio';
  const t = getTheme(deck.themeId, deck.brand);
  const imgs = await inlineImages(deck);

  deck.slides.forEach((sl: Slide, idx) => {
    const s = pptx.addSlide();
    s.background = { color: t.bgHex };
    pptxDeco(pptx, s, t, sl.layout);
    const b = new Builder(pptx, s, t, imgs);
    const align = sl.align ?? 'left';
    const sub = sl.subtitle ?? '';
    const hasImg = !!(sl.image?.url || sl.image?.query);

    switch (sl.layout) {
      case 'title':
        if (hasImg) {
          b.image(sl.image?.url, W * 0.53, 0, W * 0.47, H, sl.image?.credit);
          b.accentBar(M, 2.2);
          b.title(sl.title, M, 2.4, W * 0.45, 1.8, 66);
          if (sub) b.text(sub, M, 4.3, W * 0.45, 1, { fontSize: pt(28), color: hx(t.muted) });
          b.blocks(sl.blocks, M, 5.3, W * 0.45, 1.5, 22);
        } else {
          b.accentBar(W / 2 - 0.375, 2.0);
          b.title(sl.title, 1, 2.2, W - 2, 1.9, 74, 'center');
          if (sub) b.text(sub, 1.5, 4.2, W - 3, 0.9, { fontSize: pt(30), color: hx(t.muted), align: 'center' });
          b.blocks(sl.blocks, 2, 5.2, W - 4, 1.5, 22, false, 'center');
        }
        break;
      case 'section-header':
        s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.15, h: H, fill: { color: hx(t.accent) }, line: { type: 'none' } } as never);
        b.title(sl.title, 1, 3.6, W - 2, 1.6, 80);
        if (sub) b.text(sub, 1, 5.2, W - 2, 0.8, { fontSize: pt(30), color: hx(t.muted) });
        b.blocks(sl.blocks, 1, 6.0, W - 2, 1, 22);
        break;
      case 'image-left':
      case 'image-right': {
        const iw = W * (sl.layout === 'image-left' ? 0.45 : 0.45);
        const ix = sl.layout === 'image-left' ? 0 : W - iw;
        const tx = sl.layout === 'image-left' ? iw + 0.6 : M;
        const tw = W - iw - 0.6 - M;
        b.image(sl.image?.url, ix, 0, iw, H, sl.image?.credit);
        b.title(sl.title, tx, 0.6, tw, 1.3, 46);
        if (sub) b.text(sub, tx, 1.9, tw, 0.6, { fontSize: pt(24), color: hx(t.muted) });
        b.blocks(sl.blocks, tx, sub ? 2.6 : 2.1, tw, sub ? 4.3 : 4.8, 24);
        break;
      }
      case 'full-bleed':
        b.image(sl.image?.url, 0, 0, W, H, sl.image?.credit);
        s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: H, fill: { color: '000000', transparency: 45 }, line: { type: 'none' } } as never);
        b.title(sl.title, M, 3.6, W * 0.62, 1.4, 60, 'left', 'FFFFFF');
        if (sub) b.text(sub, M, 5.0, W * 0.62, 0.7, { fontSize: pt(26), color: 'EEEEEE' });
        b.blocks(sl.blocks.map((x) => x), M, 5.7, W * 0.62, 1.3, 22);
        break;
      case 'quote':
        if (sl.title) b.title(sl.title, 1, 0.8, W - 2, 0.8, 30, 'center', hx(t.accent));
        b.blocks(sl.blocks, 1.2, 1.8, W - 2.4, 4.8, 30);
        break;
      case 'big-stat': {
        b.accentBar(M, 0.7);
        b.title(sl.title, M, 0.85, W - 2 * M, 1.1, 48);
        if (sub) b.text(sub, M, 1.95, W - 2 * M, 0.6, { fontSize: pt(24), color: hx(t.muted) });
        const stats = sl.blocks.every((x) => x.type === 'stat');
        b.blocks(sl.blocks, M, 2.8, W - 2 * M, 3.6, stats ? 30 : 24, stats);
        break;
      }
      case 'closing':
        b.title(sl.title, 1, 1.4, W - 2, 1.5, 80, 'center');
        if (sub) b.text(sub, 1, 2.9, W - 2, 0.7, { fontSize: pt(28), color: hx(t.muted), align: 'center' });
        b.accentBar(W / 2 - 0.375, 3.75);
        b.blocks(sl.blocks, 3, 4.1, W - 6, 2.8, 24, false, 'center');
        break;
      default: {
        b.accentBar(M, 0.6);
        b.title(sl.title, M, 0.75, W - 2 * M - (sl.showLogo ? 2.2 : 0), 1.1, 48, align === 'center' ? 'center' : 'left');
        if (sub) b.text(sub, M, 1.85, W - 2 * M, 0.6, { fontSize: pt(24), color: hx(t.muted) });
        b.blocks(sl.blocks, M, sub ? 2.6 : 2.15, W - 2 * M, sub ? 4.4 : 4.85, 24, false, align);
      }
    }

    const logo = sl.showLogo && deck.brand?.logoUrl ? imgs[deck.brand.logoUrl] ?? (deck.brand.logoUrl.startsWith('data:') ? deck.brand.logoUrl : '') : '';
    if (logo) s.addImage({ data: logo, x: W - 2.45, y: 0.3, w: 2.1, h: 0.56, sizing: { type: 'contain', w: 2.1, h: 0.56 } } as never);
    if (sl.layout !== 'title' && sl.layout !== 'full-bleed') b.text(String(idx + 1), W - 0.8, H - 0.45, 0.5, 0.3, { fontSize: 10, color: hx(t.muted), align: 'right' });
    if (sl.speakerNotes) s.addNotes(plainText(sl.speakerNotes));
  });

  const fileName = `${safeFileName(deck.title)}.pptx`;
  const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
  const { saveBlob } = await import('../lib/api');
  saveBlob(blob, fileName);
  return blob;
}
