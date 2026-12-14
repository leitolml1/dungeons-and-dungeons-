/**
 * Pure, deterministic turn engine.
 *
 * `applyAction(state, action)` never mutates its input: it returns a new state
 * plus a list of events the UI can animate. All randomness (damage variance,
 * crits, drops, summons) comes from the Mulberry32 state stored in
 * `GameState.rng`, and every floor is a pure function of the seed, so replaying
 * the same seed + floor count + action log reproduces the exact same raid.
 *
 * The engine is split by concern:
 *   stats.ts    — derived hero numbers (attack, defence, crit…)
 *   queries.ts  — read-only board questions (reach, targets, legal actions)
 *   rules.ts    — mechanics applied to an already-cloned state
 *   enemyAI.ts  — the deterministic monster phase
 * This file owns setup, turn order, the public reducer and replay/hashing.
 */
import { ABILITY_AP_COST, BARD_SURVIVAL_BONUS, CLASSES } from './classes';
import { getFloor, idx } from './dungeonGen';
import { foldSeed, type SeedLike } from './prng';
import {
  type Action,
  AP_PER_TURN,
  type ApplyResult,
  type FinalStanding,
  type GameEvent,
  type GameState,
  type LoggedAction,
  MAX_FLOORS,
  type PlayerSetup,
  type PlayerState,
  roundsFor,
  type Vec2,
} from './types';
import { abilityCooldown, bombDamage, potionHeal } from './stats';
import {
  abilityOptions,
  adjacentChests,
  attackTargets,
  chebyshev,
  distToEnemy,
  enemyCenter,
  enemyTiles,
  inReach,
  reachableTiles,
  samePos,
} from './queries';
import {
  cloneChest,
  cloneEnemy,
  cloneLoot,
  damageEnemy,
  descend,
  discover,
  exploredAt,
  heal,
  hitEnemy,
  lootChest,
  nearestFreeTile,
  roll,
  stepOnTile,
} from './rules';
import { enemyPhase } from './enemyAI';

export function createGame(seed: SeedLike, setups: PlayerSetup[], floors = 1): GameState {
  if (setups.length < 1 || setups.length > 4) throw new Error('createGame: 1-4 players required');
  const depth = Math.max(1, Math.min(MAX_FLOORS, Math.floor(floors)));
  const map = getFloor(seed, 0, depth);
  const players: PlayerState[] = setups.map((s, i) => {
    const c = CLASSES[s.classId];
    const spawn = map.spawns[i];
    return {
      idx: i,
      id: s.id,
      name: s.name,
      classId: s.classId,
      isBot: !!s.isBot,
      pos: { ...spawn },
      spawn: { ...spawn },
      hp: c.hp,
      maxHp: c.hp,
      atk: c.atk,
      def: c.def,
      mov: c.mov,
      level: 1,
      xp: 0,
      score: 0,
      kills: 0,
      chests: 0,
      deaths: 0,
      bossKill: false,
      ap: i === 0 ? AP_PER_TURN : 0,
      cooldown: 0,
      dead: false,
      defBonus: 0,
      fortunePending: false,
      fortuneActive: false,
      weapon: 0,
      armor: 0,
      relics: [],
      belt: [],
      fury: 0,
      stone: 0,
      frozen: 0,
      found: 0,
      elites: 0,
    };
  });
  return {
    seed: String(seed),
    // Combat rolls use a stream decorrelated from map generation.
    rng: (foldSeed(seed) ^ 0xa5a5a5a5) >>> 0,
    floors: depth,
    floor: 0,
    map,
    players,
    enemies: map.enemies.map(cloneEnemy),
    chests: map.chests.map(cloneChest),
    loot: map.loot.map(cloneLoot),
    stairs: null,
    round: 1,
    maxRounds: roundsFor(depth),
    current: 0,
    phase: 'playing',
    bossKilledBy: null,
    explored: exploredAt(map, players),
    actionCount: 0,
    uid: 0,
  };
}

export function cloneState(s: GameState): GameState {
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, pos: { ...p.pos }, spawn: { ...p.spawn }, relics: [...p.relics], belt: [...p.belt] })),
    enemies: s.enemies.map(cloneEnemy),
    chests: s.chests.map(cloneChest),
    loot: s.loot.map(cloneLoot),
    stairs: s.stairs && { ...s.stairs },
    explored: [...s.explored],
  };
}

function beginTurn(s: GameState, events: GameEvent[]) {
  const p = s.players[s.current];
  if (p.dead) {
    p.dead = false;
    p.hp = Math.ceil(p.maxHp * 0.5);
    p.pos = nearestFreeTile(s, p.spawn);
    events.push({ kind: 'respawn', player: p.idx, pos: { ...p.pos } });
    discover(s, p, events);
  }
  p.ap = AP_PER_TURN;
  if (p.frozen > 0) {
    p.ap -= 1;
    p.frozen -= 1;
  }
  p.defBonus = 0;
  if (p.cooldown > 0) p.cooldown--;
  if (p.fury > 0) p.fury--;
  if (p.stone > 0) p.stone--;
  if (p.fortunePending) {
    p.fortunePending = false;
    p.fortuneActive = true;
  }
  events.push({ kind: 'turn', player: p.idx, round: s.round });
}

