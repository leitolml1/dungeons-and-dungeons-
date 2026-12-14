/**
 * Canonical text forms of the engine's output, shared by the two sides of the
 * parity lock: the fixtures under `contracts/dungeon-engine/tests/fixtures`
 * are written from here, `parity.test.ts` checks the TypeScript engine still
 * matches them and the Rust port's `tests/parity.rs` checks the same files.
 */
import { chooseBotAction } from './botAI';
import { RELICS, enemyStats } from './classes';
import { applyAction, createGame, finalStandings, legalActions, toHex } from './combatEngine';
import { generateFloor } from './dungeonGen';
import { HEADER_BYTES, encodeLog, readAction } from './log';
import { Rng } from './prng';
import { MAX_FLOORS, type ClassId, type EnemyKind, type EnemyRole, type GameState, type LoggedAction, type PlayerSetup, type Vec2 } from './types';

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

// ---------------------------------------------------------------------------
// Whole matches
// ---------------------------------------------------------------------------

/** Everything about a state that can change who wins. */
export function digest(s: GameState): string {
  const relics = (held: string[]) => RELICS.reduce((mask, r, i) => (held.includes(r) ? mask | (1 << i) : mask), 0);
  const heroes = s.players.map((p) =>
    [at(p.pos), p.hp, p.maxHp, p.atk, p.def, p.mov, p.level, p.xp, p.score, p.ap, p.cooldown, +p.dead, p.defBonus,
      +p.fortunePending, +p.fortuneActive, p.weapon, p.armor, relics(p.relics), p.belt.join('+'), p.fury, p.stone, p.frozen, p.deaths].join(','),
  );
  return [
    [s.floor, s.round, s.current, +(s.phase === 'over'), s.rng].join(','),
    heroes.join(' '),
    s.enemies.map((e) => `${e.id},${at(e.pos)},${e.hp},${e.stunned},${+e.alive}`).join(' '),
    s.chests.map((c) => `${c.item},${at(c.pos)},${+c.opened}`).join(' '),
    s.loot.map((l) => `${l.item},${at(l.pos)},${+l.taken}`).join(' '),
    s.stairs ? at(s.stairs) : '-',
  ].join('\n');
}

/** `[seed, floors, classes, random share]`: bots, with some random moves to reach odd paths. */
const MATCHES: [bigint, number, ClassId[], number][] = [
  [1n, 1, [0], 0],
  [42n, 1, [1, 2], 0],
  [0xfedcba9876543210n, 3, [3, 0], 0],
  [99n, 3, [2, 1, 3], 10],
  [123456789n, 5, [0, 1, 2, 3], 0],
  [2024n, 5, [3, 2], 15],
  [5n, 2, [0, 1, 2, 3], 60],
  [11n, 4, [1, 3], 40],
  [777n, 5, [2, 0, 3], 25],
];

const setupsOf = (classes: ClassId[]): PlayerSetup[] => classes.map((classId, i) => ({ id: `p${i}`, name: `p${i}`, classId, isBot: true }));
const shortHash = (s: GameState) => fnv1a64(digest(s)).slice(0, 8);
const scoresOf = (s: GameState) =>
  finalStandings(s)
    .sort((a, b) => a.idx - b.idx)
    .map((st) => st.finalScore)
    .join(',');

/** Plays every match and writes its log, a hash per action and the final scores. */
export function matchFixture(matches: typeof MATCHES = MATCHES): string {
  const blocks = matches.map(([seed, floors, classes, random]) => {
    const dice = new Rng(Number(seed & 0xffffn));
    let state = createGame(seed, setupsOf(classes), floors);
    const log: LoggedAction[] = [];
    const hashes: string[] = [];
    while (state.phase === 'playing') {
      const options = legalActions(state).filter((a) => a.type !== 'end');
      const wild = random > 0 && options.length > 0 && dice.int(1, 100) <= random;
      const action = wild ? dice.pick(options) : chooseBotAction(state);
      log.push({ p: state.current, a: action });
      state = applyAction(state, action).state;
      hashes.push(shortHash(state));
    }
    const data = encodeLog(seed, log, floors);
    return [`m ${seed} ${floors} ${classes.join(',')} ${toHex(data)}`, `s ${hashes.join(' ')}`, `f ${scoresOf(state)}`].join('\n');
  });
  return `${blocks.join('\n')}\n`;
}

/** Replays a fixture's logs; returns the same text if the engine still agrees. */
export function replayFixture(fixture: string): string {
  const lines = fixture.trim().split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i += 3) {
    const [, seed, floors, classes, hex] = lines[i].split(' ');
    const data = Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16));
    let state = createGame(seed, setupsOf(classes.split(',').map(Number) as ClassId[]), Number(floors));
    const hashes: string[] = [];
    for (let cursor = HEADER_BYTES; cursor < data.length; ) {
      const { entry, next } = readAction(data, cursor, state.floor);
      state = applyAction(state, entry.a).state;
      hashes.push(shortHash(state));
      cursor = next;
    }
    out.push(lines[i], `s ${hashes.join(' ')}`, `f ${scoresOf(state)}`);
  }
  return `${out.join('\n')}\n`;
}
