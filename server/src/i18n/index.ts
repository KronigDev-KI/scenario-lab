/** The language of a world: everything its people read, say and remember. The interface has its own texts in web/src/i18n. */
import { de } from './de.ts';
import { en } from './en.ts';

/** German is the reference. Every other language has to offer exactly the same texts. */
export type Texts = typeof de;
export const LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
const all: Record<Language, Texts> = { de, en };
export const texts = (language: Language) => all[language];
