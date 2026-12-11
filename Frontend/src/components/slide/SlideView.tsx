import type { Block, BrandSnapshot, Slide, SlideImage } from '@shared';
import { getTheme, type Theme } from '../../themes/themes';
import { BlockView, blockTextLength } from './Blocks';
import { EditableText, plainText } from './EditableText';
import { ImageIcon } from 'lucide-react';
import { Deco } from './Deco';

export const SLIDE_W = 1280;
export const SLIDE_H = 720;

export interface SlideViewProps {
  slide: Slide;
  themeId: string;
  brand?: BrandSnapshot | null;
  editable?: boolean;
  onChange?: (s: Slide) => void;
  onImageClick?: () => void;
  onFocusBlock?: (i: number | null) => void;
  /** map of remote url -> data url (used by exports) */
  imageOverride?: Record<string, string>;
  pageNumber?: number;
}

function SlideImg({ image, theme, editable, onClick, style, override }: { image?: SlideImage | null; theme: Theme; editable?: boolean; onClick?: () => void; style?: React.CSSProperties; override?: Record<string, string> }) {
  const src = image?.url ? override?.[image.url] ?? image.url : '';
  return (
    <div onClick={editable ? onClick : undefined} className={editable ? 'sg-img-edit' : undefined}
      style={{ position: 'relative', overflow: 'hidden', cursor: editable ? 'pointer' : undefined, background: `linear-gradient(135deg, ${theme.accent}55, ${theme.accent2}55)`, ...style }}>
      {src ? (
        <img src={src} alt={image?.alt ?? ''} crossOrigin={src.startsWith('data:') ? undefined : 'anonymous'} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: theme.dark ? '#fff8' : '#0006' }}>
          <div style={{ textAlign: 'center' }}>
            <ImageIcon size={64} strokeWidth={1.2} />
            {editable && <div style={{ fontSize: 18, marginTop: 8 }}>Click to add image</div>}
          </div>
        </div>
      )}
      {image?.credit && src && (
        <div style={{ position: 'absolute', left: 10, bottom: 8, fontSize: 12, color: '#fff', background: 'rgba(0,0,0,.45)', padding: '2px 8px', borderRadius: 6 }}>{image.credit}</div>
      )}
    </div>
  );
}

function titleSize(title: string, base: number) {
  const len = plainText(title).length;
  if (len > 90) return base * 0.62;
  if (len > 60) return base * 0.75;
  if (len > 38) return base * 0.88;
  return base;
}

