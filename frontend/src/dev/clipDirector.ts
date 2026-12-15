/**
 * Dev only: stages and records the gameplay clips of the "How to play" guide
 * (public/guide). Two bots play a match in memory to find each moment, the real
 * board replays it, and the 3D canvas is recorded (no HUD, so the clips work in
 * any language). Driven by scripts/record-guide-clips.ts; the app never imports it.
 */
import type { OrbitControls } from 'three-stdlib';
import type { PerspectiveCamera } from 'three';
import { chooseBotAction } from '../core/botAI';
import { applyAction, createGame } from '../core/combatEngine';
import type { Action, GameEvent, GameState, PlayerSetup } from '../core/types';
import { setPrefs } from '../store/playPrefs';
import { useGameStore } from '../store/useGameStore';

export const CLIPS = ['turn', 'monsters', 'stairs', 'lich'] as const;
export type ClipId = (typeof CLIPS)[number];

interface Step {
  state: GameState;
  action: Action;
  p: number;
  events: GameEvent[];
}

interface Scene {
  seed: string;
  floors: number;
  steps: Step[];
  /** First and last step played live. */
  from: number;
  to: number;
  /** Seat the camera follows. */
  focus: number;
  /** Danger frames on while it plays. */
  danger: boolean;
  /** Time kept after the last step (descents and the Lich's fall run long). */
  tailMs: number;
  /** Camera distance against the game's default framing (the Lich needs room). */
  zoom: number;
}

const SETUPS: PlayerSetup[] = [
  { id: 'hero', name: 'Hero', classId: 0 },
  { id: 'bot', name: 'Bot', classId: 1, isBot: true },
];
const SEEDS_TO_TRY = 60;
const SETTLE_MS = 2600;
const BOT_PAUSE_MS = 380;
const BITRATE = 1_100_000;
/** Pulls the camera this much closer than the game's default framing. */
const CLOSE = 0.74;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function simulate(seed: string, floors: number): Step[] {
  let s = createGame(seed, SETUPS, floors);
  const steps: Step[] = [];
  while (s.phase === 'playing' && steps.length < 5000) {
    const action = chooseBotAction(s);
    const res = applyAction(s, action);
    steps.push({ state: s, action, p: s.current, events: res.events });
    s = res.state;
  }
  return steps;
}

type Finder = (steps: Step[]) => Omit<Scene, 'seed' | 'floors' | 'steps'> | null;

const killsBy = (st: Step) => st.events.some((e) => e.kind === 'kill' && e.by === SETUPS[st.p].id);

/** The hero walks up to a monster and strikes it down, in one turn. */
const findTurn: Finder = (steps) => {
  const i = steps.findIndex((st, k) => k > 6 && st.p === 0 && st.action.type === 'move' && steps[k + 1]?.p === 0 && steps[k + 1].action.type === 'attack' && killsBy(steps[k + 1]));
  return i < 0 ? null : { from: i, to: i + 1, focus: 0, danger: false, tailMs: 1400, zoom: CLOSE };
};

/** Monsters close in and hit the hero during their phase, with the danger frames on. */
const findMonsters: Finder = (steps) => {
  const j = steps.findIndex(
    (st) => st.events.some((e) => e.kind === 'enemyPhase') && st.events.filter((e) => e.kind === 'attack' && e.target === SETUPS[0].id).length >= 2 && !st.events.some((e) => e.kind === 'death'),
  );
  return j < 1 ? null : { from: j, to: j, focus: 0, danger: true, tailMs: 1600, zoom: CLOSE };
};

/** The hero reaches the stairs and the party goes one floor down. */
const findStairs: Finder = (steps) => {
  const k = steps.findIndex((st) => st.p === 0 && st.events.some((e) => e.kind === 'descend' && e.player === 0));
  if (k < 0) return null;
  const from = steps[k - 1]?.p === 0 && steps[k - 1].action.type === 'move' ? k - 1 : k;
  return { from, to: k, focus: 0, danger: false, tailMs: 4200, zoom: CLOSE };
};

/** The killing blow on the Lich King, in slow motion. */
const findLich: Finder = (steps) => {
  const isLich = (st: Step, id: string) => st.state.enemies.find((en) => en.id === id)?.kind === 'lich';
  const m = steps.findIndex((st) => st.events.some((e) => e.kind === 'kill' && isLich(st, e.target)));
  if (m < 0) return null;
  const killer = steps[m].p;
  let from = m;
  while (from > m - 2 && steps[from - 1]?.p === killer && steps[from - 1].state.round === steps[m].state.round) from--;
  return { from, to: m, focus: killer, danger: false, tailMs: 3600, zoom: 1 };
};

const SCENES: Record<ClipId, { floors: number; find: Finder }> = {
  turn: { floors: 1, find: findTurn },
  monsters: { floors: 1, find: findMonsters },
  stairs: { floors: 2, find: findStairs },
  lich: { floors: 1, find: findLich },
};

