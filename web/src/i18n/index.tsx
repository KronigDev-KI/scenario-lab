/** The language of the interface. The language of a world is its own choice, see server/src/i18n. */
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import type { ErrorInfo } from '../../../server/src/errors.ts';
import type { Language } from '../../../server/src/i18n/index.ts';
import { de } from './de.ts';
import { en } from './en.ts';

/** German is the reference. Every other language has to offer exactly the same texts. */
export type UiTexts = typeof de;
const all: Record<Language, UiTexts> = { de, en };
export const LANGUAGE_NAMES: Record<Language, string> = { de: 'Deutsch', en: 'English' };

const KEY = 'language';
const first = (): Language => { const saved = localStorage.getItem(KEY); return saved && saved in all ? (saved as Language) : navigator.language.startsWith('de') ? 'de' : 'en'; };
const Context = createContext<{ t: UiTexts; language: Language; setLanguage: (l: Language) => void }>({ t: en, language: 'en', setLanguage: () => {} });

export function I18n({ children }: { children: ReactNode }) {
  const [language, set] = useState(first);
  useEffect(() => { document.documentElement.lang = language; document.title = all[language].brand; }, [language]);
  const value = useMemo(() => ({ t: all[language], language, setLanguage: (l: Language) => { localStorage.setItem(KEY, l); set(l); } }), [language]);
  return <Context value={value}>{children}</Context>;
}
export const useI18n = () => useContext(Context);
export const useT = () => useContext(Context).t;

export function errorText(t: UiTexts, e: ErrorInfo): string {
  const f = t.errors[e.code as keyof UiTexts['errors']] as ((p: Record<string, string | number>) => string) | undefined;
  return f ? f(e.params ?? {}) : t.errors.internal({ detail: e.code });
}

export function LanguageSwitch() {
  const { t, language, setLanguage } = useI18n();
  return <select className="language" aria-label={t.language} value={language} onChange={(e) => setLanguage(e.target.value as Language)}>{Object.entries(LANGUAGE_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>;
}
