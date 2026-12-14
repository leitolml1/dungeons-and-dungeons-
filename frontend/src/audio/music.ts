/**
 * Generative dungeon ambience: a filtered drone plus sparse bell notes (and a
 * slow pulse on the hotter floors), one mood per floor theme. Nothing is
 * pre-recorded; switching theme crossfades to a freshly built mood.
 */
import type { ThemeId } from '../core/types';
import { onAudioReady, type AudioGraph } from './engine';
import { midiHz, noise, tone } from './synth';

export type MusicTheme = ThemeId | 'menu';

interface Mood {
  /** MIDI note of the drone. */
  root: number;
  /** Semitone offsets the bells pick from. */
  scale: number[];
  /** Low-pass cutoff of the drone (Hz): darker ↔ brighter. */
  cutoff: number;
  /** Seconds between bell notes: [min, max]. */
  bells: [number, number];
  /** Seconds between low pulses (forge hammer, throne heartbeat). */
  pulse?: number;
  /** High airy layer (frost). */
  shimmer?: boolean;
}

const MOODS: Record<MusicTheme, Mood> = {
  menu: { root: 33, scale: [0, 3, 5, 7, 10], cutoff: 380, bells: [3, 6] },
  crypt: { root: 33, scale: [0, 1, 5, 7, 8], cutoff: 340, bells: [3.5, 7] },
  moss: { root: 38, scale: [0, 2, 3, 7, 9], cutoff: 300, bells: [1.6, 4] },
  forge: { root: 28, scale: [0, 1, 4, 5, 7], cutoff: 520, bells: [4, 8], pulse: 2.4 },
  frost: { root: 35, scale: [0, 2, 3, 7, 10], cutoff: 650, bells: [2.5, 5.5], shimmer: true },
  throne: { root: 36, scale: [0, 1, 3, 6, 7], cutoff: 420, bells: [3, 6], pulse: 1.7 },
};

const FADE_IN = 2.5;
const FADE_OUT = 1.6;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

class Ambient {
  private readonly out: GainNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  /** Pending timer of each scheduling loop (bells, pulse). */
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private stopped = false;

  constructor(
    private readonly g: AudioGraph,
    private readonly mood: Mood,
  ) {
    const { ctx } = g;
    const now = ctx.currentTime;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, now);
    this.out.gain.linearRampToValueAtTime(1, now + FADE_IN);
    this.out.connect(g.music);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = mood.cutoff;
    filter.Q.value = 2;
    filter.connect(this.out);

    // Slow breathing of the filter.
    const lfo = ctx.createOscillator();
    const lfoAmt = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoAmt.gain.value = mood.cutoff * 0.35;
    lfo.connect(lfoAmt).connect(filter.frequency);
    this.track(lfo);

    const f = midiHz(mood.root);
    this.voice('sawtooth', f, 0.12, filter);
    this.voice('sawtooth', f * 1.006, 0.12, filter);
    this.voice('triangle', f * 1.5, 0.07, filter);
    this.voice('sine', f * 2, 0.05, filter);

    if (mood.shimmer) {
      const amp = ctx.createGain();
      amp.gain.value = 0.02;
      const trem = ctx.createOscillator();
      const tremAmt = ctx.createGain();
      trem.frequency.value = 0.23;
      tremAmt.gain.value = 0.015;
      trem.connect(tremAmt).connect(amp.gain);
      amp.connect(this.out);
      this.track(trem);
      this.voice('sine', f * 16, 1, amp);
      this.voice('sine', f * 24.05, 0.6, amp);
    }

    this.loop(() => this.bell(), mood.bells, 1.2);
    if (mood.pulse) this.loop(() => this.thump(), [mood.pulse, mood.pulse], 0.8);
  }

  private track(src: AudioScheduledSourceNode) {
    src.start();
    this.sources.push(src);
  }

  private voice(type: OscillatorType, freq: number, gain: number, dest: AudioNode) {
    const osc = this.g.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const amp = this.g.ctx.createGain();
    amp.gain.value = gain;
    osc.connect(amp).connect(dest);
    this.track(osc);
  }

  /** Calls `fn` every [min, max] seconds while the mood is alive. */
  private loop(fn: () => void, [min, max]: [number, number], firstDelay: number) {
    const key = this.timers.size;
    const tick = (delay: number) => {
      this.timers.set(
        key,
        setTimeout(() => {
          if (this.stopped) return;
          // Hidden tab = suspended context: skip instead of piling notes up.
          if (this.g.ctx.state === 'running') fn();
          tick(rand(min, max));
        }, delay * 1000),
      );
    };
    tick(firstDelay);
  }

  private bell() {
    const { scale, root } = this.mood;
    const note = root + 24 + scale[Math.floor(Math.random() * scale.length)] + (Math.random() < 0.3 ? 12 : 0);
    const t = this.g.ctx.currentTime;
    const gain = rand(0.18, 0.3);
    tone(this.g, t, { freq: midiHz(note), dur: 2.6, gain, attack: 0.01, music: true });
    tone(this.g, t, { freq: midiHz(note) * 2.76, dur: 0.9, gain: gain * 0.25, music: true });
  }

  private thump() {
    const t = this.g.ctx.currentTime;
    const f = midiHz(this.mood.root + 12);
    tone(this.g, t, { freq: f, to: f * 0.5, dur: 0.35, gain: 0.5, music: true });
    noise(this.g, t, { dur: 0.2, gain: 0.12, music: true, filter: { type: 'lowpass', freq: 400 } });
    // The throne's pulse is a heartbeat: a second, softer beat.
    if (this.mood.pulse && this.mood.pulse < 2) tone(this.g, t, { freq: f, to: f * 0.5, dur: 0.3, gain: 0.32, at: 0.22, music: true });
  }

  stop() {
    this.stopped = true;
    for (const id of this.timers.values()) clearTimeout(id);
    const t = this.g.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0.0001, t + FADE_OUT);
    for (const s of this.sources) s.stop(t + FADE_OUT + 0.05);
    setTimeout(() => this.out.disconnect(), (FADE_OUT + 0.2) * 1000);
  }
}

let graph: AudioGraph | null = null;
let wanted: MusicTheme | null = null;
let playing: { theme: MusicTheme; mood: Ambient } | null = null;

function sync() {
  if (!graph || playing?.theme === wanted) return;
  playing?.mood.stop();
  playing = wanted ? { theme: wanted, mood: new Ambient(graph, MOODS[wanted]) } : null;
}

/** Sets the ambience to play (null = silence). Starts once audio is unlocked. */
export function setMusic(theme: MusicTheme | null): void {
  wanted = theme;
  sync();
}

onAudioReady((g) => {
  graph = g;
  sync();
});
