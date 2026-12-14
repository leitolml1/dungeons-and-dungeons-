/**
 * Mulberry32 PRNG. Tiny, fast and — most importantly — bit-for-bit identical in
 * every JS engine, so every client derives the same dungeon and combat rolls
 * from the on-chain `seed`.
 *
 * The generator state is a plain u32 so it can live inside the (serialisable)
 * game state and be cloned for free.
 */

export type SeedLike = bigint | number | string;

/** Folds an on-chain u64 seed (or any string) into a u32 starting state. */
export function foldSeed(seed: SeedLike): number {
  if (typeof seed === 'string') {
    if (/^\d+$/.test(seed)) return foldSeed(BigInt(seed));
    // FNV-1a for arbitrary strings (room codes, test seeds…)
    let h = 0x811c9dc5;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }
  const big = BigInt.asUintN(64, BigInt(seed));
  const lo = Number(big & 0xffffffffn);
  const hi = Number(big >> 32n);
  return (lo ^ Math.imul(hi, 0x9e3779b1)) >>> 0;
}

/** One Mulberry32 step: returns [value in [0,1), nextState]. */
export function mulberry32(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, next];
}

/** Stateful convenience wrapper. `state` can be read back to persist it. */
export class Rng {
  state: number;

  constructor(seedOrState: SeedLike, isRawState = false) {
    this.state = isRawState ? Number(seedOrState) >>> 0 : foldSeed(seedOrState);
  }

  next(): number {
    const [v, s] = mulberry32(this.state);
    this.state = s;
    return v;
  }

  /** Integer in [min, max] (inclusive). */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}
