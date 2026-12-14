/** Deterministic monster phase: minions hunt and shoot, floor guardians follow a fixed rhythm. */
import { enemyStats } from './classes';
import { idx, inBounds } from './dungeonGen';
import {
  BOARD_SIZE,
  type EnemyKind,
  type EnemyState,
  type GameEvent,
  type GameState,
  type PlayerState,
  type Vec2,
} from './types';
import { effDef, hasRelic } from './stats';
import { chebyshev, DIRS, distToEnemy, enemyCenter, inReach, manhattan, N, occupancy } from './queries';
import { computeDamage, damageEnemy, damagePlayer, roll } from './rules';

// ---------------------------------------------------------------------------
// Monster AI (deterministic)
// ---------------------------------------------------------------------------

/**
 * BFS from an enemy to the closest tile adjacent to a live player. Monsters
 * only hunt what they can actually walk to within `aggro` steps, so walls
 * keep a room's monsters asleep until someone comes through the door.
 */
function enemyPathToPlayer(s: GameState, e: EnemyState, occ: Uint8Array): Vec2[] | null {
  const aggro = e.aggro;
  const targets = s.players.filter((p) => !p.dead && manhattan(p.pos, e.pos) <= aggro + 1);
  if (!targets.length) return null;
  const isGoal = (x: number, y: number) => targets.some((p) => Math.abs(p.pos.x - x) + Math.abs(p.pos.y - y) === 1);
  if (isGoal(e.pos.x, e.pos.y)) return [];
  const prev = new Int16Array(N).fill(-1);
  const depth = new Int8Array(N);
  const startK = idx(e.pos.x, e.pos.y);
  prev[startK] = startK;
  const queue: number[] = [startK];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const d = depth[cur];
    if (d >= aggro) continue;
    const cx = cur % BOARD_SIZE;
    const cy = (cur - cx) / BOARD_SIZE;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const k = idx(nx, ny);
      if (prev[k] !== -1 || occ[k] !== 0) continue;
      prev[k] = cur;
      depth[k] = d + 1;
      if (isGoal(nx, ny)) {
        const path: Vec2[] = [];
        for (let at = k; at !== startK; at = prev[at]) path.push({ x: at % BOARD_SIZE, y: (at - (at % BOARD_SIZE)) / BOARD_SIZE });
        return path.reverse();
      }
      queue.push(k);
    }
  }
  return null;
}

function enemyAttack(s: GameState, e: EnemyState, p: PlayerState, mult: number, events: GameEvent[]) {
  const { amount, crit } = computeDamage(s, e.atk, effDef(p), mult, false);
  events.push({ kind: 'attack', attacker: e.id, target: p.id, from: enemyCenter(e), to: { ...p.pos } });
  damagePlayer(s, p, amount, crit, e.id, events);
  // Thorns bite back at anyone who strikes in melee.
  if (hasRelic(p, 'thorns') && e.alive && distToEnemy(p.pos, e) <= 1) {
    damageEnemy(s, p, e, Math.max(1, Math.round((amount * 3) / 10)), false, events, false);
  }
}

const weakestFirst = (a: PlayerState, b: PlayerState) => a.hp - b.hp || a.idx - b.idx;

/** Heroes an archer-type monster can shoot right now. */
function rangedTargets(s: GameState, e: EnemyState): PlayerState[] {
  return s.players.filter((p) => !p.dead && manhattan(p.pos, e.pos) <= e.range && inReach(s, e.pos, [p.pos], e.range)).sort(weakestFirst);
}

function minionAct(s: GameState, e: EnemyState, events: GameEvent[]) {
  const ranged = e.range > 1;
  if (ranged) {
    const t = rangedTargets(s, e);
    if (t.length) return enemyAttack(s, e, t[0], 1, events);
  }
  const path = enemyPathToPlayer(s, e, occupancy(s));
  if (path === null) return;
  if (path.length) {
    const walked: Vec2[] = [];
    for (const step of path.slice(0, e.mov)) {
      walked.push(step);
      e.pos = { ...step };
      if (ranged && rangedTargets(s, e).length) break;
    }
    events.push({ kind: 'move', who: e.id, path: walked });
  }
  if (ranged) {
    const t = rangedTargets(s, e);
    if (t.length) enemyAttack(s, e, t[0], 1, events);
    return;
  }
  const adjacent = s.players.filter((p) => !p.dead && manhattan(p.pos, e.pos) === 1).sort(weakestFirst);
  if (adjacent.length) enemyAttack(s, e, adjacent[0], 1, events);
}

