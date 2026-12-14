//! A whole floor — rooms, tiles, monsters and loot: `generateFloor` of
//! `dungeonGen.ts`. As in `layout`, the order of the RNG draws is load-bearing.

use crate::layout::{build_layout, Layout, Pos, BOARD_SIZE, DIRS, INNER, PITCH, TILES};
use crate::list::List;
use crate::rng::{fold_seed, Rng};
use crate::stats::{enemy_stats, EnemyKind, EnemyRole, Item, Relic, Stats, Theme, RELICS};

const MAX_ATTEMPTS: u32 = 400;
const BOSS_SIZE: i32 = 3;
/// Floor tiles across a 2x2 room (two cells and the wall between them).
const BIG: i32 = INNER * 2 + 1;

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub enum Tile {
    #[default]
    Wall,
    Floor,
    Trap,
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub enum RoomKind {
    Start,
    Boss,
    #[default]
    Monster,
    Treasure,
    Elite,
}

#[derive(Clone, Copy, Default)]
pub struct Room {
    pub kind: RoomKind,
    pub cells: List<Pos, 4>,
    /// Doors to cross from the start room.
    pub depth: i32,
    /// How many rooms this one opens onto.
    links: u32,
    group: usize,
}

#[derive(Clone, Copy, Default)]
pub struct Enemy {
    pub kind: EnemyKind,
    pub role: EnemyRole,
    /// Top-left tile for the 3x3 guardian.
    pub pos: Pos,
    pub size: i32,
    pub stats: Stats,
}

#[derive(Clone, Copy, Default)]
pub struct Chest {
    pub pos: Pos,
    pub item: Item,
}

#[derive(Clone, Copy, Default)]
pub struct Loot {
    pub pos: Pos,
    pub item: Item,
    pub pedestal: bool,
}

pub struct Floor {
    pub theme: Theme,
    /// Row-major, `y * BOARD_SIZE + x`.
    pub tiles: [Tile; TILES],
    /// Room id per tile, `-1` for walls and doorways.
    pub room_of: [i8; TILES],
    /// Room 0 is always the guardian's lair.
    pub rooms: List<Room, 32>,
    pub doors: List<Pos, 96>,
    pub rocks: List<Pos, 32>,
    pub spawns: [Pos; 4],
    pub stairs_at: Pos,
    pub enemies: List<Enemy, 64>,
    pub chests: List<Chest, 16>,
    pub loot: List<Loot, 16>,
}

pub(crate) fn idx(p: Pos) -> usize {
    (p.y * BOARD_SIZE + p.x) as usize
}

fn cell_origin(c: Pos) -> Pos {
    Pos::new(c.x * PITCH + 1, c.y * PITCH + 1)
}

fn top_left(cells: &[Pos]) -> Pos {
    let x = cells.iter().map(|c| c.x).min().unwrap_or(0);
    let y = cells.iter().map(|c| c.y).min().unwrap_or(0);
    Pos::new(x, y)
}

fn interior(c: Pos) -> impl Iterator<Item = Pos> {
    let o = cell_origin(c);
    (0..INNER).flat_map(move |dy| (0..INNER).map(move |dx| Pos::new(o.x + dx, o.y + dy)))
}

fn corners(c: Pos) -> [Pos; 4] {
    let o = cell_origin(c);
    let e = INNER - 1;
    [
        o,
        Pos::new(o.x + e, o.y),
        Pos::new(o.x, o.y + e),
        Pos::new(o.x + e, o.y + e),
    ]
}

fn centre_of(c: Pos) -> Pos {
    let o = cell_origin(c);
    Pos::new(o.x + INNER / 2, o.y + INNER / 2)
}

/// Doorway tile in the middle of the wall shared by two adjacent cells.
fn door_between(a: Pos, b: Pos) -> Pos {
    let mid = INNER / 2 + 1;
    if a.y == b.y {
        Pos::new(a.x.max(b.x) * PITCH, a.y * PITCH + mid)
    } else {
        Pos::new(a.x * PITCH + mid, a.y.max(b.y) * PITCH)
    }
}

/// RNG stream of one floor, decorrelated from the other floors and from combat.
fn floor_rng(seed: u64, floor: u32, floors: u32) -> Rng {
    Rng::new(
        fold_seed(seed) ^ (floor + 1).wrapping_mul(0x9e37_79b1) ^ floors.wrapping_mul(0x85eb_ca6b),
    )
}

/// Relics on a floor's pedestals: a seed-wide shuffle, so floors rarely repeat.
fn relic_of_floor(seed: u64, floor: u32, i: usize) -> Relic {
    let mut order = RELICS;
    Rng::new(fold_seed(seed) ^ 0x5eed_1e55).shuffle(&mut order);
    order[(floor as usize * 3 + i) % order.len()]
}

/// Which tiles already hold something.
struct Board {
    floor: Floor,
    blocked: [bool; TILES],
}

impl Board {
    fn take(&mut self, p: Pos) {
        self.blocked[idx(p)] = true;
    }

    fn free(&self, p: Pos) -> bool {
        self.floor.tiles[idx(p)] == Tile::Floor && !self.blocked[idx(p)]
    }

    /// Cell corners stay off the door-to-door lanes, so obstacles there never
    /// wall a room off.
    fn free_corners(&self, room: usize) -> List<Pos, 16> {
        let mut out = List::new();
        for &c in self.floor.rooms[room].cells.iter() {
            for p in corners(c) {
                if self.free(p) {
                    out.push(p);
                }
            }
        }
        out
    }

    fn free_tiles(&self, room: usize) -> List<Pos, 36> {
        let mut out = List::new();
        for &c in self.floor.rooms[room].cells.iter() {
            for p in interior(c) {
                if self.free(p) {
                    out.push(p);
                }
            }
        }
        out
    }

    fn rooms_of(&self, kinds: &[RoomKind]) -> List<usize, 32> {
        let mut out = List::new();
        for (id, room) in self.floor.rooms.iter().enumerate() {
            if kinds.contains(&room.kind) {
                out.push(id);
            }
        }
        out
    }

    fn spawn(&mut self, kind: EnemyKind, role: EnemyRole, pos: Pos, floor: u32, floors: u32) {
        let stats = enemy_stats(kind, role, floor, floors);
        self.floor.enemies.push(Enemy {
            kind,
            role,
            pos,
            size: 1,
            stats,
        });
        self.take(pos);
    }
}

/// Turns the layout's groups into numbered rooms; `false` if one is unreachable.
fn add_rooms(layout: &Layout, out: &mut Floor) -> bool {
    let count = layout.groups.len();
    let mut links = [0u64; 32];
    for &(a, b) in layout.doors.sorted().iter() {
        let (Some(ga), Some(gb)) = (layout.group_at(a), layout.group_at(b)) else {
            continue;
        };
        if ga != gb {
            links[ga] |= 1 << gb;
            links[gb] |= 1 << ga;
        }
    }

    let Some(start) = layout.group_at(layout.start) else {
        return false;
    };
    let mut depth = [-1i32; 32];
    depth[start] = 0;
    let mut bfs: List<usize, 32> = List::new();
    bfs.push(start);
    let mut qi = 0;
    while qi < bfs.len() {
        let from = bfs[qi];
        for n in 0..count {
            if links[from] >> n & 1 == 1 && depth[n] < 0 {
                depth[n] = depth[from] + 1;
                bfs.push(n);
            }
        }
        qi += 1;
    }
    if bfs.len() != count {
        return false;
    }

    // Room ids: the guardian's lair is always room 0 (renderers rely on it).
    let others = (0..count).filter(|&g| g != layout.boss_group);
    for g in core::iter::once(layout.boss_group).chain(others) {
        let kind = if g == layout.boss_group {
            RoomKind::Boss
        } else if g == start {
            RoomKind::Start
        } else {
            RoomKind::Monster
        };
        out.rooms.push(Room {
            kind,
            cells: layout.groups[g].cells,
            depth: depth[g],
            links: links[g].count_ones(),
            group: g,
        });
    }
    true
}

/// Dead ends become treasure rooms, the antechamber (and the big hall deeper
/// down) become champion lairs. `false` if there are not enough dead ends.
fn assign_kinds(rng: &mut Rng, layout: &Layout, out: &mut Floor, floor: u32, attempt: u32) -> bool {
    let mut dead_ends: List<usize, 32> = List::new();
    for (id, r) in out.rooms.iter().enumerate() {
        if r.kind == RoomKind::Monster
            && r.cells.len() == 1
            && r.links == 1
            && r.group != layout.antechamber
        {
            dead_ends.push(id);
        }
    }
    dead_ends.sort_unstable_by_key(|&id| (-out.rooms[id].depth, id));
    if dead_ends.len() < if attempt < 200 { 2 } else { 1 } {
        return false;
    }
    let want = if floor >= 2 { 3 } else { 2 };
    // not always the very deepest ones
    let span = dead_ends.len().min(want + 1);
    rng.shuffle(&mut dead_ends[..span]);
    for &id in dead_ends.iter().take(span.min(want)) {
        out.rooms[id].kind = RoomKind::Treasure;
    }

    // Champions guard from the second floor on.
    for r in out.rooms.iter_mut() {
        let ante = r.group == layout.antechamber && floor >= 1;
        let big = Some(r.group) == layout.big_group && floor >= 2;
        if (ante || big) && r.kind == RoomKind::Monster {
            r.kind = RoomKind::Elite;
        }
    }
    true
}

fn carve_tiles(layout: &Layout, out: &mut Floor) {
    fn set(out: &mut Floor, p: Pos, room: usize) {
        out.tiles[idx(p)] = Tile::Floor;
        out.room_of[idx(p)] = room as i8;
    }
    for id in 0..out.rooms.len() {
        let cells = out.rooms[id].cells;
        for &c in cells.iter() {
            for t in interior(c) {
                set(out, t, id);
            }
        }
        if cells.len() == 4 {
            // square halls are one open space (inner walls removed)
            let o = cell_origin(top_left(&cells));
            for y in o.y..o.y + BIG {
                for x in o.x..o.x + BIG {
                    set(out, Pos::new(x, y), id);
                }
            }
        } else if cells.len() == 2 {
            let (a, b) = (cells[0], cells[1]);
            for i in 1..=INNER {
                let t = if a.y == b.y {
                    Pos::new(a.x.max(b.x) * PITCH, a.y * PITCH + i)
                } else {
                    Pos::new(a.x * PITCH + i, a.y.max(b.y) * PITCH)
                };
                set(out, t, id);
            }
        }
    }
    for &(a, b) in layout.doors.sorted().iter() {
        if layout.group_at(a) == layout.group_at(b) {
            continue;
        }
        let d = door_between(a, b);
        out.tiles[idx(d)] = Tile::Floor;
        out.doors.push(d);
    }
}

fn place_monsters(rng: &mut Rng, board: &mut Board, fights: &[usize], floor: u32, floors: u32) {
    let roster = board.floor.theme.roster();
    let max_depth = board.floor.rooms.iter().map(|r| r.depth).max().unwrap_or(0);
    let mut roster_at = 0;
    for &id in fights {
        let room = board.floor.rooms[id];
        let near = room.depth <= 1;
        if !near && room.kind == RoomKind::Monster && rng.chance(12, 100) {
            continue;
        }
        // p = 0.25 + 0.45 * depth / max_depth + 0.06 * floor
        let den = max_depth.max(1) as u32;
        let p = (25 + 6 * floor) * den + 45 * room.depth as u32;
        let mut n =
            1 + usize::from(!near && rng.chance(p, 100 * den)) + usize::from(room.cells.len() >= 2);
        if room.kind == RoomKind::Elite {
            n = (n - 1).max(1);
        }
        for _ in 0..n {
            let Some(spot) = rng.pick(&board.free_tiles(id)) else {
                break;
            };
            // the theme's roster comes first, then random picks from it
            let kind = if roster_at < roster.len() {
                roster_at += 1;
                roster[roster_at - 1]
            } else {
                roster[rng.below(roster.len())]
            };
            board.spawn(kind, EnemyRole::Normal, spot, floor, floors);
        }
    }
}

/// One chest per treasure room, the rest in fight rooms (deepest first).
fn place_chests(rng: &mut Rng, board: &mut Board, fights: &[usize], floor: u32) {
    const EXTRA: [Item; 6] = [
        Item::Fury,
        Item::Stone,
        Item::Bomb,
        Item::Haste,
        Item::Gem,
        Item::Potion,
    ];
    let tier = (1 + floor / 2).min(3) as u8;
    let mut items: List<Item, 16> = List::new();
    for item in [
        Item::Potion,
        Item::Potion,
        Item::Weapon(tier),
        Item::Armor(tier),
    ] {
        items.push(item);
    }
    let extras = 2 + floor / 2 + rng.int(0, 1) as u32;
    for _ in 0..extras {
        items.push(EXTRA[rng.below(EXTRA.len())]);
    }
    rng.shuffle(&mut items);

    let add = |board: &mut Board, items: &mut List<Item, 16>, pos: Pos| {
        if let Some(item) = items.shift() {
            board.floor.chests.push(Chest { pos, item });
            board.take(pos);
        }
    };
    for &id in board.rooms_of(&[RoomKind::Treasure]).iter() {
        if let Some(spot) = rng.pick(&board.free_corners(id)) {
            add(board, &mut items, spot);
        }
    }
    let mut order: List<usize, 32> = List::new();
    for &id in fights {
        order.push(id);
    }
    rng.shuffle(&mut order);
    // stable insertion sort, deepest first (JavaScript's sort is stable)
    for i in 1..order.len() {
        let mut j = i;
        while j > 0 && board.floor.rooms[order[j - 1]].depth < board.floor.rooms[order[j]].depth {
            order.swap(j - 1, j);
            j -= 1;
        }
    }
    let mut i = 0;
    while !items.is_empty() && i < order.len() * 2 {
        if let Some(spot) = rng.pick(&board.free_corners(order[i % order.len()])) {
            add(board, &mut items, spot);
        }
        i += 1;
    }
}

/// Every walkable tile must be reachable from the start (guardian and chests block).
fn is_connected(floor: &Floor, boss: Pos) -> bool {
    let mut solid = [false; TILES];
    for dy in 0..BOSS_SIZE {
        for dx in 0..BOSS_SIZE {
            solid[idx(boss.plus(Pos::new(dx, dy)))] = true;
        }
    }
    for c in floor.chests.iter() {
        solid[idx(c.pos)] = true;
    }
    let walkable = (0..TILES)
        .filter(|&i| floor.tiles[i] != Tile::Wall && !solid[i])
        .count();

    let mut seen = [false; TILES];
    let mut queue = [0u16; TILES];
    let from = idx(floor.spawns[0]);
    queue[0] = from as u16;
    seen[from] = true;
    let (mut head, mut tail) = (0, 1);
    while head < tail {
        let cur = i32::from(queue[head]);
        head += 1;
        let p = Pos::new(cur % BOARD_SIZE, cur / BOARD_SIZE);
        for d in DIRS {
            let n = p.plus(d);
            if n.x < 0 || n.y < 0 || n.x >= BOARD_SIZE || n.y >= BOARD_SIZE {
                continue;
            }
            let ni = idx(n);
            if seen[ni] || floor.tiles[ni] == Tile::Wall || solid[ni] {
                continue;
            }
            seen[ni] = true;
            queue[tail] = ni as u16;
            tail += 1;
        }
    }
    tail == walkable
}

/// One attempt at filling a layout; `None` when the result is not playable.
fn populate(
    rng: &mut Rng,
    layout: &Layout,
    seed: u64,
    floor: u32,
    floors: u32,
    attempt: u32,
) -> Option<Floor> {
    let mut out = Floor {
        theme: Theme::of(floor, floors),
        tiles: [Tile::Wall; TILES],
        room_of: [-1; TILES],
        rooms: List::new(),
        doors: List::new(),
        rocks: List::new(),
        spawns: [Pos::default(); 4],
        stairs_at: Pos::default(),
        enemies: List::new(),
        chests: List::new(),
        loot: List::new(),
    };
    if !add_rooms(layout, &mut out) || !assign_kinds(rng, layout, &mut out, floor, attempt) {
        return None;
    }
    carve_tiles(layout, &mut out);

    let mut board = Board {
        floor: out,
        blocked: [false; TILES],
    };

    // The party starts together, on the corners of the start room.
    let start = board.rooms_of(&[RoomKind::Start]);
    let start_cell = board.floor.rooms[*start.first()?].cells[0];
    board.floor.spawns = corners(start_cell);
    for p in board.floor.spawns {
        board.take(p);
    }
    board.take(centre_of(start_cell));

    // Guardian arena: braziers on its corners, the guardian in the middle.
    let a0 = cell_origin(top_left(&board.floor.rooms[0].cells));
    let boss = a0.plus(Pos::new((BIG - BOSS_SIZE) / 2, (BIG - BOSS_SIZE) / 2));
    for off in [
        Pos::new(0, 0),
        Pos::new(BIG - 1, 0),
        Pos::new(0, BIG - 1),
        Pos::new(BIG - 1, BIG - 1),
    ] {
        let p = a0.plus(off);
        board.floor.tiles[idx(p)] = Tile::Wall;
        board.floor.rocks.push(p);
    }
    for dy in 0..BOSS_SIZE {
        for dx in 0..BOSS_SIZE {
            board.take(boss.plus(Pos::new(dx, dy)));
        }
    }

    let fights = board.rooms_of(&[RoomKind::Monster, RoomKind::Elite]);
    if fights.len() < 3 {
        return None;
    }

    // Boulders in some fight rooms.
    for &id in fights.iter() {
        if !rng.chance(35, 100) {
            continue;
        }
        let Some(spot) = rng.pick(&board.free_corners(id)) else {
            continue;
        };
        board.floor.tiles[idx(spot)] = Tile::Wall;
        board.take(spot);
        board.floor.rocks.push(spot);
    }

    // Treasure rooms: a relic on a pedestal in the middle.
    for (i, &id) in board.rooms_of(&[RoomKind::Treasure]).iter().enumerate() {
        let altar = centre_of(board.floor.rooms[id].cells[0]);
        board.floor.loot.push(Loot {
            pos: altar,
            item: Item::Relic(relic_of_floor(seed, floor, i)),
            pedestal: true,
        });
        board.take(altar);
    }

    // Champions (mini-bosses).
    for &id in board.rooms_of(&[RoomKind::Elite]).iter() {
        let spot = rng.pick(&board.free_tiles(id))?;
        let kind = board.floor.theme.champion();
        board.spawn(kind, EnemyRole::Champion, spot, floor, floors);
    }

    place_monsters(rng, &mut board, &fights, floor, floors);
    place_chests(rng, &mut board, &fights, floor);

    // Spike traps on free corners of fight rooms.
    for _ in 0..3 + floor {
        let room = rng.pick(&fights)?;
        let Some(spot) = rng.pick(&board.free_corners(room)) else {
            continue;
        };
        board.floor.tiles[idx(spot)] = Tile::Trap;
        board.take(spot);
    }

    if !is_connected(&board.floor, boss) {
        return None;
    }

    let kind = board.floor.theme.guardian();
    board.floor.enemies.push(Enemy {
        kind,
        role: EnemyRole::Guardian,
        pos: boss,
        size: BOSS_SIZE,
        stats: enemy_stats(kind, EnemyRole::Guardian, floor, floors),
    });
    board.floor.stairs_at = boss.plus(Pos::new(1, 1));
    Some(board.floor)
}

/// The floor `floor` (0-based) of a `floors`-deep raid. `None` would mean no
/// attempt produced a playable floor, which the TypeScript engine treats as a bug.
pub fn generate_floor(seed: u64, floor: u32, floors: u32) -> Option<Floor> {
    let mut rng = floor_rng(seed, floor, floors);
    for attempt in 0..MAX_ATTEMPTS {
        let Some(layout) = build_layout(&mut rng, floor, attempt) else {
            continue;
        };
        if let Some(out) = populate(&mut rng, &layout, seed, floor, floors, attempt) {
            return Some(out);
        }
    }
    None
}
