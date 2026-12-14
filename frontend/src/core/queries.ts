/** Read-only questions about the board: geometry, occupancy, reach, targets and legal actions. */
import { ABILITY_AP_COST, CLASSES } from './classes';
import { idx, inBounds } from './dungeonGen';
import {
  type Action,
  BOARD_SIZE,
  type ChestState,
  type ConsumableKind,
  type EnemyState,
  type GameState,
  type PlayerState,
  type Vec2,
} from './types';

export const N = BOARD_SIZE * BOARD_SIZE;
export const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

export const manhattan = (a: Vec2, b: Vec2) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const chebyshev = (a: Vec2, b: Vec2) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const samePos = (a: Vec2, b: Vec2) => a.x === b.x && a.y === b.y;

export function enemyTiles(e: EnemyState): Vec2[] {
  if (e.size === 1) return [e.pos];
  const out: Vec2[] = [];
  for (let dy = 0; dy < e.size; dy++) for (let dx = 0; dx < e.size; dx++) out.push({ x: e.pos.x + dx, y: e.pos.y + dy });
  return out;
}

/** Visual centre of an enemy (a 3x3 guardian sits on its middle tile). */
export function enemyCenter(e: EnemyState): Vec2 {
  const h = (e.size - 1) / 2;
  return h === 0 ? e.pos : { x: e.pos.x + h, y: e.pos.y + h };
}

/** Room id of a tile (-1 for doorways/walls). */
export const roomAt = (s: GameState, p: Vec2) => s.map.roomOf[idx(p.x, p.y)];

/**
 * True when `target` tiles can be reached from `from` in ≤ `range` steps over
 * non-wall tiles (units ignored). Ranged attacks therefore never pass through
 * walls but do go through doorways.
 */
export function inReach(s: GameState, from: Vec2, target: Vec2[], range: number): boolean {
  if (target.some((t) => manhattan(from, t) <= 1)) return true;
  if (!target.some((t) => manhattan(from, t) <= range)) return false;
  const goal = new Set(target.map((t) => idx(t.x, t.y)));
  let frontier: Vec2[] = [from];
  const seen = new Set<number>([idx(from.x, from.y)]);
  for (let d = 0; d < range && frontier.length; d++) {
    const next: Vec2[] = [];
    for (const cur of frontier)
      for (const [dx, dy] of DIRS) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (!inBounds(nx, ny)) continue;
        const k = idx(nx, ny);
        if (goal.has(k)) return true;
        if (seen.has(k) || s.map.tiles[k] === 'wall') continue;
        seen.add(k);
        next.push({ x: nx, y: ny });
      }
    frontier = next;
  }
  return false;
}

export function distToEnemy(p: Vec2, e: EnemyState, metric = manhattan): number {
  let best = Infinity;
  for (const t of enemyTiles(e)) best = Math.min(best, metric(p, t));
  return best;
}

export type Occupant =
  | { kind: 'wall' }
  | { kind: 'enemy'; enemy: EnemyState }
  | { kind: 'chest'; chest: ChestState }
  | { kind: 'player'; player: PlayerState }
  | null;

export function occupantAt(s: GameState, x: number, y: number): Occupant {
  if (!inBounds(x, y)) return { kind: 'wall' };
  if (s.map.tiles[idx(x, y)] === 'wall') return { kind: 'wall' };
  for (const e of s.enemies) {
    if (!e.alive) continue;
    if (x >= e.pos.x && y >= e.pos.y && x < e.pos.x + e.size && y < e.pos.y + e.size) return { kind: 'enemy', enemy: e };
  }
  for (const c of s.chests) if (!c.opened && c.pos.x === x && c.pos.y === y) return { kind: 'chest', chest: c };
  for (const p of s.players) if (!p.dead && p.pos.x === x && p.pos.y === y) return { kind: 'player', player: p };
  return null;
}

/** Walk-blocking grid: 0 free · 1 wall · 2 monster · 3 chest · 4 hero. */
export function occupancy(s: GameState): Uint8Array {
  const g = new Uint8Array(N);
  const t = s.map.tiles;
  for (let i = 0; i < N; i++) if (t[i] === 'wall') g[i] = 1;
  for (const e of s.enemies) {
    if (!e.alive) continue;
    for (let dy = 0; dy < e.size; dy++) for (let dx = 0; dx < e.size; dx++) g[idx(e.pos.x + dx, e.pos.y + dy)] = 2;
  }
  for (const c of s.chests) if (!c.opened) g[idx(c.pos.x, c.pos.y)] = 3;
  for (const p of s.players) if (!p.dead) g[idx(p.pos.x, p.pos.y)] = 4;
  return g;
}

export const isFree = (s: GameState, x: number, y: number) => occupantAt(s, x, y) === null;
export const isTrap = (s: GameState, p: Vec2) => s.map.tiles[idx(p.x, p.y)] === 'trap';
export const lootAt = (s: GameState, p: Vec2) => s.loot.filter((l) => !l.taken && l.pos.x === p.x && l.pos.y === p.y);

