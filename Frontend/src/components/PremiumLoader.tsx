import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

const DEFAULT_STEPS = [
  'Reading your idea…',
  'Planning the story…',
  'Writing every slide…',
  'Choosing layouts and charts…',
  'Applying your template…',
  'Adding the final polish…',
];

/**
 * Premium loader for creating a presentation: orbiting gradient rings, a 3D stack of slides being dealt,
 * a shimmering title and rotating status lines. Pass `progress` (0..1) to show a real progress bar.
 */
export default function PremiumLoader({ title, subtitle, progress, steps = DEFAULT_STEPS, compact }: {
  title?: string; subtitle?: string; progress?: number; steps?: string[]; compact?: boolean;
}) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % steps.length), 2200);
    return () => clearInterval(t);
  }, [steps.length]);
  const size = compact ? 96 : 150;

  return (
    <div className={`relative mx-auto flex flex-col items-center text-center ${compact ? 'py-6' : 'py-16'}`} role="status" aria-live="polite">
      {/* glow */}
      <div className="pointer-events-none absolute left-1/2 top-6 h-56 w-56 -translate-x-1/2 rounded-full bg-gradient-to-br from-brand-500/30 via-fuchsia-500/25 to-amber-400/25 blur-3xl" />

      <div className="relative" style={{ width: size, height: size, perspective: 600 }}>
        {/* orbit rings */}
        <div className="absolute inset-0 rounded-full border-[3px] border-transparent [border-top-color:#7c5cf0] [border-right-color:#d946ef]" style={{ animation: 'sp-orbit 1.6s linear infinite' }} />
        <div className="absolute inset-[12%] rounded-full border-[3px] border-transparent [border-bottom-color:#f59e0b] [border-left-color:#22d3ee]" style={{ animation: 'sp-orbit-rev 2.2s linear infinite' }} />
        <div className="absolute inset-0" style={{ animation: 'sp-orbit 3.2s linear infinite' }}>
          <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fuchsia-400 shadow-[0_0_12px_4px_rgba(217,70,239,.6)]" />
        </div>
        {/* floating slide stack */}
        <div className="absolute inset-[28%]" style={{ transformStyle: 'preserve-3d', animation: 'sp-float 3s ease-in-out infinite' }}>
          {[0, 1, 2].map((k) => (
            <div key={k} className="absolute inset-0 rounded-md shadow-xl ring-1 ring-white/20"
              style={{
                transform: `translateZ(${k * 10}px) translate(${k * 4}px, ${-k * 4}px)`,
                background: ['linear-gradient(135deg,#f59e0b,#f97316)', 'linear-gradient(135deg,#22d3ee,#0ea5e9)', 'linear-gradient(135deg,#7c5cf0,#d946ef)'][k],
                animation: `sp-deal .6s ${k * 0.15}s both cubic-bezier(.2,.8,.2,1)`,
              }}>
              {k === 2 && (
                <div className="flex h-full w-full flex-col justify-center gap-[8%] p-[12%]">
                  <span className="h-[14%] w-3/4 rounded-sm bg-white/90" />
                  <span className="h-[8%] w-full rounded-sm bg-white/50" />
                  <span className="h-[8%] w-2/3 rounded-sm bg-white/50" />
                </div>
              )}
            </div>
          ))}
        </div>
        <Sparkles size={compact ? 14 : 18} className="absolute -right-1 top-2 animate-pulse text-amber-400" />
      </div>

      <h2 className={`sp-shimmer-text relative mt-7 font-extrabold tracking-tight ${compact ? 'text-lg' : 'text-2xl'}`}>{title ?? 'Creating your presentation'}</h2>
      <p key={i} className="relative mt-2 min-h-[1.25rem] text-sm font-medium text-slate-600 [animation:fadeIn_.45s_ease] dark:text-slate-300">{steps[i]}</p>
      {subtitle && <p className="relative mt-1 max-w-md text-sm text-slate-500">{subtitle}</p>}

      <div className="relative mt-6 h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
        {progress == null
          ? <div className="absolute inset-y-0 w-1/3 rounded-full bg-gradient-to-r from-brand-500 via-fuchsia-500 to-amber-400" style={{ animation: 'sp-shimmer 1.4s linear infinite', backgroundSize: '200% 100%', left: 0, right: 0, width: '100%' }} />
          : <div className="h-full rounded-full bg-gradient-to-r from-brand-500 via-fuchsia-500 to-amber-400 transition-all duration-500" style={{ width: `${Math.max(4, progress * 100)}%` }} />}
      </div>
      {progress != null && <div className="relative mt-1.5 text-xs font-semibold tabular-nums text-slate-500">{Math.round(progress * 100)}%</div>}
    </div>
  );
}