export function SlideView({ slide, themeId, brand, editable, onChange, onImageClick, onFocusBlock, imageOverride, pageNumber }: SlideViewProps) {
  const t = getTheme(themeId, brand);
  const align = slide.align;
  const set = (patch: Partial<Slide>) => onChange?.({ ...slide, ...patch });
  const setBlock = (i: number, b: Block) => set({ blocks: slide.blocks.map((x, k) => (k === i ? b : x)) });
  const textLen = slide.blocks.reduce((a, b) => a + blockTextLength(b), 0);
  const bodyFs = Math.max(17, Math.min(28, 30 - Math.max(0, textLen - 260) / 45));

  const Title = ({ size = 54, style }: { size?: number; style?: React.CSSProperties } = {}) => (
    <EditableText as="h1" value={slide.title} editable={editable} placeholder="Slide title" onCommit={(title) => set({ title })} onFocus={() => onFocusBlock?.(null)}
      style={{ margin: 0, fontFamily: t.headingFont, fontWeight: t.titleWeight, fontSize: titleSize(slide.title, size), lineHeight: 1.1, letterSpacing: '-0.01em', textTransform: t.titleTransform, textAlign: align, ...style }} />
  );
  const Subtitle = ({ size = 26, style }: { size?: number; style?: React.CSSProperties } = {}) =>
    slide.subtitle || editable ? (
      <EditableText value={slide.subtitle ?? ''} editable={editable} placeholder="Subtitle" onCommit={(subtitle) => set({ subtitle })} onFocus={() => onFocusBlock?.(null)}
        style={{ fontSize: size, color: t.muted, lineHeight: 1.35, textAlign: align, ...style }} />
    ) : null;
  const AccentBar = (_: object = {}) => <div style={{ width: 72, height: 6, borderRadius: 6, background: `linear-gradient(90deg, ${t.accent}, ${t.accent2})`, margin: align === 'center' ? '0 auto' : undefined }} />;

  const blocks = (w: number, h: number, fs = bodyFs, opts: { row?: boolean; gap?: number; align?: 'left' | 'center' | 'right' } = {}) => (
    <div style={{ display: 'flex', flexDirection: opts.row ? 'row' : 'column', gap: opts.gap ?? fs * 0.9, flex: 1, minHeight: 0, justifyContent: opts.row ? 'center' : undefined }}>
      {slide.blocks.map((b, i) => (
        <div key={i} style={{ flex: opts.row ? 1 : b.type === 'chart' || b.type === 'cards' || b.type === 'twoColumn' ? 1 : undefined, minHeight: 0 }} onFocusCapture={() => onFocusBlock?.(i)}>
          <BlockView block={b} theme={t} editable={editable} onChange={(nb) => setBlock(i, nb)} onFocus={() => onFocusBlock?.(i)} fontSize={fs}
            width={opts.row ? w / slide.blocks.length : w} height={b.type === 'chart' ? h : h / Math.max(1, slide.blocks.length)} align={opts.align ?? align} />
        </div>
      ))}
      {editable && slide.blocks.length === 0 && !['title', 'section-header', 'full-bleed'].includes(slide.layout) && (
        <div style={{ color: t.muted, fontSize: 20, opacity: 0.6, border: `2px dashed ${t.border}`, borderRadius: 12, padding: 24 }}>No content blocks — use “Add block” in the toolbar.</div>
      )}
    </div>
  );

  const P = 72; // page padding
  let content: React.ReactNode;
  switch (slide.layout) {
    case 'title':
      content = slide.image?.query || slide.image?.url ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', height: '100%' }}>
          <div style={{ padding: P, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 26 }}>
            {AccentBar({})}{Title({size: 66})}{Subtitle({size: 28})}{blocks(560, 200, 22)}
          </div>
          <SlideImg image={slide.image} theme={t} editable={editable} onClick={onImageClick} override={imageOverride} style={{ height: '100%' }} />
        </div>
      ) : (
        <div style={{ padding: P * 1.4, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: align === 'left' ? 'flex-start' : 'center', textAlign: align ?? 'center', gap: 28 }}>
          {AccentBar({})}{Title({size: 74, style: { textAlign: align ?? 'center' }})}{Subtitle({size: 30, style: { textAlign: align ?? 'center' }})}
          <div style={{ width: '70%' }}>{blocks(800, 160, 22, { align: align ?? 'center' })}</div>
        </div>
      );
      break;
    case 'section-header':
      content = (
        <div style={{ padding: P * 1.3, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 22, borderLeft: `14px solid ${t.accent}` }}>
          {Title({size: 80})}{Subtitle({size: 30})}{blocks(1000, 120, 22)}
        </div>
      );
      break;
    case 'image-left':
    case 'image-right': {
      const img = <SlideImg image={slide.image} theme={t} editable={editable} onClick={onImageClick} override={imageOverride} style={{ height: '100%' }} />;
      const text = (
        <div style={{ padding: `${P}px ${P * 0.85}px`, display: 'flex', flexDirection: 'column', gap: 26, minHeight: 0 }}>
          {Title({size: 46})}{Subtitle({size: 24})}{blocks(600, 420)}
        </div>
      );
      content = <div style={{ display: 'grid', gridTemplateColumns: slide.layout === 'image-left' ? '0.9fr 1.1fr' : '1.1fr 0.9fr', height: '100%' }}>{slide.layout === 'image-left' ? <>{img}{text}</> : <>{text}{img}</>}</div>;
      break;
    }
    case 'full-bleed':
      content = (
        <div style={{ position: 'relative', height: '100%' }}>
          <SlideImg image={slide.image} theme={t} editable={editable} onClick={onImageClick} override={imageOverride} style={{ position: 'absolute', inset: 0 }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,.78) 0%, rgba(0,0,0,.35) 60%, rgba(0,0,0,.1) 100%)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', left: P, bottom: P, width: '62%', color: '#fff', display: 'flex', flexDirection: 'column', gap: 20 }}>
            {Title({size: 60, style: { color: '#fff' }})}{Subtitle({size: 26, style: { color: '#ffffffd0' }})}
            <div style={{ color: '#fff' }}>{blocks(760, 200, 24)}</div>
          </div>
        </div>
      );
      break;
    case 'quote':
      content = (
        <div style={{ padding: P * 1.3, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 30 }}>
          {slide.title && Title({size: 30, style: { color: t.accent, textAlign: align ?? 'center' }})}
          {blocks(1000, 400, 30)}
        </div>
      );
      break;
    case 'big-stat': {
      const stats = slide.blocks.every((b) => b.type === 'stat');
      content = (
        <div style={{ padding: P, height: '100%', display: 'flex', flexDirection: 'column', gap: 34 }}>
          {AccentBar({})}{Title({size: 48})}{Subtitle({size: 24})}
          <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>{blocks(1136, 330, stats ? 30 : bodyFs, { row: stats, gap: 30 })}</div>
        </div>
      );
      break;
    }
    case 'closing':
      content = (
        <div style={{ padding: P * 1.2, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 22, background: `radial-gradient(700px 400px at 50% 110%, ${t.accent}33, transparent)` }}>
          {Title({size: 80, style: { textAlign: 'center' }})}{Subtitle({size: 28, style: { textAlign: 'center' }})}{AccentBar({})}
          <div style={{ minWidth: 520, maxWidth: 900 }}>{blocks(800, 260, 24, { align: 'center', gap: 14 })}</div>
        </div>
      );
      break;
    default: // title-bullets, two-column, three-cards, timeline, comparison, chart
      content = (
        <div style={{ padding: `${P * 0.85}px ${P}px`, height: '100%', display: 'flex', flexDirection: 'column', gap: 30 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{AccentBar({})}{Title({size: 48})}{Subtitle({size: 24})}</div>
          {blocks(1136, slide.subtitle ? 400 : 460)}
        </div>
      );
  }

  const logo = slide.showLogo && brand?.logoUrl ? (imageOverride?.[brand.logoUrl] ?? brand.logoUrl) : null;
  return (
    <div className="sg-slide" style={{
      width: SLIDE_W, height: SLIDE_H, position: 'relative', overflow: 'hidden', background: t.background,
      color: t.text, fontFamily: t.bodyFont, ...(slide.accentColor ? {} : {}),
    }}>
      <Deco theme={t} layout={slide.layout} />
      <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>{content}</div>
      {logo && <img src={logo} alt="logo" crossOrigin={logo.startsWith('data:') ? undefined : 'anonymous'} style={{ position: 'absolute', top: 28, right: 32, maxHeight: 54, maxWidth: 200, objectFit: 'contain' }} />}
      {pageNumber != null && slide.layout !== 'title' && slide.layout !== 'full-bleed' && (
        <div style={{ position: 'absolute', right: 28, bottom: 20, fontSize: 14, color: t.muted, opacity: 0.7 }}>{pageNumber}</div>
      )}
    </div>
  );
}

/** A SlideView scaled to any pixel width. */
export function ScaledSlide({ width, className, ...p }: SlideViewProps & { width: number; className?: string }) {
  const s = width / SLIDE_W;
  return (
    <div className={className} style={{ width, height: SLIDE_H * s, overflow: 'hidden', position: 'relative' }}>
      <div style={{ transform: `scale(${s})`, transformOrigin: '0 0', width: SLIDE_W, height: SLIDE_H }}>
        <SlideView {...p} />
      </div>
    </div>
  );
}
