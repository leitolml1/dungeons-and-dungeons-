/**
 * Core mechanics: damage, rewards, items, traps, stairs. Every function here
 * works on a state the reducer has already cloned, so mutating it is safe.
 */
import {
  ARMOR_DEF,
  ARMOR_HP,
  depthMult,
  enemyName,
  gearOf,
  gearTier,
  ITEMS,
  passiveMultiplier,
  SCORE,
  WEAPON_ATK,
  xpForLevel,
} from './classes';
import { tr } from './i18n';
import { getFloor, idx, inBounds } from './dungeonGen';
import { mulberry32 } from './prng';
import {
  BELT_SIZE,
  type ChestState,
  type ConsumableKind,
  type DungeonMap,
  type EnemyState,
  type GameEvent,
  type GameState,
  type ItemKind,
  type LootState,
  type PickupOutcome,
  type PlayerState,
  type RelicKind,
  type Vec2,
} from './types';
import { critChance, effAtk, hasRelic } from './stats';
import { DIRS, enemyCenter, isTrap, N, occupancy, roomAt, samePos } from './queries';

export const cloneEnemy = (e: EnemyState): EnemyState => ({ ...e, pos: { ...e.pos } });
export const cloneChest = (c: ChestState): ChestState => ({ ...c, pos: { ...c.pos } });
export const cloneLoot = (l: LootState): LootState => ({ ...l, pos: { ...l.pos } });

export function exploredAt(map: DungeonMap, players: PlayerState[]): boolean[] {
  return map.rooms.map((r) => players.some((p) => map.roomOf[idx(p.pos.x, p.pos.y)] === r.id));
}

// ---------------------------------------------------------------------------
// Core mechanics (operate on an already-cloned state)
// ---------------------------------------------------------------------------

export function roll(s: GameState): number {
  const [v, next] = mulberry32(s.rng);
  s.rng = next;
  return v;
}

/*
 * The vault's referee replays matches with an integer-only port of this engine,
 * so every rounding below divides whole numbers once, at the end: decimal
 * factors would round differently on the two sides.
 */

/** Damage spread of one blow, in thousandths. */
export const SPREAD_MIN = 900;
export const SPREAD_MAX = 1100;
export const variance = (s: GameState) => SPREAD_MIN + Math.floor(roll(s) * (SPREAD_MAX - SPREAD_MIN + 1));

/** One blow for a given spread roll: shared by the engine and the player's damage preview. */
export function blowDamage(atk: number, def: number, mult: number, ignoreDef: boolean, spread: number, crit: boolean): number {
  // Mitigation is 1 - def / (def + 20), written as the fraction 20 / (def + 20).
  const [through, of] = ignoreDef ? [1, 1] : [20, def + 20];
  const whole = atk * Math.round(mult * 100) * through * spread * (crit ? 3 : 2);
  return Math.max(1, Math.round(whole / (100 * of * 1000 * 2)));
}

export function computeDamage(s: GameState, atk: number, def: number, mult: number, ignoreDef: boolean, crit: number = SCORE.critChance) {
  const spread = variance(s);
  const isCrit = roll(s) < crit;
  return { amount: blowDamage(atk, def, mult, ignoreDef, spread, isCrit), crit: isCrit };
}

function award(
  s: GameState,
  p: PlayerState,
  base: number,
  source: 'kill' | 'chest' | 'boss' | 'other',
  reason: string,
  events: GameEvent[],
) {
  const passive = Math.round(passiveMultiplier(p.classId, source) * 100);
  const crown = hasRelic(p, 'crown') ? 115 : 100;
  const amount = Math.round((base * passive * (p.fortuneActive ? 2 : 1) * crown) / 10_000);
  p.score += amount;
  events.push({ kind: 'points', player: p.idx, amount, reason, pos: { ...p.pos } });
  void s;
}

