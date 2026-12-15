/**
 * Tactical bot for "Play vs AI Bot" (and the CLI bot matches).
 *
 * Two-ply look-ahead over the bot's own turn (every legal first action × every
 * legal follow-up), scored by a utility function that balances points, XP,
 * loot, safety, floor progress and distance to objectives. It re-plans after
 * every action, so it reacts to crits, deaths and drops. Pure: no UI, no
 * randomness of its own.
 *
 * Lures are always worth less than the objective itself (a chest next to you
 * is worth half its content, an item one step away 40%), so the bot always
 * prefers finishing a job over hovering next to it.
 */
import { CLASSES, ITEMS, SCORE, depthMult, passiveMultiplier } from './classes';
import {
  applyAction,
  attackTargets,
  chebyshev,
  distToEnemy,
  effDef,
  enemyTiles,
  hasRelic,
  legalActions,
  manhattan,
} from './combatEngine';
import { idx, inBounds } from './dungeonGen';
import {
  AP_PER_TURN,
  BELT_SIZE,
  BOARD_SIZE,
  type Action,
  type ConsumableKind,
  type EnemyState,
  type GameState,
  type ItemKind,
  type PlayerState,
  type RelicKind,
  type Vec2,
} from './types';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** What holding things is worth (always more than their lure from a distance). */
const BELT_VALUE: Record<ConsumableKind, number> = { potion: 45, fury: 30, stone: 25, bomb: 30, haste: 30 };
const RELIC_VALUE = 160;
const WEAPON_VALUE = 70; // per tier
const ARMOR_VALUE = 60; // per tier
/** Reaching a deeper floor (on top of the descend bonus points). */
const FLOOR_VALUE = 450;

/** Step distance from `from` to every tile (walls/enemies/chests block; players don't). */
function distanceField(s: GameState, from: Vec2): Int16Array {
  const N = BOARD_SIZE * BOARD_SIZE;
  const blocked = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (s.map.tiles[i] === 'wall') blocked[i] = 1;
  for (const e of s.enemies) if (e.alive) for (const t of enemyTiles(e)) blocked[idx(t.x, t.y)] = 1;
  for (const c of s.chests) if (!c.opened) blocked[idx(c.pos.x, c.pos.y)] = 1;

  const dist = new Int16Array(N).fill(-1);
  const queue = new Int32Array(N);
  let head = 0;
  let tail = 0;
  const start = idx(from.x, from.y);
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const x = cur % BOARD_SIZE;
    const y = (cur - x) / BOARD_SIZE;
    const d = dist[cur];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const k = idx(nx, ny);
      if (dist[k] !== -1 || blocked[k]) continue;
      dist[k] = d + 1;
      queue[tail++] = k;
    }
  }
  return dist;
}

/** Steps needed to stand within `range` of any of `tiles`. */
function stepsToReach(dist: Int16Array, tiles: Vec2[], range: number): number {
  let best = Infinity;
  for (const t of tiles) {
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        const md = Math.abs(dx) + Math.abs(dy);
        if (md < 1 || md > range) continue;
        const x = t.x + dx;
        const y = t.y + dy;
        if (!inBounds(x, y)) continue;
        const d = dist[idx(x, y)];
        if (d >= 0 && d < best) best = d;
      }
    }
  }
  return best;
}

/** What picking `item` up is worth to `p` right now. */
function itemValue(s: GameState, p: PlayerState, item: ItemKind): number {
  const d = ITEMS[item];
  const pts = depthMult(s.floor) * passiveMultiplier(p.classId, 'chest');
  switch (d.category) {
    case 'consumable':
      return p.belt.length < BELT_SIZE ? BELT_VALUE[item as ConsumableKind] : SCORE.salvage * 0.75 * pts;
    case 'relic':
      return p.relics.includes(item as RelicKind) ? SCORE.salvage * 2 * pts : RELIC_VALUE;
    case 'weapon':
      return d.tier! > p.weapon ? WEAPON_VALUE * (d.tier! - p.weapon) : SCORE.salvage * d.tier! * pts;
    case 'armor':
      return d.tier! > p.armor ? ARMOR_VALUE * (d.tier! - p.armor) : SCORE.salvage * d.tier! * pts;
    case 'treasure':
      return SCORE.gem * pts;
  }
}

function heldValue(p: PlayerState): number {
  let v = WEAPON_VALUE * p.weapon + ARMOR_VALUE * p.armor + RELIC_VALUE * p.relics.length;
  for (const b of p.belt) v += BELT_VALUE[b];
  return v;
}

