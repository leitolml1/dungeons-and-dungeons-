/**
 * Two synthesis primitives every sound is built from: an enveloped oscillator
 * (`tone`) and an enveloped, filtered noise burst (`noise`). Nodes stop and
 * disconnect themselves when their envelope ends, so nothing leaks.
 */
import type { AudioGraph } from './engine';

export interface FilterOpts {
  type: BiquadFilterType;
  freq: number;
  /** Sweep the cutoff to this frequency over the sound's duration. */
  to?: number;
  q?: number;
}

export interface ToneOpts {
  freq: number;
  /** Glide to this frequency over the duration. */
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** Seconds after `t0` (the caller's start time). */
  at?: number;
  filter?: FilterOpts;
  /** Route to the music bus instead of the effects bus. */
  music?: boolean;
}

export interface NoiseOpts {
  dur: number;
  gain?: number;
  attack?: number;
  at?: number;
  filter?: FilterOpts;
  music?: boolean;
}

const SILENT = 0.0001;

function envelope(g: AudioGraph, start: number, dur: number, peak: number, attack: number): GainNode {
  const amp = g.ctx.createGain();
  amp.gain.setValueAtTime(SILENT, start);
  amp.gain.linearRampToValueAtTime(peak, start + attack);
  amp.gain.exponentialRampToValueAtTime(SILENT, start + Math.max(dur, attack + 0.01));
  return amp;
}

function filterNode(g: AudioGraph, f: FilterOpts, start: number, dur: number): BiquadFilterNode {
  const node = g.ctx.createBiquadFilter();
  node.type = f.type;
  node.Q.value = f.q ?? 0.8;
  node.frequency.setValueAtTime(f.freq, start);
  if (f.to !== undefined) node.frequency.exponentialRampToValueAtTime(Math.max(20, f.to), start + dur);
  return node;
}

function finish(src: AudioScheduledSourceNode, start: number, dur: number, nodes: AudioNode[]) {
  src.start(start);
  src.stop(start + dur + 0.05);
  src.addEventListener('ended', () => {
    for (const n of nodes) n.disconnect();
  });
}

export function tone(g: AudioGraph, t0: number, o: ToneOpts): void {
  const start = t0 + (o.at ?? 0);
  const osc = g.ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, start);
  if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), start + o.dur);
  const amp = envelope(g, start, o.dur, o.gain ?? 0.1, o.attack ?? 0.005);
  const chain: AudioNode[] = [osc];
  if (o.filter) chain.push(filterNode(g, o.filter, start, o.dur));
  chain.push(amp);
  for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
  amp.connect(o.music ? g.music : g.sfx);
  finish(osc, start, o.dur, chain);
}

export function noise(g: AudioGraph, t0: number, o: NoiseOpts): void {
  const start = t0 + (o.at ?? 0);
  const src = g.ctx.createBufferSource();
  src.buffer = g.noise;
  src.loop = true;
  const amp = envelope(g, start, o.dur, o.gain ?? 0.1, o.attack ?? 0.004);
  const chain: AudioNode[] = [src];
  if (o.filter) chain.push(filterNode(g, o.filter, start, o.dur));
  chain.push(amp);
  for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
  amp.connect(o.music ? g.music : g.sfx);
  // Random offset into the buffer so repeated bursts never sound identical.
  src.start(start, Math.random() * 0.9);
  src.stop(start + o.dur + 0.05);
  src.addEventListener('ended', () => {
    for (const n of chain) n.disconnect();
  });
}

/** Musical helpers. */
export const midiHz = (note: number) => 440 * 2 ** ((note - 69) / 12);