export function heal(p: PlayerState, amount: number, events: GameEvent[]) {
  const healed = Math.max(0, Math.min(amount, p.maxHp - p.hp));
  if (healed <= 0 || p.dead) return;
  p.hp += healed;
  events.push({ kind: 'heal', target: p.id, amount: healed, pos: { ...p.pos } });
}

function gainXp(s: GameState, p: PlayerState, base: number, events: GameEvent[]) {
  p.xp += Math.round(base * (p.fortuneActive ? 2 : 1));
  while (p.level < SCORE.maxLevel && p.xp >= xpForLevel(p.level + 1)) {
    p.level++;
    p.maxHp += SCORE.levelHp;
    p.hp += SCORE.levelHp;
    p.atk += SCORE.levelAtk;
    p.def += SCORE.levelDef;
    events.push({ kind: 'levelUp', player: p.idx, level: p.level, pos: { ...p.pos } });
    award(s, p, SCORE.levelUp, 'other', `${tr('Nivel', 'Level')} ${p.level}`, events);
  }
}

function killPlayer(s: GameState, p: PlayerState, events: GameEvent[]) {
  p.hp = 0;
  p.dead = true;
  p.deaths++;
  p.score += SCORE.death;
  p.ap = 0;
  events.push({ kind: 'death', player: p.idx, pos: { ...p.pos } });
  events.push({ kind: 'points', player: p.idx, amount: SCORE.death, reason: tr('Derrota', 'Defeat'), pos: { ...p.pos } });
  void s;
}

export function damagePlayer(s: GameState, p: PlayerState, amount: number, crit: boolean, source: string, events: GameEvent[]) {
  p.hp -= amount;
  events.push({ kind: 'damage', target: p.id, amount, crit, source, pos: { ...p.pos } });
  if (p.hp > 0) return;
  if (hasRelic(p, 'phoenix')) {
    p.relics = p.relics.filter((r) => r !== 'phoenix');
    p.hp = Math.ceil(p.maxHp * 0.5);
    events.push({ kind: 'revive', player: p.idx, pos: { ...p.pos } });
    return;
  }
  killPlayer(s, p, events);
}

function dropItem(s: GameState, item: ItemKind, pos: Vec2, from: string, events: GameEvent[]) {
  s.loot.push({ id: `f${s.floor}d${s.uid++}`, pos: { ...pos }, item, taken: false });
  events.push({ kind: 'drop', item, pos: { ...pos }, from });
}

function randomConsumable(r: number): ConsumableKind {
  if (r < 0.4) return 'potion';
  if (r < 0.55) return 'fury';
  if (r < 0.7) return 'stone';
  if (r < 0.85) return 'bomb';
  return 'haste';
}

function rewardKill(s: GameState, p: PlayerState, e: EnemyState, events: GameEvent[]) {
  const dm = depthMult(s.floor);
  const name = enemyName(e.kind, e.role);
  switch (e.role) {
    case 'guardian': {
      p.elites++;
      if (e.kind === 'lich') {
        p.bossKill = true;
        s.bossKilledBy = p.idx;
        award(s, p, SCORE.boss + SCORE.bossPerFloor * (s.floors - 1), 'boss', tr('¡Rey Liche derrotado!', 'Lich King defeated!'), events);
        return;
      }
      award(s, p, SCORE.guardianKill + 100 * s.floor, 'boss', tr(`${name} derrotado`, `${name} defeated`), events);
      gainXp(s, p, SCORE.guardianXp * dm, events);
      const at = s.map.stairsAt;
      s.stairs = { ...at };
      events.push({ kind: 'stairs', pos: { ...at } });
      const tier = Math.min(3, gearTier(s.floor) + 1);
      dropItem(s, gearOf(roll(s) < 0.5 ? 'weapon' : 'armor', tier), { x: at.x - 1, y: at.y }, e.id, events);
      dropItem(s, 'potion', { x: at.x + 1, y: at.y }, e.id, events);
      return;
    }
    case 'champion':
      p.elites++;
      p.kills++;
      award(s, p, SCORE.championKill * dm, 'kill', name, events);
      gainXp(s, p, SCORE.championXp * dm, events);
      dropItem(s, gearOf(roll(s) < 0.5 ? 'weapon' : 'armor', Math.min(3, gearTier(s.floor) + 1)), e.pos, e.id, events);
      return;
    case 'summon':
      award(s, p, SCORE.summonKill * dm, 'kill', name, events);
      gainXp(s, p, SCORE.summonXp * dm, events);
      return;
    default:
      p.kills++;
      award(s, p, SCORE.enemyKill * dm, 'kill', name, events);
      gainXp(s, p, SCORE.enemyXp * dm, events);
      if (roll(s) < SCORE.dropChance) dropItem(s, randomConsumable(roll(s)), e.pos, e.id, events);
  }
}

