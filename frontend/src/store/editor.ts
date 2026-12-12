import { create } from 'zustand';
import type { Deck, Slide } from '@shared';

interface Snapshot { title: string; themeId: string; slides: Slide[] }

interface EditorState {
  deck: Deck | null;
  current: number;
  selectedBlock: number | null;
  past: Snapshot[];
  future: Snapshot[];
  version: number;      // increments on every change (drives autosave)
  savedVersion: number;
  load: (d: Deck) => void;
  setCurrent: (i: number) => void;
  setSelectedBlock: (i: number | null) => void;
  apply: (fn: (s: Snapshot) => Snapshot) => void;
  updateSlide: (i: number, s: Slide) => void;
  setSlides: (slides: Slide[]) => void;
  setTitle: (t: string) => void;
  setTheme: (id: string) => void;
  addSlide: (after: number, s?: Slide) => void;
  duplicateSlide: (i: number) => void;
  removeSlide: (i: number) => void;
  moveSlide: (from: number, to: number) => void;
  undo: () => void;
  redo: () => void;
  markSaved: (v: number) => void;
}

const uid = () => Math.random().toString(36).slice(2, 12);
const snap = (d: Deck): Snapshot => ({ title: d.title, themeId: d.themeId, slides: d.slides });

export const blankSlide = (): Slide => ({
  id: uid(), layout: 'title-bullets', title: 'New slide', blocks: [{ type: 'bulletList', items: ['First point', 'Second point'] }], speakerNotes: '',
});

export const useEditor = create<EditorState>((set, get) => ({
  deck: null, current: 0, selectedBlock: null, past: [], future: [], version: 0, savedVersion: 0,
  load: (deck) => set({ deck, current: 0, selectedBlock: null, past: [], future: [], version: 0, savedVersion: 0 }),
  setCurrent: (i) => set((st) => ({ current: Math.max(0, Math.min(i, (st.deck?.slides.length ?? 1) - 1)), selectedBlock: null })),
  setSelectedBlock: (i) => set({ selectedBlock: i }),
  apply: (fn) => {
    const d = get().deck;
    if (!d) return;
    const before = snap(d);
    const after = fn(before);
    set((st) => ({
      deck: { ...d, ...after },
      past: [...st.past.slice(-99), before],
      future: [],
      version: st.version + 1,
      current: Math.min(st.current, after.slides.length - 1),
    }));
  },
  updateSlide: (i, s) => get().apply((x) => ({ ...x, slides: x.slides.map((o, k) => (k === i ? s : o)) })),
  setSlides: (slides) => get().apply((x) => ({ ...x, slides })),
  setTitle: (title) => get().apply((x) => ({ ...x, title })),
  setTheme: (themeId) => get().apply((x) => ({ ...x, themeId })),
  addSlide: (after, s) => {
    get().apply((x) => ({ ...x, slides: [...x.slides.slice(0, after + 1), s ?? blankSlide(), ...x.slides.slice(after + 1)] }));
    set({ current: after + 1 });
  },
  duplicateSlide: (i) => {
    get().apply((x) => ({ ...x, slides: [...x.slides.slice(0, i + 1), { ...structuredClone(x.slides[i]), id: uid() }, ...x.slides.slice(i + 1)] }));
    set({ current: i + 1 });
  },
  removeSlide: (i) => {
    if ((get().deck?.slides.length ?? 0) <= 1) return;
    get().apply((x) => ({ ...x, slides: x.slides.filter((_, k) => k !== i) }));
  },
  moveSlide: (from, to) => {
    get().apply((x) => {
      const s = [...x.slides];
      const [m] = s.splice(from, 1);
      s.splice(to, 0, m);
      return { ...x, slides: s };
    });
    set({ current: to });
  },
  undo: () => {
    const { past, deck } = get();
    if (!past.length || !deck) return;
    const prev = past[past.length - 1];
    set((st) => ({ deck: { ...deck, ...prev }, past: st.past.slice(0, -1), future: [snap(deck), ...st.future], version: st.version + 1, current: Math.min(st.current, prev.slides.length - 1) }));
  },
  redo: () => {
    const { future, deck } = get();
    if (!future.length || !deck) return;
    const next = future[0];
    set((st) => ({ deck: { ...deck, ...next }, future: st.future.slice(1), past: [...st.past, snap(deck)], version: st.version + 1, current: Math.min(st.current, next.slides.length - 1) }));
  },
  markSaved: (v) => set({ savedVersion: v }),
}));
