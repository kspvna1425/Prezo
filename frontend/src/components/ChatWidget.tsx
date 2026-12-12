import { Fragment, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, MessageCircle, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { api, errMsg } from '../lib/api';

interface Msg { role: 'user' | 'assistant'; content: string }

const GREETING: Msg = { role: 'assistant', content: 'Hi! I’m **Pilot** 👋 Ask me anything about PPTStudio — templates, plans, downloads or your account. (English, Hindi ya Hinglish — jaise aap chahein.)' };
const QUICK = ['How does it work?', 'Kitne templates hain?', 'What plans are there?', 'I forgot my password', 'Can I download PowerPoint?'];
const KEY = 'sg-chat';

/** Tiny safe markdown: **bold**, [text](url), bullets and line breaks — no HTML injection. */
function Rich({ text }: { text: string }) {
  const inline = (s: string, k: string) => s.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g).map((part, i) => {
    const b = part.match(/^\*\*([^*]+)\*\*$/);
    if (b) return <b key={`${k}${i}`}>{b[1]}</b>;
    const l = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (l && /^(https?:\/\/|\/)/.test(l[2])) return <a key={`${k}${i}`} href={l[2]} className="font-semibold text-brand-600 underline underline-offset-2 dark:text-brand-300" target={l[2].startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">{l[1]}</a>;
    return <Fragment key={`${k}${i}`}>{part}</Fragment>;
  });
  // <https://…> autolinks → [url](url)
  const lines = text.replace(/\r/g, '').replace(/<((?:https?:\/\/|\/)[^>\s]+)>/g, '[$1]($1)').split('\n');
  return (
    <div className="space-y-1">
      {lines.map((ln, i) => {
        const m = ln.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
        if (m) return <div key={i} className="flex gap-1.5"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" /><span>{inline(m[1], `${i}-`)}</span></div>;
        return ln.trim() ? <p key={i}>{inline(ln.replace(/^#+\s*/, ''), `${i}-`)}</p> : null;
      })}
    </div>
  );
}

export default function ChatWidget() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try { const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return Array.isArray(saved) && saved.length ? saved : [GREETING]; } catch { return [GREETING]; }
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))); }, [msgs]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy, open]);
  useEffect(() => { if (open) setTimeout(() => box.current?.focus(), 150); }, [open]);

  // full-screen views (editor, presenting, shared decks) stay clean
  if (/^\/(editor|present|presenter|p)\//.test(loc.pathname)) return null;

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const next = [...msgs, { role: 'user' as const, content: q.slice(0, 1200) }];
    setMsgs(next); setInput(''); setBusy(true);
    try {
      const history = next.filter((m) => m !== GREETING).slice(-10);
      const r = await api.post<{ reply: string }>('/chatbot', { messages: history });
      setMsgs((m) => [...m, { role: 'assistant', content: r.reply }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', content: `Sorry, I could not answer right now (${errMsg(e)}). Please try again.` }]);
    } finally { setBusy(false); }
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.96 }} transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="fixed bottom-24 right-4 z-[60] flex h-[min(600px,calc(100vh-8rem))] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_30px_80px_-20px_rgba(76,29,149,.45)] dark:border-white/10 dark:bg-[#12111d] sm:right-6"
            role="dialog" aria-label="PPTStudio assistant">
            <div className="relative overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-fuchsia-600 px-4 py-3.5 text-white">
              <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/15 blur-2xl" />
              <div className="relative flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30"><Bot size={20} /></span>
                <div className="flex-1 leading-tight">
                  <div className="font-bold">Pilot · PPTStudio assistant</div>
                  <div className="flex items-center gap-1.5 text-xs text-white/80"><span className="h-2 w-2 rounded-full bg-emerald-400" />Online · replies instantly</div>
                </div>
                <button className="rounded-lg p-1.5 hover:bg-white/15" title="New chat" aria-label="New chat" onClick={() => setMsgs([GREETING])}><RotateCcw size={16} /></button>
                <button className="rounded-lg p-1.5 hover:bg-white/15" aria-label="Close chat" onClick={() => setOpen(false)}><X size={18} /></button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 px-3 py-4 text-sm dark:bg-transparent">
              {msgs.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start gap-2'}`}>
                  {m.role === 'assistant' && <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-fuchsia-500 text-white"><Sparkles size={13} /></span>}
                  <div className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${m.role === 'user'
                    ? 'rounded-br-md bg-brand-600 text-white'
                    : 'rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-100'}`}>
                    {m.role === 'user' ? m.content : <Rich text={m.content} />}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-fuchsia-500 text-white"><Sparkles size={13} /></span>
                  <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.06]">
                    {[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500" style={{ animationDelay: `${d * 0.15}s` }} />)}
                  </div>
                </div>
              )}
              {msgs.length <= 1 && !busy && (
                <div className="flex flex-wrap gap-1.5 pl-9">
                  {QUICK.map((q) => <button key={q} onClick={() => send(q)} className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-700 transition hover:border-brand-400 hover:bg-brand-50 dark:border-brand-500/30 dark:bg-white/5 dark:text-brand-100">{q}</button>)}
                </div>
              )}
              <div ref={end} />
            </div>

            <form className="flex items-end gap-2 border-t border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-[#12111d]" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
              <textarea ref={box} rows={1} value={input} maxLength={1200} onChange={(e) => setInput(e.target.value)} placeholder="Type your question…" aria-label="Message"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(input); } }}
                className="max-h-28 min-h-[42px] flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/30 dark:border-white/10 dark:bg-white/5" />
              <button className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-fuchsia-600 text-white shadow-md transition hover:brightness-110 disabled:opacity-40" disabled={busy || !input.trim()} aria-label="Send"><Send size={17} /></button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button initial={{ scale: 0 }} animate={{ scale: 1 }} whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }}
        onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close chat' : 'Chat with Pilot'}
        className="fixed bottom-20 right-4 z-[60] grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-brand-600 via-brand-500 to-fuchsia-500 text-white shadow-[0_12px_30px_-6px_rgba(106,70,224,.7)] ring-4 ring-white/70 dark:ring-[#0b0b14]/70 sm:right-6 lg:bottom-6">
        {open ? <X size={24} /> : <MessageCircle size={24} />}
        {!open && <span className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-[#0b0b14]" />}
      </motion.button>
    </>
  );
}
