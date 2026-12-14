import { describe, expect, it } from 'vitest';
import { chooseBotAction } from './botAI';
import { SCORE, WEAPON_ATK } from './classes';
import {
  IllegalActionError,
  applyAction,
  cloneState,
  createGame,
  enemyTiles,
  finalStandings,
  hashActions,
  legalActions,
  manhattan,
  occupantAt,
  replay,
  toHex,
} from './combatEngine';
import { generateDungeon, generateFloor, mapFingerprint } from './dungeonGen';
import { Rng, foldSeed } from './prng';
import { MAX_FLOORS, roundsFor, type DungeonMap, type GameState, type LoggedAction, type PlayerSetup, type Vec2 } from './types';

const SEED = 18446744073709551557n; // a large u64, like the contract emits

const setups: PlayerSetup[] = [
  { id: 'A', name: 'Alice', classId: 0, isBot: true },
  { id: 'B', name: 'Bot', classId: 1, isBot: true },
  { id: 'C', name: 'Cara', classId: 2, isBot: true },
  { id: 'D', name: 'Dan', classId: 3, isBot: true },
];

function playOut(seed: bigint, players: PlayerSetup[], floors = 1): { state: GameState; log: LoggedAction[]; descents: number } {
  let s = createGame(seed, players, floors);
  const log: LoggedAction[] = [];
  let descents = 0;
  let guard = 0;
  while (s.phase === 'playing' && guard++ < 6000) {
    const a = chooseBotAction(s);
    log.push({ p: s.current, a });
    const r = applyAction(s, a);
    if (r.before) descents++;
    s = r.state;
  }
  return { state: s, log, descents };
}

describe('prng', () => {
  it('is deterministic and folds u64 seeds', () => {
    const a = new Rng(SEED);
    const b = new Rng(SEED.toString());
    const seqA = Array.from({ length: 8 }, () => a.next());
    const seqB = Array.from({ length: 8 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(foldSeed(1n)).not.toEqual(foldSeed(2n));
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
  });
});

function bfsToArena(m: DungeonMap, from: Vec2): number {
  const W = m.width;
  const dist = new Map<number, number>([[from.y * W + from.x, 0]]);
  const q = [from.y * W + from.x];
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    if (m.roomOf[cur] === 0) return dist.get(cur)!;
    const x = cur % W;
    const y = (cur - x) / W;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      const k = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= W || dist.has(k) || m.tiles[k] === 'wall') continue;
      dist.set(k, dist.get(cur)! + 1);
      q.push(k);
    }
  }
  return -1;
}

describe('dungeonGen', () => {
  it('same seed → identical dungeon, different seed → different dungeon', () => {
    expect(mapFingerprint(generateDungeon(SEED))).toEqual(mapFingerprint(generateDungeon(SEED)));
    expect(mapFingerprint(generateDungeon(1n))).not.toEqual(mapFingerprint(generateDungeon(2n)));
    // every floor of a raid is different, and floors depend on the raid depth
    expect(mapFingerprint(generateFloor(SEED, 0, 3))).not.toEqual(mapFingerprint(generateFloor(SEED, 1, 3)));
    expect(mapFingerprint(generateFloor(SEED, 0, 3))).toEqual(mapFingerprint(generateFloor(SEED, 0, 3)));
  });

  it('floors grow at random: the guardian hides in one of the deepest dead ends', () => {
    const layouts = new Set<string>();
    const bossCells = new Set<string>();
    for (let seed = 1n; seed < 16n; seed++) {
      for (let floors = 1; floors <= MAX_FLOORS; floors += 2) {
        for (let f = 0; f < floors; f++) {
          const m = generateFloor(seed, f, floors);
          layouts.add(m.tiles.map((t) => (t === 'wall' ? '#' : '.')).join(''));
          const W = m.width;
          // the whole party starts in the start room
          expect(m.spawns).toHaveLength(4);
          const startRoom = m.rooms.find((r) => r.kind === 'start')!;
          for (const sp of m.spawns) {
            expect(m.tiles[sp.y * W + sp.x]).toBe('floor');
            expect(m.roomOf[sp.y * W + sp.x]).toBe(startRoom.id);
          }
          const guardians = m.enemies.filter((e) => e.role === 'guardian');
          expect(guardians).toHaveLength(1);
          expect(guardians[0].kind === 'lich').toBe(f === floors - 1);
          const lair = m.rooms[0];
          expect(lair.kind).toBe('boss');
          expect(m.roomOf[guardians[0].pos.y * W + guardians[0].pos.x]).toBe(0);
          bossCells.add(`${lair.cells[0].x},${lair.cells[0].y}`);
          // the lair is behind a single door, a few rooms away from the start
          expect(m.doors.filter((d) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => m.roomOf[(d.y + dy) * W + d.x + dx] === 0))).toHaveLength(1);
          expect(lair.depth).toBeGreaterThanOrEqual(2);
          expect(lair.depth).toBeGreaterThanOrEqual(Math.max(...m.rooms.filter((r) => r.kind !== 'boss').map((r) => r.depth)) - 2);
          // champions from the second floor on, relics in treasure rooms, nothing hostile at the start
          expect(m.enemies.some((e) => e.role === 'champion')).toBe(f >= 1);
          expect(m.loot.length).toBeGreaterThanOrEqual(1);
          for (const l of m.loot) expect(m.rooms[m.roomOf[l.pos.y * W + l.pos.x]].kind).toBe('treasure');
          expect(m.enemies.some((e) => m.roomOf[e.pos.y * W + e.pos.x] === startRoom.id)).toBe(false);
          expect(m.chests.length).toBeGreaterThanOrEqual(5);
          // everything is reachable from the start
          expect(bfsToArena(m, m.spawns[0])).toBeGreaterThan(4);
        }
      }
    }
    expect(layouts.size).toBeGreaterThan(80);
    expect(bossCells.size).toBeGreaterThan(10); // the lair is anywhere, not in the middle
  });
});

