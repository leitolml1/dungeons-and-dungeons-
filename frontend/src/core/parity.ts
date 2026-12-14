/**
 * Canonical text forms of the engine's output, shared by the two sides of the
 * parity lock: the fixtures under `contracts/dungeon-engine/tests/fixtures`
 * are written from here, `parity.test.ts` checks the TypeScript engine still
 * matches them and the Rust port's `tests/parity.rs` checks the same files.
 */
import { enemyStats } from './classes';
import { generateFloor } from './dungeonGen';
import { MAX_FLOORS, type EnemyKind, type EnemyRole, type Vec2 } from './types';

const ROOM_CHARS = '0123456789abcdefghijklmnopqrstuv';
const TILE_CHARS = { wall: '#', floor: '.', trap: '^' } as const;
/** Seeds with a full text dump (readable diffs) and how many only get a hash. */
const SAMPLE_SEEDS = [1n, 42n, 0xfedcba9876543210n];
export const HASHED_SEEDS = 300;

const at = (p: Vec2) => `${p.x},${p.y}`;

export function dumpFloor(seed: bigint, floor: number, floors: number): string {
  const m = generateFloor(seed, floor, floors);
  return [
    m.theme,
    m.tiles.map((t) => TILE_CHARS[t]).join(''),
    m.roomOf.map((r) => (r < 0 ? '-' : ROOM_CHARS[r])).join(''),
    m.rooms.map((r) => `${r.kind}:${r.depth}:${r.cells.map(at).join(';')}`).join(' '),
    m.doors.map(at).join(' '),
    m.rocks.map(at).join(' '),
    m.spawns.map(at).join(' '),
    at(m.stairsAt),
    m.enemies.map((e) => `${e.kind},${e.role},${at(e.pos)},${e.size},${e.hp},${e.atk},${e.def},${e.mov},${e.range},${e.aggro}`).join(' '),
    m.chests.map((c) => `${c.item},${at(c.pos)}`).join(' '),
    m.loot.map((l) => `${l.item},${at(l.pos)},${l.pedestal ? 1 : 0}`).join(' '),
  ].join('\n');
}

/** FNV-1a 64 of an ASCII string. */
export function fnv1a64(text: string): string {
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++) h = BigInt.asUintN(64, (h ^ BigInt(text.charCodeAt(i))) * 0x100000001b3n);
  return h.toString(16).padStart(16, '0');
}

/** A spread of u64 seeds: the edges first, then golden-ratio steps. */
export function fixtureSeed(i: number): bigint {
  const edges = [0n, 1n, 0xffffffffn, 0x100000000n, 0xffffffffffffffffn];
  return i < edges.length ? edges[i] : BigInt.asUintN(64, BigInt(i) * 0x9e3779b97f4a7c15n);
}

function* everyFloor() {
  for (let floors = 1; floors <= MAX_FLOORS; floors++) for (let floor = 0; floor < floors; floor++) yield [floor, floors] as const;
}

/** One `seed floors floor hash` line per floor of every hashed seed. */
export function hashFixture(seeds = HASHED_SEEDS): string {
  const lines: string[] = [];
  for (let i = 0; i < seeds; i++) {
    const seed = fixtureSeed(i);
    for (const [floor, floors] of everyFloor()) lines.push(`${seed} ${floors} ${floor} ${fnv1a64(dumpFloor(seed, floor, floors))}`);
  }
  return `${lines.join('\n')}\n`;
}

export function sampleFixture(): string {
  const cases: string[] = [];
  for (const seed of SAMPLE_SEEDS) {
    for (let floor = 0; floor < MAX_FLOORS; floor++) cases.push(`== ${seed} ${MAX_FLOORS} ${floor}\n${dumpFloor(seed, floor, MAX_FLOORS)}`);
    cases.push(`== ${seed} 1 0\n${dumpFloor(seed, 0, 1)}`);
  }
  return `${cases.join('\n')}\n`;
}

export function statsFixture(): string {
  const minions: EnemyKind[] = ['skeleton', 'goblin', 'slime', 'imp', 'wraith', 'spiderling'];
  const guardians: EnemyKind[] = ['knight', 'spider', 'golem', 'wyrm', 'lich'];
  const lines: string[] = [];
  const add = (kind: EnemyKind, role: EnemyRole) => {
    for (const [floor, floors] of everyFloor()) {
      const s = enemyStats(kind, role, floor, floors);
      lines.push(`${kind} ${role} ${floor} ${floors} ${s.hp} ${s.atk} ${s.def} ${s.mov} ${s.range} ${s.aggro}`);
    }
  };
  for (const kind of minions) for (const role of ['normal', 'champion', 'summon'] as const) add(kind, role);
  for (const kind of guardians) add(kind, 'guardian');
  return `${lines.join('\n')}\n`;
}
