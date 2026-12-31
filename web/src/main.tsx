import '@fontsource-variable/hanken-grotesk/index.css';
import '@fontsource-variable/hanken-grotesk/wght-italic.css';
import '@fontsource-variable/literata/index.css';
import '@fontsource-variable/literata/wght-italic.css';
import './styles.css';
import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, infoOf, loggedOut, type SessionState } from './api.ts';
import { Editor } from './Editor.tsx';
import { errorText, I18n, useT } from './i18n/index.tsx';
import { Home } from './Home.tsx';
import { Login } from './Login.tsx';
import { localMood } from './mood.ts';
import { RunView } from './run/RunView.tsx';
import { Toasts } from './ui/ui.tsx';

document.documentElement.dataset.mood = localMood();

function App() {
  const t = useT(), [hash, set] = useState(location.hash), [session, setSession] = useState<SessionState | null>(null), [problem, setProblem] = useState<string | null>(null);
  const check = useCallback(() => { api.session().then((s) => { setSession(s); setProblem(null); }).catch((e: unknown) => setProblem(errorText(t, infoOf(e)))); }, [t]);
  useEffect(() => { check(); loggedOut.addEventListener('change', check); return () => loggedOut.removeEventListener('change', check); }, [check]);
  // Without a server there is nothing to show yet, so keep asking.
  useEffect(() => { if (session || !problem) return; const timer = setInterval(check, 3000); return () => clearInterval(timer); }, [session, problem, check]);
  useEffect(() => { const f = () => set(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  if (!session) return <div className="loading">{problem && <p role="alert">{problem}</p>}</div>;
  if (session.state !== 'in') return <Login key={session.state} session={session} onIn={check} />;
  const [, area, id] = hash.split('/');
  if (area === 'run' && Number(id)) return <RunView id={Number(id)} />;
  if (area === 'draft' && Number(id)) return <Editor key={id} id={Number(id)} />;
  return <Home />;
}
createRoot(document.getElementById('root')!).render(<I18n><Toasts><App /></Toasts></I18n>);
