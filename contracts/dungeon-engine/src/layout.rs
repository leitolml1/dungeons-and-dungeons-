//! Room cells and doors of a floor: `buildLayout` of `dungeonGen.ts`.
//!
//! The order of every RNG draw and of every iteration is part of the contract
//! with the TypeScript engine: changing either builds a different dungeon.

use crate::list::List;
use crate::rng::Rng;

/// Room-grid dungeon: GRID x GRID cells of INNER² floor plus 1-tile walls.
pub(crate) const GRID: i32 = 7;
pub(crate) const INNER: i32 = 3;
pub(crate) const PITCH: i32 = INNER + 1;
pub const BOARD_SIZE: i32 = GRID * PITCH + 1;
pub const TILES: usize = (BOARD_SIZE * BOARD_SIZE) as usize;

const CELLS: usize = (GRID * GRID) as usize;
const MAX_GROUPS: usize = 32;

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub struct Pos {
    pub x: i32,
    pub y: i32,
}

impl Pos {
    pub(crate) const fn new(x: i32, y: i32) -> Self {
        Self { x, y }
    }

    pub(crate) fn plus(self, d: Pos) -> Self {
        Self::new(self.x + d.x, self.y + d.y)
    }

    fn in_grid(self) -> bool {
        self.x >= 0 && self.y >= 0 && self.x < GRID && self.y < GRID
    }

    /// Cell number on the room grid.
    fn key(self) -> usize {
        (self.y * GRID + self.x) as usize
    }

    fn of_key(k: usize) -> Self {
        Self::new(k as i32 % GRID, k as i32 / GRID)
    }
}

pub(crate) const DIRS: [Pos; 4] = [
    Pos::new(1, 0),
    Pos::new(-1, 0),
    Pos::new(0, 1),
    Pos::new(0, -1),
];

fn square(tl: Pos) -> [Pos; 4] {
    [
        tl,
        tl.plus(Pos::new(1, 0)),
        tl.plus(Pos::new(0, 1)),
        tl.plus(Pos::new(1, 1)),
    ]
}

/// Doors between adjacent cells, one bit per cell for its right and lower wall.
#[derive(Clone, Copy, Default)]
pub(crate) struct Doors {
    right: u64,
    down: u64,
}

impl Doors {
    fn has(&self, a: Pos, b: Pos) -> bool {
        let (lo, hi) = ordered(a.key(), b.key());
        let mask = if hi - lo == 1 { self.right } else { self.down };
        mask >> lo & 1 == 1
    }

    fn add(&mut self, a: Pos, b: Pos) {
        let (lo, hi) = ordered(a.key(), b.key());
        if hi - lo == 1 {
            self.right |= 1 << lo;
        } else {
            self.down |= 1 << lo;
        }
    }

    fn count(&self) -> u32 {
        self.right.count_ones() + self.down.count_ones()
    }

    /// Every door, in the order JavaScript sorts the strings `"a|b"`.
    pub(crate) fn sorted(&self) -> List<(Pos, Pos), 96> {
        let mut pairs: List<(u32, u8, u8), 96> = List::new();
        for lo in 0..CELLS {
            for (mask, step) in [(self.right, 1), (self.down, GRID as usize)] {
                if mask >> lo & 1 == 1 {
                    let hi = lo + step;
                    pairs.push((sort_key(lo, hi), lo as u8, hi as u8));
                }
            }
        }
        pairs.sort_unstable();
        let mut out = List::new();
        for &(_, a, b) in pairs.iter() {
            out.push((Pos::of_key(a.into()), Pos::of_key(b.into())));
        }
        out
    }
}

fn ordered(a: usize, b: usize) -> (usize, usize) {
    if a < b {
        (a, b)
    } else {
        (b, a)
    }
}

/// Lexicographic rank of `"lo|hi"`. `|` sorts after every digit, so a shorter
/// first number goes last among its prefix, while the string end makes a
/// shorter second number go first.
fn sort_key(lo: usize, hi: usize) -> u32 {
    let digits = |n: usize, missing: u32| -> (u32, u32) {
        if n < 10 {
            (n as u32 + 1, missing)
        } else {
            (n as u32 / 10 + 1, n as u32 % 10 + 1)
        }
    };
    let (a0, a1) = digits(lo, 11);
    let (b0, b1) = digits(hi, 0);
    a0 << 24 | a1 << 16 | b0 << 8 | b1
}

/// The cells of one room.
#[derive(Clone, Copy, Default)]
pub(crate) struct Group {
    pub cells: List<Pos, 4>,
}

