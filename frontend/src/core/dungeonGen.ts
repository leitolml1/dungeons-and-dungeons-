/**
 * Deterministic roguelike floor generator ("Isaac-style" room growth).
 *
 * A raid is 1..5 floors deep. Every floor is grown on a 7x7 grid of room
 * cells from the on-chain seed + the floor number — no AI, no templates:
 *
 * 1. The party's start room sits on a random cell. Rooms grow outward from it
 *    breadth-first: each neighbour is added on a coin flip, and only when it
 *    would touch a single existing room. That classic rule yields branching,
 *    tree-like floors full of corridors and dead ends — a new shape each time.
 * 2. The guardian's lair (a 2x2 arena) is bolted onto the dead end that is the
 *    FARTHEST from the start (in doors), behind a single door: you have to
 *    find it. Its antechamber hosts a champion from the second floor on.
 * 3. Other dead ends become treasure rooms (a relic on a pedestal + a chest).
 *    One room may swell into a big 2x2 hall, some neighbours fuse into long
 *    halls and a few extra doors make loops.
 * 4. Monsters, chests and spike traps are scattered over the remaining rooms;
 *    deeper rooms (more doors away from the start) hold more of them.
 *
 * Every hero starts in the same room, so the race is fair however the floor
 * turns out. Pure function of (seed, floor, floors): every client — and the
 * on-chain replay check — builds exactly the same floors.
 */
import { RELICS, THEMES, enemyStats, floorTheme, gearOf, gearTier, hasChampions } from './classes';
import { Rng, foldSeed, type SeedLike } from './prng';
import {
  BOARD_SIZE,
  ROOM_GRID,
  ROOM_INNER,
  ROOM_PITCH,
  type ChestState,
  type ConsumableKind,
  type DungeonMap,
  type EnemyKind,
  type EnemyRole,
  type EnemyState,
  type ItemKind,
  type LootState,
  type RelicKind,
  type Room,
  type RoomKind,
  type TileType,
  type Vec2,
} from './types';

const MAX_ATTEMPTS = 400;
const BOSS_SIZE = 3;
/** Floor tiles across a 2x2 room (two cells + the wall between them). */
const BIG = ROOM_INNER * 2 + 1;

export const idx = (x: number, y: number, w = BOARD_SIZE) => y * w + x;
export const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < BOARD_SIZE && y < BOARD_SIZE;