function findScene(id: ClipId): Scene {
  const { floors, find } = SCENES[id];
  for (let n = 1; n <= SEEDS_TO_TRY; n++) {
    const seed = String(4_242_000 + n * 7919);
    const steps = simulate(seed, floors);
    const hit = find(steps);
    if (hit) return { seed, floors, steps, ...hit };
  }
  throw new Error(`No seed among ${SEEDS_TO_TRY} shows the "${id}" scene`);
}

/** Hides every HTML layer so only the 3D canvas shows (for the poster screenshot). */
function hideUi() {
  if (document.getElementById('clip-only-canvas')) return;
  const style = document.createElement('style');
  style.id = 'clip-only-canvas';
  style.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }';
  document.head.appendChild(style);
}

const rig = () => {
  const w = window as unknown as { __sd_camera?: PerspectiveCamera; __sd_controls?: OrbitControls };
  return w.__sd_camera && w.__sd_controls ? { cam: w.__sd_camera, controls: w.__sd_controls } : null;
};

const cameraDistance = () => {
  const r = rig();
  return r ? r.cam.position.distanceTo(r.controls.target) : 0;
};

function zoomTo(factor: number) {
  const r = rig();
  if (!r || factor === 1) return;
  const offset = r.cam.position.clone().sub(r.controls.target).multiplyScalar(factor);
  r.cam.position.copy(r.controls.target).add(offset);
  r.controls.update();
}

/**
 * The game re-frames the camera at its default distance on a new floor: zoom
 * in again in the very frame that happens, so the cut shows no jump. Call it
 * while the camera is still zoomed in; it watches until `stop()`.
 */
function keepZoomedIn(scene: Scene): { stop: () => void } {
  let watching = scene.zoom !== 1;
  const close = cameraDistance();
  const watch = () => {
    if (!watching) return;
    // Back at (about) the default distance: the game just re-framed.
    if (cameraDistance() > close / scene.zoom - 0.5) zoomTo(scene.zoom);
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  return { stop: () => (watching = false) };
}

let staged: Scene | null = null;

/** Puts the board one step before the clip's moment and lets the camera settle. */
export async function prepare(id: ClipId): Promise<void> {
  const scene = findScene(id);
  const store = useGameStore.getState();
  if (store.screen === 'game') store.backToMenu();
  await sleep(300);
  setPrefs({ speed: 1, danger: scene.danger, motion: true });
  useGameStore.setState({
    screen: 'game',
    mode: 'practice',
    matchId: null,
    seed: scene.seed,
    setups: SETUPS,
    localSeats: [scene.focus],
    botSeats: [],
    game: scene.steps[scene.from].state,
    view: null,
    transition: null,
    log: scene.steps.slice(0, scene.from).map((st) => ({ p: st.p, a: st.action })),
    result: null,
    busy: null,
    uiAction: 'move',
    animUntil: 0,
    combatLog: [],
  });
  hideUi();
  await sleep(SETTLE_MS);
  zoomTo(scene.zoom);
  await sleep(600);
  staged = scene;
}

async function playStaged(scene: Scene) {
  for (let k = scene.from; k <= scene.to; k++) {
    const wait = useGameStore.getState().animUntil - performance.now();
    await sleep(Math.max(0, wait) + BOT_PAUSE_MS);
    useGameStore.getState().dispatch(scene.steps[k].action);
  }
  await sleep(Math.max(0, useGameStore.getState().animUntil - performance.now()));
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result).split(',')[1] ?? ''));
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsDataURL(blob);
  });
}

/** Records the staged moment from the canvas; returns the WebM as base64. */
export async function perform(): Promise<string> {
  const scene = staged;
  const canvas = document.querySelector('canvas');
  if (!scene || !canvas) throw new Error('Call prepare() first');
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: BITRATE });
  const chunks: Blob[] = [];
  recorder.addEventListener('dataavailable', (e) => chunks.push(e.data));
  const stopped = new Promise<void>((resolve) => recorder.addEventListener('stop', () => resolve(), { once: true }));
  const zoom = keepZoomedIn(scene);
  recorder.start();
  await sleep(500);
  await playStaged(scene);
  await sleep(scene.tailMs);
  zoom.stop();
  recorder.stop();
  await stopped;
  for (const track of stream.getTracks()) track.stop();
  staged = null;
  return toBase64(new Blob(chunks, { type: 'video/webm' }));
}

/** Frames drawn per second right now (to check the recording browser keeps up). */
export function measureFps(ms = 2000): Promise<number> {
  return new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const tick = () => {
      frames++;
      if (performance.now() - start < ms) requestAnimationFrame(tick);
      else resolve((frames * 1000) / (performance.now() - start));
    };
    requestAnimationFrame(tick);
  });
}
