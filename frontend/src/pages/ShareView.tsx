import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Eye } from 'lucide-react';
import type { BrandSnapshot, Slide } from '@shared';
import { api, errMsg } from '../lib/api';
import { ScaledSlide } from '../components/slide/SlideView';

interface PublicDeck { id: string; title: string; themeId: string; slides: Slide[]; views: number; brand: BrandSnapshot | null; updatedAt: string }

/** Public read-only page — renders only slide content; the personal profile is never sent here. */
export default function ShareView() {
  const { shareId = '' } = useParams();
  const [deck, setDeck] = useState<PublicDeck | null>(null);
  const [err, setErr] = useState('');
  const [w, setW] = useState(Math.min(1100, window.innerWidth - 32));
  useEffect(() => { api.get<PublicDeck>(`/share/${shareId}`).then((d) => { setDeck(d); document.title = d.title; }).catch((e) => setErr(errMsg(e))); }, [shareId]);
  useEffect(() => {
    const r = () => setW(Math.min(1100, window.innerWidth - 32));
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);
  if (err) return <div className="grid h-full place-items-center p-6 text-center"><div><h1 className="mb-2 text-2xl font-bold">Link not available</h1><p className="text-slate-500">{err}</p></div></div>;
  if (!deck) return <div className="mx-auto max-w-5xl space-y-6 p-6">{[0, 1].map((i) => <div key={i} className="skeleton aspect-video" />)}</div>;
  return (
    <div className="min-h-full bg-slate-100 dark:bg-[#08080f]">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-white/10 dark:bg-[#0b0b14]/90">
        <div className="mx-auto flex max-w-[1100px] items-center gap-3 px-4 py-3">
          <h1 className="truncate text-lg font-bold">{deck.title}</h1>
          <span className="ml-auto flex items-center gap-1 text-sm text-slate-500"><Eye size={14} />{deck.views} views</span>
        </div>
      </header>
      <main className="mx-auto flex max-w-[1100px] flex-col items-center gap-6 px-4 py-6">
        {deck.slides.map((s, i) => (
          <div key={s.id} className="overflow-hidden rounded-xl shadow-xl"><ScaledSlide width={w} slide={s} themeId={deck.themeId} brand={deck.brand} pageNumber={i + 1} /></div>
        ))}
        <a href="/" className="mb-6 mt-2 flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"><img src="/logo-64.png" alt="" width={18} height={18} className="h-[18px] w-[18px] object-contain" />Made with PPTStudio</a>
      </main>
    </div>
  );
}
