import { useState } from 'react';
import { useApp } from '../../store/app';

/** Fixed provider identity colours (validated categorical slots 1–3; light / dark steps). Never re-ordered by rank. */
export const PROVIDER_COLORS: Record<string, { light: string; dark: string; label: string }> = {
  groq: { light: '#257de0', dark: '#338ced', label: 'Groq' },
  gemini: { light: '#f47230', dark: '#e76624', label: 'Gemini' },
  openrouter: { light: '#00b894', dark: '#00a888', label: 'OpenRouter' },
  mock: { light: '#9ca3af', dark: '#6b7280', label: 'Offline mock' },
};
export const providerColor = (id: string, dark: boolean) => (PROVIDER_COLORS[id] ?? PROVIDER_COLORS.mock)[dark ? 'dark' : 'light'];
export const providerLabel = (id: string) => PROVIDER_COLORS[id]?.label ?? id;

export function Legend({ keys }: { keys: string[] }) {
  const dark = useApp((s) => s.dark);
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
      {keys.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: providerColor(k, dark) }} />{providerLabel(k)}</span>
      ))}
    </div>
  );
}

type Row = { day: string } & Record<string, number | string>;
const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const niceMax = (v: number) => { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)); return Math.ceil(v / p) * p; };

/**
 * Daily bars. With several keys they stack (2px surface gap between segments, 4px rounded top).
 * Hover any column for the exact values.
 */
export function DailyBars({ rows, keys, single, height = 200 }: { rows: Row[]; keys: string[]; single?: { key: string; label: string; color: string }; height?: number }) {
  const dark = useApp((s) => s.dark);
  const [hover, setHover] = useState<number | null>(null);
  const series = single ? [single.key] : keys;
  const totals = rows.map((r) => series.reduce((a, k) => a + (Number(r[k]) || 0), 0));
  const max = niceMax(Math.max(1, ...totals));
  const W = 640, H = height, padL = 32, padB = 22, padT = 8;
  const plotH = H - padB - padT, plotW = W - padL - 4;
  const slot = plotW / Math.max(1, rows.length);
  const bw = Math.max(4, Math.min(28, slot * 0.62));
  const y = (v: number) => (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const surface = dark ? '#14141f' : '#ffffff';
  const every = Math.ceil(rows.length / 7);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Daily chart" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={padT + plotH - y(t)} y2={padT + plotH - y(t)} stroke={dark ? '#ffffff14' : '#0000000f'} />
            <text x={padL - 6} y={padT + plotH - y(t) + 4} textAnchor="end" fontSize="10" fill={dark ? '#9c9c9c' : '#666666'}>{Math.round(t)}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cx = padL + slot * i + slot / 2;
          let acc = 0;
          const segs = series.map((k) => ({ k, v: Number(r[k]) || 0 })).filter((s) => s.v > 0);
          return (
            <g key={r.day}>
              <rect x={cx - slot / 2} y={padT} width={slot} height={plotH} fill={hover === i ? (dark ? '#ffffff0d' : '#0000000a') : 'transparent'} onMouseEnter={() => setHover(i)} />
              {segs.map((s, j) => {
                const h = y(s.v);
                const top = padT + plotH - acc - h;
                acc += h;
                const last = j === segs.length - 1;
                const color = single ? single.color : providerColor(s.k, dark);
                return (
                  <g key={s.k} pointerEvents="none">
                    {last
                      ? <path d={`M${cx - bw / 2},${top + h} V${top + Math.min(4, h)} q0,-${Math.min(4, h)} ${Math.min(4, bw / 2)},-${Math.min(4, h)} H${cx + bw / 2 - Math.min(4, bw / 2)} q${Math.min(4, bw / 2)},0 ${Math.min(4, bw / 2)},${Math.min(4, h)} V${top + h} Z`} fill={color} />
                      : <rect x={cx - bw / 2} y={top} width={bw} height={h} fill={color} />}
                    {j > 0 && <line x1={cx - bw / 2} x2={cx + bw / 2} y1={top + h} y2={top + h} stroke={surface} strokeWidth={2} />}
                  </g>
                );
              })}
              {i % every === 0 && <text x={cx} y={H - 6} textAnchor="middle" fontSize="10" fill={dark ? '#9c9c9c' : '#666666'}>{short(r.day)}</text>}
            </g>
          );
        })}
      </svg>
      {hover !== null && rows[hover] && (
        <div className="pointer-events-none absolute top-0 z-10 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-white/10 dark:bg-[#1b1b28]"
          style={{ left: `min(calc(${((padL + slot * hover + slot / 2) / W) * 100}% + 8px), calc(100% - 150px))` }}>
          <div className="mb-1 font-semibold">{short(rows[hover].day)}</div>
          {series.map((k) => (
            <div key={k} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: single ? single.color : providerColor(k, dark) }} />{single ? single.label : providerLabel(k)}</span>
              <b className="tabular-nums">{Number(rows[hover][k]) || 0}</b>
            </div>
          ))}
          {!single && series.length > 1 && <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 dark:border-white/10"><span>Total</span><b className="tabular-nums">{totals[hover]}</b></div>}
        </div>
      )}
    </div>
  );
}
