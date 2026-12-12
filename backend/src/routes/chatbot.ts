/**
 * Website chatbot: answers visitors' questions about PPTStudio using Groq (CHATBOT_API_KEY, else GROQ_API_KEY, else the Groq key from Admin → AI Providers; model CHATBOT_MODEL).
 * Public (no sign-in), rate-limited, and the key never leaves the server. Without a key it falls back to
 * short built-in answers so the widget still helps.
 */
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { getRuntime } from '../services/providerConfigService.js';
import { ah } from '../middleware/auth.js';
import { AppError, logger } from '../utils/logger.js';
import { planList, planPriceLabel } from '../services/plans.js';
import { TEMPLATES } from '../services/templates.js';

export const chatbotRouter = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many messages. Please wait a minute.' } });

const site = () => config.publicAppUrl.replace(/\/+$/, '');

/** Everything the bot may say about the website. Kept factual: generated from the live config, plans and templates. */
function knowledge() {
  const cats = [...new Set(TEMPLATES.map((t) => t.category))];
  const plans = planList().map((p) => `- ${p.label} (${planPriceLabel(p)}): ${p.decks} AI presentations ${p.period === 'trial' ? `in the ${p.days}-day free trial` : `for ${p.term}`} (up to ${p.maxSlides} slides each) — ${p.description}`).join('\n');
  return `WEBSITE: PPTStudio — an AI presentation maker (${site()}).
WHAT IT DOES:
- Create a full presentation with AI from a topic/prompt, pasted text, an uploaded file (PDF, Word .docx, PowerPoint .pptx, .txt, .md) or a web page link.
- Steps: describe the deck → AI analyses the content → editable outline → slides are generated live.
- ${TEMPLATES.length} templates in ${cats.length} categories (${cats.join(', ')}), 10 per category. Each has its own layouts, fonts and colours.
- "My Formats": save any of your presentations as a format (My Presentations → ⋮ → Save as format) and create new decks in the same structure and style. Admins can share formats with all clients.
- Upload your OWN PowerPoint format: click "Upload your format (.pptx)" — on the Create page (below the Template list), on the Dashboard or on the Templates page — and choose a .pptx or .potx file (up to 40 MB). PPTStudio copies its colours, fonts, background and slide order; new AI presentations then follow that layout. It appears under Templates → My Formats. (Background pictures and logos inside the file are not copied.)
- Editor: edit text directly on slides, change layouts and themes, AI actions per slide (rewrite, shorten, expand, make visual, translate, fix grammar), chat with AI to edit the deck, add images, charts, tables, timelines.
- Export: in the editor use the Download button, or in My Presentations use ⋮ → Download .pptx / Download PDF. Formats: PowerPoint (.pptx), PDF or PNG images. Present full-screen with a presenter view. Share a read-only link.
- My Presentations: open/edit, rename, duplicate, download, present, delete.
- Languages: English, Hindi, Hinglish and more. Brand profile (Account) keeps your name, company, colours and style for every deck.
PLANS (prices in Indian rupees; no online payment: choose a plan in Account → Upgrade plan or on the home page; the request goes to the admin, who activates it after payment):
${plans}
ACCOUNTS:
- Sign up free at ${site()}/signup (if sign-ups are open), client login at ${site()}/client/login. Never reveal or guess an admin sign-in address; admins already know theirs.
- Forgot password → click "Forgot password?" on the log in page (${site()}/forgot-password): enter your email, type the 6-digit code we email you, and choose a new password. No admin needed.
- Need an account / account locked → use the Contact page ${site()}/contact. The admin replies by email. For a new account or a password reset you get an email with a secure link to set your own password (valid 48 hours); passwords are never sent by email. A password set by the admin must be changed at the first sign-in.
${config.contactAdminEmail ? `- Contact email: ${config.contactAdminEmail}` : ''}
- Built by co-founders Vikas / Kapil (GrowPilot.ai). Location: Pune, India.`;
}

const SYSTEM = () => `You are "Pilot", the friendly assistant on the PPTStudio website.
Answer ONLY questions about PPTStudio and making presentations, using the facts below. If something is not covered, say you are not sure and suggest the Contact page. Never invent prices, features or numbers. Never ask for or reveal passwords or API keys.
Reply in the user's language AND script: English → English; Hindi in Devanagari → Hindi in Devanagari; Hindi/Hinglish written in Latin letters (e.g. "kitne templates hain") → reply in Hinglish using Latin letters, never Devanagari. Do not describe button positions or screens that are not in the facts. Keep answers short: 1–4 sentences or a few bullets, plain text with simple markdown (bold, bullets, links). Give a link when it helps.

${knowledge()}`;

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(1200) })).min(1).max(16),
});

