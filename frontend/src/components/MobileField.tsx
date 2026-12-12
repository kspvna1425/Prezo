import { CheckCircle2, ChevronDown, Phone } from 'lucide-react';
import { DIAL_CODES, digitsOnly, formatMobile, MOBILE_DIGITS, mobileError } from '../lib/validate';

/**
 * Country code + mobile number in one box, like "🇮🇳 +91 | 98765 43210".
 * Only digits can be typed and never more than 10; a counter shows how many are in, and the full number
 * with its country code is shown underneath once it is valid.
 */
export function MobileField({ id, dial, mobile, onDial, onMobile, onBlur, error, label = 'Mobile number', hint }: {
  id: string; dial: string; mobile: string; onDial: (v: string) => void; onMobile: (v: string) => void; onBlur?: () => void;
  error?: string; label?: string; hint?: string;
}) {
  const digits = digitsOnly(mobile);
  const current = DIAL_CODES.find((d) => d.code === dial) ?? DIAL_CODES[0];
  const ok = digits.length === MOBILE_DIGITS && !mobileError(dial, mobile);
  const border = error ? 'border-red-400 ring-4 ring-red-500/10' : ok ? 'border-emerald-400' : 'border-slate-200 dark:border-white/15';
  return (
    <div>
      <label className="label" htmlFor={id}>{label} <span className="text-red-500">*</span></label>
      <div className={`flex items-stretch overflow-hidden rounded-xl border bg-white shadow-sm transition focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-500/15 dark:bg-white/5 ${border}`}>
        {/* country code */}
        <div className="relative flex shrink-0 items-center gap-1.5 border-r border-slate-200 bg-slate-50 pl-3 pr-7 text-sm font-semibold dark:border-white/10 dark:bg-white/5">
          <span aria-hidden className="text-base leading-none">{current.flag}</span>
          <span>{current.code}</span>
          <ChevronDown size={14} className="pointer-events-none absolute right-2 text-slate-400" />
          <select aria-label="Country code" value={dial} onChange={(e) => onDial(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
            {DIAL_CODES.map((d) => <option key={d.code} value={d.code}>{d.flag} {d.country} ({d.code})</option>)}
          </select>
        </div>
        {/* number */}
        <div className="relative flex min-w-0 flex-1 items-center">
          <Phone size={15} className="pointer-events-none absolute left-3 text-slate-400" />
          <input id={id} className="w-full min-w-0 bg-transparent py-2 pl-9 pr-14 text-sm tracking-wide outline-none placeholder:tracking-normal placeholder:text-slate-400"
            type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{10}"
            placeholder="10-digit mobile number" value={digits}
            onChange={(e) => onMobile(digitsOnly(e.target.value).slice(0, MOBILE_DIGITS))}
            onPaste={(e) => {
              // pasted "+91 98765 43210" or "098765 43210": keep the last 10 digits
              const d = digitsOnly(e.clipboardData.getData('text'));
              if (d.length > MOBILE_DIGITS) { e.preventDefault(); onMobile(d.slice(-MOBILE_DIGITS)); }
            }}
            onBlur={onBlur} aria-invalid={!!error} aria-describedby={`${id}-msg`} required />
          <span className={`pointer-events-none absolute right-3 text-xs font-semibold tabular-nums ${ok ? 'text-emerald-600' : digits.length ? 'text-slate-500' : 'text-slate-300'}`}>{digits.length}/{MOBILE_DIGITS}</span>
        </div>
      </div>
      {error ? <p id={`${id}-msg`} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>
        : ok ? <p id={`${id}-msg`} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"><CheckCircle2 size={12} />{formatMobile(dial, digits)}</p>
          : <p id={`${id}-msg`} className="mt-1 text-xs text-slate-500">{hint ?? `${current.country} number, exactly 10 digits.`}</p>}
    </div>
  );
}

/** Red message under a field. */
export const FieldError = ({ id, msg }: { id?: string; msg?: string }) => (msg ? <p id={id} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{msg}</p> : null);