const CELL_DIRS: Vec2[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

const ck = (c: Vec2) => c.y * ROOM_GRID + c.x;
const fromCk = (k: number): Vec2 => ({ x: k % ROOM_GRID, y: Math.floor(k / ROOM_GRID) });
const pairKey = (a: Vec2, b: Vec2) => (ck(a) < ck(b) ? `${ck(a)}|${ck(b)}` : `${ck(b)}|${ck(a)}`);
const splitPair = (key: string): [Vec2, Vec2] => {
  const [a, b] = key.split('|').map((v) => fromCk(Number(v)));
  return [a, b];
};
const inGrid = (c: Vec2) => c.x >= 0 && c.y >= 0 && c.x < ROOM_GRID && c.y < ROOM_GRID;
const plus = (c: Vec2, d: Vec2): Vec2 => ({ x: c.x + d.x, y: c.y + d.y });
const square = (tl: Vec2): Vec2[] => [tl, plus(tl, { x: 1, y: 0 }), plus(tl, { x: 0, y: 1 }), plus(tl, { x: 1, y: 1 })];
const topLeft = (cells: Vec2[]) => ({ x: Math.min(...cells.map((c) => c.x)), y: Math.min(...cells.map((c) => c.y)) });

/** Top-left floor tile of a room cell. */
export const cellOrigin = (c: Vec2): Vec2 => ({ x: c.x * ROOM_PITCH + 1, y: c.y * ROOM_PITCH + 1 });
/** Which room-grid cell a tile belongs to (walls round down). */
export const tileCell = (p: Vec2): Vec2 => ({
  x: Math.min(ROOM_GRID - 1, Math.floor(p.x / ROOM_PITCH)),
  y: Math.min(ROOM_GRID - 1, Math.floor(p.y / ROOM_PITCH)),
});

function interior(c: Vec2): Vec2[] {
  const o = cellOrigin(c);
  const out: Vec2[] = [];
  for (let dy = 0; dy < ROOM_INNER; dy++) for (let dx = 0; dx < ROOM_INNER; dx++) out.push({ x: o.x + dx, y: o.y + dy });
  return out;
}

function corners(c: Vec2): Vec2[] {
  const o = cellOrigin(c);
  const e = ROOM_INNER - 1;
  return [
    { x: o.x, y: o.y },
    { x: o.x + e, y: o.y },
    { x: o.x, y: o.y + e },
    { x: o.x + e, y: o.y + e },
  ];
}

const centreOf = (c: Vec2): Vec2 => {
  const o = cellOrigin(c);
  const m = Math.floor(ROOM_INNER / 2);
  return { x: o.x + m, y: o.y + m };
};

/** Doorway tile in the middle of the wall shared by two adjacent cells. */
function doorBetween(a: Vec2, b: Vec2): Vec2 {
  const mid = Math.floor(ROOM_INNER / 2) + 1;
  if (a.y === b.y) return { x: Math.max(a.x, b.x) * ROOM_PITCH, y: a.y * ROOM_PITCH + mid };
  return { x: a.x * ROOM_PITCH + mid, y: Math.max(a.y, b.y) * ROOM_PITCH };
}

/** Whole wall segment shared by two adjacent cells (removed when they fuse). */
function wallBetween(a: Vec2, b: Vec2): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 1; i <= ROOM_INNER; i++) {
    if (a.y === b.y) out.push({ x: Math.max(a.x, b.x) * ROOM_PITCH, y: a.y * ROOM_PITCH + i });
    else out.push({ x: a.x * ROOM_PITCH + i, y: Math.max(a.y, b.y) * ROOM_PITCH });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Layout (room cells + doors)
// ---------------------------------------------------------------------------

interface Layout {
  start: Vec2;
  /** cell → group id (the cells of one room share it). */
  group: Map<number, number>;
  /** Cells of every group, by id. */
  groups: Vec2[][];
  doors: Set<string>;
  bossGroup: number;
  bigGroup: number;
  /** Group right in front of the lair's door. */
  antechamber: number;
}

/** Rooms on a floor (cells, without the guardian's lair): deeper floors sprawl more. */
const roomTarget = (floor: number, rng: Rng) => Math.min(17, 10 + floor * 2 + rng.int(0, 2));

function buildLayout(rng: Rng, floor: number, attempt: number): Layout | null {
  // Late attempts relax the targets, so a floor is always produced.
  const relax = Math.floor(attempt / 100);
  const target = Math.max(7, roomTarget(floor, rng) - relax * 2);
  const minBossDepth = Math.max(2, 3 + Math.min(2, floor) - relax);

  const start = { x: rng.int(1, ROOM_GRID - 2), y: rng.int(1, ROOM_GRID - 2) };
  const occ = new Set<number>([ck(start)]);
  const parent = new Map<number, number>();
  const doors = new Set<string>();
  const occupiedAround = (c: Vec2) =>
    CELL_DIRS.filter((d) => {
      const n = plus(c, d);
      return inGrid(n) && occ.has(ck(n));
    }).length;

  // 1. Breadth-first growth with the "touches a single room" rule.
  const queue: Vec2[] = [start];
  for (let qi = 0; qi < queue.length && occ.size < target; qi++) {
    const cell = queue[qi];
    for (const d of rng.shuffle([...CELL_DIRS])) {
      if (occ.size >= target) break;
      const n = plus(cell, d);
      if (!inGrid(n) || occ.has(ck(n)) || occupiedAround(n) > 1) continue;
      // the start always opens at least two ways; everywhere else it's a coin flip
      if (!(qi === 0 && doors.size < 2) && rng.chance(0.5)) continue;
      occ.add(ck(n));
      parent.set(ck(n), ck(cell));
      doors.add(pairKey(cell, n));
      queue.push(n);
    }
  }
  if (occ.size < target) return null;

  // Door distance of every cell from the start (on the growth tree).
  const depth = new Map<number, number>([[ck(start), 0]]);
  for (const c of queue) if (parent.has(ck(c))) depth.set(ck(c), depth.get(parent.get(ck(c))!)! + 1);
  const treeDegree = (k: number) => CELL_DIRS.filter((d) => doors.has(pairKey(fromCk(k), plus(fromCk(k), d)))).length;

  // 2. Guardian lair: a free 2x2 block touching a single room, as deep as possible.
  let best: { tl: Vec2; via: Vec2; door: Vec2; score: number } | null = null;
  for (let y = 0; y < ROOM_GRID - 1; y++) {
    for (let x = 0; x < ROOM_GRID - 1; x++) {
      const block = square({ x, y });
      if (block.some((c) => occ.has(ck(c)))) continue;
      const touching: { via: Vec2; door: Vec2 }[] = [];
      for (const c of block)
        for (const d of CELL_DIRS) {
          const n = plus(c, d);
          if (inGrid(n) && occ.has(ck(n))) touching.push({ via: n, door: c });
        }
      if (touching.length !== 1) continue;
      const { via, door } = touching[0];
      if (ck(via) === ck(start)) continue;
      const dep = depth.get(ck(via))!;
      if (dep + 1 < minBossDepth) continue;
      // far dead ends first; the random fraction breaks ties
      const score = dep * 10 + (treeDegree(ck(via)) === 1 ? 5 : 0) + rng.next();
      if (!best || score > best.score) best = { tl: { x, y }, via, door, score };
    }
  }
  if (!best) return null;
  // Early attempts insist on the lair hanging off (nearly) the deepest branch.
  const deepest = Math.max(...depth.values());
  if (attempt < 250 && depth.get(ck(best.via))! < deepest - 1) return null;
  const via = best.via;

  const group = new Map<number, number>();
  const groups: Vec2[][] = [];
  const newGroup = (cells: Vec2[]) => {
    const id = groups.length;
    groups.push(cells);
    for (const c of cells) group.set(ck(c), id);
    return id;
  };
  const bossGroup = newGroup(square(best.tl));
  doors.add(pairKey(via, best.door));

  // 3a. One room may swell into a big 2x2 hall (a free square around a non-start cell).
  let bigGroup = -1;
  if (rng.chance(0.55 + floor * 0.08)) {
    const options: { blk: Vec2[]; core: number }[] = [];
    for (const k of [...occ].sort((a, b) => a - b)) {
      if (k === ck(start) || k === ck(via)) continue;
      const c = fromCk(k);
      for (const off of [
        { x: 0, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: -1 },
        { x: -1, y: -1 },
      ]) {
        const blk = square(plus(c, off));
        if (!blk.every(inGrid) || blk.some((b) => group.has(ck(b)))) continue;
        const extra = blk.filter((b) => ck(b) !== k);
        if (extra.some((b) => occ.has(ck(b)))) continue;
        // the new cells may only touch the room that swells
        const inBlk = (n: Vec2) => blk.some((q) => ck(q) === ck(n));
        const ok = extra.every((b) =>
          CELL_DIRS.every((d) => {
            const n = plus(b, d);
            return !inGrid(n) || inBlk(n) || (!occ.has(ck(n)) && !group.has(ck(n)));
          }),
        );
        if (ok) options.push({ blk, core: k });
      }
    }
    if (options.length) {
      const { blk, core } = rng.pick(options);
      for (const b of blk) {
        occ.add(ck(b));
        depth.set(ck(b), depth.get(core)!);
      }
      bigGroup = newGroup(blk);
    }
  }

  // 3b. Extra doors close a few loops (never into the lair: it has one way in).
  for (const k of [...occ].sort((a, b) => a - b)) {
    const c = fromCk(k);
    for (const d of [CELL_DIRS[0], CELL_DIRS[2]]) {
      const n = plus(c, d);
      if (!inGrid(n) || !occ.has(ck(n)) || doors.has(pairKey(c, n))) continue;
      if (group.has(k) && group.get(k) === group.get(ck(n))) continue;
      if (rng.chance(0.12)) doors.add(pairKey(c, n));
    }
  }

  // 3c. Some connected cells fuse into long halls (never the start, lair or antechamber).
  for (const key of [...doors].sort()) {
    const [a, b] = splitPair(key);
    if ([a, b].some((c) => group.has(ck(c)) || ck(c) === ck(start) || ck(c) === ck(via))) continue;
    if (!rng.chance(0.3)) continue;
    newGroup([a, b]);
  }
  // Every remaining cell is a room of its own.
  for (const k of [...occ].sort((a, b) => a - b)) if (!group.has(k)) newGroup([fromCk(k)]);

  return { start, group, groups, doors, bossGroup, bigGroup, antechamber: group.get(ck(via))! };
}

// ---------------------------------------------------------------------------
// Floor
// ---------------------------------------------------------------------------

/** RNG stream of one floor: decorrelated from the other floors and from combat rolls. */
function floorRng(seed: SeedLike, floor: number, floors: number): Rng {
  const s = (foldSeed(seed) ^ Math.imul(floor + 1, 0x9e3779b1) ^ Math.imul(floors, 0x85ebca6b)) >>> 0;
  return new Rng(s, true);
}

/** Relics offered on a floor's pedestals: a seed-wide shuffle, so floors rarely repeat. */
export function relicsOfFloor(seed: SeedLike, floor: number, count: number): RelicKind[] {
  const order = new Rng((foldSeed(seed) ^ 0x5eed1e55) >>> 0, true).shuffle([...RELICS]);
  return Array.from({ length: count }, (_, i) => order[(floor * 3 + i) % order.length]);
}

export function generateFloor(seed: SeedLike, floor = 0, floors = 1): DungeonMap {
  const rng = floorRng(seed, floor, floors);
  const theme = floorTheme(floor, floors);
  const def = THEMES[theme];
  const tag = `f${floor}`;
  const tier = gearTier(floor);
  const champions = hasChampions(floor);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const layout = buildLayout(rng, floor, attempt);
    if (!layout) continue;
    const { start, group, groups, doors, bossGroup, bigGroup, antechamber } = layout;

    // ---- room graph ----
    const links = new Map<number, Set<number>>();
    const link = (a: number, b: number) => {
      if (!links.has(a)) links.set(a, new Set());
      links.get(a)!.add(b);
    };
    for (const key of doors) {
      const [a, b] = splitPair(key);
      const ga = group.get(ck(a))!;
      const gb = group.get(ck(b))!;
      if (ga === gb) continue;
      link(ga, gb);
      link(gb, ga);
    }
    const startGroup = group.get(ck(start))!;
    const gDepth = new Map<number, number>([[startGroup, 0]]);
    const bfs = [startGroup];
    for (let qi = 0; qi < bfs.length; qi++)
      for (const n of [...(links.get(bfs[qi]) ?? [])].sort((a, b) => a - b))
        if (!gDepth.has(n)) {
          gDepth.set(n, gDepth.get(bfs[qi])! + 1);
          bfs.push(n);
        }
    if (gDepth.size !== groups.length) continue;

    // Room ids: the guardian's lair is always room 0 (renderers rely on it).
    const order = [bossGroup, ...groups.map((_, i) => i).filter((i) => i !== bossGroup)];
    const roomOfGroup = new Map<number, number>();
    const rooms: Room[] = order.map((gi, id) => {
      roomOfGroup.set(gi, id);
      const kind: RoomKind = gi === bossGroup ? 'boss' : gi === startGroup ? 'start' : 'monster';
      return { id, kind, cells: groups[gi].map((c) => ({ ...c })), depth: gDepth.get(gi)! };
    });
    const doorsOf = (r: Room) => links.get(order[r.id])?.size ?? 0;

    // Treasure rooms: dead ends, 2 on the first floors and 3 deeper down.
    const deadEnds = rooms
      .filter((r) => r.kind === 'monster' && r.cells.length === 1 && doorsOf(r) === 1 && order[r.id] !== antechamber)
      .sort((a, b) => b.depth - a.depth || a.id - b.id);
    const wantTreasure = floor >= 2 ? 3 : 2;
    if (deadEnds.length < (attempt < 200 ? 2 : 1)) continue;
    // not always the very deepest ones
    for (const r of rng.shuffle(deadEnds.slice(0, wantTreasure + 1)).slice(0, wantTreasure)) r.kind = 'treasure';
    // Champion lairs: the antechamber (and the big hall from the third floor on).
    const ante = rooms[roomOfGroup.get(antechamber)!];
    if (champions && ante.kind === 'monster') ante.kind = 'elite';
    const big = bigGroup >= 0 ? rooms[roomOfGroup.get(bigGroup)!] : null;
    if (big && champions && floor >= 2 && big.kind === 'monster') big.kind = 'elite';

    // ---- tiles ----
    const tiles: TileType[] = new Array(BOARD_SIZE * BOARD_SIZE).fill('wall');
    const roomOf: number[] = new Array(BOARD_SIZE * BOARD_SIZE).fill(-1);
    const setFloor = (t: Vec2, room: number) => {
      tiles[idx(t.x, t.y)] = 'floor';
      roomOf[idx(t.x, t.y)] = room;
    };
    for (const room of rooms) {
      for (const cell of room.cells) for (const t of interior(cell)) setFloor(t, room.id);
      if (room.cells.length === 4) {
        // square halls are one open space (inner walls removed)
        const o = cellOrigin(topLeft(room.cells));
        for (let y = o.y; y < o.y + BIG; y++) for (let x = o.x; x < o.x + BIG; x++) setFloor({ x, y }, room.id);
      } else if (room.cells.length === 2) {
        for (const t of wallBetween(room.cells[0], room.cells[1])) setFloor(t, room.id);
      }
    }
    const doorTiles: Vec2[] = [];
    for (const key of [...doors].sort()) {
      const [a, b] = splitPair(key);
      if (group.get(ck(a)) === group.get(ck(b))) continue;
      const d = doorBetween(a, b);
      tiles[idx(d.x, d.y)] = 'floor';
      doorTiles.push(d);
    }

    // ---- decoration & content ----
    const blocked = new Set<number>(); // tiles already holding something
    const take = (p: Vec2) => blocked.add(idx(p.x, p.y));
    const free = (p: Vec2) => tiles[idx(p.x, p.y)] === 'floor' && !blocked.has(idx(p.x, p.y));
    // cell corners stay off the door-to-door lanes: obstacles there never wall a room off
    const freeCorners = (room: Room) => room.cells.flatMap(corners).filter(free);
    const freeTiles = (room: Room) => room.cells.flatMap(interior).filter(free);

    // The party starts together, on the corners of the start room.
    const startRoom = rooms.find((r) => r.kind === 'start')!;
    const spawns = corners(startRoom.cells[0]);
    spawns.forEach(take);
    take(centreOf(startRoom.cells[0]));

    // Guardian arena: braziers on its corners, the guardian in the middle.
    const a0 = cellOrigin(topLeft(rooms[0].cells));
    const bossPos = { x: a0.x + (BIG - BOSS_SIZE) / 2, y: a0.y + (BIG - BOSS_SIZE) / 2 };
    const rocks: Vec2[] = [];
    for (const p of [
      { x: a0.x, y: a0.y },
      { x: a0.x + BIG - 1, y: a0.y },
      { x: a0.x, y: a0.y + BIG - 1 },
      { x: a0.x + BIG - 1, y: a0.y + BIG - 1 },
    ]) {
      tiles[idx(p.x, p.y)] = 'wall';
      rocks.push(p);
    }
    for (let dy = 0; dy < BOSS_SIZE; dy++) for (let dx = 0; dx < BOSS_SIZE; dx++) take({ x: bossPos.x + dx, y: bossPos.y + dy });

    const fightRooms = rooms.filter((r) => r.kind === 'monster' || r.kind === 'elite');
    if (fightRooms.length < 3) continue;

    // Boulders in some fight rooms.
    for (const room of fightRooms) {
      if (!rng.chance(0.35)) continue;
      const spot = rng.pick(freeCorners(room));
      if (!spot) continue;
      tiles[idx(spot.x, spot.y)] = 'wall';
      take(spot);
      rocks.push(spot);
    }

    const enemies: EnemyState[] = [];
    const chests: ChestState[] = [];
    const loot: LootState[] = [];
    const spawnEnemy = (kind: EnemyKind, role: EnemyRole, pos: Vec2) => {
      const st = enemyStats(kind, role, floor, floors);
      enemies.push({ id: `${tag}e${enemies.length}`, kind, role, pos, size: 1, ...st, maxHp: st.hp, stunned: 0, alive: true });
      take(pos);
    };

    // Treasure rooms: a relic on a pedestal in the middle.
    const treasures = rooms.filter((r) => r.kind === 'treasure');
    const relics = relicsOfFloor(seed, floor, treasures.length);
    treasures.forEach((room, i) => {
      const altar = centreOf(room.cells[0]);
      loot.push({ id: `${tag}l${loot.length}`, pos: altar, item: relics[i], taken: false, pedestal: true });
      take(altar);
    });

    // Champions (mini-bosses).
    let ok = true;
    if (champions) {
      for (const room of rooms.filter((r) => r.kind === 'elite')) {
        const spot = rng.pick(freeTiles(room));
        if (!spot) {
          ok = false;
          break;
        }
        spawnEnemy(def.champion, 'champion', spot);
      }
    }
    if (!ok) continue;

    // Monsters: deeper rooms are busier, rooms next to the start stay light, a few are quiet.
    const maxDepth = Math.max(...rooms.map((r) => r.depth));
    let rosterAt = 0;
    for (const room of fightRooms) {
      const near = room.depth <= 1;
      if (!near && room.kind === 'monster' && rng.chance(0.12)) continue;
      const deep = room.depth / Math.max(1, maxDepth);
      let n = 1 + (!near && rng.chance(0.25 + deep * 0.45 + floor * 0.06) ? 1 : 0) + (room.cells.length >= 2 ? 1 : 0);
      if (room.kind === 'elite') n = Math.max(1, n - 1);
      for (let i = 0; i < n; i++) {
        const spot = rng.pick(freeTiles(room));
        if (!spot) break;
        // the theme's roster comes first, then random picks from it
        const kind = rosterAt < def.roster.length ? def.roster[rosterAt++] : rng.pick(def.roster);
        spawnEnemy(kind, 'normal', spot);
      }
    }

    // Chests: one per treasure room, the rest in fight rooms (deepest first).
    const extra = (): ItemKind => rng.pick<ConsumableKind | 'gem'>(['fury', 'stone', 'bomb', 'haste', 'gem', 'potion']);
    const items: ItemKind[] = rng.shuffle([
      'potion',
      'potion',
      gearOf('weapon', tier),
      gearOf('armor', tier),
      ...Array.from({ length: 2 + Math.floor(floor / 2) + rng.int(0, 1) }, extra),
    ]);
    for (const room of treasures) {
      const spot = rng.pick(freeCorners(room));
      if (!spot || !items.length) continue;
      chests.push({ id: `${tag}c${chests.length}`, pos: spot, item: items.shift()!, opened: false });
      take(spot);
    }
    const chestRooms = rng.shuffle([...fightRooms]).sort((a, b) => b.depth - a.depth);
    for (let i = 0; items.length && i < chestRooms.length * 2; i++) {
      const spot = rng.pick(freeCorners(chestRooms[i % chestRooms.length]));
      if (!spot) continue;
      chests.push({ id: `${tag}c${chests.length}`, pos: spot, item: items.shift()!, opened: false });
      take(spot);
    }

    // Spike traps on free corners of fight rooms.
    for (let t = 0; t < 3 + floor; t++) {
      const spot = rng.pick(freeCorners(rng.pick(fightRooms)));
      if (!spot) continue;
      tiles[idx(spot.x, spot.y)] = 'trap';
      take(spot);
    }

    // Connectivity: every walkable tile reachable from the start (guardian + chests block).
    const solid = new Set<number>();
    for (let dy = 0; dy < BOSS_SIZE; dy++) for (let dx = 0; dx < BOSS_SIZE; dx++) solid.add(idx(bossPos.x + dx, bossPos.y + dy));
    for (const c of chests) solid.add(idx(c.pos.x, c.pos.y));
    const walkable = tiles.filter((t, i) => t !== 'wall' && !solid.has(i)).length;
    if (countReachable(tiles, solid, spawns[0]) !== walkable) continue;

    const st = enemyStats(def.guardian, 'guardian', floor, floors);
    enemies.push({
      id: `${tag}g`,
      kind: def.guardian,
      role: 'guardian',
      pos: { ...bossPos },
      size: BOSS_SIZE,
      ...st,
      maxHp: st.hp,
      stunned: 0,
      alive: true,
    });

    return {
      floor,
      floors,
      theme,
      width: BOARD_SIZE,
      height: BOARD_SIZE,
      tiles,
      roomOf,
      rooms,
      doors: doorTiles,
      rocks,
      spawns,
      stairsAt: { x: bossPos.x + 1, y: bossPos.y + 1 },
      enemies,
      chests,
      loot,
    };
  }
  throw new Error('dungeonGen: could not build a valid floor');
}