pub(crate) struct Layout {
    pub start: Pos,
    /// Cell number → group id (the cells of one room share it).
    group_of: [u8; CELLS],
    pub groups: List<Group, MAX_GROUPS>,
    pub doors: Doors,
    pub boss_group: usize,
    pub big_group: Option<usize>,
    /// Group right in front of the lair's door.
    pub antechamber: usize,
}

const NO_GROUP: u8 = u8::MAX;

impl Layout {
    pub(crate) fn group_at(&self, c: Pos) -> Option<usize> {
        let g = self.group_of[c.key()];
        (g != NO_GROUP).then_some(g.into())
    }

    fn new_group(&mut self, cells: &[Pos]) -> usize {
        let id = self.groups.len();
        let mut group = Group::default();
        for &c in cells {
            group.cells.push(c);
            self.group_of[c.key()] = id as u8;
        }
        self.groups.push(group);
        id
    }
}

fn has(mask: u64, c: Pos) -> bool {
    mask >> c.key() & 1 == 1
}

/// The cells of a bit mask, in ascending order.
fn cells_of(mask: u64) -> impl Iterator<Item = Pos> {
    (0..CELLS)
        .filter(move |k| mask >> k & 1 == 1)
        .map(Pos::of_key)
}

struct Growth {
    start: Pos,
    occ: u64,
    doors: Doors,
    /// Door distance from the start, `-1` for empty cells.
    depth: [i32; CELLS],
}

/// Breadth-first growth with the "touches a single room" rule.
fn grow(rng: &mut Rng, start: Pos, target: u32) -> Option<Growth> {
    let mut g = Growth {
        start,
        occ: 1 << start.key(),
        doors: Doors::default(),
        depth: [-1; CELLS],
    };
    g.depth[start.key()] = 0;

    let mut queue: List<Pos, CELLS> = List::new();
    queue.push(start);
    let mut qi = 0;
    while qi < queue.len() && g.occ.count_ones() < target {
        let cell = queue[qi];
        let mut dirs = DIRS;
        rng.shuffle(&mut dirs);
        for d in dirs {
            if g.occ.count_ones() >= target {
                break;
            }
            let n = cell.plus(d);
            if !n.in_grid() || has(g.occ, n) || occupied_around(g.occ, n) > 1 {
                continue;
            }
            // the start always opens at least two ways; everywhere else it's a coin flip
            if !(qi == 0 && g.doors.count() < 2) && rng.chance(1, 2) {
                continue;
            }
            g.occ |= 1 << n.key();
            g.depth[n.key()] = g.depth[cell.key()] + 1;
            g.doors.add(cell, n);
            queue.push(n);
        }
        qi += 1;
    }
    (g.occ.count_ones() >= target).then_some(g)
}

fn occupied_around(occ: u64, c: Pos) -> usize {
    DIRS.iter()
        .filter(|&&d| c.plus(d).in_grid() && has(occ, c.plus(d)))
        .count()
}

struct Lair {
    tl: Pos,
    via: Pos,
    door: Pos,
}

/// A free 2x2 block touching a single room, as deep as possible.
fn find_lair(rng: &mut Rng, g: &Growth, min_depth: i32) -> Option<Lair> {
    let mut best: Option<((i32, u32), Lair)> = None;
    for y in 0..GRID - 1 {
        for x in 0..GRID - 1 {
            let block = square(Pos::new(x, y));
            if block.iter().any(|&c| has(g.occ, c)) {
                continue;
            }
            let mut touching = 0;
            let mut found = (Pos::default(), Pos::default());
            for c in block {
                for d in DIRS {
                    let n = c.plus(d);
                    if n.in_grid() && has(g.occ, n) {
                        if touching == 0 {
                            found = (n, c);
                        }
                        touching += 1;
                    }
                }
            }
            if touching != 1 {
                continue;
            }
            let (via, door) = found;
            if via == g.start {
                continue;
            }
            let dep = g.depth[via.key()];
            if dep + 1 < min_depth {
                continue;
            }
            // far dead ends first; the random fraction breaks ties
            let dead_end = DIRS
                .iter()
                .filter(|&&d| via.plus(d).in_grid() && g.doors.has(via, via.plus(d)))
                .count()
                == 1;
            let score = (dep * 10 + if dead_end { 5 } else { 0 }, rng.next_u32());
            if best.as_ref().is_none_or(|(s, _)| score > *s) {
                let tl = Pos::new(x, y);
                best = Some((score, Lair { tl, via, door }));
            }
        }
    }
    best.map(|(_, lair)| lair)
}

