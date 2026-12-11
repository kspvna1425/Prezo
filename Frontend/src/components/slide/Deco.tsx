import type { Slide } from '@shared';
import type { Theme } from '../../themes/themes';

/**
 * Canva-style decoration behind the slide content: organic blobs, bold geometry, arches, retro waves…
 * Title / section / closing slides get the full design; content slides only a quiet corner accent so text stays readable.
 * Drawn in slide pixels (1280 × 720).
 */
export type DecoKind = 'blobs' | 'geo' | 'arch' | 'waves' | 'diagonal' | 'grid' | 'doodle' | 'leaf' | 'frame' | 'glass';

const HERO = new Set<Slide['layout']>(['title', 'section-header', 'closing', 'quote']);
const NONE = new Set<Slide['layout']>(['full-bleed', 'image-left', 'image-right']);

export function Deco({ theme: t, layout }: { theme: Theme; layout: Slide['layout'] }) {
  if (!t.deco || NONE.has(layout)) return null;
  const hero = HERO.has(layout);
  const a = t.accent, b = t.accent2, c = t.deco3 ?? t.accent2;
  return (
    <svg width={1280} height={720} viewBox="0 0 1280 720" style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }} aria-hidden>
      {hero ? <HeroDeco kind={t.deco} a={a} b={b} c={c} dark={t.dark} /> : <QuietDeco kind={t.deco} a={a} b={b} c={c} />}
    </svg>
  );
}

