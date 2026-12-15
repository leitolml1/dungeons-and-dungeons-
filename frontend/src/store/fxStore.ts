/**
 * Presentation-only state: animation queues, floating numbers and spell
 * effects. Kept apart from the game store so the deterministic game state is
 * never polluted by timing concerns.
 */
import { create } from 'zustand';
import { BOARD_CENTER, type Vec2 } from '../core/types';
import { animNow, resetAnimClock } from './animClock';

export type FxKind = 'whirl' | 'nova' | 'shadow' | 'chord' | 'slam' | 'levelup' | 'death' | 'bolt' | 'chest' | 'trap' | 'pickup';

export interface Fx {
  id: number;
  kind: FxKind;
  pos: Vec2;
  to?: Vec2;
  color?: string;
  /** Area effects: radius in tiles. */
  radius?: number;
  born: number;
}

export interface Floater {
  id: number;
  pos: Vec2;
  text: string;
  color: string;
  big?: boolean;
}

interface FxState {
  effects: Fx[];
  floaters: Floater[];
  addFx: (fx: Omit<Fx, 'id' | 'born'>) => void;
  addFloater: (f: Omit<Floater, 'id'>) => void;
}

let nextId = 1;

/** Animation ms a spell effect stays mounted (slow motion stretches it). */
const FX_LIFE_MS = 1400;

export const useFx = create<FxState>((set) => ({
  effects: [],
  floaters: [],
  addFx: (fx) => {
    const id = nextId++;
    const born = animNow();
    set((s) => ({ effects: [...s.effects, { ...fx, id, born }] }));
    const expire = () => {
      const left = born + FX_LIFE_MS - animNow();
      if (left > 0) setTimeout(expire, left);
      else set((s) => ({ effects: s.effects.filter((e) => e.id !== id) }));
    };
    setTimeout(expire, FX_LIFE_MS);
  },
  addFloater: (f) => {
    const id = nextId++;
    set((s) => ({ floaters: [...s.floaters, { ...f, id }] }));
    setTimeout(() => set((s) => ({ floaters: s.floaters.filter((e) => e.id !== id) })), 1500);
  },
}));

// ---------------------------------------------------------------------------
// Pointer: the board tile under the mouse (drives path and damage previews)
// ---------------------------------------------------------------------------

interface HoverState {
  tile: Vec2 | null;
  /** Pointer position on screen, for the tooltip. */
  x: number;
  y: number;
  point: (tile: Vec2 | null, x: number, y: number) => void;
}

export const useHover = create<HoverState>((set) => ({
  tile: null,
  x: 0,
  y: 0,
  point: (tile, x, y) =>
    set((s) => ({ tile: s.tile && tile && s.tile.x === tile.x && s.tile.y === tile.y ? s.tile : tile, x, y })),
}));

// ---------------------------------------------------------------------------
// Movement / combat animation queues (read every frame by the meshes)
// ---------------------------------------------------------------------------

/** Milliseconds a hero / monster takes per tile walked, at normal speed. */
export const STEP_MS = 160;

export interface MoveStep {
  path: Vec2[];
  startAt: number;
  teleport?: boolean;
  /** Milliseconds per tile for this walk (shorter when the game runs fast). */
  stepMs: number;
}

export const anim = {
  moves: new Map<string, MoveStep[]>(),
  lunges: new Map<string, { dir: Vec2; at: number }>(),
  hits: new Map<string, number>(),
  deaths: new Map<string, number>(),
  queueMove(id: string, path: Vec2[], startAt: number, teleport = false, stepMs = STEP_MS) {
    if (!path.length) return;
    const q = this.moves.get(id) ?? [];
    q.push({ path: path.map((p) => ({ ...p })), startAt, teleport, stepMs });
    this.moves.set(id, q);
  },
  reset() {
    this.moves.clear();
    this.lunges.clear();
    this.hits.clear();
    this.deaths.clear();
    resetAnimClock();
    shake.power = 0;
  },
};

// ---------------------------------------------------------------------------
// Camera shake and screen flash: real time, the camera keeps moving in a hit-stop
// ---------------------------------------------------------------------------

/** How long a camera shake takes to die out. */
export const SHAKE_MS = 420;

export const shake = {
  at: 0,
  power: 0,
  /** Starts a shake of `power` (0..1), unless a stronger one is still playing. */
  kick(power: number, now = performance.now()) {
    if (power < this.level(now)) return;
    this.at = now;
    this.power = Math.min(1, power);
  },
  /** Current strength 0..1, fading out with the square of time. */
  level(now = performance.now()) {
    const t = (now - this.at) / SHAKE_MS;
    return t < 0 || t >= 1 ? 0 : this.power * (1 - t) * (1 - t);
  },
};

/** Below this share of max HP the screen edges turn red and a heart beats. */
export const LOW_HP = 0.3;
/** Below this share the heart races. */
export const CRITICAL_HP = 0.15;

/** Strength of the low-health vignette: 0 when healthy, 0.4 just under LOW_HP, 1 at 1 HP. */
export function lowHealthLevel(hp: number, maxHp: number): number {
  if (hp <= 0 || maxHp <= 0 || hp / maxHp > LOW_HP) return 0;
  return 0.4 + 0.6 * (1 - hp / maxHp / LOW_HP);
}

export interface Flash {
  id: number;
  color: string;
  /** Peak opacity, 0..1. */
  strength: number;
}

/** How long a screen flash lasts (its fade is timed in CSS). */
export const FLASH_MS = 700;

export const useFlash = create<{ flash: Flash | null; fire: (color: string, strength: number) => void }>((set) => ({
  flash: null,
  fire: (color, strength) => {
    const id = nextId++;
    set({ flash: { id, color, strength } });
    setTimeout(() => set((s) => (s.flash?.id === id ? { flash: null } : {})), FLASH_MS);
  },
}));

/** Tile → world coordinates (board centred on the origin). */
export const tileToWorld = (p: Vec2, y = 0): [number, number, number] => [p.x - BOARD_CENTER, y, p.y - BOARD_CENTER];