/** One-floor raid (the classic quick match). */
export const generateDungeon = (seed: SeedLike) => generateFloor(seed, 0, 1);

// Floors are pure functions of their inputs: cache them (the bot's look-ahead
// may step onto the stairs hundreds of times per decision).
const floorCache = new Map<string, DungeonMap>();
export function getFloor(seed: SeedLike, floor: number, floors: number): DungeonMap {
  const key = `${String(seed)}|${floor}|${floors}`;
  let map = floorCache.get(key);
  if (!map) {
    map = generateFloor(seed, floor, floors);
    if (floorCache.size > 24) floorCache.delete(floorCache.keys().next().value!);
    floorCache.set(key, map);
  }
  return map;
}

/** BFS over non-wall tiles; returns the number of reachable cells. */
function countReachable(tiles: TileType[], blocked: Set<number>, from: Vec2): number {
  const seen = new Uint8Array(BOARD_SIZE * BOARD_SIZE);
  const queue: number[] = [idx(from.x, from.y)];
  seen[queue[0]] = 1;
  let count = 0;
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    count++;
    const x = cur % BOARD_SIZE;
    const y = Math.floor(cur / BOARD_SIZE);
    for (const d of CELL_DIRS) {
      const nx = x + d.x;
      const ny = y + d.y;
      if (!inBounds(nx, ny)) continue;
      const ni = idx(nx, ny);
      if (seen[ni] || tiles[ni] === 'wall' || blocked.has(ni)) continue;
      seen[ni] = 1;
      queue.push(ni);
    }
  }
  return count;
}

