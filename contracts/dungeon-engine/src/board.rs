//! Read-only board questions: occupancy, reach and paths (`queries.ts`).

use crate::floor::{idx, Tile};
use crate::game::{Foe, Game};
use crate::layout::{Pos, BOARD_SIZE, DIRS, TILES};
use crate::list::List;

pub(crate) const FREE: u8 = 0;
const WALL: u8 = 1;
const FOE: u8 = 2;
const CHEST: u8 = 3;
const HERO: u8 = 4;

/// Longest walk of one Move action: a hero's movement never exceeds this.
pub(crate) type Path = List<Pos, 16>;

pub(crate) type Occupancy = [u8; TILES];

/// The part of the occupancy grid that only changes with the floor.
pub(crate) fn walls_of(tiles: &[Tile; TILES]) -> Occupancy {
    tiles.map(|t| if t == Tile::Wall { WALL } else { FREE })
}

pub(crate) fn in_bounds(p: Pos) -> bool {
    p.x >= 0 && p.y >= 0 && p.x < BOARD_SIZE && p.y < BOARD_SIZE
}

pub(crate) fn manhattan(a: Pos, b: Pos) -> i32 {
    (a.x - b.x).abs() + (a.y - b.y).abs()
}

pub(crate) fn chebyshev(a: Pos, b: Pos) -> i32 {
    (a.x - b.x).abs().max((a.y - b.y).abs())
}

fn at(index: usize) -> Pos {
    Pos::new(index as i32 % BOARD_SIZE, index as i32 / BOARD_SIZE)
}

/// The tiles under a monster's footprint.
pub(crate) fn footprint(e: &Foe) -> impl Iterator<Item = Pos> + Clone {
    let (pos, size) = (e.pos, e.size);
    (0..size).flat_map(move |dy| (0..size).map(move |dx| pos.plus(Pos::new(dx, dy))))
}

pub(crate) fn distance_to(p: Pos, e: &Foe, metric: fn(Pos, Pos) -> i32) -> i32 {
    footprint(e).map(|t| metric(p, t)).min().unwrap_or(i32::MAX)
}

impl Game {
    /// Walk-blocking grid.
    pub(crate) fn occupancy(&self) -> Occupancy {
        let mut g = self.walls;
        for e in self.foes.iter().filter(|e| e.alive) {
            for t in footprint(e) {
                g[idx(t)] = FOE;
            }
        }
        for c in self.chests.iter().filter(|c| !c.opened) {
            g[idx(c.pos)] = CHEST;
        }
        for p in self.heroes.iter().filter(|p| p.alive()) {
            g[idx(p.pos)] = HERO;
        }
        g
    }

    /// True when one of `targets` is at most `range` steps from `from` over
    /// non-wall tiles, so ranged attacks never pass through walls.
    pub(crate) fn in_reach(
        &self,
        from: Pos,
        targets: impl Iterator<Item = Pos> + Clone,
        range: i32,
    ) -> bool {
        if targets.clone().any(|t| manhattan(from, t) <= 1) {
            return true;
        }
        if !targets.clone().any(|t| manhattan(from, t) <= range) {
            return false;
        }
        let mut seen = [false; TILES];
        let mut queue = [0u16; TILES];
        seen[idx(from)] = true;
        queue[0] = idx(from) as u16;
        let (mut head, mut tail) = (0, 1);
        for _ in 0..range {
            let layer = tail;
            while head < layer {
                let cur = at(queue[head].into());
                head += 1;
                for d in DIRS {
                    let n = cur.plus(d);
                    if !in_bounds(n) {
                        continue;
                    }
                    if targets.clone().any(|t| t == n) {
                        return true;
                    }
                    let k = idx(n);
                    if seen[k] || self.tiles[k] == Tile::Wall {
                        continue;
                    }
                    seen[k] = true;
                    queue[tail] = k as u16;
                    tail += 1;
                }
            }
        }
        false
    }

