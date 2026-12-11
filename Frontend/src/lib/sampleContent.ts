import type { Slide } from '@shared';

/*
 * Template starter slides are full of placeholders like "[Point]" or "[Number]". In PREVIEWS (gallery, home page,
 * template details) we swap them for realistic sample content, the way design tools show a finished example.
 * The templates themselves are not changed: a presentation made from a template still starts with the placeholders.
 */

type Block = Slide['blocks'][number];
interface Ctx { name: string; category: string; title: string; seed: number }

/* ── pools by category ── */
const POINTS: Record<string, string[]> = {
  Business: [
    'Revenue up 24% year on year, led by enterprise accounts', 'Customer retention steady at 92%', 'Operating costs down 11% after process automation',
    'Two new regional offices opened in Pune and Hyderabad', 'Average deal size grew from ₹6.2 L to ₹8.1 L', 'Net promoter score improved to 61',
    'Hiring plan on track: 38 of 45 roles filled', 'Supplier contracts renegotiated, saving ₹1.4 Cr a year', 'Cash runway extended to 26 months',
  ],
  Professional: [
    'Clear goals for every team, reviewed each quarter', 'One shared dashboard for all key numbers', 'Faster approvals: from 9 days to 3',
    'Training hours per employee doubled this year', 'New hybrid-work policy from 1 April', 'Employee satisfaction at an all-time high of 4.4 / 5',
  ],
  Sales: [
    'Pipeline at ₹42 Cr, 3.1× this quarter\'s target', 'Win rate up from 22% to 29%', 'Sales cycle shortened by 18 days',
    'Top 20 accounts now have a dedicated owner', 'Upsell revenue grew 35% in Q3', 'New partner channel brings 15% of leads',
  ],
  Marketing: [
    'Website traffic up 64% after the SEO refresh', 'Email open rate at 38%, well above industry average', 'Cost per lead down from ₹420 to ₹260',
    'Instagram reach grew to 1.2 M accounts a month', 'Three campaigns won regional awards', 'Brand search volume doubled since launch',
  ],
  Startup: [
    '120,000 monthly active users and growing 18% month on month', 'Customers save 6 hours a week on average', 'Payback period under 5 months',
    'Live in 14 cities across India', 'Backed by experienced operators and angel investors', 'Gross margin of 68% at current scale',
  ],
  Technology: [
    'Response time cut from 900 ms to 180 ms', '99.98% uptime over the last 12 months', 'Deployments now take 7 minutes instead of 2 hours',
    'Cloud costs reduced by 31% with auto-scaling', 'Zero critical security issues in the last audit', 'Test coverage raised to 86%',
  ],
  Education: [
    'Understand the main idea in simple words', 'See how it works with a real-life example', 'Practise with three short activities',
    'Work in pairs and share your answers', 'Check your understanding with a quick quiz', 'Connect today\'s topic to the next lesson',
  ],
  Report: [
    'Revenue reached ₹128 Cr, 12% above plan', 'Customer complaints fell by 40%', 'On-time delivery improved to 97%',
    'Three of four key projects finished on schedule', 'Inventory days reduced from 48 to 35', 'Survey: 87% of customers would recommend us',
  ],
  Creative: [
    'Warm, natural colours inspired by the monsoon', 'Hand-drawn details that feel personal', 'Bold typography with plenty of white space',
    'A story told in three acts', 'Every image chosen to spark a feeling', 'Designed to be remembered long after the show',
  ],
  Personal: [
    'Born and raised in Jaipur, now living in Bengaluru', 'Loves trekking, photography and filter coffee', 'Ran a first half-marathon in 2025',
    'Learning to play the guitar', 'Volunteers at a weekend reading club', 'Dreams of visiting all 28 states',
  ],
  Premium: [
    'Hand-picked details in every corner', 'Private previews for invited guests only', 'Award-winning design and craftsmanship',
    'Dedicated relationship manager for every client', 'Limited edition: only 120 pieces', 'Sustainable materials, sourced responsibly',
  ],
};
const SENTENCES: Record<string, string[]> = {
  Business: ['We grew faster than the market while keeping costs under control.', 'Focus the next two quarters on our three most profitable regions.', 'Our customers stay because we solve real problems, quickly.'],
  Sales: ['Every account gets a clear plan, a named owner and a monthly check-in.', 'We win when we show value in the first meeting.'],
  Marketing: ['Make the brand impossible to ignore, and easy to love.', 'One clear message, told everywhere our customers already are.'],
  Startup: ['We make small businesses as efficient as big ones.', 'A simple app that turns hours of paperwork into minutes.'],
  Technology: ['A faster, safer platform that costs less to run.', 'Move to the cloud in three phases with zero downtime.'],
  Education: ['Learning is easier when you can see it, try it and talk about it.', 'By the end of this lesson you will be able to explain it to a friend.'],
};
const STATS: Record<string, [string, string][]> = {
  Business: [['₹18.4 Cr', 'Revenue this quarter'], ['+24%', 'Growth year on year'], ['92%', 'Customer retention'], ['1,240', 'Active business clients']],
  Sales: [['₹42 Cr', 'Open pipeline'], ['29%', 'Win rate'], ['+35%', 'Upsell revenue'], ['46 days', 'Average sales cycle']],
  Marketing: [['1.2 M', 'Monthly reach'], ['38%', 'Email open rate'], ['₹260', 'Cost per lead'], ['+64%', 'Website traffic']],
  Startup: [['120K', 'Monthly active users'], ['18%', 'Monthly growth'], ['₹2,400 Cr', 'Market size in India'], ['68%', 'Gross margin']],
  Technology: [['99.98%', 'Uptime'], ['180 ms', 'Average response time'], ['-31%', 'Cloud costs'], ['7 min', 'Time to deploy']],
  Education: [['32', 'Students in the class'], ['3', 'Activities today'], ['45 min', 'Lesson length'], ['10', 'Quiz questions']],
  Report: [['₹128 Cr', 'Annual revenue'], ['97%', 'On-time delivery'], ['-40%', 'Customer complaints'], ['87%', 'Would recommend us']],
};
/** Right-hand column of "good vs. needs attention" style slides. */
const WATCH_OUTS = ['Rising logistics costs (+9%)', 'Stock gaps in two key categories', 'Hiring for 14 open roles', 'Slower growth in the north region'];
const GOOD = ['Customer rating up to 4.6 / 5', 'Delivery time down to 2 days', 'Repeat buyers at an all-time high', 'Costs under budget for the third quarter'];
const MILESTONES = ['Launched the new product line', 'Crossed 1,000 business clients', 'Opened the Hyderabad office', 'Won the regional excellence award', 'Expanded into the Middle East'];
const WHEN = ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026', '2027'];
const QUOTES: [string, string][] = [
  ['They understood our problem in the first meeting and solved it in a month.', 'Neha Kapoor, Operations Head'],
  ['Simple ideas, done consistently, beat clever ideas done once.', 'Team motto'],
  ['The best way to predict the future is to create it.', 'Peter Drucker'],
];
const CARDS: [string, string][] = [
  ['Proven results', '150+ projects delivered on time for leading Indian brands.'],
  ['Expert team', 'Specialists in strategy, design and technology under one roof.'],
  ['Long-term partner', 'Nine out of ten clients work with us again.'],
  ['Clear pricing', 'Fixed quotes with no hidden costs.'],
];
const STEPS = ['Discover', 'Plan', 'Build', 'Launch', 'Grow'];
const STEP_TEXT = ['Understand goals and constraints', 'Agree scope, budget and timeline', 'Deliver in two-week sprints', 'Go live with full support', 'Measure, learn and improve'];

