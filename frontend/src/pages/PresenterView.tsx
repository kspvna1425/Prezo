import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RotateCcw, Pause, Play } from 'lucide-react';
import type { Deck } from '@shared';
import { api, errMsg } from '../lib/api';
import { ScaledSlide } from '../components/slide/SlideView';
import { plainText } from '../components/slide/EditableText';
import { presentChannel } from './Present';
import { useApp } from '../store/app';

/** Second-window presenter view: current + next slide, speaker notes, timer. Synced via BroadcastChannel. */
export default function PresenterView() {
  const { id = '' } = useParams();
  const appBrand = useApp((s) => s.brand);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [i, setI] = useState(0);
  const [secs, setSecs] = useState(0);
  const [running, setRunning] = useState(true);
  const chan = useRef<BroadcastChannel | null>(null);

  useEffect(() => { api.get<Deck>(`/decks/${id}`).then(setDeck).catch((e) => alert(errMsg(e))); }, [id]);
  useEffect(() => {
    chan.current = presentChannel(id);
    chan.current.onmessage = (e) => { if (e.data?.type === 'goto') setI(e.data.index); };
    chan.current.postMessage({ type: 'hello' });
    return () => chan.current?.close();
  }, [id]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  const go = (n: number) => {
    if (!deck) return;
    const next = Math.max(0, Math.min(deck.slides.length - 1, n));
    setI(next);
    chan.current?.postMessage({ type: 'goto', index: next });
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(i + 1); }
      if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(i - 1); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (!deck) return <div className="grid h-full place-items-center">Loading…</div>;
  const brand = deck.brand ?? appBrand;
  const mm = String(Math.floor(secs / 60)).padStart(2, '0'), ss = String(secs % 60).padStart(2, '0');
  const next = deck.slides[i + 1];
  return (
    <div className="flex h-full flex-col gap-4 bg-slate-900 p-4 text-white">
      <div className="flex items-center gap-3">
        <b>{deck.title}</b><span className="text-slate-400">Slide {i + 1} / {deck.slides.length}</span>
        <div className="ml-auto flex items-center gap-2 font-mono text-3xl tabular-nums">{mm}:{ss}
          <button className="btn-ghost !p-1.5" onClick={() => setRunning(!running)} aria-label="Pause timer">{running ? <Pause size={18} /> : <Play size={18} />}</button>
          <button className="btn-ghost !p-1.5" onClick={() => setSecs(0)} aria-label="Reset timer"><RotateCcw size={18} /></button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-2">
          <div className="text-xs uppercase tracking-wide text-slate-400">Current</div>
          <ScaledSlide width={Math.min(760, window.innerWidth - 40)} slide={deck.slides[i]} themeId={deck.themeId} brand={brand} pageNumber={i + 1} />
          <div className="flex gap-2">
            <button className="btn-outline !border-white/20" onClick={() => go(i - 1)}><ChevronLeft size={16} />Previous</button>
            <button className="btn-primary" onClick={() => go(i + 1)}>Next<ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="flex min-h-0 flex-col gap-3">
          <div className="text-xs uppercase tracking-wide text-slate-400">Next</div>
          {next ? <ScaledSlide width={380} slide={next} themeId={deck.themeId} brand={brand} /> : <div className="grid aspect-video w-[380px] place-items-center rounded bg-white/5 text-slate-400">End of presentation</div>}
          <div className="text-xs uppercase tracking-wide text-slate-400">Speaker notes</div>
          <div className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-lg bg-white/5 p-4 text-xl leading-relaxed">{plainText(deck.slides[i].speakerNotes) || <span className="text-slate-500">No notes for this slide.</span>}</div>
        </div>
      </div>
    </div>
  );
}
