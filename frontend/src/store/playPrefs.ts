/**
 * Play preferences (game speed, danger overlay, screen motion), persisted in
 * localStorage. Presentation only: the speed shortens animations and the bots'
 * pause, never the rules, so every client of a match may pick its own.
 */
import { useSyncExternalStore } from 'react';

export type GameSpeed = 1 | 2;

export interface PlayPrefs {
  speed: GameSpeed;
  /** Show every tile the monsters can strike next phase. */
  danger: boolean;
  /** Camera shake, screen flashes and pulsing warnings on big moments. */
  motion: boolean;
}

/** Screen motion starts off when the system asks for reduced motion. */
const systemAsksCalm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const DEFAULT_PREFS: PlayPrefs = { speed: 1, danger: false, motion: !systemAsksCalm() };
const KEY = 'stellar-dungeon:play';

/** Accepts anything (stored JSON may be stale or hand-edited) and returns valid prefs. */
export function sanitizePrefs(raw: unknown): PlayPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof PlayPrefs, unknown>>;
  return {
    speed: r.speed === 2 ? 2 : 1,
    danger: typeof r.danger === 'boolean' ? r.danger : DEFAULT_PREFS.danger,
    motion: typeof r.motion === 'boolean' ? r.motion : DEFAULT_PREFS.motion,
  };
}

function load(): PlayPrefs {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? sanitizePrefs(JSON.parse(raw)) : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

let current: PlayPrefs = load();
const listeners = new Set<() => void>();

export const getPrefs = (): PlayPrefs => current;

/** Multiplier for every presentation delay: 1 at normal speed, 0.5 at ×2. */
export const timeScale = (): number => 1 / current.speed;

export function setPrefs(patch: Partial<PlayPrefs>): void {
  const next = sanitizePrefs({ ...current, ...patch });
  if ((Object.keys(next) as (keyof PlayPrefs)[]).every((k) => next[k] === current[k])) return;
  current = next;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode / quota: the setting still applies for this session.
  }
  for (const fn of listeners) fn();
}

export const toggleSpeed = (): void => setPrefs({ speed: current.speed === 2 ? 1 : 2 });
export const toggleDanger = (): void => setPrefs({ danger: !current.danger });
export const toggleMotion = (): void => setPrefs({ motion: !current.motion });

export function subscribePrefs(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** React view of the prefs (re-renders on change). */
export const usePlayPrefs = (): PlayPrefs => useSyncExternalStore(subscribePrefs, getPrefs, getPrefs);
