/** Form checks shared by log in, sign up and the contact forms. Each returns '' when the value is fine. */

/** Country codes whose mobile numbers have 10 digits. Same list as the server (backend/src/utils/mobile.ts). */
export const DIAL_CODES = [
  { code: '+91', flag: '🇮🇳', country: 'India' },
  { code: '+1', flag: '🇺🇸', country: 'USA / Canada' },
  { code: '+44', flag: '🇬🇧', country: 'United Kingdom' },
  { code: '+92', flag: '🇵🇰', country: 'Pakistan' },
  { code: '+880', flag: '🇧🇩', country: 'Bangladesh' },
  { code: '+977', flag: '🇳🇵', country: 'Nepal' },
];
export const MOBILE_DIGITS = 10;

export const digitsOnly = (s: string) => s.replace(/\D/g, '');

/**
 * Mobile numbers: a country code plus EXACTLY 10 digits, no more and no less.
 * India (+91): must start with 6, 7, 8 or 9. No number can be one digit repeated (e.g. 9999999999).
 */
export function mobileError(dial: string, mobile: string, required = true): string {
  const raw = mobile.trim();
  if (!raw) return required ? 'Please enter your mobile number.' : '';
  if (!DIAL_CODES.some((d) => d.code === dial)) return 'Please choose a country code.';
  if (/[^\d\s-]/.test(raw)) return 'Use numbers only.';
  const d = digitsOnly(raw);
  if (d.length < MOBILE_DIGITS) return `Mobile number must be exactly 10 digits. You've entered ${d.length}, add ${MOBILE_DIGITS - d.length} more.`;
  if (d.length > MOBILE_DIGITS) return `Mobile number must be exactly 10 digits. You've entered ${d.length}.`;
  if (dial === '+91' && !/^[6-9]/.test(d)) return 'Indian mobile numbers start with 6, 7, 8 or 9.';
  if (/^(\d)\1{9}$/.test(d)) return 'Please enter your real mobile number.';
  return '';
}

/** "+91 98765 43210", for display. */
export function formatMobile(dial: string, mobile: string): string {
  const d = digitsOnly(mobile);
  return d.length === 10 ? `${dial} ${d.slice(0, 5)} ${d.slice(5)}` : `${dial} ${d}`;
}

/** What the server expects: { dialCode: '+91', mobile: '9876543210' }. */
export const mobilePayload = (dial: string, mobile: string) => ({ dialCode: dial, mobile: digitsOnly(mobile) });

export function emailError(email: string): string {
  const e = email.trim();
  if (!e) return 'Please enter your email address.';
  if (e.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return 'That email address doesn\'t look right. Example: you@example.com';
  return '';
}

export function nameError(name: string): string {
  const n = name.trim();
  if (!n) return 'Please enter your name.';
  if (n.length < 2) return 'Your name needs at least 2 letters.';
  if (n.length > 80) return 'Please keep your name under 80 characters.';
  if (/[<>{}]|https?:\/\//i.test(n) || /\d{3,}/.test(n)) return 'Please enter a real name (letters only).';
  return '';
}

export function messageError(msg: string, min = 10): string {
  const m = msg.trim();
  if (!m) return 'Please write your message.';
  if (m.length < min) return `Please write a little more (at least ${min} characters).`;
  return '';
}
