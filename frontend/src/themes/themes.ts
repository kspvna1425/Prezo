import type { BrandSnapshot } from '@shared';
import type { DecoKind } from '../components/slide/Deco';

export interface Theme {
  id: string;
  name: string;
  dark: boolean;
  /** CSS background for the slide */
  background: string;
  /** solid fallback used in PPTX */
  bgHex: string;
  surface: string;     // card background
  surfaceHex: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  headingFont: string;
  bodyFont: string;
  radius: number;
  cardShadow: string;
  titleWeight: number;
  titleTransform?: 'uppercase' | 'none';
  /** Canva-style decoration drawn behind the content. */
  deco?: DecoKind;
  /** Third decoration colour (defaults to accent2). */
  deco3?: string;
}

const DEVA = '"Noto Sans Devanagari"';
const stack = (f: string, kind: 'sans' | 'serif' | 'mono' = 'sans') =>
  `"${f}", ${DEVA}, ${kind === 'serif' ? 'Georgia, serif' : kind === 'mono' ? 'ui-monospace, monospace' : 'system-ui, sans-serif'}`;

const t = (x: Omit<Theme, 'radius' | 'cardShadow' | 'titleWeight'> & Partial<Theme>): Theme => ({
  radius: 18, cardShadow: '0 8px 30px rgba(0,0,0,.12)', titleWeight: 700, ...x,
});

