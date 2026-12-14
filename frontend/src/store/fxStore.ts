/**
 * Presentation-only state: animation queues, floating numbers and spell
 * effects. Kept apart from the game store so the deterministic game state is
 * never polluted by timing concerns.
 */
import { create } from 'zustand';
import { BOARD_CENTER, type Vec2 } from '../core/types';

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

export const useFx = create<FxState>((set) => ({
  effects: [],
  floaters: [],
  addFx: (fx) => {
    const id = nextId++;
    set((s) => ({ effects: [...s.effects, { ...fx, id, born: performance.now() }] }));
    setTimeout(() => set((s) => ({ effects: s.effects.filter((e) => e.id !== id) })), 1400);
  },
  addFloater: (f) => {
    const id = nextId++;
    set((s) => ({ floaters: [...s.floaters, { ...f, id }] }));
    setTimeout(() => set((s) => ({ floaters: s.floaters.filter((e) => e.id !== id) })), 1500);
  },
}));

// ---------------------------------------------------------------------------
// Movement / combat animation queues (read every frame by the meshes)
// ---------------------------------------------------------------------------

export interface MoveStep {
  path: Vec2[];
  startAt: number;
  teleport?: boolean;
}

export const anim = {
  moves: new Map<string, MoveStep[]>(),
  lunges: new Map<string, { dir: Vec2; at: number }>(),
  hits: new Map<string, number>(),
  deaths: new Map<string, number>(),
  queueMove(id: string, path: Vec2[], startAt: number, teleport = false) {
    if (!path.length) return;
    const q = this.moves.get(id) ?? [];
    q.push({ path: path.map((p) => ({ ...p })), startAt, teleport });
    this.moves.set(id, q);
  },
  reset() {
    this.moves.clear();
    this.lunges.clear();
    this.hits.clear();
    this.deaths.clear();
  },
};

/** Tile → world coordinates (board centred on the origin). */
export const tileToWorld = (p: Vec2, y = 0): [number, number, number] => [p.x - BOARD_CENTER, y, p.y - BOARD_CENTER];
