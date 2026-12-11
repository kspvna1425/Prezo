/**
 * Offline mock provider (AI_MOCK=true). Deterministic, schema-valid output built from the
 * actual source content, so the whole pipeline can be run and tested without API keys.
 * It reads the PERSONAL DATA PROFILE block from the system prompt exactly like a real model
 * would see it — so if the profile is not injected, the mock cannot use it either.
 * It is appended as the LAST provider in every order and never used when AI_MOCK is not "true".
 */
import { config } from '../../config.js';
import type { ChatMessage, ChatOptions, Provider } from './types.js';
import type { Layout, OutlineItem, Slide, Block } from '@slidegenie/shared';

const sentences = (t: string) =>
  t.replace(/\s+/g, ' ').split(/(?<=[.!?।])\s+/).map((s) => s.trim()).filter((s) => s.length > 15);
const short = (s: string, words = 12) => {
  const w = s.replace(/[.!?।]+$/, '').split(' ');
  return w.length > words ? `${w.slice(0, words).join(' ')}…` : w.join(' ');
};
const NUM = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?(?:%|percent|crore|lakh|million|billion|k)?`;
const numbersIn = (t: string) => {
  const ranges = [...t.matchAll(new RegExp(`(${NUM})\\s+to\\s+(${NUM})\\s+([a-zA-Z][^.,;]{3,40})`, 'g'))]
    .map((m) => ({ value: `${m[1].trim()} → ${m[2].trim()}`, label: m[3].trim() }));
  const covered = t.replace(new RegExp(`(${NUM})\\s+to\\s+(${NUM})`, 'g'), ' ');
  return [...ranges, ...numbersInSingle(covered)].slice(0, 6);
};
const numbersInSingle = (t: string) =>
  [...t.matchAll(/((?:\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?(?:%|percent|crore|lakh|million|billion|k)?)\s+([a-zA-Z][^.,;]{3,40})/g)]
    .map((m) => ({ value: m[1].trim(), label: m[2].trim() })).slice(0, 6);
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

function profileFrom(system: string): Record<string, any> | null {
  const m = system.match(/=== PERSONAL DATA PROFILE ===[\s\S]*?```json\s*([\s\S]*?)```/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

function topicWords(content: string): string[] {
  const freq = new Map<string, number>();
  for (const w of content.toLowerCase().split(/[^a-zऀ-ॿ]+/)) {
    if (w.length < 5) continue;
    freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w).slice(0, 12);
}

const VARIETY: Layout[] = ['title-bullets', 'image-right', 'three-cards', 'two-column', 'timeline', 'image-left', 'comparison', 'quote', 'section-header', 'full-bleed'];

function mockOutline(meta: Record<string, any>): { slides: OutlineItem[] } {
  const n: number = meta.slideCount;
  const content: string = meta.content ?? '';
  const sents = sentences(content);
  const topics = topicWords(content);
  const nums = numbersIn(content);
  const title = meta.title || titleCase(short(sents[0] ?? 'Presentation', 6));
  const items: OutlineItem[] = [];
  let numUsed = false;
  for (let i = 0; i < n; i++) {
    let layout: Layout = VARIETY[i % VARIETY.length];
    let t = titleCase(topics[i % Math.max(topics.length, 1)] ?? `Point ${i + 1}`);
    if (i === 0 && n > 1) { layout = 'title'; t = title; }
    else if (i === n - 1 && n > 1 && meta.needsClosing) { layout = 'closing'; t = 'Thank You'; }
    else if (nums.length && !numUsed && i === 2) { layout = 'big-stat'; numUsed = true; t = 'By the Numbers'; }
    const bullets = [0, 1, 2].map((k) => short(sents[(i * 3 + k) % Math.max(sents.length, 1)] ?? t));
    items.push({
      slideNumber: i + 1, title: t, keyBullets: bullets, suggestedLayout: layout,
      needsImage: ['image-left', 'image-right', 'full-bleed', 'title'].includes(layout),
      imageQuery: `${topics[i % Math.max(topics.length, 1)] ?? 'business'} office`,
    });
  }
  return { slides: items };
}

function blocksFor(layout: Layout, item: OutlineItem, content: string): { blocks: Block[]; subtitle?: string } {
  const b = item.keyBullets.length ? item.keyBullets : [item.title];
  const nums = numbersIn(content);
  switch (layout) {
    case 'title': return { subtitle: b[0], blocks: [] };
    case 'section-header': return { subtitle: b[0], blocks: [] };
    case 'closing': return { subtitle: 'Questions?', blocks: [{ type: 'paragraph', text: 'Thank you for your time.' }] };
    case 'three-cards': return { blocks: [{ type: 'cards', cards: b.slice(0, 3).map((x, i) => ({ icon: ['🎯', '⚙️', '🚀'][i], title: short(x, 3), text: x })) }] };
    case 'two-column': return { blocks: [{ type: 'twoColumn', left: { heading: 'Today', items: b.slice(0, 2) }, right: { heading: 'Next', items: b.slice(1) } }] };
    case 'timeline': return { blocks: [{ type: 'timeline', steps: b.map((x, i) => ({ label: `Step ${i + 1}`, text: x })) }] };
    case 'comparison': return { blocks: [{ type: 'table', headers: ['Aspect', 'Detail'], rows: b.map((x, i) => [`Point ${i + 1}`, x]) }] };
    case 'quote': return { blocks: [{ type: 'quote', text: b[0] }] };
    case 'big-stat': return nums.length
      ? { blocks: nums.slice(0, 3).map((n) => ({ type: 'stat', value: n.value, label: n.label }) as Block) }
      : { blocks: [{ type: 'bulletList', items: b }] };
    case 'chart': return nums.length >= 2
      ? { blocks: [{ type: 'chart', chartType: 'bar', title: item.title, labels: nums.map((n) => short(n.label, 3)), values: nums.map((n) => parseFloat(n.value.replace(/,/g, '')) || 0) }] }
      : { blocks: [{ type: 'bulletList', items: b }] };
    case 'full-bleed': return { blocks: [{ type: 'paragraph', text: b[0] }] };
    case 'image-left':
    case 'image-right': return { blocks: [{ type: 'bulletList', items: b }] };
    default: return { blocks: [{ type: 'bulletList', items: b }, { type: 'callout', text: short(b[b.length - 1], 10), tone: 'info' }] };
  }
}

function mockSlides(meta: Record<string, any>): { slides: Slide[] } {
  const items: OutlineItem[] = meta.items ?? [];
  const content: string = meta.content ?? '';
  return {
    slides: items.map((it) => {
      const { blocks, subtitle } = blocksFor(it.suggestedLayout, it, content);
      return {
        id: '', layout: it.suggestedLayout, title: it.title, subtitle, blocks,
        speakerNotes: `On this slide we cover ${it.title.toLowerCase()}. ${it.keyBullets.join('. ')}.`,
        image: it.needsImage ? { query: it.imageQuery, url: '', alt: it.title, credit: '' } : null,
      } as Slide;
    }),
  };
}

function answerFromProfile(profile: Record<string, any> | null, q: string): { answer: string; source: string } {
  const none = { answer: 'That information is not in your profile.', source: '' };
  if (!profile) return none;
  const ql = q.toLowerCase();
  for (const fa of profile.fixedAnswers ?? []) {
    const a = String(fa.whenAsked).toLowerCase().replace(/[?.!]/g, '');
    const words = a.split(/\s+/).filter((w: string) => w.length > 2);
    const hits = words.filter((w: string) => ql.includes(w)).length;
    if (words.length && hits / words.length >= 0.6) return { answer: fa.answerExactly, source: 'fixedAnswers' };
  }
  const lookups: [RegExp, string[]][] = [
    [/email/, ['contact', 'email']], [/phone|number|call/, ['contact', 'phone']], [/website|site/, ['contact', 'website']],
    [/linkedin/, ['contact', 'linkedin']], [/company|business|organi[sz]ation/, ['aboutMe', 'company']],
    [/name/, ['aboutMe', 'name']], [/role|job|title|designation/, ['aboutMe', 'role']], [/city|live|based|location/, ['aboutMe', 'city']],
    [/experience/, ['aboutMe', 'experience']], [/skill/, ['aboutMe', 'skills']], [/tagline|slogan/, ['brand', 'tagline']],
  ];
  for (const [re, [sec, key]] of lookups) {
    if (re.test(ql) && profile[sec]?.[key]) {
      const v = profile[sec][key];
      return { answer: Array.isArray(v) ? v.join(', ') : String(v), source: `${sec}.${key}` };
    }
  }
  const fact = (profile.facts ?? []).find((f: string) => ql.split(/\W+/).filter((w) => w.length > 3).some((w) => f.toLowerCase().includes(w)));
  return fact ? { answer: fact, source: 'facts' } : none;
}

export const mockProvider: Provider = {
  name: 'mock',
  label: 'Offline mock',
  model: () => 'mock-1',
  available: () => config.ai.mock,
  async chat(messages: ChatMessage[], opts: ChatOptions) {
    const system = messages.find((m) => m.role === 'system')?.content ?? '';
    const profile = profileFrom(system);
    const meta = (opts.meta ?? {}) as Record<string, any>;
    await new Promise((r) => setTimeout(r, 60));
    switch (opts.task) {
      case 'analysis': {
        const content: string = meta.content ?? '';
        const sents = sentences(content);
        const nums = numbersIn(content);
        const used = profile ? Object.keys(profile).filter((k) => !['preferredStyle'].includes(k)) : [];
        return JSON.stringify({
          title: titleCase(short(sents[0] ?? 'Untitled', 7)),
          oneLineSummary: short(sents[0] ?? content, 25),
          audience: meta.audience || 'General audience',
          purpose: 'Inform and explain the key ideas',
          tone: meta.tone || 'Professional',
          keyThemes: topicWords(content).slice(0, 5).map(titleCase),
          keyPoints: sents.slice(0, 6).map((s) => short(s, 14)),
          dataPoints: nums.map((n) => `${n.value} ${n.label}`),
          suggestedStructure: ['Introduction', 'Key points', 'Details', 'Conclusion'],
          gaps: nums.length ? [] : ['No numbers or statistics in the source'],
          readingLevel: 'Intermediate',
          profileItemsUsed: used,
        });
      }
      case 'outline': return JSON.stringify(mockOutline(meta));
      case 'slides': return JSON.stringify(mockSlides(meta));
      case 'edit': {
        const slide = structuredClone(meta.slide as Slide);
        const action = meta.action as string;
        if (action === 'shorten') slide.blocks = slide.blocks.map((b) => (b.type === 'bulletList' ? { ...b, items: b.items.slice(0, 3).map((x) => short(x, 6)) } : b));
        else if (action === 'to-timeline') { const items = slide.blocks.flatMap((b) => (b.type === 'bulletList' || b.type === 'numberedList' ? b.items : [])); slide.layout = 'timeline'; slide.blocks = [{ type: 'timeline', steps: (items.length ? items : [slide.title]).map((x, i) => ({ label: `Step ${i + 1}`, text: x })) }]; }
        else if (action === 'to-table') { const items = slide.blocks.flatMap((b) => (b.type === 'bulletList' ? b.items : [])); slide.layout = 'comparison'; slide.blocks = [{ type: 'table', headers: ['#', 'Point'], rows: items.map((x, i) => [String(i + 1), x]) }]; }
        else if (action === 'layout') slide.layout = slide.layout === 'image-right' ? 'image-left' : 'image-right';
        else slide.title = `${slide.title}`.trim();
        slide.speakerNotes = `${slide.speakerNotes} (${action})`.trim();
        return JSON.stringify({ slides: [slide] });
      }
      case 'chat': {
        const msg = String(meta.message ?? '');
        const m = msg.match(/add (?:a )?slide about (.+?) after slide (\d+)/i);
        if (m) {
          return JSON.stringify({ reply: `Added a slide about ${m[1]} after slide ${m[2]}.`, patch: [{ op: 'insertSlide', index: Number(m[2]), slide: { id: '', layout: 'title-bullets', title: titleCase(m[1]), blocks: [{ type: 'bulletList', items: [`Overview of ${m[1]}`, 'Options and tiers', 'Next steps'] }], speakerNotes: `Here we discuss ${m[1]}.` } }] });
        }
        if (/\?|what|who|which/i.test(msg)) return JSON.stringify({ reply: answerFromProfile(profile, msg).answer, patch: [] });
        return JSON.stringify({ reply: 'I could not apply that in offline mock mode — connect a real AI provider for free-form edits.', patch: [] });
      }
      case 'askProfile': return JSON.stringify(answerFromProfile(profile, String(meta.question ?? '')));
    }
    return '{}';
  },
};