export const THEMES: Theme[] = [
  t({ id: 'aurora', name: 'Aurora', dark: true, background: 'radial-gradient(1200px 600px at 10% 0%, #3b1d8f 0%, transparent 60%), radial-gradient(900px 600px at 100% 100%, #0e6b8c 0%, transparent 55%), #0d0b1e', bgHex: '0D0B1E', surface: 'rgba(255,255,255,.07)', surfaceHex: '1E1A36', border: 'rgba(255,255,255,.12)', text: '#F5F3FF', muted: '#B9B3D9', accent: '#A78BFA', accent2: '#22D3EE', headingFont: stack('Space Grotesk'), bodyFont: stack('Inter') }),
  t({ id: 'midnight', name: 'Midnight', dark: true, background: 'linear-gradient(160deg,#0b1220 0%,#111b33 100%)', bgHex: '0E1729', surface: '#16223d', surfaceHex: '16223D', border: '#24345a', text: '#E8EEFC', muted: '#93A3C4', accent: '#60A5FA', accent2: '#F472B6', headingFont: stack('Poppins'), bodyFont: stack('Inter') }),
  t({ id: 'corporate', name: 'Corporate', dark: false, background: '#ffffff', bgHex: 'FFFFFF', surface: '#F3F6FB', surfaceHex: 'F3F6FB', border: '#DCE3EE', text: '#0F1B2D', muted: '#5B6B82', accent: '#1D4ED8', accent2: '#0EA5E9', headingFont: stack('Poppins'), bodyFont: stack('Inter'), radius: 10, cardShadow: 'none' }),
  t({ id: 'ocean', name: 'Ocean', dark: false, background: 'linear-gradient(180deg,#ecfeff 0%,#ffffff 70%)', bgHex: 'F0FDFF', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#BAE6FD', text: '#083344', muted: '#3F6B78', accent: '#0891B2', accent2: '#14B8A6', headingFont: stack('Poppins'), bodyFont: stack('Inter') }),
  t({ id: 'sunset', name: 'Sunset', dark: true, background: 'linear-gradient(135deg,#2a0e2e 0%,#7a1f3d 55%,#e2683c 120%)', bgHex: '4A1535', surface: 'rgba(255,255,255,.10)', surfaceHex: '5C2244', border: 'rgba(255,255,255,.18)', text: '#FFF4EC', muted: '#F6C9B4', accent: '#FDBA74', accent2: '#FB7185', headingFont: stack('DM Serif Display', 'serif'), bodyFont: stack('Inter'), titleWeight: 400 }),
  t({ id: 'forest', name: 'Forest', dark: false, background: '#F4F7F1', bgHex: 'F4F7F1', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#D5E2CC', text: '#1D2B1A', muted: '#5A6B54', accent: '#2F7D32', accent2: '#B7791F', headingFont: stack('Merriweather', 'serif'), bodyFont: stack('Inter'), radius: 12 }),
  t({ id: 'slate', name: 'Slate', dark: true, background: '#1E232B', bgHex: '1E232B', surface: '#272E38', surfaceHex: '272E38', border: '#374151', text: '#F1F5F9', muted: '#A3AEBD', accent: '#38BDF8', accent2: '#FACC15', headingFont: stack('Inter'), bodyFont: stack('Inter'), radius: 8, cardShadow: 'none' }),
  t({ id: 'paper', name: 'Paper', dark: false, background: '#FBF8F1', bgHex: 'FBF8F1', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#E7DFCC', text: '#2B2620', muted: '#71685A', accent: '#B4532A', accent2: '#2F5D62', headingFont: stack('Playfair Display', 'serif'), bodyFont: stack('Lora', 'serif'), radius: 4, cardShadow: 'none' }),
  t({ id: 'chalk', name: 'Chalkboard', dark: true, background: 'radial-gradient(circle at 30% 20%, #2f4a3c 0%, #1f3329 70%)', bgHex: '22382D', surface: 'rgba(255,255,255,.06)', surfaceHex: '2C4638', border: 'rgba(255,255,255,.2)', text: '#F3F1E7', muted: '#C9D3C4', accent: '#FDE68A', accent2: '#93C5FD', headingFont: stack('Space Grotesk'), bodyFont: stack('Inter') }),
  t({ id: 'neon', name: 'Neon', dark: true, background: '#07070b', bgHex: '07070B', surface: '#12121a', surfaceHex: '12121A', border: '#2a2a3a', text: '#F8F8FF', muted: '#A1A1B5', accent: '#39FF88', accent2: '#FF3DCB', headingFont: stack('JetBrains Mono', 'mono'), bodyFont: stack('Inter'), radius: 6, titleTransform: 'uppercase' }),
  t({ id: 'rose', name: 'Rose', dark: false, background: 'linear-gradient(160deg,#fff1f2 0%,#ffffff 60%)', bgHex: 'FFF5F6', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#FBCFE8', text: '#3B0A1F', muted: '#7A4A5C', accent: '#E11D48', accent2: '#9333EA', headingFont: stack('DM Serif Display', 'serif'), bodyFont: stack('Inter'), titleWeight: 400 }),
  t({ id: 'minimal', name: 'Minimal', dark: false, background: '#ffffff', bgHex: 'FFFFFF', surface: '#FAFAFA', surfaceHex: 'FAFAFA', border: '#E5E5E5', text: '#111111', muted: '#6B6B6B', accent: '#111111', accent2: '#FF5A1F', headingFont: stack('Inter'), bodyFont: stack('Inter'), radius: 0, cardShadow: 'none', titleWeight: 800 }),
  t({ id: 'sand', name: 'Sand', dark: false, background: '#F5EFE6', bgHex: 'F5EFE6', surface: '#FFFBF5', surfaceHex: 'FFFBF5', border: '#E3D5C0', text: '#3A2E22', muted: '#7D6B57', accent: '#C2410C', accent2: '#0F766E', headingFont: stack('Poppins'), bodyFont: stack('Inter') }),
  t({ id: 'executive', name: 'Executive', dark: false, background: 'linear-gradient(180deg,#ffffff 0%,#f4f6fa 100%)', bgHex: 'F7F8FB', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#D9DEE8', text: '#0B1F3A', muted: '#52627A', accent: '#0B2A5B', accent2: '#B8892B', headingFont: stack('Playfair Display', 'serif'), bodyFont: stack('Inter'), radius: 6, cardShadow: '0 2px 10px rgba(11,31,58,.08)' }),
  t({ id: 'vibrant', name: 'Vibrant', dark: false, background: 'radial-gradient(900px 500px at 100% 0%, #ffe4ef 0%, transparent 60%), radial-gradient(700px 500px at 0% 100%, #fff1dc 0%, transparent 60%), #ffffff', bgHex: 'FFF7F9', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#FBCFE0', text: '#1F1033', muted: '#6B5B7B', accent: '#E8336D', accent2: '#FF8A00', headingFont: stack('Poppins'), bodyFont: stack('Inter'), radius: 22, titleWeight: 800 }),
  t({ id: 'onyx', name: 'Onyx', dark: true, background: 'radial-gradient(1000px 500px at 80% -10%, #2a2416 0%, transparent 55%), #0A0A0B', bgHex: '0E0D0C', surface: 'rgba(255,255,255,.04)', surfaceHex: '1A1815', border: 'rgba(212,175,55,.28)', text: '#F6F1E7', muted: '#B5AC99', accent: '#D4AF37', accent2: '#E8D9A8', headingFont: stack('Playfair Display', 'serif'), bodyFont: stack('Inter'), radius: 4, cardShadow: 'none', titleWeight: 400 }),
  t({ id: 'royal', name: 'Royal', dark: true, background: 'linear-gradient(160deg,#1e1035 0%,#2e1065 100%)', bgHex: '25104A', surface: 'rgba(255,255,255,.07)', surfaceHex: '35205C', border: 'rgba(250,204,21,.25)', text: '#FBF7FF', muted: '#CBB8EA', accent: '#FACC15', accent2: '#C084FC', headingFont: stack('Playfair Display', 'serif'), bodyFont: stack('Inter') }),
  /* ── Canva-style premium themes (decorated) ── */
  t({ id: 'pastel-blobs', name: 'Pastel Organic', dark: false, background: '#FFF8F1', bgHex: 'FFF8F1', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#F3DCCB', text: '#3D2C29', muted: '#7E6A63', accent: '#F4A88A', accent2: '#C8B6F2', deco3: '#A8DCC8', headingFont: stack('DM Serif Display', 'serif'), bodyFont: stack('Poppins'), titleWeight: 400, radius: 24, cardShadow: '0 10px 30px rgba(61,44,41,.08)', deco: 'blobs' }),
  t({ id: 'bold-geo', name: 'Bold Geometric', dark: false, background: '#FFD43B', bgHex: 'FFD43B', surface: '#FFF3B0', surfaceHex: 'FFF3B0', border: '#111111', text: '#111111', muted: '#3F3A1E', accent: '#111111', accent2: '#FF5A36', headingFont: stack('Poppins'), bodyFont: stack('Poppins'), titleWeight: 700, radius: 0, cardShadow: '6px 6px 0 #111', titleTransform: 'uppercase', deco: 'geo' }),
  t({ id: 'modern-arch', name: 'Modern Beige', dark: false, background: '#F2EBE3', bgHex: 'F2EBE3', surface: '#FBF7F2', surfaceHex: 'FBF7F2', border: '#D9CBBB', text: '#3B2F26', muted: '#7A6A5C', accent: '#B9866A', accent2: '#5F6F52', headingFont: stack('Playfair Display', 'serif'), bodyFont: stack('Inter'), titleWeight: 400, radius: 18, cardShadow: 'none', deco: 'arch' }),
  t({ id: 'retro-waves', name: 'Retro Groovy', dark: false, background: '#FFF1DC', bgHex: 'FFF1DC', surface: '#FFFAF1', surfaceHex: 'FFFAF1', border: '#F0C998', text: '#3E1F0D', muted: '#7B4B2A', accent: '#E8743B', accent2: '#F2B33D', deco3: '#8C4B2E', headingFont: stack('DM Serif Display', 'serif'), bodyFont: stack('Poppins'), titleWeight: 400, radius: 22, deco: 'waves' }),
  t({ id: 'pro-diagonal', name: 'Pro Blue Angles', dark: false, background: '#FFFFFF', bgHex: 'FFFFFF', surface: '#F2F6FF', surfaceHex: 'F2F6FF', border: '#D3DEF7', text: '#0E1A3A', muted: '#53607F', accent: '#1F4FFF', accent2: '#7CC4FF', headingFont: stack('Poppins'), bodyFont: stack('Inter'), radius: 12, cardShadow: '0 6px 20px rgba(31,79,255,.10)', deco: 'diagonal' }),
  t({ id: 'tech-grid', name: 'Tech Grid', dark: true, background: '#070B18', bgHex: '070B18', surface: 'rgba(255,255,255,.05)', surfaceHex: '111830', border: 'rgba(120,160,255,.22)', text: '#EAF0FF', muted: '#93A0C2', accent: '#4F8BFF', accent2: '#B05CFF', headingFont: stack('Space Grotesk'), bodyFont: stack('Inter'), radius: 14, cardShadow: '0 0 0 1px rgba(79,139,255,.15)', deco: 'grid' }),
  t({ id: 'playful-doodle', name: 'Playful Doodle', dark: false, background: '#F6F3FF', bgHex: 'F6F3FF', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#DCD3FF', text: '#25164F', muted: '#5C5285', accent: '#FF6B9A', accent2: '#4CC9F0', deco3: '#FFD166', headingFont: stack('Poppins'), bodyFont: stack('Poppins'), titleWeight: 700, radius: 26, deco: 'doodle' }),
  t({ id: 'eco-leaf', name: 'Eco Leaf', dark: false, background: '#F1F6EE', bgHex: 'F1F6EE', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#CFE0C5', text: '#1F3320', muted: '#56705A', accent: '#5E9C5A', accent2: '#B8D8A8', headingFont: stack('Merriweather', 'serif'), bodyFont: stack('Inter'), radius: 16, deco: 'leaf' }),
  t({ id: 'editorial-frame', name: 'Editorial Mono', dark: false, background: '#FAFAF7', bgHex: 'FAFAF7', surface: '#ffffff', surfaceHex: 'FFFFFF', border: '#1A1A1A', text: '#141414', muted: '#5E5E5E', accent: '#141414', accent2: '#E4572E', headingFont: stack('Playfair Display', 'serif'), bodyFont: stack('Inter'), titleWeight: 700, radius: 0, cardShadow: 'none', deco: 'frame' }),
  t({ id: 'gradient-glass', name: 'Gradient Glass', dark: true, background: 'linear-gradient(135deg,#3A0CA3 0%,#7209B7 45%,#F72585 100%)', bgHex: '5A0BAE', surface: 'rgba(255,255,255,.12)', surfaceHex: '6C2BC0', border: 'rgba(255,255,255,.28)', text: '#FFFFFF', muted: '#F1DDFF', accent: '#4CC9F0', accent2: '#FFB703', deco3: '#F72585', headingFont: stack('Poppins'), bodyFont: stack('Inter'), titleWeight: 700, radius: 22, deco: 'glass' }),
];

const isHex = (c?: string) => !!c && /^#?[0-9a-f]{6}$/i.test(c.trim());
const hex = (c: string) => (c.startsWith('#') ? c : `#${c}`);
function mix(h: string, w: number) {
  const n = parseInt(h.replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = (x: number) => Math.round(x + (255 - x) * w).toString(16).padStart(2, '0');
  return `#${m(r)}${m(g)}${m(b)}`;
}

/** a → b by w (0..1), both #rrggbb. */
function blend(a: string, b: string, w: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - w) + ((pb >> sh) & 255) * w).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** "My Brand" theme generated from the profile's brand section. */
export function brandTheme(b?: BrandSnapshot | null): Theme {
  const p = isHex(b?.primaryColor) ? hex(b!.primaryColor!.trim()) : '#4F46E5';
  const s = isHex(b?.secondaryColor) ? hex(b!.secondaryColor!.trim()) : '#F59E0B';
  const tint = mix(p, 0.94);
  // uploaded PowerPoint formats bring their own background + text colour
  if (isHex(b?.bgColor)) {
    const bg = hex(b!.bgColor!.trim());
    const n = parseInt(bg.slice(1), 16);
    const dark = ((n >> 16 & 255) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 < 140;
    const text = isHex(b?.textColor) ? hex(b!.textColor!.trim()) : dark ? '#F8FAFC' : '#111827';
    return t({
      id: 'my-brand', name: 'My Brand', dark,
      background: bg, bgHex: bg.slice(1).toUpperCase(),
      surface: dark ? blend(bg, '#ffffff', 0.08) : blend(bg, '#ffffff', 0.6), surfaceHex: (dark ? blend(bg, '#ffffff', 0.08) : blend(bg, '#ffffff', 0.6)).slice(1).toUpperCase(),
      border: dark ? blend(bg, '#ffffff', 0.2) : mix(p, 0.8), text, muted: blend(text, bg, 0.3),
      accent: p, accent2: s,
      headingFont: stack(b?.fontHeading || 'Poppins'), bodyFont: stack(b?.fontBody || 'Inter'),
    });
  }
  return t({
    id: 'my-brand', name: 'My Brand', dark: false,
    background: `linear-gradient(180deg, ${tint} 0%, #ffffff 55%)`, bgHex: tint.slice(1).toUpperCase(),
    surface: '#ffffff', surfaceHex: 'FFFFFF', border: mix(p, 0.8), text: '#111827', muted: '#4B5563',
    accent: p, accent2: s,
    headingFont: stack(b?.fontHeading || 'Poppins'), bodyFont: stack(b?.fontBody || 'Inter'),
  });
}

export function getTheme(id: string, brand?: BrandSnapshot | null): Theme {
  if (id === 'my-brand') return brandTheme(brand);
  return THEMES.find((x) => x.id === id) ?? THEMES[0];
}

export function allThemes(brand?: BrandSnapshot | null): Theme[] {
  return [brandTheme(brand), ...THEMES];
}

/** First font name of a CSS stack (for PPTX). */
export const firstFont = (stackCss: string) => stackCss.split(',')[0].replace(/["']/g, '').trim();
export const hexNoHash = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c.slice(1).toUpperCase() : 'FFFFFF');