/** Applies damage dealt by hero `p` (attacks, abilities, bombs, thorns). */
export function damageEnemy(s: GameState, p: PlayerState, e: EnemyState, amount: number, crit: boolean, events: GameEvent[], lifesteal: boolean) {
  e.hp = Math.max(0, e.hp - amount);
  events.push({ kind: 'damage', target: e.id, amount, crit, source: p.id, pos: enemyCenter(e) });
  if (lifesteal && hasRelic(p, 'fang')) heal(p, Math.max(1, Math.round(amount * 0.2)), events);
  if (e.hp > 0) return;
  e.alive = false;
  events.push({ kind: 'kill', target: e.id, by: p.id, pos: enemyCenter(e) });
  rewardKill(s, p, e, events);
}

export function hitEnemy(s: GameState, p: PlayerState, e: EnemyState, mult: number, ignoreDef: boolean, events: GameEvent[]) {
  const { amount, crit } = computeDamage(s, effAtk(p), e.def, mult, ignoreDef, critChance(p));
  damageEnemy(s, p, e, amount, crit, events, true);
}

/** Puts an item in the hero's hands: belt, relic shelf, equipment — or salvage for points. */
function gainItem(s: GameState, p: PlayerState, item: ItemKind, pos: Vec2, events: GameEvent[]) {
  const d = ITEMS[item];
  const dm = depthMult(s.floor);
  p.found++;
  let outcome: PickupOutcome = 'salvaged';
  let salvage = 0;
  switch (d.category) {
    case 'consumable':
      if (p.belt.length < BELT_SIZE) {
        p.belt.push(item as ConsumableKind);
        outcome = 'stored';
      } else salvage = SCORE.salvage * 0.75;
      break;
    case 'relic':
      if (!p.relics.includes(item as RelicKind)) {
        p.relics.push(item as RelicKind);
        outcome = 'relic';
        if (item === 'boots') p.mov += 1;
        if (item === 'heart') {
          p.maxHp += 25;
          p.hp += 25;
        }
      } else salvage = SCORE.salvage * 2;
      break;
    case 'weapon': {
      const t = d.tier!;
      if (t > p.weapon) {
        p.atk += WEAPON_ATK[t] - WEAPON_ATK[p.weapon];
        p.weapon = t;
        outcome = 'equipped';
      } else salvage = SCORE.salvage * t;
      break;
    }
    case 'armor': {
      const t = d.tier!;
      if (t > p.armor) {
        p.def += ARMOR_DEF[t] - ARMOR_DEF[p.armor];
        const dh = ARMOR_HP[t] - ARMOR_HP[p.armor];
        p.maxHp += dh;
        p.hp += dh;
        p.armor = t;
        outcome = 'equipped';
      } else salvage = SCORE.salvage * t;
      break;
    }
    case 'treasure':
      outcome = 'treasure';
      break;
  }
  events.push({ kind: 'pickup', player: p.idx, item, outcome, pos: { ...pos } });
  if (outcome === 'treasure') award(s, p, SCORE.gem * dm, 'chest', ITEMS.gem.name, events);
  else if (outcome === 'salvaged') award(s, p, salvage * dm, 'chest', tr('Botín fundido', 'Salvaged loot'), events);
}