/* ── points chosen by slide title, so the content fits the slide ── */
const BY_TITLE: [RegExp, string[]][] = [
  [/agenda/, ['Where we stand today', 'Key findings from the quarter', 'Our recommendation', 'Next steps and owners']],
  [/executive summary/, ['A ₹250 Cr opportunity in tier-2 cities', 'A phased rollout over 18 months', 'Expected return of 3.2× by year three']],
  [/where we are|situation|today/, ['Strong demand in metro markets', 'Margins under pressure from rising costs', 'Customers ask for faster delivery']],
  [/complication|challenge|problem/, ['Competitors are cutting prices by up to 15%', 'Manual processes slow every order down']],
  [/vision|mission/, ['Be India\'s most trusted partner for growing businesses', 'Make every service simple, fast and fair', 'Grow responsibly, with our people and planet in mind']],
  [/needs|requirement/, ['Reduce order processing time by half', 'One view of every customer across teams', 'Go live before the festive season']],
  [/solution|proposal|approach/, ['A cloud platform tailored to your workflows', 'Live dashboards for every manager', 'Training and support for all 400 users']],
  [/opportunity|market/, ['63 million small businesses in India', 'Only 12% use modern software today', 'Digital payments growing 40% a year']],
  [/next steps|roadmap|plan/, ['Approve budget by 15 April', 'Pilot in two regions in May', 'Full rollout by September']],
  [/goal|objective|learning/, ['Describe the key steps in the right order', 'Use it to solve a real problem', 'Share what you learned with the class']],
  [/risk/, ['Supply delays during monsoon months', 'Rising cloud costs if usage spikes', 'Mitigation plans owned by each lead']],
];
const TOKENS: Record<string, string> = {
  '[Context]': 'Where we stand today', '[Findings]': 'Key findings from the quarter', '[Recommendation]': 'Our recommendation', '[Next steps]': 'Next steps and owners',
  '[First]': 'Wins from last week', '[Second]': 'Numbers that matter', '[Third]': 'Priorities for next week',
  '[The opportunity]': 'A ₹250 Cr opportunity in tier-2 cities', '[Our proposal]': 'A phased rollout over 18 months', '[Expected value]': 'Expected return of 3.2× by year three',
  '[Team / meeting · date]': 'Leadership Team · Q3 Review · October 2026', '[Subtitle · presenter · date]': 'Prepared by Ananya Rao · October 2026',
  '[Prepared for · company]': 'Prepared for Northwind Retail Pvt. Ltd.', '[Date · presenter]': 'October 2026 · Ananya Rao', '[Reporting period]': 'July – September 2026',
  '[Company name]': 'Northwind Labs', '[name]': 'Northwind', '[Your name]': 'Ananya Rao', '[Names]': 'Riya & Arjun', '[Date]': '12 October 2026',
  '[Client]': 'Acme Retail', '[product]': 'Northwind Pay', '[feature]': 'smart invoicing', '[Brand name]': 'Aurelia', '[Project name]': 'Project Sunrise',
  '[Chart title]': 'Revenue by quarter (₹ Cr)', '[Series one]': 'This year', '[Series two]': 'Last year',
  '[Replace with your real numbers — one insight]': 'Revenue grew every quarter, with the biggest jump after the Q3 launch.',
  '[The one thing to know]': 'Without change, margins will fall below 8% by next year.', '[x%]': '72%', '[On track]': 'On track', '[Done]': 'Done', '[In progress]': 'In progress', '[Next]': 'Next',
  '[Option A]': 'Build in-house', '[Option B]': 'Partner with a vendor', '[Criterion]': 'Cost', '[ ]': '✓',
  '[Students will be able to…]': 'Explain the main idea in their own words', '[Simple explanation]': 'Water moves in a loop: it evaporates, forms clouds and falls as rain.',
  '[Example]': 'A puddle drying in the sun is evaporation you can see.', '[Class · subject]': 'Class 8 · Science',
  '[Who has the problem]': '63 million small shops still run on paper and phone calls', '[What it costs them today]': 'Owners lose 6+ hours a week on billing and follow-ups',
  '[Why existing options fail]': 'Today\'s tools are too complex and too expensive', '[What the product does]': 'One simple app for billing, stock and payments',
  '[One-line description of what you do]': 'We help small shops run their business from one simple app', '[One-sentence campaign idea]': 'Every bottle refilled is a plastic bottle saved.',
  '[Product range]': 'Everyday essentials', '[Solution]': 'Northwind Cloud Suite', '[Talk subtitle]': 'Lessons from building at scale',
  '[Technical problem]': 'Peak traffic slows checkout to a crawl', '[Constraints]': 'No downtime, same budget', '[Goals]': 'Checkout under one second, even at peak',
  '[Left heading]': 'Before', '[Right heading]': 'After', '[Role · speciality]': 'Product Designer · Mobile apps',
  '[Two sentences about you]': 'I design simple, friendly apps used by millions. I love turning messy problems into clear ideas.',
  '[Who said it]': 'Neha Kapoor, Operations Head', '[A memorable line]': 'Simple ideas, done consistently, beat clever ideas done once.',
  '[Tagline]': 'Work smarter, grow faster', '[Hook]': 'What if paperwork took minutes, not days?', '[One-line hook]': 'Paperwork in minutes, not days.',
};

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return Math.abs(h); }
const pick = <T,>(list: T[], n: number) => list[((n % list.length) + list.length) % list.length];
const pool = <T,>(map: Record<string, T[]>, cat: string) => map[cat] ?? map.Business;

