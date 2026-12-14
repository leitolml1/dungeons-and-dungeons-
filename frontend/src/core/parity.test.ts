import { describe, expect, it } from 'vitest';
import hashes from '../../../contracts/dungeon-engine/tests/fixtures/floor-hashes.txt?raw';
import samples from '../../../contracts/dungeon-engine/tests/fixtures/floors-sample.txt?raw';
import matches from '../../../contracts/dungeon-engine/tests/fixtures/matches.txt?raw';
import stats from '../../../contracts/dungeon-engine/tests/fixtures/monster-stats.txt?raw';
import { fnv1a64, hashFixture, replayFixture, sampleFixture, statsFixture } from './parity';

const lf = (text: string) => text.replace(/\r\n/g, '\n');
/** Enough to notice a change here; the Rust test walks every line. */
const CHECKED_SEEDS = 20;

describe('Rust engine fixtures', () => {
  it('hashes with FNV-1a 64', () => {
    expect(fnv1a64('a')).toBe('af63dc4c8601ec8c');
  });

  it('still match the floor generator', () => {
    const fresh = hashFixture(CHECKED_SEEDS);

    expect(lf(hashes).startsWith(fresh)).toBe(true);
    expect(sampleFixture()).toBe(lf(samples));
  });

  it('still match the recorded matches, action by action', () => {
    expect(replayFixture(lf(matches))).toBe(lf(matches));
  });

  it('still match the monster stats', () => {
    expect(statsFixture()).toBe(lf(stats));
  });
});
