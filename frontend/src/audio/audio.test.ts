import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SOUND, sanitizeSound } from './settings';

describe('sound settings', () => {
  it('sanitises stored values (stale or hand-edited JSON)', () => {
    expect(sanitizeSound(null)).toEqual(DEFAULT_SOUND);
    expect(sanitizeSound({ muted: 'yes', music: 7, sfx: -1 })).toEqual({ muted: false, music: 1, sfx: 0 });
    expect(sanitizeSound({ muted: true, music: 0.25, sfx: Number.NaN })).toEqual({ muted: true, music: 0.25, sfx: DEFAULT_SOUND.sfx });
  });

  describe('with storage', () => {
    let store: Map<string, string>;
    beforeEach(() => {
      store = new Map();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      });
      vi.resetModules();
    });

    it('loads the saved choice, persists changes and notifies only on real changes', async () => {
      store.set('stellar-dungeon:sound', JSON.stringify({ muted: false, music: 0.2, sfx: 0.9 }));
      const s = await import('./settings');
      expect(s.getSound()).toEqual({ muted: false, music: 0.2, sfx: 0.9 });

      const seen = vi.fn<() => void>();
      const off = s.subscribeSound(seen);
      s.toggleMute();
      expect(s.getSound().muted).toBe(true);
      expect(JSON.parse(store.get('stellar-dungeon:sound')!)).toMatchObject({ muted: true });
      s.setSound({ music: 0.2 }); // unchanged
      expect(seen).toHaveBeenCalledTimes(1);
      off();
      s.setSound({ sfx: 0.1 });
      expect(seen).toHaveBeenCalledTimes(1);
    });
  });
});

describe('sound effects', () => {
  it('has a recipe for every class ability', async () => {
    const { ABILITY_SFX, SFX_NAMES } = await import('./sfx');
    expect(ABILITY_SFX).toHaveLength(4);
    for (const name of ABILITY_SFX) expect(SFX_NAMES).toContain(name);
  });

  it('is a silent no-op until the browser unlocks audio', async () => {
    const { playSfx, SFX_NAMES } = await import('./sfx');
    expect(() => SFX_NAMES.forEach((n) => playSfx(n))).not.toThrow();
  });
});