/** Very small offline fallback when CHATBOT_API_KEY is not set or Groq is unreachable. */
function offlineAnswer(q: string) {
  const t = q.toLowerCase();
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  if (has('price', 'plan', 'cost', 'free', 'paisa', 'kitna')) return `Plans: ${planList().map((p) => `**${p.label}** ${planPriceLabel(p)} — ${p.decks} decks`).join(', ')}. Choose one in Account → Upgrade plan; the admin activates it.`;
  if (has('password', 'forgot', 'bhool', 'reset')) return `Open [Forgot password](${site()}/forgot-password), enter your email, type the 6-digit code we email you and choose a new password. It takes a minute and no admin is needed.`;
  if (has('locked')) return `Please send a request on the [Contact page](${site()}/contact) and the admin will help you.`;
  if (has('sign up', 'signup', 'register', 'account', 'login', 'log in')) return `Create a free account at [Sign up](${site()}/signup) or log in at [Client login](${site()}/client/login). Need an account made for you? Use the [Contact page](${site()}/contact).`;
  if (has('template', 'format', 'design', 'theme')) return `There are ${TEMPLATES.length} templates (10 in every category) and you can save your own decks as **My Formats** to reuse them.`;
  if (has('pptx', 'powerpoint', 'pdf', 'download', 'export')) return 'Open a presentation and use **Download** to get PowerPoint (.pptx), PDF or PNG files.';
  if (has('delete', 'edit', 'rename')) return 'In **My Presentations** hover a deck for **Edit** and **Delete**, or use the ⋮ menu for rename, duplicate and download.';
  return `PPTStudio creates presentations with AI from a topic, text, a file or a link. Ask me about templates, plans, exporting, or your account — or write to us on the [Contact page](${site()}/contact).`;
}

/** Groq keys to try, in order: CHATBOT_API_KEY → GROQ_API_KEY → the Groq key saved in Admin → AI Providers. */
function chatbotKeys(): string[] {
  const keys = [config.chatbot.key, (process.env.GROQ_API_KEY || '').trim(), getRuntime('groq')?.key ?? ''];
  return [...new Set(keys.filter(Boolean))];
}

chatbotRouter.get('/status', (_req, res) => res.json({ ai: chatbotKeys().length > 0 }));

chatbotRouter.post('/', limiter, ah(async (req, res) => {
  const p = Body.safeParse(req.body);
  if (!p.success) throw new AppError(400, 'Please type a shorter message.');
  const msgs = p.data.messages.slice(-10);
  const last = msgs[msgs.length - 1].content;
  const keys = chatbotKeys();
  if (!keys.length) {
    logger.warn('Chatbot: no Groq key (set CHATBOT_API_KEY or GROQ_API_KEY, or save a Groq key in Admin → AI Providers) — using ready-made answers.');
    return res.json({ reply: offlineAnswer(last), ai: false });
  }

  const body: Record<string, unknown> = {
    model: config.chatbot.model,
    messages: [
      { role: 'system', content: SYSTEM() },
      ...msgs,
      // no Devanagari in the question → answer in Latin letters (English, or Hinglish if they wrote Hindi words)
      ...(/[ऀ-ॿ]/.test(last) ? [] : [{ role: 'system', content: 'Write your answer ONLY in Latin letters (no Devanagari). If the user wrote Hindi words in Latin letters, answer in Hinglish (Hindi in Latin letters).' }]),
    ],
    temperature: 0.4,
    max_tokens: 700,
  };
  if (/gpt-oss|qwen3|deepseek-r1/i.test(config.chatbot.model)) body.reasoning_effort = 'low';
  // try each key: a wrong, blocked or rate-limited key moves on to the next one
  for (const [i, key] of keys.entries()) {
    try {
      const r = await fetch(`${config.chatbot.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(25_000),
      });
      if (!r.ok) {
        logger.error(`Chatbot: Groq answered ${r.status} with key ${i + 1}/${keys.length}: ${(await r.text()).slice(0, 200)}`);
        continue;
      }
      const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
      const reply = j.choices?.[0]?.message?.content?.trim();
      if (reply) return res.json({ reply, ai: true });
    } catch (e) {
      logger.error(`Chatbot: Groq request failed with key ${i + 1}/${keys.length}: ${(e as Error).message}`);
    }
  }
  res.json({ reply: offlineAnswer(last), ai: false });
}));