/** Points + XP (+ loot) a kill is worth to `p`. */
function killValue(s: GameState, p: PlayerState, e: EnemyState): number {
  const dm = depthMult(s.floor);
  switch (e.role) {
    case 'guardian':
      if (e.kind === 'lich') return 1200;
      return (SCORE.guardianKill + 100 * s.floor) * passiveMultiplier(p.classId, 'boss') + SCORE.guardianXp * dm * 0.5 + FLOOR_VALUE * 0.4;
    case 'champion':
      return SCORE.championKill * dm * passiveMultiplier(p.classId, 'kill') + SCORE.championXp * dm * 0.5 + WEAPON_VALUE;
    case 'summon':
      return (SCORE.summonKill * passiveMultiplier(p.classId, 'kill') + SCORE.summonXp * 0.5) * dm;
    default:
      return (SCORE.enemyKill * passiveMultiplier(p.classId, 'kill') + SCORE.enemyXp * 0.5) * dm + SCORE.dropChance * 40;
  }
}

/** The best thing the Bard's doubling could actually collect next turn. */
function doubledHarvest(s: GameState, p: PlayerState, dist: Int16Array): number {
  let best = 0;
  for (const c of s.chests) {
    if (!c.opened && stepsToReach(dist, [c.pos], 1) <= p.mov) best = Math.max(best, SCORE.chest * depthMult(s.floor));
  }
  for (const e of s.enemies) {
    if (!e.alive) continue;
    const steps = stepsToReach(dist, enemyTiles(e), CLASSES[p.classId].range);
    if (steps > p.mov) continue;
    const blows = steps === 0 ? AP_PER_TURN : 1;
    if (e.hp <= (blows * p.atk * 20) / (e.def + 20)) best = Math.max(best, killValue(s, p, e));
  }
  return best;
}

/** Damage the monsters can plausibly deal to `p` in this round's enemy phase. */
function incomingDamage(s: GameState, p: PlayerState, dist: Int16Array): { dmg: number; frost: boolean } {
  const def = effDef(p);
  const mit = 1 - def / (def + 20);
  const r = s.round;
  let dmg = 0;
  let frost = false;
  for (const e of s.enemies) {
    if (!e.alive || e.stunned > 0) continue;
    if (e.role === 'guardian') {
      const d1 = distToEnemy(p.pos, e);
      let hit = 0;
      if (e.kind === 'knight' && r % 2 === 0 && distToEnemy(p.pos, e, chebyshev) <= 1) hit = 1.25;
      else if (e.kind === 'golem' && r % 3 === 0 && d1 <= 2) hit = 1.25;
      else if (e.kind === 'wyrm' && r % 3 === 0 && d1 <= 3) {
        hit = 0.8;
        frost = true;
      } else if (e.kind === 'lich' && r % 3 === 0 && d1 <= 2) hit = 1.3;
      if (!hit && d1 === 1) hit = 1;
      dmg += e.atk * hit * mit;
      continue;
    }
    if (manhattan(p.pos, e.pos) > e.aggro + 1 + (e.range > 1 ? e.range : 0)) continue;
    // monster steps needed to touch us == our steps to touch it (players don't block)
    const steps = stepsToReach(dist, [e.pos], 1);
    if (!Number.isFinite(steps) || steps > e.aggro) continue;
    const reach = e.range > 1 ? e.mov + e.range - 1 : e.mov;
    if (steps <= reach) dmg += e.atk * mit;
  }
  return { dmg, frost };
}

/** Distance fields already computed while choosing one action. */
type FieldCache = Map<string, Int16Array>;

/** Monsters stand still during the bot's own turn, so only these change a distance field. */
function cachedField(s: GameState, from: Vec2, cache: FieldCache): Int16Array {
  let key = `${s.floor},${idx(from.x, from.y)},`;
  for (const e of s.enemies) key += e.alive ? '1' : '0';
  for (const c of s.chests) key += c.opened ? '1' : '0';
  let field = cache.get(key);
  if (!field) cache.set(key, (field = distanceField(s, from)));
  return field;
}