function pointsFor(c: Ctx): string[] {
  const t = c.title.toLowerCase();
  for (const [re, list] of BY_TITLE) if (re.test(t)) return list;
  return pool(POINTS, c.category);
}

/** Replaces every [placeholder] in one string. `k` makes repeated placeholders on a slide come out different. */
function text(s: string | undefined, c: Ctx, k: number, kind: 'point' | 'sentence' = 'point'): string {
  if (!s || !s.includes('[')) return s ?? '';
  return s.replace(/\[[^\]]*\]/g, (tok) => {
    if (TOKENS[tok]) return TOKENS[tok];
    if (/ title\]$|^\[Presentation title\]$|name\]$/i.test(tok)) return c.name;
    if (/^\[(Key point|Point|Detail|Key benefit \d|Benefit|Need|Step|Skill|Strength|Evidence)\]$/i.test(tok)) return pick(pointsFor(c), c.seed + k);
    if (/sentence|line|sentences|describe|idea|explanation|meaning|concept/i.test(tok)) return pick(pool(SENTENCES, c.category), c.seed + k);
    if (tok === '[…]') return pick(pointsFor(c), c.seed + k + 1);
    if (/^\[(When)\]$/.test(tok)) return pick(WHEN, k);
    if (/^\[(Milestone)\]$/.test(tok)) return pick(MILESTONES, c.seed + k);
    if (/^\[[A-D]\]$/.test(tok)) return `Q${'ABCD'.indexOf(tok[1]) + 1}`;
    if (/subtitle/i.test(tok)) return TOKENS['[Subtitle · presenter · date]'];
    return kind === 'sentence' ? pick(pool(SENTENCES, c.category), c.seed + k) : tok.slice(1, -1);
  });
}