function endTurn(s: GameState, events: GameEvent[]) {
  const p = s.players[s.current];
  p.ap = 0;
  p.fortuneActive = false;
  if (s.current < s.players.length - 1) {
    s.current++;
  } else {
    enemyPhase(s, events);
    if (s.phase !== 'playing') return;
    if (s.round >= s.maxRounds) {
      s.phase = 'over';
      events.push({ kind: 'gameOver', reason: 'rounds' });
      return;
    }
    s.round++;
    s.current = 0;
  }
  beginTurn(s, events);
}

// ---------------------------------------------------------------------------
// Public reducer
// ---------------------------------------------------------------------------

export class IllegalActionError extends Error {}

export interface ApplyOptions {
  /** Simulation mode (bot look-ahead): never advance the turn / run the enemy phase. */
  noAdvance?: boolean;
}

export function applyAction(input: GameState, action: Action, opts: ApplyOptions = {}): ApplyResult {
  if (input.phase !== 'playing') throw new IllegalActionError('match is over');
  const s = cloneState(input);
  const events: GameEvent[] = [];
  const p = s.players[s.current];
  let before: GameState | undefined;
  const fail = (msg: string): never => {
    throw new IllegalActionError(msg);
  };
  const goDown = () => {
    before = cloneState(s);
    descend(s, p, events);
  };

  switch (action.type) {
    case 'end':
      p.ap = 0;
      break;

    case 'move': {
      if (p.ap < 1) fail('no AP');
      const reach = reachableTiles(input, s.current).get(idx(action.to.x, action.to.y));
      if (!reach) fail('tile not reachable');
      p.ap -= 1;
      const walked: Vec2[] = [];
      let stairs = false;
      for (const step of reach!.path) {
        walked.push(step);
        const r = stepOnTile(s, p, step, events);
        if (r === 'stop') break;
        if (r === 'stairs') {
          stairs = true;
          break;
        }
      }
      events.unshift({ kind: 'move', who: p.id, path: walked });
      if (stairs) goDown();
      break;
    }

    case 'attack': {
      if (p.ap < 1) fail('no AP');
      const e = attackTargets(s, s.current).find((t) => t.id === action.target);
      if (!e) fail('invalid target');
      p.ap -= 1;
      events.push({ kind: 'attack', attacker: p.id, target: e!.id, from: { ...p.pos }, to: enemyCenter(e!) });
      hitEnemy(s, p, e!, 1, false, events);
      break;
    }

    case 'open': {
      if (p.ap < 1) fail('no AP');
      const c = adjacentChests(s, p.pos).find((ch) => ch.id === action.chest);
      if (!c) fail('chest not adjacent');
      p.ap -= 1;
      lootChest(s, p, c!, events);
      break;
    }

    case 'use': {
      if (p.ap < 1) fail('no AP');
      const item = p.belt[action.slot];
      if (!item) fail('empty belt slot');
      p.ap -= 1;
      p.belt.splice(action.slot, 1);
      events.push({ kind: 'useItem', player: p.idx, item, pos: { ...p.pos } });
      switch (item) {
        case 'potion':
          heal(p, potionHeal(p), events);
          break;
        case 'fury':
          p.fury = 3;
          events.push({ kind: 'buff', player: p.idx, buff: 'fury', pos: { ...p.pos } });
          break;
        case 'stone':
          p.stone = 3;
          events.push({ kind: 'buff', player: p.idx, buff: 'stone', pos: { ...p.pos } });
          break;
        case 'haste':
          p.ap += 2;
          events.push({ kind: 'buff', player: p.idx, buff: 'haste', pos: { ...p.pos } });
          break;
        case 'bomb': {
          const base = bombDamage(s.floor);
          for (const e of s.enemies.filter((en) => en.alive && inReach(s, p.pos, enemyTiles(en), 2))) {
            if (!e.alive) continue;
            damageEnemy(s, p, e, Math.round(base * (0.9 + roll(s) * 0.2)), false, events, false);
          }
          break;
        }
      }
      break;
    }

    case 'ability': {
      const choices = abilityOptions(s, s.current);
      if (p.cooldown > 0 || p.ap < ABILITY_AP_COST) fail('ability not ready');
      const name = CLASSES[p.classId].ability.name;
      if (p.classId === 0) {
        events.push({ kind: 'ability', player: p.idx, name, pos: { ...p.pos } });
        p.defBonus = 5;
        for (const e of s.enemies.filter((en) => en.alive && distToEnemy(p.pos, en, chebyshev) <= 1)) {
          if (e.alive) hitEnemy(s, p, e, 1.2, false, events);
        }
      } else if (p.classId === 1) {
        const e = choices.enemies.find((t) => t.id === action.target);
        if (!e) fail('invalid nova target');
        events.push({ kind: 'ability', player: p.idx, name, pos: { ...p.pos }, target: enemyCenter(e!) });
        hitEnemy(s, p, e!, 1, true, events);
      } else if (p.classId === 2) {
        const to = action.to;
        if (!to || !choices.tiles.some((t) => samePos(t, to))) fail('invalid teleport tile');
        const from = { ...p.pos };
        events.push({ kind: 'ability', player: p.idx, name, pos: from, target: { ...to! } });
        events.push({ kind: 'teleport', who: p.id, from, to: { ...to! } });
        const r = stepOnTile(s, p, to!, events);
        if (r === 'ok') for (const c of adjacentChests(s, p.pos)) lootChest(s, p, c, events);
        if (r === 'stairs') {
          p.cooldown = abilityCooldown(p);
          goDown();
        }
      } else {
        events.push({ kind: 'ability', player: p.idx, name, pos: { ...p.pos } });
        p.fortunePending = true;
        for (const e of s.enemies.filter((en) => en.alive && en.role !== 'guardian' && distToEnemy(p.pos, en, chebyshev) <= 1)) {
          e.stunned = Math.max(e.stunned, 1);
          events.push({ kind: 'stun', target: e.id, pos: enemyCenter(e) });
        }
      }
      p.cooldown = abilityCooldown(p); // decremented at the start of each own turn
      p.ap = 0;
      break;
    }
  }

  s.actionCount++;
  if (s.bossKilledBy !== null) {
    s.phase = 'over';
    events.push({ kind: 'gameOver', reason: 'boss' });
  } else if ((p.ap <= 0 || p.dead) && !opts.noAdvance) {
    endTurn(s, events);
  }
  return before ? { state: s, events, before } : { state: s, events };
}