    /// The route of a Move action to `to`, or `None` if it is out of reach:
    /// shortest, preferring the one that crosses fewer traps.
    pub(crate) fn walk(&self, hero: usize, to: Pos) -> Option<Path> {
        let p = self.heroes[hero];
        if p.dead || !in_bounds(to) {
            return None;
        }
        let occ = self.occupancy();
        let start = idx(p.pos);
        let goal = idx(to);
        // -1 unreached; steps from the start otherwise.
        let mut dist = [-1i8; TILES];
        let mut traps = [0u8; TILES];
        let mut parent = [0u16; TILES];
        let mut queue = [0u16; TILES];
        dist[start] = 0;
        queue[0] = start as u16;
        let (mut head, mut tail) = (0, 1);
        for step in 1..=p.mov as i8 {
            let layer = tail;
            while head < layer {
                let cur = usize::from(queue[head]);
                head += 1;
                for d in DIRS {
                    let n = at(cur).plus(d);
                    if !in_bounds(n) || occ[idx(n)] != FREE {
                        continue;
                    }
                    let k = idx(n);
                    let t = traps[cur] + u8::from(self.tiles[k] == Tile::Trap);
                    if dist[k] == -1 {
                        dist[k] = step;
                        traps[k] = t;
                        parent[k] = cur as u16;
                        queue[tail] = k as u16;
                        tail += 1;
                    } else if dist[k] == step && t < traps[k] {
                        traps[k] = t;
                        parent[k] = cur as u16;
                    }
                }
            }
        }
        if dist[goal] <= 0 {
            return None;
        }
        let mut path = Path::new();
        let mut k = goal;
        while k != start {
            path.push(at(k));
            k = usize::from(parent[k]);
        }
        path.reverse();
        Some(path)
    }

    /// Steps of a monster towards the closest tile next to a live hero, only if
    /// it can walk there within its aggro range.
    pub(crate) fn hunt(&self, foe: usize) -> Option<List<Pos, 32>> {
        let e = self.foes[foe];
        let mut targets: List<Pos, 4> = List::new();
        for p in self.heroes.iter() {
            if p.alive() && manhattan(p.pos, e.pos) <= e.aggro + 1 {
                targets.push(p.pos);
            }
        }
        if targets.is_empty() {
            return None;
        }
        let is_goal = |n: Pos| targets.iter().any(|&t| manhattan(t, n) == 1);
        let mut path = List::new();
        if is_goal(e.pos) {
            return Some(path);
        }
        let occ = self.occupancy();
        let start = idx(e.pos);
        let mut prev = [u16::MAX; TILES];
        let mut depth = [0u8; TILES];
        let mut queue = [0u16; TILES];
        prev[start] = start as u16;
        queue[0] = start as u16;
        let (mut head, mut tail) = (0, 1);
        while head < tail {
            let cur = usize::from(queue[head]);
            head += 1;
            if i32::from(depth[cur]) >= e.aggro {
                continue;
            }
            for d in DIRS {
                let n = at(cur).plus(d);
                if !in_bounds(n) {
                    continue;
                }
                let k = idx(n);
                if prev[k] != u16::MAX || occ[k] != FREE {
                    continue;
                }
                prev[k] = cur as u16;
                depth[k] = depth[cur] + 1;
                if is_goal(n) {
                    let mut step = k;
                    while step != start {
                        path.push(at(step));
                        step = usize::from(prev[step]);
                    }
                    path.reverse();
                    return Some(path);
                }
                queue[tail] = k as u16;
                tail += 1;
            }
        }
        None
    }

    /// The free tile closest to `from` (itself if nothing stands there).
    pub(crate) fn nearest_free(&self, from: Pos) -> Pos {
        let occ = self.occupancy();
        if occ[idx(from)] == FREE {
            return from;
        }
        let mut seen = [false; TILES];
        let mut queue = [0u16; TILES];
        seen[idx(from)] = true;
        queue[0] = idx(from) as u16;
        let (mut head, mut tail) = (0, 1);
        while head < tail {
            let cur = at(queue[head].into());
            head += 1;
            for d in DIRS {
                let n = cur.plus(d);
                if !in_bounds(n) || seen[idx(n)] {
                    continue;
                }
                let k = idx(n);
                seen[k] = true;
                if self.tiles[k] == Tile::Wall {
                    continue;
                }
                if occ[k] == FREE {
                    return n;
                }
                queue[tail] = k as u16;
                tail += 1;
            }
        }
        from
    }
}
