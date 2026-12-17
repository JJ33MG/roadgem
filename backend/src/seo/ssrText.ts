// The app's own words for the server-written page content (ssrBody.ts), copied from the frontend's translation files
// by scripts/sync-ssr-text.js: a crawler reads word for word what the app shows. English where a language lacks a key.
import TEXT from './ssrTextData.json';
import type { Lang } from '../i18n/lang';

type Tree = { [k: string]: string | Tree };
const ALL = TEXT as unknown as Record<Lang, Tree>;

function lookup(tree: Tree | undefined, key: string): string | undefined {
  let at: string | Tree | undefined = tree;
  for (const part of key.split('.')) at = typeof at === 'object' ? at[part] : undefined;
  return typeof at === 'string' ? at : undefined;
}

/** i18next-style: "{{name}}" filled in; with `count`, the key's _one/_other form when it has one. */
export function tr(lang: Lang, key: string, vars: Record<string, string | number> = {}): string {
  const plural = typeof vars.count === 'number' ? (vars.count === 1 ? `${key}_one` : `${key}_other`) : null;
  const s = (plural && (lookup(ALL[lang], plural) ?? lookup(ALL.en, plural))) ?? lookup(ALL[lang], key) ?? lookup(ALL.en, key) ?? key;
  return s.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Whether the app has this text (some sections differ per page). */
export const has = (lang: Lang, key: string) => lookup(ALL[lang], key) !== undefined || lookup(ALL.en, key) !== undefined;

/** The prices the app shows (frontend PRICE_EUR). */
export const PRICES = (TEXT as unknown as { prices: Record<string, number> }).prices;