export function evaluate(s: GameState, me: number, fields: FieldCache = new Map()): number {
  const p: PlayerState = s.players[me];
  if (s.bossKilledBy === me) return 1e6 + p.score;
  if (s.bossKilledBy !== null) return -1e6;

  let v = p.score + p.xp * 0.5 + p.atk * 4 + p.def * 3 + p.maxHp * 0.3 + heldValue(p) + s.floor * FLOOR_VALUE;
  if (p.dead) return v - 400;
  v += Math.sqrt(p.hp / p.maxHp) * 140;
  v -= p.cooldown * 4;
  if (p.frozen) v -= 25;

  const dist = cachedField(s, p.pos, fields);
  if (p.fortunePending) v += doubledHarvest(s, p, dist) * 0.6;
  const range = CLASSES[p.classId].range;
  const floorRoundsLeft = ((s.floor + 1) * s.maxRounds) / s.floors - s.round;

  // Objectives: the best one dominates, the runner-up adds a little gradient.
  const lures: number[] = [];
  let guardian: EnemyState | null = null;
  let guardianD = Infinity;
  let others = 0;
  let engaged = false;
  for (const e of s.enemies) {
    if (!e.alive) continue;
    const d = stepsToReach(dist, enemyTiles(e), range);
    if (!Number.isFinite(d)) continue;
    if (d <= p.mov) engaged = true;
    if (e.role === 'guardian') {
      guardian = e;
      guardianD = d;
      continue;
    }
    if (d <= 14) others++;
    const V = killValue(s, p, e);
    lures.push((V * 0.5) / (1 + 0.5 * d));
    v += ((e.maxHp - e.hp) / e.maxHp) * 0.3 * V; // progress on a kill
  }
  if (guardian) {
    const e = guardian;
    const ready =
      p.level >= 2 + s.floor + (e.kind === 'lich' ? 1 : 0) || floorRoundsLeft <= 9 || e.hp <= e.maxHp * 0.6 || others === 0;
    const V = killValue(s, p, e);
    lures.push(((ready ? V : V * 0.15) * 0.4) / (1 + 0.4 * guardianD));
    v += ((e.maxHp - e.hp) / e.maxHp) * (ready ? 0.3 : 0.1) * V;
  }
  for (const c of s.chests) {
    if (c.opened) continue;
    const d = stepsToReach(dist, [c.pos], 1);
    if (!Number.isFinite(d)) continue;
    const V = SCORE.chest * depthMult(s.floor) * passiveMultiplier(p.classId, 'chest') + itemValue(s, p, c.item);
    lures.push((V * 0.5) / (1 + 0.5 * d));
  }
  for (const l of s.loot) {
    if (l.taken) continue;
    const d = dist[idx(l.pos.x, l.pos.y)];
    if (d < 0) continue;
    lures.push((itemValue(s, p, l.item) * 0.6) / (1 + 0.5 * d));
  }
  if (s.stairs) {
    const d = dist[idx(s.stairs.x, s.stairs.y)];
    if (d >= 0) lures.push((FLOOR_VALUE * 0.5) / (1 + 0.5 * d));
  }
  lures.sort((a, b) => b - a);
  if (lures.length) v += lures[0] + (lures[1] ?? 0) * 0.25;

  // Threat: what the monsters can plausibly hit us with in their next phase.
  const { dmg, frost } = incomingDamage(s, p, dist);
  if (dmg >= p.hp) v -= hasRelic(p, 'phoenix') ? 120 : 260;
  else v -= dmg * (p.hp < p.maxHp * 0.4 ? 3 : 1.2);
  if (frost) v -= 20;

  // Elixirs are worth more while they are doing something.
  if (p.fury > 0) v += p.fury * (engaged ? 14 : 2);
  if (p.stone > 0) v += p.stone * (dmg > 0 ? 12 : 1);
  return v;
}

const sim = (s: GameState, a: Action) => applyAction(s, a, { noAdvance: true }).state;

/** Value of a line of play that still leaves AP to spend (only Haste does that). */
function terminal(s: GameState, me: number, fields: FieldCache): number {
  const v = evaluate(s, me, fields);
  const p = s.players[me];
  if (s.phase !== 'playing' || p.dead || p.ap <= 0) return v;
  return v + p.ap * (attackTargets(s, me).length ? 24 : 8);
}

/** Picks the next action for the bot whose turn it is. */
export function chooseBotAction(s: GameState): Action {
  const me = s.current;
  const candidates = legalActions(s).filter((a) => a.type !== 'end');
  const fields: FieldCache = new Map();
  let bestAction: Action = { type: 'end' };
  let bestValue = evaluate(s, me, fields);

  for (const a1 of candidates) {
    let s1: GameState;
    try {
      s1 = sim(s, a1);
    } catch {
      continue;
    }
    let value = evaluate(s1, me, fields);
    const p1 = s1.players[me];
    if (s1.phase === 'playing' && s1.floor === s.floor && p1.ap >= 1 && !p1.dead) {
      for (const a2 of legalActions(s1)) {
        if (a2.type === 'end') continue;
        try {
          value = Math.max(value, terminal(sim(s1, a2), me, fields));
        } catch {
          /* ignore */
        }
      }
    }
    // Tiny deterministic tie-breaker: prefer acting over waiting.
    value += a1.type === 'move' ? 0 : 0.5;
    if (value > bestValue) {
      bestValue = value;
      bestAction = a1;
    }
  }
  return bestAction;
}
