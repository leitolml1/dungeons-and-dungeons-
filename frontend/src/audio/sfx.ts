/**
 * Game sound effects, all synthesised at play time (no audio files to load).
 * `playSfx(name, delay)` schedules a recipe on the audio clock, so a burst of
 * events can be laid out precisely without timers.
 */
import { getGraph, type AudioGraph } from './engine';
import { midiHz, noise, tone } from './synth';

type Recipe = (g: AudioGraph, t: number) => void;

const jitter = (v: number, amount = 0.06) => v * (1 + (Math.random() * 2 - 1) * amount);

const hit: Recipe = (g, t) => {
  noise(g, t, { dur: 0.13, gain: 0.32, filter: { type: 'lowpass', freq: 2200, to: 380 } });
  tone(g, t, { freq: jitter(150), to: 48, dur: 0.16, gain: 0.38 });
};

const bomb: Recipe = (g, t) => {
  noise(g, t, { dur: 0.9, gain: 0.45, filter: { type: 'lowpass', freq: 1600, to: 90 } });
  tone(g, t, { freq: 90, to: 28, dur: 0.7, gain: 0.5 });
};

const arpeggio = (g: AudioGraph, t: number, notes: number[], step: number, dur: number, gain: number, type: OscillatorType = 'triangle') =>
  notes.forEach((n, i) => tone(g, t, { freq: midiHz(n), dur, gain, type, at: i * step }));

const coins = (g: AudioGraph, t: number, count: number, spread: number) => {
  for (let i = 0; i < count; i++) {
    const at = (i / count) * spread + Math.random() * 0.04;
    tone(g, t, { freq: jitter(2400, 0.25), to: jitter(2200, 0.2), dur: 0.12, gain: 0.045, type: 'square', at, filter: { type: 'highpass', freq: 1500 } });
    tone(g, t, { freq: jitter(3300, 0.2), dur: 0.18, gain: 0.03, at: at + 0.01 });
  }
};

const bell = (g: AudioGraph, t: number, base: number, gain: number, dur = 1.6) => {
  // Inharmonic partials give the metallic ring.
  [1, 2.01, 2.76, 4.07].forEach((p, i) => tone(g, t, { freq: base * p, dur: dur / (1 + i * 0.5), gain: gain / (1 + i * 1.3) }));
};

