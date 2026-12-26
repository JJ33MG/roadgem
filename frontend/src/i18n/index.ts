// RoamGem in six languages (27 Nov). English is the source; every text lives in <lang>.json.
// 26 Dec: only English is in the main bundle (it is also the fallback); the visitor's own language is one extra file,
// loaded before the first render (main.tsx waits for `languageReady`). All six together were half of the main bundle.
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';

export type Lang = 'en' | 'nl' | 'fr' | 'de' | 'es' | 'it';
export const LANGUAGES: { code: Lang; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'es', name: 'Español' },
  { code: 'it', name: 'Italiano' },
];
const CODES = new Set<string>(LANGUAGES.map((l) => l.code));
export const STORAGE_KEY = 'roamgem_lang';

export const isLang = (x: unknown): x is Lang => typeof x === 'string' && CODES.has(x);

/** The language an address asks for with ?lang=xx (the hreflang alternates Google sees, QA 9 Dec), or null. */
export function langFromSearch(search: string): Lang | null {
  const lang = new URLSearchParams(search).get('lang');
  return isLang(lang) ? lang : null;
}

/** The address's ?lang= wins (for this visit, not remembered); else a choice the traveller made; else the first
 * phone language we speak; else English. */
export function pickLanguage(stored: string | null, browser: readonly string[], fromUrl: string | null = null): Lang {
  if (isLang(fromUrl)) return fromUrl;
  if (isLang(stored)) return stored;
  for (const b of browser) {
    const code = b.slice(0, 2).toLowerCase();
    if (isLang(code)) return code;
  }
  return 'en';
}

const stored = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

const urlLang = typeof location === 'undefined' ? null : langFromSearch(location.search);
const start = typeof navigator === 'undefined' ? 'en' : pickLanguage(stored(), navigator.languages ?? [navigator.language], urlLang);

const FILES: Record<Exclude<Lang, 'en'>, () => Promise<{ default: object }>> = {
  nl: () => import('./nl.json'),
  fr: () => import('./fr.json'),
  de: () => import('./de.json'),
  es: () => import('./es.json'),
  it: () => import('./it.json'),
};

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: start,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});
if (typeof document !== 'undefined') document.documentElement.lang = start;

/** Makes a language's texts available; false when its file could not be fetched (the page then stays as it is). */
export async function loadLanguage(lang: Lang): Promise<boolean> {
  if (lang === 'en' || i18n.hasResourceBundle(lang, 'translation')) return true;
  try {
    i18n.addResourceBundle(lang, 'translation', (await FILES[lang]()).default);
    return true;
  } catch {
    return false;
  }
}

/** The texts of the language this visit starts in. Never rejects: without them the page is in English. */
export const languageReady: Promise<boolean> = loadLanguage(start);

/** The latest language asked for: a slower file of an earlier choice never overrules it. */
let wanted: Lang = start;
function show(lang: Lang): void {
  wanted = lang;
  const apply = () => {
    if (wanted !== lang) return;
    void i18n.changeLanguage(lang);
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
  };
  if (lang === 'en' || i18n.hasResourceBundle(lang, 'translation')) apply();
  else void loadLanguage(lang).then((ok) => { if (ok) apply(); });
}

export const currentLang = (): Lang => (isLang(i18n.language) ? i18n.language : 'en');

/** Listeners (the account) that want to know about a new choice. */
const listeners = new Set<(lang: Lang) => void>();
export const onLanguageChosen = (fn: (lang: Lang) => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** The traveller picks a language: switch now, remember it here and on the account. */
export function setLanguage(lang: Lang): void {
  show(lang);
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* private mode: the choice lasts this visit */
  }
  listeners.forEach((fn) => fn(lang));
}

/** On sign-in: the account's language, unless this browser already has a choice or the address asked for one. */
export function applyAccountLanguage(lang: unknown): void {
  if (!stored() && !urlLang && isLang(lang) && lang !== currentLang()) show(lang);
}

export default i18n;