export interface Reach {
  pos: Vec2;
  steps: number;
  traps: number;
  path: Vec2[]; // excludes the start tile
}

/**
 * All tiles the player can reach with one Move action (≤ `mov` steps).
 * Shortest paths, preferring the ones that cross fewer traps (layered BFS).
 */
export function reachableTiles(s: GameState, pIdx: number): Map<number, Reach> {
  const p = s.players[pIdx];
  const out = new Map<number, Reach>();
  if (p.dead) return out;
  const occ = occupancy(s);
  const tiles = s.map.tiles;
  const start = idx(p.pos.x, p.pos.y);
  const dist = new Int8Array(N).fill(-1);
  const traps = new Int8Array(N);
  const parent = new Int16Array(N).fill(-1);
  dist[start] = 0;
  let frontier = [start];
  const reached: number[] = [];
  for (let step = 1; step <= p.mov && frontier.length; step++) {
    const next: number[] = [];
    for (const cur of frontier) {
      const cx = cur % BOARD_SIZE;
      const cy = (cur - cx) / BOARD_SIZE;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(nx, ny)) continue;
        const k = ny * BOARD_SIZE + nx;
        if (occ[k] !== 0) continue;
        const t = traps[cur] + (tiles[k] === 'trap' ? 1 : 0);
        if (dist[k] === -1) {
          dist[k] = step;
          traps[k] = t;
          parent[k] = cur;
          next.push(k);
          reached.push(k);
        } else if (dist[k] === step && t < traps[k]) {
          traps[k] = t;
          parent[k] = cur;
        }
      }
    }
    frontier = next;
  }
  for (const k of reached) {
    const path: Vec2[] = [];
    for (let at = k; at !== start; at = parent[at]) path.push({ x: at % BOARD_SIZE, y: (at - (at % BOARD_SIZE)) / BOARD_SIZE });
    path.reverse();
    out.set(k, { pos: path[path.length - 1], steps: dist[k], traps: traps[k], path });
  }
  return out;
}

export function attackTargets(s: GameState, pIdx: number): EnemyState[] {
  const p = s.players[pIdx];
  if (p.dead) return [];
  const range = CLASSES[p.classId].range;
  return s.enemies.filter((e) => e.alive && inReach(s, p.pos, enemyTiles(e), range));
}

export function adjacentChests(s: GameState, at: Vec2): ChestState[] {
  return s.chests.filter((c) => !c.opened && manhattan(c.pos, at) === 1);
}

/** Valid targets for the current class ability. */
export function abilityOptions(s: GameState, pIdx: number): { enemies: EnemyState[]; tiles: Vec2[]; self: boolean } {
  const p = s.players[pIdx];
  const none = { enemies: [], tiles: [], self: false };
  if (p.dead || p.cooldown > 0 || p.ap < ABILITY_AP_COST) return none;
  switch (p.classId) {
    case 0: // Tajo Giratorio
    case 3: // Acorde de Fortuna
      return { enemies: [], tiles: [], self: true };
    case 1: // Nova Arcana
      return {
        enemies: s.enemies.filter((e) => e.alive && inReach(s, p.pos, enemyTiles(e), CLASSES[1].ability.range)),
        tiles: [],
        self: false,
      };
    case 2: {
      // Paso Sombrío
      const occ = occupancy(s);
      const tiles: Vec2[] = [];
      const r = CLASSES[2].ability.range;
      for (let y = p.pos.y - r; y <= p.pos.y + r; y++)
        for (let x = p.pos.x - r; x <= p.pos.x + r; x++) {
          const d = Math.abs(x - p.pos.x) + Math.abs(y - p.pos.y);
          if (d >= 1 && d <= r && inBounds(x, y) && occ[idx(x, y)] === 0) tiles.push({ x, y });
        }
      return { enemies: [], tiles, self: false };
    }
  }
}

/** Every legal action for the player whose turn it is. */
export function legalActions(s: GameState): Action[] {
  if (s.phase !== 'playing') return [];
  const pIdx = s.current;
  const p = s.players[pIdx];
  const out: Action[] = [{ type: 'end' }];
  if (p.dead) return out;
  if (p.ap >= 1) {
    for (const r of reachableTiles(s, pIdx).values()) out.push({ type: 'move', to: r.pos });
    for (const e of attackTargets(s, pIdx)) out.push({ type: 'attack', target: e.id });
    for (const c of adjacentChests(s, p.pos)) out.push({ type: 'open', chest: c.id });
    // one 'use' per distinct consumable on the belt
    const seen = new Set<ConsumableKind>();
    p.belt.forEach((item, slot) => {
      if (seen.has(item)) return;
      seen.add(item);
      out.push({ type: 'use', slot });
    });
  }
  const ab = abilityOptions(s, pIdx);
  if (ab.self) out.push({ type: 'ability' });
  for (const e of ab.enemies) out.push({ type: 'ability', target: e.id });
  for (const t of ab.tiles) out.push({ type: 'ability', to: t });
  return out;
}
