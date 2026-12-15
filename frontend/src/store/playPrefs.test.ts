import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, getPrefs, sanitizePrefs, setPrefs, subscribePrefs, timeScale, toggleDanger, toggleMotion, toggleSpeed } from './playPrefs';

describe('playPrefs', () => {
  afterEach(() => setPrefs(DEFAULT_PREFS));

  it('repairs stale or hand-edited settings', () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ speed: 3, danger: 'yes', motion: 1 })).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ speed: 2, danger: true, motion: false })).toEqual({ speed: 2, danger: true, motion: false });
    // Settings saved before screen motion existed keep the default for it.
    expect(sanitizePrefs({ speed: 2, danger: true })).toEqual({ speed: 2, danger: true, motion: DEFAULT_PREFS.motion });
  });

  it('turns screen motion off and on again', () => {
    toggleMotion();
    expect(getPrefs().motion).toBe(!DEFAULT_PREFS.motion);
    toggleMotion();
    expect(getPrefs().motion).toBe(DEFAULT_PREFS.motion);
  });

  it('halves presentation delays at double speed', () => {
    expect(timeScale()).toBe(1);
    toggleSpeed();
    expect(getPrefs().speed).toBe(2);
    expect(timeScale()).toBe(0.5);
    toggleSpeed();
    expect(timeScale()).toBe(1);
  });

  it('tells listeners about real changes only', () => {
    const seen = vi.fn<() => void>();
    const stop = subscribePrefs(seen);
    toggleDanger();
    setPrefs({ danger: true });
    stop();
    toggleDanger();
    expect(seen).toHaveBeenCalledOnce();
    expect(getPrefs().danger).toBe(false);
  });
});
