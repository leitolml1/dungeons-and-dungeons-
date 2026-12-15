import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GUIDE_SLIDES, closeGuide, guideSeen, openGuide, shouldOpenGuide, stepGuide, useGuide } from './guide';

describe('how-to-play guide', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    useGuide.setState({ open: false, slide: 0 });
  });

  it('opens by itself only on a first visit that is not an invite link', () => {
    expect(shouldOpenGuide('')).toBe(true);
    expect(shouldOpenGuide('?room=12')).toBe(false);
    store.set('stellar-dungeon:guide', 'seen');
    expect(shouldOpenGuide('')).toBe(false);
  });

  it('pages through every slide without running off either end', () => {
    openGuide();
    expect(useGuide.getState()).toEqual({ open: true, slide: 0 });
    stepGuide(-1);
    expect(useGuide.getState().slide).toBe(0);
    for (let k = 0; k < GUIDE_SLIDES.length + 3; k++) stepGuide(1);
    expect(useGuide.getState().slide).toBe(GUIDE_SLIDES.length - 1);
  });

  it('starts over each time it is opened', () => {
    openGuide();
    stepGuide(2);
    closeGuide();
    openGuide();
    expect(useGuide.getState().slide).toBe(0);
  });

  it('remembers that it was closed, skipped or finished', () => {
    openGuide();
    closeGuide();
    expect(useGuide.getState().open).toBe(false);
    expect(guideSeen()).toBe(true);
  });

  it('has a clip or a picture on every slide', () => {
    for (const slide of GUIDE_SLIDES) expect(slide.clip ?? slide.picture).toBeTruthy();
  });
});
