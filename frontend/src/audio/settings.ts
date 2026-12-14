/**
 * Sound settings (mute + music / effects volume), persisted in localStorage.
 * Pure state with a subscribe API so React can read it with
 * useSyncExternalStore and the audio engine can follow changes.
 */
export interface SoundSettings {
  muted: boolean;
  /** 0..1 */
  music: number;
  /** 0..1 */
  sfx: number;
}

export const DEFAULT_SOUND: SoundSettings = { muted: false, music: 0.5, sfx: 0.8 };
const KEY = 'stellar-dungeon:sound';

const clamp01 = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);

/** Accepts anything (stored JSON may be stale or hand-edited) and returns valid settings. */
export function sanitizeSound(raw: unknown): SoundSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SoundSettings, unknown>>;
  return {
    muted: typeof r.muted === 'boolean' ? r.muted : DEFAULT_SOUND.muted,
    music: clamp01(r.music, DEFAULT_SOUND.music),
    sfx: clamp01(r.sfx, DEFAULT_SOUND.sfx),
  };
}

function load(): SoundSettings {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? sanitizeSound(JSON.parse(raw)) : DEFAULT_SOUND;
  } catch {
    return DEFAULT_SOUND;
  }
}

let current: SoundSettings = load();
const listeners = new Set<() => void>();

export const getSound = (): SoundSettings => current;

export function setSound(patch: Partial<SoundSettings>): void {
  const next = sanitizeSound({ ...current, ...patch });
  if (next.muted === current.muted && next.music === current.music && next.sfx === current.sfx) return;
  current = next;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode / quota: the setting still applies for this session.
  }
  for (const fn of listeners) fn();
}

export const toggleMute = (): void => setSound({ muted: !current.muted });

export function subscribeSound(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
