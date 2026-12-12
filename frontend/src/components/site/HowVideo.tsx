import { useEffect, useRef, useState } from 'react';
import { Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';

const SRC = '/videos/how-it-works.mp4';

/**
 * The "How it works" video: plays muted on a loop while it is on screen (browsers only autoplay muted video),
 * with play/pause, sound, full screen and a progress bar.
 */
export function HowVideo() {
  const box = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const userPaused = useRef(false);

  // play only while visible, to save battery and data
  useEffect(() => {
    const v = vid.current, el = box.current;
    if (!v || !el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !userPaused.current) v.play().catch(() => undefined);
      else if (!e.isIntersecting) v.pause();
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const toggle = () => {
    const v = vid.current; if (!v) return;
    if (v.paused) { userPaused.current = false; v.play().catch(() => undefined); } else { userPaused.current = true; v.pause(); }
  };
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const v = vid.current; if (!v || !v.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    v.currentTime = ((e.clientX - r.left) / r.width) * v.duration;
  };
  const btn = 'grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30';

  return (
    <div className="relative flex w-full flex-col">
      {/* soft glow behind the frame */}
      <div className="pointer-events-none absolute -inset-4 rounded-[2.25rem] bg-gradient-to-br from-brand-400/40 via-fuchsia-400/30 to-cyan-300/40 blur-2xl" />
      <div ref={box} className="group relative flex flex-1 flex-col overflow-hidden rounded-3xl bg-slate-950 shadow-2xl shadow-brand-900/30 ring-1 ring-black/10 dark:ring-white/10">
        {/* window bar */}
        <div className="flex items-center gap-2 border-b border-white/10 bg-slate-900 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="ml-3 truncate text-xs font-medium text-white/60">How PPTStudio works</span>
        </div>
        {failed ? (
          <div className="grid aspect-video flex-1 place-items-center bg-gradient-to-br from-brand-50 to-fuchsia-50 text-sm font-semibold text-slate-500">PPTStudio: ideas in, beautiful decks out.</div>
        ) : (
          <div className="relative aspect-video flex-1 cursor-pointer lg:aspect-auto" onClick={toggle}>
            <video ref={vid} src={SRC} className="absolute inset-0 block h-full w-full bg-black object-cover" muted={muted} loop playsInline preload="metadata"
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(true)}
              onTimeUpdate={(e) => { const v = e.currentTarget; setProgress(v.duration ? v.currentTime / v.duration : 0); }}
              aria-label="Video: how PPTStudio works" />
            {!playing && (
              <span className="absolute inset-0 grid place-items-center bg-black/25">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-white text-brand-600 shadow-2xl transition group-hover:scale-105"><Play size={26} className="ml-1 fill-current" /></span>
              </span>
            )}
            {/* controls */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
              <div className="mb-2.5 h-1.5 cursor-pointer rounded-full bg-white/25" onClick={seek}>
                <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-fuchsia-400" style={{ width: `${progress * 100}%` }} />
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className={btn} onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}</button>
                <button type="button" className={btn} onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Turn sound on' : 'Mute'}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
                <span className="ml-1 text-xs font-medium text-white/80">{muted ? 'Tap the speaker for sound' : 'Sound on'}</span>
                <button type="button" className={`${btn} ml-auto`} onClick={() => vid.current?.requestFullscreen?.().catch(() => undefined)} aria-label="Full screen"><Maximize2 size={15} /></button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