export function lootChest(s: GameState, p: PlayerState, c: ChestState, events: GameEvent[]) {
  c.opened = true;
  p.chests++;
  events.push({ kind: 'chest', chest: c.id, player: p.idx, item: c.item, pos: { ...c.pos } });
  award(s, p, SCORE.chest * depthMult(s.floor), 'chest', tr('Cofre', 'Chest'), events);
  gainItem(s, p, c.item, c.pos, events);
}

/** Entering a room (or standing in its doorway) reveals it on the floor map. */
export function discover(s: GameState, p: PlayerState, events: GameEvent[]) {
  const here = roomAt(s, p.pos);
  const rooms = here >= 0 ? [here] : DIRS.map(([dx, dy]) => (inBounds(p.pos.x + dx, p.pos.y + dy) ? roomAt(s, { x: p.pos.x + dx, y: p.pos.y + dy }) : -1));
  for (const r of rooms) {
    if (r < 0 || s.explored[r]) continue;
    s.explored[r] = true;
    events.push({ kind: 'roomDiscovered', player: p.idx, room: r });
  }
}

type StepResult = 'ok' | 'stop' | 'stairs';

export function stepOnTile(s: GameState, p: PlayerState, at: Vec2, events: GameEvent[]): StepResult {
  p.pos = { ...at };
  discover(s, p, events);
  if (isTrap(s, at)) {
    events.push({ kind: 'trap', player: p.idx, pos: { ...at }, amount: SCORE.trapDamage });
    damagePlayer(s, p, SCORE.trapDamage, false, 'trap', events);
    if (p.dead) return 'stop';
  }
  for (const l of s.loot) {
    if (l.taken || l.pos.x !== at.x || l.pos.y !== at.y) continue;
    l.taken = true;
    gainItem(s, p, l.item, at, events);
  }
  if (s.stairs && samePos(s.stairs, at)) return 'stairs';
  return 'ok';
}

/** The whole party goes one floor down; whoever took the stairs earns a bonus. */
export function descend(s: GameState, p: PlayerState, events: GameEvent[]) {
  award(s, p, SCORE.descend * depthMult(s.floor), 'other', tr('¡Primero en bajar!', 'First one down!'), events);
  s.floor += 1;
  const map = getFloor(s.seed, s.floor, s.floors);
  // Everything after this event happens on the new floor.
  events.push({ kind: 'descend', player: p.idx, floor: s.floor, theme: map.theme });
  s.map = map;
  s.enemies = map.enemies.map(cloneEnemy);
  s.chests = map.chests.map(cloneChest);
  s.loot = map.loot.map(cloneLoot);
  s.stairs = null;
  for (const q of s.players) {
    q.spawn = { ...map.spawns[q.idx] };
    q.pos = { ...q.spawn };
    if (!q.dead) heal(q, Math.round(q.maxHp * SCORE.descendHeal), events);
  }
  s.explored = exploredAt(map, s.players);
  p.ap = 0;
}

export function nearestFreeTile(s: GameState, from: Vec2): Vec2 {
  const occ = occupancy(s);
  if (occ[idx(from.x, from.y)] === 0) return { ...from };
  const seen = new Uint8Array(N);
  seen[idx(from.x, from.y)] = 1;
  const queue: Vec2[] = [from];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny) || seen[idx(nx, ny)]) continue;
      seen[idx(nx, ny)] = 1;
      if (s.map.tiles[idx(nx, ny)] === 'wall') continue;
      if (occ[idx(nx, ny)] === 0) return { x: nx, y: ny };
      queue.push({ x: nx, y: ny });
    }
  }
  return { ...from };
}
