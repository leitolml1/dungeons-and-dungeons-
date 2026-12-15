import { beforeEach, describe, expect, it } from 'vitest';
import { animNow, animRate, CATCH_UP, resetAnimClock, timeWarp } from './animClock';

describe('animation clock', () => {
  beforeEach(() => resetAnimClock(1000));

  it('follows real time when nothing warps it', () => {
    expect(animNow(1000)).toBe(1000);
    expect(animNow(1500)).toBe(1500);
    expect(animRate(1600)).toBe(1);
  });

  it('stands still during a hit-stop, then catches up', () => {
    timeWarp(0, 60, 1000);
    expect(animNow(1030)).toBe(1000);
    expect(animRate(1030)).toBe(0);
    expect(animNow(1060)).toBe(1000);
    expect(animRate(1061)).toBe(CATCH_UP);
    // 60 ms behind, gaining (CATCH_UP - 1) ms per real ms
    const back = 1060 + 60 / (CATCH_UP - 1);
    expect(animNow(back)).toBeCloseTo(back);
    expect(animRate(back + 1)).toBe(1);
  });

  it('runs slowly during slow motion and never goes backwards', () => {
    timeWarp(0.25, 1000, 1000);
    let last = animNow(1000);
    for (let real = 1010; real < 3000; real += 10) {
      const now = animNow(real);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    expect(animNow(3000)).toBeCloseTo(3000);
    resetAnimClock(5000);
    timeWarp(0.25, 1000, 5000);
    expect(animNow(5400)).toBeCloseTo(5100);
  });

  it('does not let a short hit-stop cut a slow motion short', () => {
    timeWarp(0.25, 1000, 1000);
    timeWarp(0, 50, 1100);
    expect(animRate(1120)).toBe(0);
    expect(animRate(1200)).toBe(0.25);
    expect(animRate(1900)).toBe(0.25);
    // 100 ms slowed, 50 frozen, 850 slowed: 25 + 0 + 212.5 ms of animation
    expect(animNow(2000)).toBeCloseTo(1000 + 237.5);
  });

  it('forgets every warp on reset', () => {
    timeWarp(0, 500, 1000);
    animNow(1200);
    resetAnimClock(1200);
    expect(animNow(1300)).toBe(1300);
  });
});