/** Stable fingerprint of a map — handy to prove two clients agree. */
export function mapFingerprint(map: DungeonMap): string {
  const parts = [
    `${map.floor}/${map.floors}/${map.theme}`,
    map.tiles.map((t) => (t === 'wall' ? '#' : t === 'trap' ? '^' : '.')).join(''),
    map.enemies.map((e) => `${e.kind[0]}${e.role[0]}${e.pos.x},${e.pos.y}`).join('|'),
    map.chests.map((c) => `${c.item}@${c.pos.x},${c.pos.y}`).join('|'),
    map.loot.map((l) => `${l.item}@${l.pos.x},${l.pos.y}`).join('|'),
  ];
  return parts.join('/');
}

/** ASCII rendering (debugging / tests). */
export function renderAscii(map: DungeonMap): string {
  const rows: string[] = [];
  for (let y = 0; y < map.height; y++) {
    let row = '';
    for (let x = 0; x < map.width; x++) {
      const i = idx(x, y);
      const e = map.enemies.find((en) => x >= en.pos.x && x < en.pos.x + en.size && y >= en.pos.y && y < en.pos.y + en.size);
      const c = map.chests.find((ch) => ch.pos.x === x && ch.pos.y === y);
      const l = map.loot.find((it) => it.pos.x === x && it.pos.y === y);
      const s = map.spawns.findIndex((sp) => sp.x === x && sp.y === y);
      row +=
        s >= 0
          ? String(s + 1)
          : e
            ? e.role === 'guardian'
              ? 'B'
              : e.role === 'champion'
                ? 'C'
                : e.kind[0]
            : c
              ? '$'
              : l
                ? '*'
                : map.tiles[i] === 'wall'
                  ? '█'
                  : map.tiles[i] === 'trap'
                    ? '^'
                    : '·';
    }
    rows.push(row);
  }
  return rows.join('\n');
}