describe('combatEngine', () => {
  it('starts with 2 AP for the first player and scales the round budget with depth', () => {
    const s = createGame(SEED, setups.slice(0, 2));
    expect(s.players[0].ap).toBe(2);
    expect(legalActions(s).some((a) => a.type === 'move')).toBe(true);
    expect(s.maxRounds).toBe(roundsFor(1));
    expect(createGame(SEED, setups.slice(0, 2), 5).maxRounds).toBe(roundsFor(5));
    expect(createGame(SEED, setups.slice(0, 2), 9).floors).toBe(MAX_FLOORS);
  });

  it('rejects illegal actions', () => {
    const s = createGame(SEED, setups.slice(0, 2));
    expect(() => applyAction(s, { type: 'move', to: { x: 12, y: 12 } })).toThrow(IllegalActionError);
    expect(() => applyAction(s, { type: 'attack', target: 'boss' })).toThrow(IllegalActionError);
    expect(() => applyAction(s, { type: 'use', slot: 0 })).toThrow(IllegalActionError);
  });

  it('never mutates the input state', () => {
    const s = createGame(SEED, setups.slice(0, 2));
    const snapshot = JSON.stringify(s);
    applyAction(s, legalActions(s).find((a) => a.type === 'move')!);
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it('a full 4-bot match terminates and replays to the exact same result', async () => {
    const { state, log } = playOut(SEED, setups);
    expect(state.phase).toBe('over');
    expect(state.round).toBeLessThanOrEqual(25);

    const again = replay(SEED, setups, log);
    expect(finalStandings(again)).toEqual(finalStandings(state));
    expect(again.rng).toBe(state.rng);

    const h1 = toHex(await hashActions(SEED, log));
    const h2 = toHex(await hashActions(SEED, [...log]));
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    const tampered = [...log.slice(0, -1), { p: log[log.length - 1].p, a: { type: 'end' as const } }];
    expect(toHex(await hashActions(SEED, tampered))).not.toBe(h1);
    // the depth is part of the hashed log
    expect(toHex(await hashActions(SEED, log, 3))).not.toBe(h1);
  }, 30_000);

  it('bots actually play: they score points across many seeds', () => {
    let bossKills = 0;
    let totalScore = 0;
    for (let seed = 100n; seed < 106n; seed++) {
      const { state } = playOut(seed, setups.slice(0, 2));
      expect(state.phase).toBe('over');
      if (state.bossKilledBy !== null) bossKills++;
      totalScore += finalStandings(state)[0].finalScore;
    }
    expect(totalScore / 6).toBeGreaterThan(300);
    expect(bossKills).toBeGreaterThan(3);
  }, 60_000);

  it('a 3-floor raid descends floor by floor and replays bit-for-bit', () => {
    const { state, log, descents } = playOut(SEED, setups.slice(0, 2), 3);
    expect(state.phase).toBe('over');
    expect(descents).toBe(state.floor);
    expect(state.floor).toBeGreaterThanOrEqual(1);
    const again = replay(SEED, setups.slice(0, 2), log, 3);
    expect(finalStandings(again)).toEqual(finalStandings(state));
    expect(again.floor).toBe(state.floor);
    expect(again.rng).toBe(state.rng);
  }, 60_000);
});

/** A state where player 0 stands next to the floor guardian, which is nearly dead. */
function besideGuardian(floors: number): GameState {
  const s = cloneState(createGame(SEED, setups.slice(0, 2), floors));
  const g = s.enemies.find((e) => e.role === 'guardian')!;
  g.hp = 1;
  const p = s.players[0];
  p.pos = { x: g.pos.x - 1, y: g.pos.y + 1 };
  return s;
}

describe('floors, guardians & items', () => {
  it('killing a guardian opens the stairs; taking them moves the party down', () => {
    let s = besideGuardian(3);
    const g = s.enemies.find((e) => e.role === 'guardian')!;
    expect(g.kind).toBe('knight');
    const r1 = applyAction(s, { type: 'attack', target: g.id });
    expect(r1.events.some((e) => e.kind === 'stairs')).toBe(true);
    s = r1.state;
    expect(s.stairs).toEqual(s.map.stairsAt);
    expect(s.loot.filter((l) => !l.taken && !l.pedestal)).toHaveLength(2); // gear + potion drop
    // walk onto the stairs (the guardian footprint is free now)
    const before = s.players[0].score;
    const r2 = applyAction(s, { type: 'move', to: s.stairs! });
    expect(r2.before).toBeDefined();
    expect(r2.before!.floor).toBe(0);
    const s2 = r2.state;
    expect(s2.floor).toBe(1);
    expect(s2.map.theme).toBe('moss');
    expect(s2.stairs).toBeNull();
    expect(s2.players.map((p) => p.pos)).toEqual(s2.map.spawns.slice(0, 2));
    expect(s2.players[0].score).toBeGreaterThan(before);
    expect(s2.enemies.some((e) => e.role === 'champion')).toBe(true);
    // the descender's turn is over
    expect(s2.current).toBe(1);
  });

  it('the Lich on the last floor ends the raid', () => {
    const s = besideGuardian(1);
    const lich = s.enemies.find((e) => e.role === 'guardian')!;
    expect(lich.kind).toBe('lich');
    const r = applyAction(s, { type: 'attack', target: lich.id });
    expect(r.state.phase).toBe('over');
    expect(r.state.bossKilledBy).toBe(0);
  });

  it('consumables: potion heals, haste grants AP, bomb hits everything around', () => {
    const s = cloneState(createGame(SEED, setups.slice(0, 2)));
    const p = s.players[0];
    p.belt = ['potion', 'haste', 'bomb'];
    p.hp = 20;
    const r1 = applyAction(s, { type: 'use', slot: 0 });
    const p1 = r1.state.players[0];
    expect(p1.hp).toBe(20 + Math.round(p.maxHp * SCORE.potionHeal));
    expect(p1.belt).toEqual(['haste', 'bomb']);
    expect(p1.ap).toBe(1);
    const r2 = applyAction(r1.state, { type: 'use', slot: 0 });
    expect(r2.state.players[0].ap).toBe(2);
    // put a monster next to the hero and bomb it
    const s3 = cloneState(r2.state);
    const victim = s3.enemies.find((e) => e.role === 'normal')!;
    const hero = s3.players[0];
    const spot = [
      { x: hero.pos.x + 1, y: hero.pos.y },
      { x: hero.pos.x, y: hero.pos.y + 1 },
      { x: hero.pos.x - 1, y: hero.pos.y },
      { x: hero.pos.x, y: hero.pos.y - 1 },
    ].find((t) => occupantAt(s3, t.x, t.y) === null)!;
    victim.pos = spot;
    const hp0 = victim.hp;
    const r3 = applyAction(s3, { type: 'use', slot: 0 });
    const hit = r3.state.enemies.find((e) => e.id === victim.id)!;
    expect(hit.hp).toBeLessThan(hp0);
    expect(r3.events.some((e) => e.kind === 'useItem' && e.item === 'bomb')).toBe(true);
  });

  it('equipment auto-equips upgrades and salvages the rest; relics are passive', () => {
    const s = cloneState(createGame(SEED, setups.slice(0, 2)));
    const p = s.players[0];
    const atk0 = p.atk;
    const mov0 = p.mov;
    // drop items right next to the hero and walk over them
    const free = [
      { x: p.pos.x + 1, y: p.pos.y },
      { x: p.pos.x, y: p.pos.y + 1 },
    ].filter((t) => occupantAt(s, t.x, t.y) === null && s.map.tiles[t.y * s.map.width + t.x] === 'floor');
    expect(free.length).toBeGreaterThan(0);
    const at = free[0];
    s.loot.push({ id: 't1', pos: at, item: 'weapon2', taken: false }, { id: 't2', pos: at, item: 'boots', taken: false });
    const r = applyAction(s, { type: 'move', to: at });
    const q = r.state.players[0];
    expect(q.weapon).toBe(2);
    expect(q.atk).toBe(atk0 + WEAPON_ATK[2]);
    expect(q.relics).toContain('boots');
    expect(q.mov).toBe(mov0 + 1);
    expect(r.events.filter((e) => e.kind === 'pickup')).toHaveLength(2);
    // a worse weapon is salvaged for points
    const s2 = cloneState(r.state);
    const back = s2.players[0];
    const score0 = back.score;
    const next = [
      { x: back.pos.x + 1, y: back.pos.y },
      { x: back.pos.x - 1, y: back.pos.y },
      { x: back.pos.x, y: back.pos.y + 1 },
      { x: back.pos.x, y: back.pos.y - 1 },
    ].find((t) => occupantAt(s2, t.x, t.y) === null && s2.map.tiles[t.y * s2.map.width + t.x] === 'floor')!;
    s2.loot.push({ id: 't3', pos: next, item: 'weapon1', taken: false });
    const r2 = applyAction(s2, { type: 'move', to: next });
    expect(r2.state.players[0].weapon).toBe(2);
    expect(r2.state.players[0].score).toBeGreaterThan(score0);
  });

  it('the phoenix feather saves a hero once', () => {
    const s = cloneState(createGame(SEED, setups.slice(0, 2)));
    const p = s.players[0];
    p.relics = ['phoenix'];
    p.hp = 1;
    // stand on a spike trap to take damage
    const trapIdx = s.map.tiles.findIndex((t) => t === 'trap');
    const trap = { x: trapIdx % s.map.width, y: Math.floor(trapIdx / s.map.width) };
    p.pos = [
      { x: trap.x + 1, y: trap.y },
      { x: trap.x - 1, y: trap.y },
      { x: trap.x, y: trap.y + 1 },
      { x: trap.x, y: trap.y - 1 },
    ].find((t) => occupantAt(s, t.x, t.y) === null && s.map.tiles[t.y * s.map.width + t.x] === 'floor')!;
    const r = applyAction(s, { type: 'move', to: trap });
    const q = r.state.players[0];
    expect(q.dead).toBe(false);
    expect(q.relics).not.toContain('phoenix');
    expect(q.hp).toBe(Math.ceil(q.maxHp / 2));
    expect(r.events.some((e) => e.kind === 'revive')).toBe(true);
  });

  it('guardians strike with their signature move', () => {
    // Magma golem (3rd floor of 4) erupts every 3 rounds against heroes within 2 tiles.
    const s = cloneState(createGame(SEED, setups.slice(0, 1), 4));
    const map = generateFloor(SEED, 2, 4);
    s.floor = 2;
    s.map = map;
    s.enemies = map.enemies.map((e) => ({ ...e, pos: { ...e.pos } }));
    s.chests = [];
    s.loot = [];
    s.round = 3;
    const golem = s.enemies.find((e) => e.role === 'guardian')!;
    expect(golem.kind).toBe('golem');
    // keep only the golem, hero two tiles away from its footprint
    s.enemies = [golem];
    const hero = s.players[0];
    hero.pos = { x: golem.pos.x - 2, y: golem.pos.y + 1 };
    expect(Math.min(...enemyTiles(golem).map((t) => manhattan(t, hero.pos)))).toBe(2);
    const r = applyAction(s, { type: 'end' });
    expect(r.events.some((e) => e.kind === 'bossSkill' && e.skill === 'eruption')).toBe(true);
    expect(r.state.players[0].hp).toBeLessThan(hero.hp);
  });
});
