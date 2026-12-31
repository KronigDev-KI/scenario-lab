import { useEffect, useState } from 'react';
import { useT } from './i18n/index.tsx';
import { api, type ModelStatus } from './api.ts';

/** The model a world thinks with, or the shared one. */
export function ModelBadge({ run }: { run?: number }) {
  const t = useT();
  const [s, set] = useState<ModelStatus | null | undefined>(undefined);
  useEffect(() => { let stop = false; const f = (first = false) => { if (first || !document.hidden) api.status(run).then((x) => !stop && set(x)).catch(() => !stop && set(null)); }; f(true); const timer = setInterval(f, 6000); return () => { stop = true; clearInterval(timer); }; }, [run]);
  if (s === undefined) return null;
  if (!s) return <span className="model off">{t.model.offline}</span>;
  const short = s.model?.replace(/-?(uncensored|ultra|heretic|abliterated|chips|it|v\d+|ud)(?=-|$)/gi, '').replace(/-+/g, ' ');
  return <span className={'model'} title={s.model ?? undefined}>{s.online ? short : run ? t.model.waiting : t.model.asleep}{s.tokensPerSecond > 0 && <b>{t.model.speed(s.tokensPerSecond)}</b>}</span>;
}
