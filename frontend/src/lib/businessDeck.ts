import type { Slide } from '@shared';

/**
 * A finished, professional business presentation used as the showcase on the home page
 * (studio preview, the auto-playing deck and the feature pictures). It is drawn with the real slide renderer,
 * so it looks exactly like a deck made in PPTStudio. The company and people are made up.
 */
type Draft = Omit<Slide, 'id' | 'speakerNotes' | 'blocks'> & { blocks?: Slide['blocks'] };
const s = (x: Draft, i: number): Slide => ({ id: `biz-${i}`, speakerNotes: '', blocks: [], ...x });

export const BUSINESS_DECK: Slide[] = ([
  { layout: 'title', title: 'Q3 Business Review', subtitle: 'Northwind Retail · Leadership Team · October 2026' },
  { layout: 'title-bullets', title: 'Agenda', blocks: [{ type: 'numberedList', items: ['The quarter at a glance', 'Revenue and growth drivers', 'What our customers told us', 'Priorities and roadmap for Q4'] }] },
  { layout: 'big-stat', title: 'The quarter at a glance', blocks: [
    { type: 'stat', value: '₹18.4 Cr', label: 'Revenue this quarter' },
    { type: 'stat', value: '+24%', label: 'Growth year on year' },
    { type: 'stat', value: '92%', label: 'Customer retention' },
  ] },
  { layout: 'chart', title: 'Revenue keeps climbing', blocks: [
    { type: 'chart', chartType: 'bar', title: 'Revenue by quarter (₹ Cr)', labels: ['Q4 FY25', 'Q1', 'Q2', 'Q3'], values: [11.2, 12.6, 14.1, 18.4] },
    { type: 'callout', tone: 'success', text: 'Q3 was our best quarter ever, led by the festive-season launch and online orders.' },
  ] },
  { layout: 'three-cards', title: 'What drove our growth', blocks: [{ type: 'cards', cards: [
    { icon: '🏬', title: '12 new stores', text: 'Opened across Pune, Indore and Jaipur, all profitable within 90 days.' },
    { icon: '📱', title: 'Online orders ×2', text: 'The new app now brings in 38% of all revenue.' },
    { icon: '🤝', title: 'Enterprise deals', text: 'Five corporate gifting contracts worth ₹2.6 Cr signed.' },
  ] }] },
  { layout: 'two-column', title: 'Wins and watch-outs', blocks: [{ type: 'twoColumn',
    left: { heading: 'Working well', items: ['Customer rating up to 4.6 / 5', 'Delivery time down to 2 days', 'Repeat buyers at an all-time high'] },
    right: { heading: 'Needs attention', items: ['Rising logistics costs (+9%)', 'Stock gaps in two key categories', 'Hiring for 14 store roles'] },
  }] },
  { layout: 'timeline', title: 'Roadmap for Q4', blocks: [{ type: 'timeline', steps: [
    { label: 'October', text: 'Diwali campaign across all channels' },
    { label: 'November', text: 'Launch the loyalty programme' },
    { label: 'December', text: 'Open the Hyderabad warehouse' },
    { label: 'January', text: 'Year-end review and FY27 plan' },
  ] }] },
  { layout: 'closing', title: 'Thank you', subtitle: 'Questions and discussion · Ananya Rao, Head of Strategy' },
] satisfies Draft[]).map(s);

/** Business-style looks the deck can be shown in. */
export const BUSINESS_THEMES = [
  { id: 'executive', label: 'Executive' },
  { id: 'pro-diagonal', label: 'Pro Blue' },
  { id: 'corporate', label: 'Corporate' },
  { id: 'editorial-frame', label: 'Editorial' },
  { id: 'onyx', label: 'Onyx' },
];
