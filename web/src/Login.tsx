import { Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, infoOf, loggedOut, type SessionState } from './api.ts';
import { errorText, LanguageSwitch, useT } from './i18n/index.tsx';
import { localMood, useMood } from './mood.ts';
import { showcase } from './showcase.ts';
import { StageView } from './stage/StageView.tsx';
import { useAct } from './ui/ui.tsx';

const now = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

function Secret({ label, value, onChange, fresh, focus, describe }: { label: string; value: string; onChange: (v: string) => void; fresh?: boolean; focus?: boolean; describe?: string }) {
  const t = useT().login, [open, setOpen] = useState(false);
  return <label className="lab">{label}<span className="secret"><input className="field" type={open ? 'text' : 'password'} required minLength={fresh ? 8 : 1} maxLength={200} autoFocus={focus} autoComplete={fresh ? 'new-password' : 'current-password'} aria-describedby={describe} value={value} onChange={(e) => onChange(e.target.value)} />
    <button type="button" className="btn quiet icon" aria-label={open ? t.hide : t.show} onClick={() => setOpen(!open)}>{open ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>;
}

export function Login({ session, onIn }: { session: Exclude<SessionState, { state: 'in' }>; onIn: () => void }) {
  const ui = useT(), t = ui.login, setup = session.state === 'setup', [password, setPassword] = useState(''), [again, setAgain] = useState(''), [problem, setProblem] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const world = useMemo(() => showcase(now()), []); useMood(localMood());
  const send = async () => {
    if (busy) return; if (setup && password !== again) { setProblem(t.mismatch); return; }
    setBusy(true); setProblem(null);
    try { await (setup ? api.setPassword(password) : api.login(password)); onIn(); } catch (e) { setProblem(errorText(ui, infoOf(e))); setBusy(false); }
  };
  return <div className="login">
    <div className="login-stage" aria-hidden><StageView world={world} interactive={false} labels={false} /></div>
    <main><header><span className="brand">{ui.brand}</span><LanguageSwitch /></header>
      <h1>{setup ? t.first : t.welcome}</h1>
      {session.state === 'setup' && !session.here ? <p>{t.elsewhere}</p> : <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
        {setup && <p className="muted" id="login-help">{t.firstHelp}</p>}
        <input type="text" name="username" autoComplete="username" value="owner" readOnly hidden />
        <Secret label={t.password} value={password} onChange={setPassword} fresh={setup} focus describe={setup ? 'login-help' : 'login-problem'} />
        {setup && <Secret label={t.repeat} value={again} onChange={setAgain} fresh />}
        <p className="problem" id="login-problem" role="alert">{problem}</p>
        <button type="submit" className="btn primary" disabled={busy || !password}>{setup ? t.create : t.enter}</button>
        {!setup && <p className="muted small-print">{t.forgot}</p>}
      </form>}
    </main></div>;
}

/** Log out and change the password. */
export function Account() {
  const t = useT().login, act = useAct(), [open, setOpen] = useState(false), [changing, setChanging] = useState(false), [current, setCurrent] = useState(''), [next, setNext] = useState(''), box = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); setChanging(false); setCurrent(''); setNext(''); };
  useEffect(() => { if (!open) return; const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) close(); }; addEventListener('pointerdown', f); addEventListener('keydown', f); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f); }; }, [open]);
  return <div className="account" ref={box}><button type="button" className="btn quiet icon" aria-label={t.account} aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}><KeyRound size={17} /></button>
    {open && <div className="menu">{changing
      ? <form onSubmit={async (e) => { e.preventDefault(); if (await act(() => api.changePassword(current, next), t.changed)) close(); }}><Secret label={t.current} value={current} onChange={setCurrent} focus /><Secret label={t.next} value={next} onChange={setNext} fresh /><button type="submit" className="btn primary" disabled={!current || next.length < 8}>{t.save}</button></form>
      : <><button type="button" onClick={() => setChanging(true)}><KeyRound size={16} />{t.change}</button><button type="button" onClick={() => void act(() => api.logout()).then(() => loggedOut.dispatchEvent(new Event('change')))}><LogOut size={16} />{t.out}</button></>}</div>}</div>;
}
