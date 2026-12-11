import { useState } from 'react';
import { Check, Eye, EyeOff, Lock, X } from 'lucide-react';

/** Same rules as the server: 8+ characters with letters and numbers. */
export const passwordChecks = (p: string) => [
  { ok: p.length >= 8, text: 'At least 8 characters' },
  { ok: /[A-Za-z]/.test(p), text: 'Contains a letter' },
  { ok: /\d/.test(p), text: 'Contains a number' },
];
export const passwordOk = (p: string, confirm: string) => passwordChecks(p).every((c) => c.ok) && p === confirm;

/** "New password" + "Type it again" with live rule checks. */
export function NewPasswordFields({ value, confirm, onChange, onConfirm }: { value: string; confirm: string; onChange: (v: string) => void; onConfirm: (v: string) => void }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <div>
        <label className="label" htmlFor="np-1">New password</label>
        <div className="relative">
          <Lock size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input id="np-1" className="input !px-9" type={show ? 'text' : 'password'} required value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" autoFocus />
          <button type="button" className="absolute right-2 top-1.5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        </div>
        <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {passwordChecks(value).map((c) => (
            <li key={c.text} className={`flex items-center gap-1 ${c.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>{c.ok ? <Check size={12} /> : <X size={12} />}{c.text}</li>
          ))}
        </ul>
      </div>
      <div>
        <label className="label" htmlFor="np-2">Type it again</label>
        <div className="relative">
          <Lock size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input id="np-2" className="input !pl-9" type={show ? 'text' : 'password'} required value={confirm} onChange={(e) => onConfirm(e.target.value)} autoComplete="new-password" />
        </div>
        {confirm && confirm !== value && <p className="mt-1 text-xs text-red-600 dark:text-red-400">The two passwords do not match.</p>}
      </div>
    </>
  );
}
