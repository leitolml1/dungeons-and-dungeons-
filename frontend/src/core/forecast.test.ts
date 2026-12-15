import { describe, expect, it } from 'vitest';
import { applyAction, cloneState, createGame, distToEnemy, occupancy } from './combatEngine';
import { getFloor, idx } from './dungeonGen';
import { blowForecast, dangerMap } from './forecast';
import { cloneChest, cloneEnemy, cloneLoot } from './rules';
import { BOARD_SIZE, MAX_FLOORS, type ClassId, type GameEvent, type GameState, type Vec2 } from './types';

const SEEDS = ['7', '424242', '18446744073709551557'];

/** A one-hero raid moved to `floor`, at `round`, with the hero standing on `at`. */
function scene(seed: string, classId: ClassId, floor: number, round: number, at?: Vec2): GameState {
  const s = cloneState(createGame(seed, [{ id: 'H', name: 'Hero', classId }], MAX_FLOORS));
  const map = getFloor(seed, floor, MAX_FLOORS);
  s.floor = floor;
  s.map = map;
  s.enemies = map.enemies.map(cloneEnemy);
  s.chests = map.chests.map(cloneChest);
  s.loot = map.loot.map(cloneLoot);
  s.round = round;
  s.maxRounds = 99;
  if (at) s.players[0].pos = { ...at };
  return s;
}

/** Free tiles within `range` steps of a monster's footprint. */
function tilesNear(s: GameState, range: number): Vec2[] {
  const occ = occupancy(s);
  const out: Vec2[] = [];
  for (let y = 0; y < BOARD_SIZE; y++)
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (occ[idx(x, y)] !== 0) continue;
      if (s.enemies.some((e) => e.alive && distToEnemy({ x, y }, e) <= range)) out.push({ x, y });
    }
  return out;
}

const blowOn = (events: GameEvent[], target: string) => events.find((e) => e.kind === 'damage' && e.target === target);

describe('blowForecast', () => {
  it('brackets every blow the engine actually deals', () => {
    let checked = 0;
    const wrong: string[] = [];
    for (const seed of SEEDS)
      for (let floor = 0; floor < MAX_FLOORS; floor++)
        for (const classId of [0, 1, 2, 3] as ClassId[]) {
          const base = scene(seed, classId, floor, 1);
          for (const e of base.enemies) {
            const spot = tilesNear(base, 1).find((t) => distToEnemy(t, e) === 1);
            if (!spot) continue;
            const s = cloneState(base);
            s.players[0].pos = spot;
            const f = blowForecast(s, 0, e);
            const { events, state } = applyAction(s, { type: 'attack', target: e.id });
            const hit = blowOn(events, e.id);
            if (hit?.kind !== 'damage') throw new Error('no blow landed');
            const dead = !state.enemies.find((x) => x.id === e.id)!.alive;
            const inRange = hit.amount >= f.min && hit.amount <= (hit.crit ? f.critMax : f.max);
            const killRight = (f.kill !== 'sure' || dead) && (f.kill !== 'no' || !dead);
            if (!inRange || !killRight) wrong.push(`${seed}/${floor}/${classId} ${e.id}: ${hit.amount} vs ${JSON.stringify(f)}, dead=${dead}`);
            checked++;
          }
        }
    expect(wrong).toEqual([]);
    expect(checked).toBeGreaterThan(200);
  });

  it('ignores defence for the Nova', () => {
    const s = scene('7', 1, 2, 1);
    const tough = { ...s.enemies[0], def: 40 };
    expect(blowForecast(s, 0, tough, true).min).toBeGreaterThan(blowForecast(s, 0, tough).max);
  });

  it('calls a kill only when every roll is enough', () => {
    const s = scene('7', 0, 0, 1);
    const e = s.enemies[0];
    const f = blowForecast(s, 0, e);
    expect(blowForecast(s, 0, { ...e, hp: f.min }).kill).toBe('sure');
    expect(blowForecast(s, 0, { ...e, hp: f.min + 1 }).kill).toBe('maybe');
    expect(blowForecast(s, 0, { ...e, hp: f.critMax + 1 }).kill).toBe('no');
  });
});

describe('dangerMap', () => {
  // Thousands of simulated monster phases: slow when the whole suite runs in parallel.
  it('never calls a tile safe when a monster then strikes it', { timeout: 60_000 }, () => {
    let struck = 0;
    let checked = 0;
    const wrong: string[] = [];
    for (const seed of SEEDS.slice(0, 2))
      for (let floor = 0; floor < MAX_FLOORS; floor++)
        for (const round of [1, 6]) {
          const base = scene(seed, 0, floor, round);
          for (const at of tilesNear(base, 5)) {
            const s = cloneState(base);
            s.players[0].pos = at;
            s.players[0].hp = 9999; // survive the whole phase so every blow shows
            const danger = dangerMap(s, 0);
            const k = idx(at.x, at.y);
            const { events } = applyAction(s, { type: 'end' });
            const blows = events.filter((e) => e.kind === 'damage' && e.target === 'H');
            checked++;
            if (!blows.length) continue;
            struck++;
            const plain = blows.reduce((sum, b) => sum + (b.kind === 'damage' && !b.crit ? b.amount : 0), 0);
            if (danger.hits[k] < blows.length || plain > danger.dmg[k])
              wrong.push(`${seed} floor ${floor} round ${round} at ${at.x},${at.y}: ${blows.length} blows (${plain}) vs ${danger.hits[k]} (${danger.dmg[k]})`);
          }
        }
    expect(wrong).toEqual([]);
    expect(checked).toBeGreaterThan(500);
    expect(struck).toBeGreaterThan(50);
  });

  it('marks the tiles next to a monster and leaves far ones alone', () => {
    const s = scene('7', 0, 0, 1);
    // One monster alone on the floor, so plenty of tiles are out of its reach.
    s.enemies = [s.enemies.find((x) => x.role !== 'guardian')!];
    const danger = dangerMap(s, 0);
    const next = tilesNear(s, 1);
    // No monster reaches further than walk + range (≤ 7 tiles).
    const far = tilesNear(s, 40).filter((t) => distToEnemy(t, s.enemies[0]) > 8);
    expect(next.length).toBeGreaterThan(0);
    expect(far.length).toBeGreaterThan(0);
    expect(next.every((t) => danger.hits[idx(t.x, t.y)] > 0)).toBe(true);
    expect(far.every((t) => danger.hits[idx(t.x, t.y)] === 0)).toBe(true);
  });

  it('skips monsters the player has not seen and stunned ones', () => {
    const s = scene('7', 0, 0, 1);
    expect(dangerMap(s, 0, () => false).hits.every((h) => h === 0)).toBe(true);
    const stunned = cloneState(s);
    for (const e of stunned.enemies) e.stunned = 1;
    expect(dangerMap(stunned, 0).hits.every((h) => h === 0)).toBe(true);
  });

  it('warns about a guardian signature move only on its round', () => {
    for (let floor = 0; floor < MAX_FLOORS; floor++) {
      const quiet = dangerMap(scene('7', 0, floor, 1), 0);
      const loud = dangerMap(scene('7', 0, floor, 6), 0);
      const count = (h: Uint8Array) => h.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
      expect(count(loud.hits)).toBeGreaterThanOrEqual(count(quiet.hits));
    }
  });
});