/** Free tiles hugging a guardian's footprint (summoning spots). */
function ringAround(s: GameState, e: EnemyState): Vec2[] {
  const occ = occupancy(s);
  const out: Vec2[] = [];
  for (let y = e.pos.y - 1; y <= e.pos.y + e.size; y++)
    for (let x = e.pos.x - 1; x <= e.pos.x + e.size; x++) {
      const inside = x >= e.pos.x && y >= e.pos.y && x < e.pos.x + e.size && y < e.pos.y + e.size;
      if (inside || !inBounds(x, y) || occ[idx(x, y)] !== 0) continue;
      out.push({ x, y });
    }
  return out;
}

function summon(s: GameState, e: EnemyState, kind: EnemyKind, count: number, events: GameEvent[]) {
  const alive = s.enemies.filter((x) => x.alive && x.role === 'summon').length;
  const spots = ringAround(s, e);
  const n = Math.min(count, 4 - alive, spots.length);
  if (n <= 0) return;
  events.push({ kind: 'bossSkill', enemy: e.id, skill: 'summon', pos: enemyCenter(e), radius: 1 });
  for (let i = 0; i < n; i++) {
    const pick = spots.splice(Math.floor(roll(s) * spots.length), 1)[0];
    const st = enemyStats(kind, 'summon', s.floor, s.floors);
    const id = `f${s.floor}s${s.uid++}`;
    s.enemies.push({ id, kind, role: 'summon', pos: pick, size: 1, ...st, maxHp: st.hp, stunned: 0, alive: true });
    events.push({ kind: 'summon', enemy: id, pos: { ...pick } });
  }
}

/** Floor guardians never move: each has a signature move on a fixed rhythm. */
function guardianAct(s: GameState, e: EnemyState, events: GameEvent[]) {
  const r = s.round;
  const near = (d: number, metric = manhattan) => s.players.filter((p) => !p.dead && distToEnemy(p.pos, e, metric) <= d);
  const area = (skill: 'sweep' | 'eruption' | 'slam' | 'frost', radius: number, mult: number, metric = manhattan) => {
    const victims = near(radius, metric);
    if (!victims.length) return false;
    events.push({ kind: 'bossSkill', enemy: e.id, skill, pos: enemyCenter(e), radius });
    for (const p of victims) {
      if (p.dead) continue;
      enemyAttack(s, e, p, mult, events);
      if (skill === 'frost' && !p.dead) {
        p.frozen = 1;
        events.push({ kind: 'buff', player: p.idx, buff: 'frozen', pos: { ...p.pos } });
      }
    }
    return true;
  };
  switch (e.kind) {
    case 'knight':
      if (r % 2 === 0 && area('sweep', 1, 1.25, chebyshev)) return;
      break;
    case 'golem':
      if (r % 3 === 0 && area('eruption', 2, 1.25)) return;
      break;
    case 'wyrm':
      if (r % 3 === 0 && area('frost', 3, 0.8)) return;
      break;
    case 'spider':
      if (r % 3 === 0) summon(s, e, 'spiderling', 2, events);
      break;
    case 'lich':
      if (e.hp <= e.maxHp / 2 && r % 4 === 0) summon(s, e, 'skeleton', 2, events);
      if (r % 3 === 0 && area('slam', 2, 1.3)) return;
      break;
  }
  // Basic attack: strikes every hero touching its footprint.
  for (const p of s.players.filter((pl) => !pl.dead && distToEnemy(pl.pos, e) === 1)) {
    if (!e.alive) break;
    enemyAttack(s, e, p, 1, events);
  }
}

export function enemyPhase(s: GameState, events: GameEvent[]) {
  events.push({ kind: 'enemyPhase', round: s.round });
  // Monsters summoned during this phase only act from the next one.
  const acting = s.enemies.slice();
  for (const e of acting) {
    if (!e.alive) continue;
    if (e.stunned > 0) {
      e.stunned--;
      continue;
    }
    if (e.role === 'guardian') guardianAct(s, e, events);
    else minionAct(s, e, events);
    if (s.bossKilledBy !== null) {
      // Thorns can finish the Lich during its own attack.
      s.phase = 'over';
      events.push({ kind: 'gameOver', reason: 'boss' });
      return;
    }
  }
}