const RECIPES = {
  click: (g, t) => tone(g, t, { freq: 1300, to: 900, dur: 0.05, gain: 0.05, type: 'triangle' }),
  step: (g, t) => {
    noise(g, t, { dur: 0.07, gain: 0.07, filter: { type: 'lowpass', freq: jitter(520, 0.2) } });
    tone(g, t, { freq: jitter(95, 0.1), to: 55, dur: 0.06, gain: 0.06 });
  },
  swing: (g, t) => noise(g, t, { dur: 0.18, gain: 0.2, attack: 0.03, filter: { type: 'bandpass', freq: 600, to: 2600, q: 1.4 } }),
  bolt: (g, t) => {
    tone(g, t, { freq: 1500, to: 280, dur: 0.26, gain: 0.07, type: 'sawtooth', filter: { type: 'lowpass', freq: 3200 } });
    noise(g, t, { dur: 0.16, gain: 0.05, filter: { type: 'highpass', freq: 4200 } });
  },
  hit,
  crit: (g, t) => {
    hit(g, t);
    tone(g, t, { freq: 1850, to: 1700, dur: 0.22, gain: 0.05, type: 'square', filter: { type: 'bandpass', freq: 1800, q: 4 } });
    tone(g, t, { freq: 2700, dur: 0.3, gain: 0.05, at: 0.02 });
  },
  heal: (g, t) => arpeggio(g, t, [72, 76, 79], 0.07, 0.32, 0.07, 'sine'),
  kill: (g, t) => {
    tone(g, t, { freq: jitter(240), to: 52, dur: 0.48, gain: 0.12, type: 'sawtooth', filter: { type: 'lowpass', freq: 900, to: 200 } });
    noise(g, t, { dur: 0.42, gain: 0.14, filter: { type: 'lowpass', freq: 1000, to: 160 } });
  },
  playerDeath: (g, t) => {
    arpeggio(g, t, [67, 63, 58, 55], 0.2, 0.6, 0.1, 'triangle');
    noise(g, t, { dur: 1, gain: 0.08, attack: 0.2, filter: { type: 'lowpass', freq: 300 } });
  },
  chest: (g, t) => {
    noise(g, t, { dur: 0.28, gain: 0.16, attack: 0.05, filter: { type: 'bandpass', freq: 320, to: 520, q: 6 } });
    coins(g, t + 0.14, 4, 0.22);
  },
  pickup: (g, t) => {
    tone(g, t, { freq: midiHz(83), dur: 0.14, gain: 0.07, type: 'triangle' });
    tone(g, t, { freq: midiHz(88), dur: 0.22, gain: 0.07, type: 'triangle', at: 0.06 });
  },
  relic: (g, t) => {
    arpeggio(g, t, [79, 83, 86, 91], 0.05, 0.4, 0.05, 'sine');
    tone(g, t, { freq: 1760, to: 2350, dur: 0.6, gain: 0.03, at: 0.1 });
  },
  treasure: (g, t) => coins(g, t, 7, 0.4),
  salvage: (g, t) => {
    noise(g, t, { dur: 0.25, gain: 0.08, filter: { type: 'bandpass', freq: 3000, to: 900, q: 2 } });
    coins(g, t + 0.1, 2, 0.1);
  },
  potion: (g, t) => {
    for (let i = 0; i < 5; i++) tone(g, t, { freq: jitter(420, 0.35), to: jitter(700, 0.2), dur: 0.07, gain: 0.07, at: i * 0.05 });
    arpeggio(g, t + 0.25, [74, 79], 0.06, 0.25, 0.05, 'sine');
  },
  bomb,
  fury: (g, t) => tone(g, t, { freq: 110, to: 240, dur: 0.38, gain: 0.1, type: 'sawtooth', filter: { type: 'lowpass', freq: 900 } }),
  stone: (g, t) => {
    tone(g, t, { freq: 75, to: 60, dur: 0.32, gain: 0.3 });
    noise(g, t, { dur: 0.25, gain: 0.12, filter: { type: 'lowpass', freq: 320 } });
  },
  haste: (g, t) => tone(g, t, { freq: 600, to: 1600, dur: 0.2, gain: 0.07, type: 'triangle' }),
  frozen: (g, t) => {
    tone(g, t, { freq: 2100, to: 1500, dur: 0.45, gain: 0.05 });
    noise(g, t, { dur: 0.35, gain: 0.05, filter: { type: 'highpass', freq: 6000 } });
  },
  trap: (g, t) => {
    tone(g, t, { freq: 950, to: 220, dur: 0.08, gain: 0.07, type: 'square' });
    noise(g, t, { dur: 0.1, gain: 0.2, filter: { type: 'highpass', freq: 2200 } });
    hit(g, t + 0.04);
  },
  levelUp: (g, t) => arpeggio(g, t, [72, 76, 79, 84], 0.08, 0.4, 0.08),
  revive: (g, t) => {
    tone(g, t, { freq: 300, to: 1200, dur: 0.6, gain: 0.06, attack: 0.35 });
    arpeggio(g, t + 0.4, [76, 81, 84, 88], 0.06, 0.5, 0.06, 'sine');
  },
  respawn: (g, t) => tone(g, t, { freq: 320, to: 960, dur: 0.55, gain: 0.06, attack: 0.3 }),
  abilityWarrior: (g, t) => {
    noise(g, t, { dur: 0.42, gain: 0.26, attack: 0.08, filter: { type: 'bandpass', freq: 300, to: 1700, q: 1.2 } });
    tone(g, t + 0.1, { freq: 120, to: 45, dur: 0.25, gain: 0.3 });
  },
  abilityMage: (g, t) => {
    tone(g, t, { freq: 280, to: 1250, dur: 0.4, gain: 0.08, type: 'sawtooth', filter: { type: 'lowpass', freq: 2400 } });
    noise(g, t + 0.15, { dur: 0.5, gain: 0.1, filter: { type: 'bandpass', freq: 2200, q: 3 } });
    tone(g, t + 0.15, { freq: midiHz(91), dur: 0.55, gain: 0.04, type: 'triangle' });
  },
  abilityRogue: (g, t) => {
    noise(g, t, { dur: 0.3, gain: 0.18, filter: { type: 'bandpass', freq: 2600, to: 450, q: 2 } });
    tone(g, t, { freq: 620, to: 140, dur: 0.26, gain: 0.06 });
  },
  abilityBard: (g, t) => arpeggio(g, t, [67, 71, 74, 79], 0.03, 0.7, 0.055),
  bossSkill: (g, t) => {
    tone(g, t, { freq: 72, to: 44, dur: 0.95, gain: 0.16, type: 'sawtooth', attack: 0.08, filter: { type: 'lowpass', freq: 420 } });
    noise(g, t, { dur: 0.9, gain: 0.2, attack: 0.1, filter: { type: 'lowpass', freq: 520, to: 140 } });
  },
  summon: (g, t) => {
    tone(g, t, { freq: 200, to: 620, dur: 0.6, gain: 0.05, attack: 0.2 });
    tone(g, t, { freq: 203, to: 600, dur: 0.6, gain: 0.05, attack: 0.2, type: 'triangle' });
  },
  stairs: (g, t) => bell(g, t, midiHz(76), 0.08),
  descend: (g, t) => {
    noise(g, t, { dur: 1.3, gain: 0.18, attack: 0.25, filter: { type: 'lowpass', freq: 900, to: 90 } });
    tone(g, t, { freq: 110, to: 52, dur: 1.3, gain: 0.18, attack: 0.2 });
    bell(g, t + 0.5, midiHz(57), 0.07, 2.2);
  },
  door: (g, t) => noise(g, t, { dur: 0.45, gain: 0.07, attack: 0.08, filter: { type: 'bandpass', freq: 180, to: 260, q: 5 } }),
  stun: (g, t) => {
    tone(g, t, { freq: 720, to: 360, dur: 0.18, gain: 0.05, type: 'triangle' });
    tone(g, t, { freq: 720, to: 360, dur: 0.18, gain: 0.05, type: 'triangle', at: 0.16 });
  },
  myTurn: (g, t) => {
    tone(g, t, { freq: midiHz(76), dur: 0.28, gain: 0.06 });
    tone(g, t, { freq: midiHz(81), dur: 0.4, gain: 0.06, at: 0.11 });
  },
  bossDown: (g, t) => {
    bomb(g, t);
    arpeggio(g, t + 0.35, [60, 64, 67, 72, 76], 0.1, 0.9, 0.07);
  },
  outOfRounds: (g, t) => bell(g, t, midiHz(45), 0.12, 2.8),
  victory: (g, t) => {
    arpeggio(g, t, [60, 64, 67], 0.13, 0.3, 0.08, 'square');
    [72, 76, 79, 84].forEach((n) => tone(g, t, { freq: midiHz(n), dur: 1.6, gain: 0.05, type: 'triangle', at: 0.42, attack: 0.03 }));
    coins(g, t + 0.45, 6, 0.6);
  },
  defeat: (g, t) => arpeggio(g, t, [67, 65, 63, 60], 0.28, 0.8, 0.08, 'triangle'),
  payout: (g, t) => coins(g, t, 14, 1.1),
  // Low health: a soft lub-dub under the music.
  heartbeat: (g, t) => {
    tone(g, t, { freq: 64, to: 44, dur: 0.16, gain: 0.3 });
    noise(g, t, { dur: 0.08, gain: 0.08, filter: { type: 'lowpass', freq: 200 } });
    tone(g, t, { freq: 56, to: 40, dur: 0.2, gain: 0.22, at: 0.19 });
  },
  // Rivalry call-outs.
  leadGain: (g, t) => {
    arpeggio(g, t, [72, 79, 84], 0.07, 0.35, 0.06);
    coins(g, t + 0.14, 3, 0.15);
  },
  leadLost: (g, t) => {
    tone(g, t, { freq: midiHz(64), to: midiHz(61), dur: 0.3, gain: 0.07, type: 'triangle' });
    tone(g, t, { freq: midiHz(57), dur: 0.5, gain: 0.07, type: 'triangle', at: 0.18 });
  },
  lastRounds: (g, t) => {
    bell(g, t, midiHz(69), 0.07, 1.2);
    bell(g, t + 0.3, midiHz(69), 0.05, 1.2);
  },
  lichWeak: (g, t) => {
    bell(g, t, midiHz(45), 0.1, 2.2);
    tone(g, t, { freq: 98, to: 82, dur: 1.2, gain: 0.08, type: 'sawtooth', attack: 0.2, filter: { type: 'lowpass', freq: 500 } });
  },
} satisfies Record<string, Recipe>;

export type SfxName = keyof typeof RECIPES;
export const SFX_NAMES = Object.keys(RECIPES) as SfxName[];

/** Hero class → its ability sound. */
export const ABILITY_SFX: readonly SfxName[] = ['abilityWarrior', 'abilityMage', 'abilityRogue', 'abilityBard'];

/** Same sound requested twice within this window (seconds) plays once. */
const DEDUPE = 0.03;
/** Upper bound on sounds started per 250 ms, so huge AoE turns never clip. */
const MAX_BURST = 18;

const lastAt = new Map<SfxName, number>();
let burstStart = 0;
let burstCount = 0;

/** Plays `name` after `delay` seconds. Silent (no-op) until audio is unlocked. */
export function playSfx(name: SfxName, delay = 0): void {
  const g = getGraph();
  if (!g) return;
  const t = g.ctx.currentTime + Math.max(0, delay);
  const prev = lastAt.get(name);
  if (prev !== undefined && Math.abs(prev - t) < DEDUPE) return;
  if (t - burstStart > 0.25) {
    burstStart = t;
    burstCount = 0;
  }
  if (++burstCount > MAX_BURST) return;
  lastAt.set(name, t);
  RECIPES[name](g, t);
}
