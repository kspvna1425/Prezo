import { ProfileSchema, type Profile } from './schemas';

export interface ProfileIssue {
  line?: number;
  column?: number;
  path?: string;
  message: string;
}
export interface ProfileCheck {
  ok: boolean;
  profile?: Profile;
  errors: ProfileIssue[];
  warnings: ProfileIssue[];
}

function lineColFromOffset(text: string, offset: number) {
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  const column = offset - before.lastIndexOf('\n');
  return { line, column };
}

/** Finds the line of a JSON key path such as "aboutMe.skills.2" (best effort). */
export function findLineForPath(text: string, path: (string | number)[]): number | undefined {
  const lines = text.split('\n');
  // walk backwards through the path, find the deepest string key we can locate
  for (let i = path.length - 1; i >= 0; i--) {
    const key = path[i];
    if (typeof key !== 'string') continue;
    const re = new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:`);
    const idx = lines.findIndex((l) => re.test(l));
    if (idx >= 0) return idx + 1;
  }
  return undefined;
}

function plainZodMessage(code: string, message: string, expected?: string, received?: string) {
  if (code === 'invalid_type') {
    const nice: Record<string, string> = {
      string: 'text in quotes', number: 'a number', array: 'a list in [ ]', object: 'a group in { }',
      boolean: 'true or false',
    };
    return `should be ${nice[expected ?? ''] ?? expected} but is ${nice[received ?? ''] ?? received}`;
  }
  return message;
}

const SENSITIVE_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b(?:\d[ -]?){13,19}\b/, label: 'a card or bank account number' },
  { re: /\b[2-9]\d{3}\s?\d{4}\s?\d{4}\b/, label: 'an Aadhaar-style ID number' },
  { re: /\b[A-Z]{5}\d{4}[A-Z]\b/, label: 'a PAN number' },
  { re: /\b\d{3}-\d{2}-\d{4}\b/, label: 'a social security number' },
  { re: /\b[A-Z]{4}0[A-Z0-9]{6}\b/, label: 'an IFSC bank code' },
  { re: /(password|passwd|pwd|api[_-]?key|secret|token)\s*[:=]/i, label: 'a password or secret key' },
];

function scanSensitive(value: unknown, path: string[], out: ProfileIssue[], text: string) {
  if (typeof value === 'string') {
    for (const p of SENSITIVE_PATTERNS) {
      // phone numbers in contact.phone are fine
      if (path.join('.') === 'contact.phone') continue;
      if (p.re.test(value)) {
        out.push({
          path: path.join('.'),
          line: findLineForPath(text, path),
          message: `"${path.join('.')}" looks like it contains ${p.label}. The profile is sent to AI providers — please remove it.`,
        });
        break;
      }
    }
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => scanSensitive(v, [...path, String(i)], out, text));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (/password|passwd|secret|api.?key|token|cvv|pin$/i.test(k)) {
        out.push({ path: [...path, k].join('.'), line: findLineForPath(text, [...path, k]),
          message: `The key "${k}" looks like a password or secret. Do not store secrets in your profile.` });
      }
      scanSensitive(v, [...path, k], out, text);
    }
  }
}

/** Parse + validate profile JSON text, returning plain-language issues with line numbers. */
export function checkProfileText(text: string): ProfileCheck {
  let raw: unknown;
  if (!text.trim()) return { ok: true, profile: {}, errors: [], warnings: [] };
  try {
    raw = JSON.parse(text);
  } catch (e) {
    const msg = (e as Error).message;
    const m = msg.match(/position (\d+)/);
    const lc = m ? lineColFromOffset(text, Number(m[1])) : undefined;
    let hint = 'The JSON is not valid.';
    if (/Unexpected token \}|Unexpected token \]|Expected double-quoted property/i.test(msg)) hint = 'There may be an extra comma before a closing bracket, or a missing quote around a key.';
    else if (/Unexpected end/i.test(msg)) hint = 'The file ends too early — a closing } or ] is probably missing.';
    else if (/Unexpected string|Expected ',' or/i.test(msg)) hint = 'A comma is probably missing between two items.';
    else if (/Bad control character|Unterminated string/i.test(msg)) hint = 'A text value is missing its closing quote, or contains a raw line break.';
    return {
      ok: false,
      errors: [{ ...lc, message: `${hint}${lc ? ` (line ${lc.line}, column ${lc.column})` : ''}. Technical detail: ${msg}` }],
      warnings: [],
    };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: [{ line: 1, message: 'The profile must be one JSON object that starts with { and ends with }.' }], warnings: [] };
  }
  const parsed = ProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((iss) => {
        const anyIss = iss as unknown as { expected?: string; received?: string };
        const p = iss.path.join('.');
        return {
          path: p,
          line: findLineForPath(text, iss.path),
          message: `"${p || '(root)'}" ${plainZodMessage(iss.code, iss.message, anyIss.expected, anyIss.received)}.`,
        };
      }),
      warnings: [],
    };
  }
  const warnings: ProfileIssue[] = [];
  scanSensitive(parsed.data, [], warnings, text);
  return { ok: true, profile: parsed.data, errors: [], warnings };
}

export function profileHasContent(p?: Profile | null): boolean {
  return !!p && Object.values(p).some((v) => v != null && (typeof v !== 'object' || Object.keys(v as object).length > 0));
}
