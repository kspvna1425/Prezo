import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Maximize, X, MonitorPlay } from 'lucide-react';
import type { Deck } from '@shared';
import { api, errMsg } from '../lib/api';
import { SlideView, SLIDE_W, SLIDE_H } from '../components/slide/SlideView';
import { useApp } from '../store/app';

export const presentChannel = (id: string) => new BroadcastChannel(`slidepilot-present-${id}`);

export function useFitScale() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const r = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);
  return Math.min(size.w / SLIDE_W, size.h / SLIDE_H);
}

export default function Present() {
  const { id = '' } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const appBrand = useApp((s) => s.brand);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [i, setI] = useState(Number(sp.get('start') ?? 0));
  const [dir, setDir] = useState(1);
  const [chrome, setChrome] = useState(true);
  const scale = useFitScale();
  const chan = useRef<BroadcastChannel | null>(null);
  const hideTimer = useRef<number>();

  useEffect(() => { api.get<Deck>(`/decks/${id}`).then(setDeck).catch((e) => { alert(errMsg(e)); nav(-1); }); }, [id, nav]);

  const go = useCallback((n: number, broadcast = true) => {
    setI((cur) => {
      const max = (deck?.slides.length ?? 1) - 1;
      const next = Math.max(0, Math.min(max, n));
      setDir(next >= cur ? 1 : -1);
      if (broadcast) chan.current?.postMessage({ type: 'goto', index: next });
      return next;
    });
  }, [deck]);

  useEffect(() => {
    chan.current = presentChannel(id);
    chan.current.onmessage = (e) => {
      if (e.data?.type === 'goto') go(e.data.index, false);
      if (e.data?.type === 'hello') chan.current?.postMessage({ type: 'goto', index: iRef.current });
    };
    return () => chan.current?.close();
  }, [id, go]);
  const iRef = useRef(i);
  useEffect(() => { iRef.current = i; }, [i]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(iRef.current + 1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(iRef.current - 1); }
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(Infinity);
      else if (e.key === 'Escape' && !document.fullscreenElement) nav(`/editor/${id}`);
      else if (e.key.toLowerCase() === 'f') toggleFs();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [go, id, nav]);

  const toggleFs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()).catch?.(() => undefined);
  const poke = () => { setChrome(true); window.clearTimeout(hideTimer.current); hideTimer.current = window.setTimeout(() => setChrome(false), 2500); };
  useEffect(() => { poke(); return () => window.clearTimeout(hideTimer.current); }, []);

  if (!deck) return <div className="grid h-full place-items-center bg-black text-white">Loading…</div>;
  const s = deck.slides[i];
  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-black" onMouseMove={poke} style={{ cursor: chrome ? 'default' : 'none' }}
      onClick={(e) => { if ((e.target as HTMLElement).closest('button')) return; go(i + (e.clientX > window.innerWidth / 3 ? 1 : -1)); }}>
      <div className="absolute left-1/2 top-1/2" style={{ width: SLIDE_W * scale, height: SLIDE_H * scale, transform: 'translate(-50%,-50%)' }}>
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div key={s.id} custom={dir}
            initial={{ opacity: 0, x: dir * 60, scale: 0.98 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -dir * 60, scale: 0.98 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            style={{ position: 'absolute', inset: 0 }}>
            <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: SLIDE_W, height: SLIDE_H }}>
              <SlideView slide={s} themeId={deck.themeId} brand={deck.brand ?? appBrand} pageNumber={i + 1} />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className={`absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-sm text-white transition-opacity ${chrome ? 'opacity-100' : 'opacity-0'}`}>
        <button onClick={() => go(i - 1)} aria-label="Previous"><ChevronLeft size={18} /></button>
        <span className="tabular-nums">{i + 1} / {deck.slides.length}</span>
        <button onClick={() => go(i + 1)} aria-label="Next"><ChevronRight size={18} /></button>
        <span className="mx-1 h-4 w-px bg-white/30" />
        <button onClick={toggleFs} title="Fullscreen (F)"><Maximize size={16} /></button>
        <button onClick={() => window.open(`/presenter/${id}`, `presenter-${id}`, 'width=1200,height=760')} title="Open presenter view"><MonitorPlay size={16} /></button>
        <button onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); nav(`/editor/${id}`); }} title="Exit (Esc)"><X size={16} /></button>
      </div>
    </div>
  );
}