// ---------------------------------------------------------------------------
// Results, replay & verification
// ---------------------------------------------------------------------------

export function finalStandings(s: GameState): FinalStanding[] {
  return s.players
    .map((p) => {
      const bonus = p.classId === 3 && p.deaths === 0 ? Math.round(Math.max(0, p.score) * BARD_SURVIVAL_BONUS) : 0;
      return {
        idx: p.idx,
        id: p.id,
        name: p.name,
        classId: p.classId,
        rawScore: p.score,
        bonus,
        finalScore: Math.max(0, p.score + bonus),
      };
    })
    .sort(
      (a, b) =>
        b.finalScore - a.finalScore ||
        Number(s.bossKilledBy === b.idx) - Number(s.bossKilledBy === a.idx) ||
        a.idx - b.idx,
    );
}

/** Re-runs a full raid from its seed, floor count and action log. */
export function replay(seed: SeedLike, setups: PlayerSetup[], log: LoggedAction[], floors = 1): GameState {
  let s = createGame(seed, setups, floors);
  for (const entry of log) {
    if (entry.p !== s.current) throw new IllegalActionError(`replay: out-of-turn action by ${entry.p}`);
    s = applyAction(s, entry.a).state;
  }
  return s;
}

/** Canonical encoding of the action log (stable key order). */
export function encodeLog(seed: SeedLike, log: LoggedAction[], floors = 1): string {
  const enc = (a: LoggedAction['a']) => {
    switch (a.type) {
      case 'move':
        return `m${a.to.x},${a.to.y}`;
      case 'attack':
        return `a${a.target}`;
      case 'open':
        return `o${a.chest}`;
      case 'use':
        return `u${a.slot}`;
      case 'ability':
        return `x${a.target ?? ''}${a.to ? `@${a.to.x},${a.to.y}` : ''}`;
      case 'end':
        return 'e';
    }
  };
  return `${String(seed)}|f${floors}|${log.map((l) => `${l.p}:${enc(l.a)}`).join(';')}`;
}

/** SHA-256 of the canonical action log → the `actions_hash` posted on-chain. */
export async function hashActions(seed: SeedLike, log: LoggedAction[], floors = 1): Promise<Uint8Array> {
  const data = new TextEncoder().encode(encodeLog(seed, log, floors));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

export const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');


// Public API (kept here so callers import the engine from one place).
export {
  abilityOptions,
  adjacentChests,
  attackTargets,
  chebyshev,
  distToEnemy,
  enemyCenter,
  enemyTiles,
  inReach,
  isFree,
  isTrap,
  legalActions,
  lootAt,
  manhattan,
  occupancy,
  occupantAt,
  reachableTiles,
  roomAt,
  samePos,
  type Occupant,
  type Reach,
} from './queries';
export { abilityCooldown, bombDamage, critChance, effAtk, effDef, hasRelic, potionHeal } from './stats';
