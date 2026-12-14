/**
 * Web Audio graph shared by effects and music:
 *
 *   sfx bus ──┬──────────────► master ─► speakers
 *             └─► echo send ─┐    ▲
 *   music bus ─┬─────────────┼────┘
 *              └─► echo send ┘ (feedback delay = cavern reverb)
 *
 * Browsers only allow audio after a user gesture, so the context is created on
 * the first click / key press. Until then every sound call is a silent no-op.
 * The context is suspended while the tab is hidden to save CPU.
 */
import { getSound, subscribeSound } from './settings';

export interface AudioGraph {
  ctx: AudioContext;
  sfx: GainNode;
  music: GainNode;
  /** Input of the echo line (sends from both buses). */
  echo: GainNode;
  noise: AudioBuffer;
}

/** Base loudness of each bus before the user's volume sliders. */
const SFX_LEVEL = 0.9;
const MUSIC_LEVEL = 0.32;
const ECHO_DELAY = 0.33;
const ECHO_FEEDBACK = 0.34;

let graph: AudioGraph | null = null;
let master: GainNode | null = null;
const readyListeners = new Set<(g: AudioGraph) => void>();

export const getGraph = (): AudioGraph | null => (graph && graph.ctx.state === 'running' ? graph : null);

/** Runs `fn` as soon as audio is unlocked (immediately if it already is). */
export function onAudioReady(fn: (g: AudioGraph) => void): () => void {
  if (graph) fn(graph);
  readyListeners.add(fn);
  return () => readyListeners.delete(fn);
}

function whiteNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function applySettings() {
  if (!graph || !master) return;
  const s = getSound();
  const t = graph.ctx.currentTime;
  master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
  graph.sfx.gain.setTargetAtTime(s.sfx * SFX_LEVEL, t, 0.05);
  graph.music.gain.setTargetAtTime(s.music * MUSIC_LEVEL, t, 0.2);
}

function build(): AudioGraph | null {
  const Ctor = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  const ctx = new Ctor({ latencyHint: 'interactive' });
  master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);

  const sfx = ctx.createGain();
  const music = ctx.createGain();
  sfx.connect(master);
  music.connect(master);

  // Feedback delay through a low-pass: a cheap "stone hall" echo.
  const echo = ctx.createGain();
  const delay = ctx.createDelay(1);
  const fb = ctx.createGain();
  const tone = ctx.createBiquadFilter();
  delay.delayTime.value = ECHO_DELAY;
  fb.gain.value = ECHO_FEEDBACK;
  tone.type = 'lowpass';
  tone.frequency.value = 1800;
  echo.connect(delay).connect(tone).connect(fb).connect(delay);
  tone.connect(master);

  const sfxSend = ctx.createGain();
  sfxSend.gain.value = 0.16;
  sfx.connect(sfxSend).connect(echo);
  const musicSend = ctx.createGain();
  musicSend.gain.value = 0.45;
  music.connect(musicSend).connect(echo);

  return { ctx, sfx, music, echo, noise: whiteNoise(ctx) };
}

/** Creates / resumes the audio context. Must run inside a user gesture. */
export function unlockAudio(): void {
  if (!graph) {
    graph = build();
    if (!graph) return;
    applySettings();
    for (const fn of readyListeners) fn(graph);
  }
  if (graph.ctx.state === 'suspended' && !document.hidden) void graph.ctx.resume();
}

let installed = false;

/** Installs the gesture / visibility listeners once (called from main.tsx). */
export function installAudio(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('pointerdown', unlockAudio, { capture: true });
  window.addEventListener('keydown', unlockAudio, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!graph) return;
    if (document.hidden) void graph.ctx.suspend();
    else void graph.ctx.resume();
  });
  subscribeSound(applySettings);
}
