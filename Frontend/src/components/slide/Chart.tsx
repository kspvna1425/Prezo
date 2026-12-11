import type { Theme } from '../../themes/themes';

interface Props { chartType: 'bar' | 'line' | 'pie'; labels: string[]; values: number[]; theme: Theme; width: number; height: number; title?: string }

export const chartPalette = (t: Theme) => [t.accent, t.accent2, '#10B981', '#F59E0B', '#EF4444', '#6366F1', '#14B8A6', '#EC4899'];
const fmt = (v: number) => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : `${+v.toFixed(2)}`);

export function Chart({ chartType, labels, values, theme, width, height, title }: Props) {
  const vals = values.map((v) => (Number.isFinite(v) ? v : 0));
  const pal = chartPalette(theme);
  const fontFamily = theme.bodyFont;
  const titleH = title ? 34 : 0;

  if (chartType === 'pie') {
    const total = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    const r = Math.min(width * 0.45, height - titleH) / 2 - 10;
    const cx = r + 20, cy = titleH + (height - titleH) / 2;
    let a0 = -Math.PI / 2;
    return (
      <svg width={width} height={height} style={{ fontFamily }}>
        {title && <text x={0} y={22} fill={theme.text} fontSize={20} fontWeight={600}>{title}</text>}
        {vals.map((v, i) => {
          const a1 = a0 + (Math.max(0, v) / total) * Math.PI * 2;
          const large = a1 - a0 > Math.PI ? 1 : 0;
          const d = vals.length === 1
            ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
            : `M ${cx} ${cy} L ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)} Z`;
          a0 = a1;
          return <path key={i} d={d} fill={pal[i % pal.length]} stroke={theme.dark ? '#0006' : '#fff'} strokeWidth={2} />;
        })}
        {labels.map((l, i) => (
          <g key={i} transform={`translate(${cx + r + 40}, ${titleH + 20 + i * 34})`}>
            <rect width={18} height={18} rx={4} fill={pal[i % pal.length]} />
            <text x={28} y={15} fill={theme.text} fontSize={18}>{l} — {fmt(vals[i] ?? 0)} ({Math.round(((vals[i] ?? 0) / total) * 100)}%)</text>
          </g>
        ))}
      </svg>
    );
  }

  const padL = 64, padB = 48, padT = titleH + 16, padR = 16;
  const w = width - padL - padR, h = height - padT - padB;
  const max = Math.max(...vals, 0), min = Math.min(...vals, 0);
  const span = max - min || 1;
  const y = (v: number) => padT + h - ((v - min) / span) * h;
  const ticks = 4;
  const n = Math.max(vals.length, 1);
  const bw = (w / n) * 0.6;
  const xc = (i: number) => padL + (w / n) * (i + 0.5);
  return (
    <svg width={width} height={height} style={{ fontFamily }}>
      {title && <text x={0} y={22} fill={theme.text} fontSize={20} fontWeight={600}>{title}</text>}
      {Array.from({ length: ticks + 1 }, (_, k) => {
        const v = min + (span * k) / ticks;
        return (
          <g key={k}>
            <line x1={padL} x2={padL + w} y1={y(v)} y2={y(v)} stroke={theme.border} strokeDasharray={k === 0 ? undefined : '4 4'} />
            <text x={padL - 10} y={y(v) + 5} textAnchor="end" fill={theme.muted} fontSize={15}>{fmt(v)}</text>
          </g>
        );
      })}
      {chartType === 'bar'
        ? vals.map((v, i) => (
            <g key={i}>
              <rect x={xc(i) - bw / 2} y={Math.min(y(v), y(0))} width={bw} height={Math.abs(y(v) - y(0))} rx={6} fill={pal[i % 2 === 0 ? 0 : 1]} />
              <text x={xc(i)} y={Math.min(y(v), y(0)) - 8} textAnchor="middle" fill={theme.text} fontSize={16} fontWeight={600}>{fmt(v)}</text>
            </g>
          ))
        : (
          <g>
            <polyline points={vals.map((v, i) => `${xc(i)},${y(v)}`).join(' ')} fill="none" stroke={theme.accent} strokeWidth={4} strokeLinejoin="round" />
            {vals.map((v, i) => (
              <g key={i}>
                <circle cx={xc(i)} cy={y(v)} r={7} fill={theme.accent} stroke={theme.dark ? '#000' : '#fff'} strokeWidth={2} />
                <text x={xc(i)} y={y(v) - 14} textAnchor="middle" fill={theme.text} fontSize={15} fontWeight={600}>{fmt(v)}</text>
              </g>
            ))}
          </g>
        )}
      {labels.map((l, i) => (
        <text key={i} x={xc(i)} y={padT + h + 28} textAnchor="middle" fill={theme.muted} fontSize={15}>{l.length > 14 ? `${l.slice(0, 13)}…` : l}</text>
      ))}
    </svg>
  );
}
