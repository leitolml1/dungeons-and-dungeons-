/**
 * Previews for the player, read-only and never used by the referee: how hard a
 * blow will land, and which tiles the monsters can strike in their next phase.
 * They follow the engine's own rules (rules.ts, enemyAI.ts) so the hints match
 * what then happens on the board.
 */
import { idx, inBounds } from './dungeonGen';
import { chebyshev, DIRS, distToEnemy, manhattan, N, occupancy } from './queries';
import { blowDamage, SPREAD_MAX, SPREAD_MIN } from './rules';
import { effAtk, effDef } from './stats';
import { BOARD_SIZE, type EnemyState, type GameState } from './types';

/** Will the blow finish the monster off: always, with a lucky roll, or not at all. */
export type KillOdds = 'sure' | 'maybe' | 'no';

export interface BlowForecast {
  /** Lowest and highest ordinary roll. */
  min: number;
  max: number;
  /** Highest critical roll. */
  critMax: number;
  kill: KillOdds;
}

/** Damage range of hero `pIdx` striking `e` (the Mage's Nova ignores defence). */
export function blowForecast(s: GameState, pIdx: number, e: EnemyState, ignoreDef = false, mult = 1): BlowForecast {
  const atk = effAtk(s.players[pIdx]);
  const hit = (spread: number, crit: boolean) => blowDamage(atk, e.def, mult, ignoreDef, spread, crit);
  const min = hit(SPREAD_MIN, false);
  const critMax = hit(SPREAD_MAX, true);
  const kill: KillOdds = min >= e.hp ? 'sure' : critMax >= e.hp ? 'maybe' : 'no';
  return { min, max: hit(SPREAD_MAX, false), critMax, kill };
}

/** Per tile: how many monsters can strike a hero standing there, and the most they deal together. */
export interface DangerMap {
  hits: Uint8Array;
  dmg: Uint16Array;
}

/** Breadth-first distances from `sources`, `limit` steps at most (-1 = not reached). */
function bfs(sources: number[], limit: number, passable: (k: number) => boolean): Int16Array {
  const dist = new Int16Array(N).fill(-1);
  for (const k of sources) dist[k] = 0;
  let frontier = sources;
  for (let d = 1; d <= limit && frontier.length; d++) {
    const next: number[] = [];
    for (const cur of frontier) {
      const cx = cur % BOARD_SIZE;
      const cy = (cur - cx) / BOARD_SIZE;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(nx, ny)) continue;
        const k = ny * BOARD_SIZE + nx;
        if (dist[k] !== -1 || !passable(k)) continue;
        dist[k] = d;
        next.push(k);
      }
    }
    frontier = next;
  }
  return dist;
}

/**
 * Tiles a minion can strike next phase. It shoots or swings from where it
 * stands, or walks up to `mov` steps first when the hero is within its notice
 * range. Generous on purpose: a ranged monster may walk elsewhere than assumed.
 */
function minionReach(s: GameState, e: EnemyState, occ: Uint8Array): (k: number) => boolean {
  const open = (k: number) => s.map.tiles[k] !== 'wall';
  const home = idx(e.pos.x, e.pos.y);
  const fromHome = bfs([home], e.range, open);
  const walk = bfs([home], Math.min(e.mov, e.aggro), (k) => occ[k] === 0);
  const stops: number[] = [];
  for (let k = 0; k < N; k++) if (walk[k] > 0) stops.push(k);
  const afterWalk = stops.length ? bfs(stops, e.range, open) : null;
  return (k) => {
    if (fromHome[k] > 0) return true;
    if (!afterWalk || afterWalk[k] < 0) return false;
    const x = k % BOARD_SIZE;
    return manhattan({ x, y: (k - x) / BOARD_SIZE }, e.pos) <= e.aggro + 1;
  };
}

/** Floor guardians stand still: their basic swing, plus this round's signature move. */
function guardianStrike(s: GameState, e: EnemyState, x: number, y: number): number {
  const at = { x, y };
  const d = distToEnemy(at, e);
  if (d === 0) return 0;
  const r = s.round;
  if (e.kind === 'knight' && r % 2 === 0 && distToEnemy(at, e, chebyshev) <= 1) return 1.25;
  if (e.kind === 'golem' && r % 3 === 0 && d <= 2) return 1.25;
  if (e.kind === 'wyrm' && r % 3 === 0 && d <= 3) return 0.8;
  if (e.kind === 'lich' && r % 3 === 0 && d <= 2) return 1.3;
  return d === 1 ? 1 : 0;
}

/**
 * Where hero `me` would be in reach of the monsters' next phase. Only monsters
 * `seen(e)` approves are counted, so the hint never gives away a hidden room.
 */
export function dangerMap(s: GameState, me: number, seen: (e: EnemyState) => boolean = () => true): DangerMap {
  const hits = new Uint8Array(N);
  const dmg = new Uint16Array(N);
  const hero = s.players[me];
  const def = effDef(hero);
  const occ = occupancy(s);
  // The hero is about to move: its own tile does not block the monsters.
  if (!hero.dead) occ[idx(hero.pos.x, hero.pos.y)] = 0;
  for (const e of s.enemies) {
    if (!e.alive || e.stunned > 0 || !seen(e)) continue;
    const guardian = e.role === 'guardian';
    const reach = guardian ? null : minionReach(s, e, occ);
    for (let k = 0; k < N; k++) {
      if (occ[k] !== 0) continue; // walls, monsters, chests and other heroes: nobody can stop there
      const x = k % BOARD_SIZE;
      const y = (k - x) / BOARD_SIZE;
      const mult = guardian ? guardianStrike(s, e, x, y) : reach!(k) ? 1 : 0;
      if (!mult) continue;
      hits[k] = Math.min(255, hits[k] + 1);
      dmg[k] = Math.min(65_535, dmg[k] + blowDamage(e.atk, def, mult, false, SPREAD_MAX, false));
    }
  }
  return { hits, dmg };
}
