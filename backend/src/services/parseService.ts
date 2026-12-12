import JSZip from 'jszip';
import mammoth from 'mammoth';
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';
import { AppError } from '../utils/logger.js';

const MAX_CHARS = 200_000;
const clip = (t: string) => t.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_CHARS);

async function pdfText(buf: Buffer): Promise<string> {
  // import the inner module: pdf-parse's index.js runs a self-test when imported directly under ESM
  const mod = (await import('pdf-parse/lib/pdf-parse.js')) as unknown as { default: (b: Buffer) => Promise<{ text: string }> };
  const r = await mod.default(buf);
  return r.text;
}

async function pptxText(buf: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  const out: string[] = [];
  for (const [i, f] of slideFiles.entries()) {
    const xml = await zip.file(f)!.async('string');
    const paras = xml.split(/<\/a:p>/).map((p) => [...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join('')).filter(Boolean);
    out.push(`Slide ${i + 1}:\n${paras.join('\n')}`);
  }
  return out.join('\n\n').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

export async function extractFromFile(file: { originalname: string; buffer: Buffer; mimetype: string }) {
  const name = file.originalname.toLowerCase();
  let text = '';
  try {
    if (name.endsWith('.pdf')) text = await pdfText(file.buffer);
    else if (name.endsWith('.docx')) text = (await mammoth.extractRawText({ buffer: file.buffer })).value;
    else if (name.endsWith('.pptx')) text = await pptxText(file.buffer);
    else if (/\.(txt|md|markdown|csv)$/.test(name)) text = file.buffer.toString('utf8');
    else throw new AppError(400, 'This file type is not supported. Please upload PDF, DOCX, PPTX, TXT or MD.');
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(400, `We could not read that file (${(e as Error).message}). If it is a scanned PDF, it may contain only images.`);
  }
  text = clip(text);
  if (text.length < 20) throw new AppError(400, 'We could not find readable text in that file. Scanned PDFs (images only) are not supported.');
  return { text, title: file.originalname.replace(/\.[^.]+$/, ''), kind: 'document' };
}

export function assertPublicUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new AppError(400, 'That does not look like a valid web address.'); }
  if (!/^https?:$/.test(u.protocol)) throw new AppError(400, 'Only http and https links are supported.');
  const h = u.hostname;
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[?::1\]?$)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith('.local') || h.endsWith('.internal')) {
    throw new AppError(400, 'Private or local addresses cannot be imported.');
  }
  return u;
}

export async function extractFromUrl(raw: string) {
  const u = assertPublicUrl(raw);
  let res: Response;
  try {
    res = await fetch(u, {
      headers: { 'User-Agent': 'Mozilla/5.0 (PPTStudio article importer)', Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(20_000),
      redirect: 'follow',
    });
  } catch (e) {
    throw new AppError(400, `We could not open that page (${(e as Error).message}).`);
  }
  if (!res.ok) throw new AppError(400, `The page returned an error (HTTP ${res.status}).`);
  const html = (await res.text()).slice(0, 3_000_000);
  const dom = new JSDOM(html, { url: u.toString() });
  const article = new Readability(dom.window.document).parse();
  const text = clip(article?.textContent ?? dom.window.document.body?.textContent ?? '');
  if (text.length < 50) throw new AppError(400, 'We could not find the main article text on that page.');
  return { text, title: article?.title || u.hostname, kind: 'web article' };
}
