/**
 * Tiny i18n: Spanish (default for Spanish browsers) and English.
 *
 * UI text is written inline as `tr('Texto', 'Text')`. Game data written in
 * Spanish (class, monster and item names...) is translated with `txt()`, which
 * looks the Spanish string up in a dictionary. React components re-render on a
 * language change through `useLang()` (components/ui/useLang.ts).
 *
 * Text never feeds the deterministic engine's hash, so switching language
 * mid-match is safe.
 */
export type Lang = 'es' | 'en';

const KEY = 'stellar-dungeon:lang';

function initial(): Lang {
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (stored === 'es' || stored === 'en') return stored;
    if (typeof navigator !== 'undefined') return /^es\b/i.test(navigator.language) ? 'es' : 'en';
  } catch {
    /* ignore */
  }
  return 'es';
}

let current: Lang = initial();
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;

export function setLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
    document.documentElement.lang = lang;
  } catch {
    /* ignore */
  }
  listeners.forEach((f) => f());
}

export function subscribeLang(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Picks the Spanish or English text for the active language. */
export const tr = (es: string, en: string): string => (current === 'en' ? en : es);

const DICT = new Map<string, string>();

/** Registers Spanish → English translations for data strings. */
export function addTranslations(entries: Record<string, string>) {
  for (const [es, en] of Object.entries(entries)) DICT.set(es, en);
}

/** Translates a Spanish data string (falls back to the original). */
export const txt = (es: string): string => (current === 'en' ? (DICT.get(es) ?? es) : es);

/**
 * Turns the listed string fields of `obj` into getters that follow the active
 * language, so data like `CLASSES[0].name` reads in Spanish or English.
 */
export function localize<T extends object>(obj: T, keys: (keyof T)[]): T {
  for (const k of keys) {
    const es = obj[k];
    if (typeof es !== 'string') continue;
    Object.defineProperty(obj, k, { get: () => txt(es), enumerable: true, configurable: true });
  }
  return obj;
}