const isPlaceholderSeries = (v: number[]) => v.length > 1 && v.every((x, i) => x === i + 1);

function block(b: Block, c: Ctx, base: number): Block {
  const k = base * 7;
  switch (b.type) {
    case 'paragraph': return { ...b, text: text(b.text, c, k, 'sentence') };
    case 'bulletList': case 'numberedList': return { ...b, items: b.items.map((x, i) => text(x, c, k + i)) };
    case 'quote': {
      const q = pick(QUOTES, c.seed);
      return { ...b, text: b.text.includes('[') ? q[0] : b.text, author: b.author?.includes('[') ? q[1] : b.author };
    }
    case 'stat': {
      const s = pick(pool(STATS, c.category), c.seed + base);
      return { ...b, value: b.value.includes('[') ? s[0] : b.value, label: b.label.includes('[') ? s[1] : b.label };
    }
    case 'twoColumn': {
      // "what works / what needs attention" slides get matching sample points on each side
      const neg = /attention|risk|challenge|cons|before|problem|watch|weak/i;
      const side = (heading: string, items: string[], off: number) => items.map((x, i) => (x.includes('[')
        ? (neg.test(heading) ? pick(WATCH_OUTS, i) : /well|pros|after|strength|win|good/i.test(heading) ? pick(GOOD, i) : text(x, c, k + off + i))
        : x));
      return {
        ...b,
        left: { heading: text(b.left.heading, c, k), items: side(b.left.heading, b.left.items, 0) },
        right: { heading: text(b.right.heading, c, k + 5), items: side(b.right.heading, b.right.items, 2) },
      };
    }
    case 'table': return { ...b, headers: b.headers.map((h, i) => text(h, c, k + i)), rows: b.rows.map((r, ri) => r.map((x, i) => text(x, c, k + ri * 3 + i))) };
    case 'timeline': case 'process': return {
      ...b,
      steps: b.steps.map((s, i) => ({
        label: s.label.includes('[') ? (b.type === 'timeline' ? pick(WHEN, i) : pick(STEPS, i)) : s.label,
        text: s.text.includes('[') ? (b.type === 'timeline' ? pick(MILESTONES, c.seed + i) : pick(STEP_TEXT, i)) : s.text,
      })),
    };
    case 'cards': return {
      ...b,
      cards: b.cards.map((x, i) => {
        const d = pick(CARDS, c.seed + i);
        return { ...x, title: x.title.includes('[') ? d[0] : x.title, text: x.text.includes('[') ? d[1] : x.text };
      }),
    };
    case 'chart': {
      const values = isPlaceholderSeries(b.values) ? [42, 55, 61, 78, 86, 94].slice(0, b.values.length) : b.values;
      return { ...b, title: text(b.title, c, k), labels: b.labels.map((l, i) => text(l, c, i)), values };
    }
    default: {
      const anyB = b as Block & { text?: string };
      return typeof anyB.text === 'string' ? ({ ...anyB, text: text(anyB.text, c, k, 'sentence') } as Block) : b;
    }
  }
}

/** A copy of the slide with realistic sample content in place of the placeholders. */
export function fillSample(slide: Slide, t: { name: string; category?: string }, index = 0): Slide {
  const c: Ctx = { name: t.name, category: t.category ?? 'Business', title: slide.title.replace(/[[\]]/g, ''), seed: hash(t.name) + index * 3 };
  return {
    ...slide,
    title: text(slide.title, c, 0),
    subtitle: slide.subtitle === undefined ? undefined : text(slide.subtitle, c, 1, 'sentence'),
    blocks: slide.blocks.map((b, i) => block(b, c, i + 1)),
  };
}
