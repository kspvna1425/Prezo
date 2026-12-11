import { z } from 'zod';

/**
 * Mobile numbers: a country code from the list below plus exactly 10 digits.
 * India (+91) numbers must also start with 6, 7, 8 or 9 and cannot be one digit repeated (e.g. 9999999999).
 * Stored as "+91 9876543210" (encrypted, like email addresses). Keep in step with frontend/src/lib/validate.ts.
 */
export const DIAL_CODES = ['+91', '+1', '+44', '+92', '+880', '+977'] as const;

export function mobileProblem(dialCode: string, mobile: string): string | null {
  if (!(DIAL_CODES as readonly string[]).includes(dialCode)) return 'Please choose a country code from the list.';
  const d = mobile.replace(/[\s-]/g, '');
  if (!d) return 'Please enter your mobile number.';
  if (!/^\d+$/.test(d)) return 'Mobile number: use numbers only.';
  if (d.length !== 10) return `Mobile number must be exactly 10 digits (you entered ${d.length}).`;
  if (dialCode === '+91' && !/^[6-9]/.test(d)) return 'Indian mobile numbers start with 6, 7, 8 or 9.';
  if (/^(\d)\1{9}$/.test(d)) return 'Please enter your real mobile number.';
  return null;
}

/** "+91 9876543210" */
export const formatMobile = (dialCode: string, mobile: string) => `${dialCode} ${mobile.replace(/[\s-]/g, '')}`;

/** Zod fields for request bodies: { dialCode, mobile } → a checked, formatted "+91 9876543210". */
export const MobileFields = {
  dialCode: z.string().trim().max(5).default('+91'),
  mobile: z.string().trim().max(20).default(''),
};
export function parseMobile(b: { dialCode?: string; mobile?: string }): { ok: true; value: string } | { ok: false; error: string } {
  const dial = (b.dialCode ?? '+91').trim();
  const num = (b.mobile ?? '').trim();
  const err = mobileProblem(dial, num);
  return err ? { ok: false, error: err } : { ok: true, value: formatMobile(dial, num) };
}