/// One room may swell into a big 2x2 hall (a free square around a non-start cell).
fn swell(rng: &mut Rng, floor: u32, via: Pos, g: &mut Growth, layout: &mut Layout) {
    if !rng.chance(55 + 8 * floor, 100) {
        return;
    }
    let mut options: List<(Pos, Pos), 196> = List::new();
    for c in cells_of(g.occ) {
        if c == g.start || c == via {
            continue;
        }
        for off in [
            Pos::new(0, 0),
            Pos::new(-1, 0),
            Pos::new(0, -1),
            Pos::new(-1, -1),
        ] {
            let tl = c.plus(off);
            let blk = square(tl);
            if !blk.iter().all(|b| b.in_grid()) || blk.iter().any(|&b| layout.group_at(b).is_some())
            {
                continue;
            }
            let extra = || blk.iter().copied().filter(|&b| b != c);
            if extra().any(|b| has(g.occ, b)) {
                continue;
            }
            // the new cells may only touch the room that swells
            let ok = extra().all(|b| {
                DIRS.iter().all(|&d| {
                    let n = b.plus(d);
                    !n.in_grid()
                        || blk.contains(&n)
                        || (!has(g.occ, n) && layout.group_at(n).is_none())
                })
            });
            if ok {
                options.push((tl, c));
            }
        }
    }
    if options.is_empty() {
        return;
    }
    let Some((tl, core)) = rng.pick(&options) else {
        return;
    };
    let blk = square(tl);
    for b in blk {
        g.occ |= 1 << b.key();
        g.depth[b.key()] = g.depth[core.key()];
    }
    layout.big_group = Some(layout.new_group(&blk));
}

/// Extra doors close a few loops (never into the lair: it has one way in).
fn add_loops(rng: &mut Rng, g: &mut Growth, layout: &Layout) {
    for c in cells_of(g.occ) {
        for d in [DIRS[0], DIRS[2]] {
            let n = c.plus(d);
            if !n.in_grid() || !has(g.occ, n) || g.doors.has(c, n) {
                continue;
            }
            if layout.group_at(c).is_some() && layout.group_at(c) == layout.group_at(n) {
                continue;
            }
            if rng.chance(12, 100) {
                g.doors.add(c, n);
            }
        }
    }
}

/// Some connected cells fuse into long halls (never the start, lair or antechamber).
fn fuse_halls(rng: &mut Rng, via: Pos, g: &Growth, layout: &mut Layout) {
    for &(a, b) in g.doors.sorted().iter() {
        let taken = [a, b]
            .iter()
            .any(|&c| layout.group_at(c).is_some() || c == g.start || c == via);
        if taken || !rng.chance(3, 10) {
            continue;
        }
        layout.new_group(&[a, b]);
    }
    // Every remaining cell is a room of its own.
    for c in cells_of(g.occ) {
        if layout.group_at(c).is_none() {
            layout.new_group(&[c]);
        }
    }
}

/// `None` when the attempt misses its targets; later attempts relax them, so a
/// floor is always produced.
pub(crate) fn build_layout(rng: &mut Rng, floor: u32, attempt: u32) -> Option<Layout> {
    let relax = (attempt / 100) as i32;
    // Deeper floors sprawl more.
    let rooms = (10 + floor as i32 * 2 + rng.int(0, 2)).min(17);
    let target = (rooms - relax * 2).max(7) as u32;
    let min_boss_depth = (3 + (floor as i32).min(2) - relax).max(2);

    let x = rng.int(1, GRID - 2);
    let start = Pos::new(x, rng.int(1, GRID - 2));
    let mut g = grow(rng, start, target)?;

    let lair = find_lair(rng, &g, min_boss_depth)?;
    // Early attempts insist on the lair hanging off (nearly) the deepest branch.
    let deepest = g.depth.iter().copied().max().unwrap_or(0);
    if attempt < 250 && g.depth[lair.via.key()] < deepest - 1 {
        return None;
    }

    let mut layout = Layout {
        start,
        group_of: [NO_GROUP; CELLS],
        groups: List::new(),
        doors: Doors::default(),
        boss_group: 0,
        big_group: None,
        antechamber: 0,
    };
    layout.boss_group = layout.new_group(&square(lair.tl));
    g.doors.add(lair.via, lair.door);

    swell(rng, floor, lair.via, &mut g, &mut layout);
    add_loops(rng, &mut g, &layout);
    fuse_halls(rng, lair.via, &g, &mut layout);

    layout.doors = g.doors;
    layout.antechamber = layout.group_at(lair.via)?;
    Some(layout)
}