function HeroDeco({ kind, a, b, c, dark }: { kind: DecoKind; a: string; b: string; c: string; dark: boolean }) {
  switch (kind) {
    case 'blobs':
      return <>
        <path d="M1280 0 L1280 330 C1200 360 1110 300 1060 240 C990 160 1010 70 940 0 Z" fill={b} opacity={0.55} />
        <path d="M1280 0 L1280 200 C1230 230 1180 190 1150 140 C1120 90 1130 30 1090 0 Z" fill={a} opacity={0.6} />
        <path d="M0 720 L0 430 C70 400 160 450 200 520 C240 590 220 680 290 720 Z" fill={c} opacity={0.5} />
        <circle cx={1180} cy={610} r={28} fill={a} opacity={0.5} />
        <circle cx={120} cy={110} r={14} fill={b} opacity={0.7} />
      </>;
    case 'geo':
      return <>
        <circle cx={1230} cy={70} r={175} fill={a} />
        <circle cx={1170} cy={640} r={80} fill="none" stroke={b} strokeWidth={22} />
        <path d="M0 720 L0 560 A160 160 0 0 1 160 720 Z" fill={b} />
        {Array.from({ length: 16 }, (_, i) => <circle key={i} cx={70 + (i % 4) * 26} cy={70 + Math.floor(i / 4) * 26} r={5} fill={dark ? '#fff' : '#111'} opacity={0.5} />)}
      </>;
    case 'arch':
      return <>
        <path d="M1050 720 L1050 470 A115 115 0 0 1 1280 470 L1280 720 Z" fill={a} opacity={0.85} />
        <path d="M1090 720 L1090 500 A75 75 0 0 1 1240 500 L1240 720" fill="none" stroke={dark ? '#000' : '#fff'} strokeWidth={3} opacity={0.7} />
        <circle cx={1150} cy={110} r={50} fill={b} opacity={0.8} />
        <line x1={60} y1={660} x2={420} y2={660} stroke={a} strokeWidth={2} opacity={0.6} />
      </>;
    case 'waves':
      return <>
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M0 ${615 + i * 26} C 220 ${585 + i * 26} 420 ${655 + i * 26} 640 ${620 + i * 26} S 1060 ${585 + i * 26} 1280 ${615 + i * 26} L1280 720 L0 720 Z`}
            fill={[a, b, c, a][i]} opacity={[0.9, 0.85, 0.8, 1][i]} />
        ))}
        <circle cx={1170} cy={110} r={64} fill={b} />
        <circle cx={1170} cy={110} r={38} fill={a} />
      </>;
    case 'diagonal':
      return <>
        <path d="M1060 0 L1280 0 L1280 720 L1170 720 Z" fill={a} />
        <path d="M1130 0 L1280 0 L1280 300 Z" fill={b} opacity={0.9} />
        <rect x={64} y={640} width={120} height={10} fill={a} />
      </>;
    case 'grid':
      return <>
        {Array.from({ length: 21 }, (_, i) => <line key={`v${i}`} x1={i * 64} y1={0} x2={i * 64} y2={720} stroke={a} strokeOpacity={0.08} />)}
        {Array.from({ length: 12 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 64} x2={1280} y2={i * 64} stroke={a} strokeOpacity={0.08} />)}
        <defs><radialGradient id="dg"><stop offset="0" stopColor={a} stopOpacity={0.55} /><stop offset="1" stopColor={a} stopOpacity={0} /></radialGradient>
          <radialGradient id="dg2"><stop offset="0" stopColor={b} stopOpacity={0.45} /><stop offset="1" stopColor={b} stopOpacity={0} /></radialGradient></defs>
        <circle cx={1120} cy={120} r={320} fill="url(#dg)" />
        <circle cx={160} cy={680} r={280} fill="url(#dg2)" />
        <circle cx={1120} cy={120} r={90} fill="none" stroke={a} strokeWidth={2} opacity={0.6} />
      </>;
    case 'doodle':
      return <>
        <path d="M80 120 q 30 -40 60 0 t 60 0 t 60 0" fill="none" stroke={a} strokeWidth={8} strokeLinecap="round" />
        <path d="M1040 620 q 30 -40 60 0 t 60 0 t 60 0" fill="none" stroke={b} strokeWidth={8} strokeLinecap="round" />
        <circle cx={1160} cy={130} r={70} fill={c} />
        <rect x={90} y={560} width={80} height={80} rx={14} fill={b} transform="rotate(18 130 600)" />
        {[[260, 640, a], [1000, 90, b], [1220, 420, a], [60, 360, c], [620, 60, c]].map(([x, y, f], i) => <circle key={i} cx={x as number} cy={y as number} r={12} fill={f as string} />)}
        <path d="M1150 300 l8 22 22 8 -22 8 -8 22 -8 -22 -22 -8 22 -8z" fill={a} />
      </>;
    case 'leaf':
      return <>
        {[[1180, 80, 35, 1], [1090, 30, 65, 0.8], [1240, 200, 10, 0.7], [70, 660, 215, 0.9], [170, 700, 250, 0.7]].map(([x, y, r, o], i) => (
          <path key={i} d="M0 0 C 60 -70 160 -70 220 0 C 160 70 60 70 0 0 Z M0 0 L220 0" fill={i % 2 ? b : a} stroke={i % 2 ? a : b} strokeWidth={3}
            opacity={o} transform={`translate(${x} ${y}) rotate(${r}) scale(.9)`} />
        ))}
      </>;
    case 'frame':
      return <>
        <rect x={32} y={32} width={1216} height={656} fill="none" stroke={a} strokeWidth={2} />
        <rect x={1060} y={0} width={220} height={220} fill={a} />
        <circle cx={1060} cy={220} r={70} fill="none" stroke={b} strokeWidth={2} />
        <rect x={0} y={600} width={120} height={120} fill={b} opacity={0.85} />
      </>;
    case 'glass':
      return <>
        <defs><linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity={0.35} /><stop offset="1" stopColor="#fff" stopOpacity={0.05} /></linearGradient></defs>
        <circle cx={1200} cy={110} r={150} fill={a} opacity={0.75} />
        <circle cx={1180} cy={640} r={110} fill={b} opacity={0.7} />
        <rect x={1080} y={170} width={170} height={130} rx={26} fill="url(#gl)" stroke="#ffffff66" />
        <circle cx={140} cy={620} r={90} fill={c} opacity={0.6} />
      </>;
  }
}

function QuietDeco({ kind, a, b, c }: { kind: DecoKind; a: string; b: string; c: string }) {
  switch (kind) {
    case 'blobs': return <path d="M1280 720 L1280 600 C1230 590 1190 630 1180 670 C1172 700 1150 712 1120 720 Z" fill={b} opacity={0.55} />;
    case 'geo': return <><circle cx={1260} cy={710} r={90} fill={a} /><circle cx={1170} cy={700} r={22} fill="none" stroke={b} strokeWidth={6} /></>;
    case 'arch': return <path d="M1170 720 L1170 650 A55 55 0 0 1 1280 650 L1280 720 Z" fill={a} opacity={0.8} />;
    case 'waves': return <path d="M0 690 C 320 660 640 720 960 690 S 1180 670 1280 690 L1280 720 L0 720 Z" fill={a} opacity={0.85} />;
    case 'diagonal': return <path d="M1150 720 L1280 560 L1280 720 Z" fill={a} />;
    case 'grid': return <><defs><radialGradient id="qg"><stop offset="0" stopColor={a} stopOpacity={0.35} /><stop offset="1" stopColor={a} stopOpacity={0} /></radialGradient></defs><circle cx={1240} cy={700} r={220} fill="url(#qg)" /></>;
    case 'doodle': return <><circle cx={1235} cy={680} r={26} fill={c} /><path d="M1100 700 q 15 -20 30 0 t 30 0" fill="none" stroke={b} strokeWidth={5} strokeLinecap="round" /></>;
    case 'leaf': return <path d="M0 0 C 40 -45 105 -45 145 0 C 105 45 40 45 0 0 Z" fill={a} opacity={0.75} transform="translate(1150 700) rotate(-35)" />;
    case 'frame': return <><rect x={24} y={24} width={1232} height={672} fill="none" stroke={a} strokeWidth={1.5} opacity={0.6} /><rect x={1216} y={656} width={64} height={64} fill={a} /></>;
    case 'glass': return <circle cx={1250} cy={700} r={110} fill={a} opacity={0.5} />;
  }
}
