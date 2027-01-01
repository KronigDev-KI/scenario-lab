import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { infoOf } from '../api.ts';
import { errorText, useT } from '../i18n/index.tsx';
import { personColor } from '../colors.ts';

type Toast = { id: number; text: string; bad: boolean };
const ToastContext = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastContext);
/** Runs something and shows its error, so no failed click stays silent. */
export function useAct() {
  const toast = useToast(), t = useT();
  return useCallback(async <T,>(f: () => Promise<T>, done?: string): Promise<T | undefined> => { try { const r = await f(); if (done) toast(done); return r; } catch (e) { toast(errorText(t, infoOf(e)), true); return undefined; } }, [toast, t]);
}
export function Toasts({ children }: { children: ReactNode }) {
  const [list, set] = useState<Toast[]>([]), n = useRef(0);
  const push = useCallback((text: string, bad = false) => { const id = ++n.current; set((l) => [...l.slice(-2), { id, text, bad }]); setTimeout(() => set((l) => l.filter((t) => t.id !== id)), bad ? 7000 : 3000); }, []);
  return <ToastContext value={push}>{children}<div className="toasts" role="status">{list.map((t) => <div key={t.id} className={t.bad ? 'toast bad' : 'toast'}>{t.text}</div>)}</div></ToastContext>;
}

export const Dot = ({ color, dead }: { color: number; dead?: boolean }) => <span className={dead ? 'dot dead' : 'dot'} style={{ '--c': personColor(color) } as React.CSSProperties} />;

/** Two clicks for what cannot be undone. The question stands in the button itself. */
export function Confirm({ children, ask, onYes, className = 'btn quiet danger' }: { children: ReactNode; ask: string; onYes: () => void; className?: string }) {
  const [armed, set] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => set(false), 3500); return () => clearTimeout(t); }, [armed]);
  return <button type="button" className={armed ? `${className} armed` : className} onClick={(e) => { e.stopPropagation(); if (armed) { set(false); onYes(); } else set(true); }}>{armed ? ask : children}</button>;
}

/** Text that turns into a field when clicked and saves on leaving. */
export function EditText({ value, onSave, label, rows = 2, max = 400, disabled, empty }: { value: string; onSave: (v: string) => void; label: string; rows?: number; max?: number; disabled?: boolean; /** Shown while there is no text. */ empty?: string }) {
  const [v, set] = useState(value);
  useEffect(() => set(value), [value]);
  return <textarea className="edit" aria-label={label} placeholder={empty} rows={rows} maxLength={max} value={v} disabled={disabled} onChange={(e) => set(e.target.value)} onBlur={() => v.trim() !== value && onSave(v.trim())}
    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { set(value); requestAnimationFrame(() => (e.target as HTMLElement).blur()); } }} />;
}

/** A meter you can also grab. */
export function Meter({ label, value, onChange, tone, disabled, min = 0 }: { label: string; value: number; onChange: (v: number) => void; tone: 'good' | 'bad' | 'both'; disabled?: boolean; min?: number }) {
  const [v, set] = useState(value), held = useRef(false), later = useRef(0);
  useEffect(() => { if (!held.current) set(value); }, [value]);
  const done = () => { clearTimeout(later.current); if (held.current) { held.current = false; if (Math.round(v) !== Math.round(value)) onChange(Math.round(v)); } };
  // With the arrow keys every press would be a change of its own, so it waits for the last one.
  const finish = useRef(done); finish.current = done;
  const part = (v - min) / (100 - min), level = tone === 'both' ? (v < -20 ? 'bad' : v > 20 ? 'good' : 'mid') : tone === 'good' ? (v < 30 ? 'bad' : v < 60 ? 'warn' : 'good') : v > 85 ? 'bad' : v > 60 ? 'warn' : 'mid';
  return <label className="meter"><span>{label}</span><input type="range" min={min} max={100} value={v} disabled={disabled} data-level={level} data-both={tone === 'both' || undefined} style={{ '--p': `${part * 100}%`, '--a': `${Math.min(part, 0.5) * 100}%`, '--b': `${Math.max(part, 0.5, 0.51) * 100}%` } as React.CSSProperties}
    onChange={(e) => { held.current = true; set(Number(e.target.value)); }} onPointerUp={done} onKeyUp={() => { clearTimeout(later.current); later.current = window.setTimeout(() => finish.current(), 700); }} onBlur={done} /><output>{Math.round(v)}</output></label>;
}

export function Segments<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div className="segments" role="radiogroup" aria-label={label}>{options.map(([k, t]) => <button type="button" key={k} role="radio" aria-checked={k === value} onClick={() => onChange(k)}>{t}</button>)}</div>;
}
