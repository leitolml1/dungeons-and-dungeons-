/**
 * The clock every board animation reads: walks, lunges, flinches, deaths and
 * spell effects. It follows real time, except that a hit-stop freezes it and
 * slow motion slows it down. Afterwards it runs fast until it has caught up,
 * so sounds and input, which stay on real time, never drift from the screen.
 */

/** How fast the clock runs while it catches up with real time. */
export const CATCH_UP = 2.5;

/** Between `from` and `to` (real ms) animation time runs at `rate`. */
interface Warp {
  from: number;
  to: number;
  rate: number;
}

/** Last real time seen, and how far the animations trail behind it (ms). */
let lastReal = 0;
let lag = 0;
let warps: Warp[] = [];

/** Slowest warp in force at real time `t`, or null when none is. */
function warpRateAt(t: number): number | null {
  let rate: number | null = null;
  for (const w of warps) if (t >= w.from && t < w.to) rate = rate === null ? w.rate : Math.min(rate, w.rate);
  return rate;
}

function advance(real: number): void {
  if (real <= lastReal) return;
  const cuts = [lastReal, real];
  for (const w of warps) for (const c of [w.from, w.to]) if (c > lastReal && c < real) cuts.push(c);
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const span = cuts[i] - cuts[i - 1];
    const rate = warpRateAt((cuts[i] + cuts[i - 1]) / 2);
    lag = rate === null ? Math.max(0, lag - span * (CATCH_UP - 1)) : lag + span * (1 - rate);
  }
  lastReal = real;
  warps = warps.filter((w) => w.to > real);
}

/** Animation time in ms: real time, minus whatever a warp is still holding back. */
export function animNow(real = performance.now()): number {
  advance(real);
  return real - lag;
}

/** How fast animation time is running right now, against real time. */
export function animRate(real = performance.now()): number {
  advance(real);
  const rate = warpRateAt(real);
  if (rate !== null) return rate;
  return lag > 0 ? CATCH_UP : 1;
}

/**
 * Runs animation time at `rate` (0 freezes it) for the next `ms` real
 * milliseconds. Warps that overlap keep the slowest rate.
 */
export function timeWarp(rate: number, ms: number, real = performance.now()): void {
  advance(real);
  warps.push({ from: real, to: real + ms, rate });
}

/** Back to plain real time (a new match). */
export function resetAnimClock(real = performance.now()): void {
  lastReal = real;
  lag = 0;
  warps = [];
}
