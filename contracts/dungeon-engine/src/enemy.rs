//! The deterministic monster phase (`enemyAI.ts`).

use crate::board::{chebyshev, distance_to, footprint, in_bounds, manhattan, FREE};
use crate::floor::idx;
use crate::game::{Foe, Game, Tag};
use crate::layout::Pos;
use crate::list::List;
use crate::rules::{round_div, CRIT_PCT};
use crate::stats::{enemy_stats, EnemyKind, EnemyRole, Relic};

impl Game {
    /// A monster's blow; `mult` is in percent.
    fn strike(&mut self, foe: usize, hero: usize, mult: i32) {
        let p = self.heroes[hero];
        let def = p.def + p.def_bonus + if p.stone > 0 { 8 } else { 0 };
        let amount = self.damage_roll(self.foes[foe].atk, def, mult, false, CRIT_PCT);
        self.damage_hero(hero, amount);
        // Thorns bite back at anyone who strikes in melee.
        let e = self.foes[foe];
        if self.heroes[hero].has(Relic::Thorns)
            && e.alive
            && distance_to(self.heroes[hero].pos, &e, manhattan) <= 1
        {
            let back = round_div(i64::from(amount) * 3, 10).max(1);
            self.damage_foe(hero, foe, back, false);
        }
    }

    /// The weakest living hero (then the lowest seat) passing `test`.
    fn weakest(&self, test: impl Fn(&Game, Pos) -> bool) -> Option<usize> {
        (0..self.heroes.len())
            .filter(|&i| self.heroes[i].alive() && test(self, self.heroes[i].pos))
            .min_by_key(|&i| (self.heroes[i].hp, i))
    }

    fn shot_of(&self, foe: usize) -> Option<usize> {
        let e = self.foes[foe];
        self.weakest(|g, p| {
            manhattan(p, e.pos) <= e.range && g.in_reach(e.pos, core::iter::once(p), e.range)
        })
    }

    fn minion_act(&mut self, foe: usize) {
        let ranged = self.foes[foe].range > 1;
        if ranged {
            if let Some(target) = self.shot_of(foe) {
                return self.strike(foe, target, 100);
            }
        }
        let Some(path) = self.hunt(foe) else {
            return;
        };
        let mov = self.foes[foe].mov as usize;
        for &step in path.iter().take(mov) {
            self.foes[foe].pos = step;
            if ranged && self.shot_of(foe).is_some() {
                break;
            }
        }
        let e = self.foes[foe];
        let target = if ranged {
            self.shot_of(foe)
        } else {
            self.weakest(|_, p| manhattan(p, e.pos) == 1)
        };
        if let Some(target) = target {
            self.strike(foe, target, 100);
        }
    }

    /// Living heroes within `d` of the monster's footprint.
    fn near(&self, foe: usize, d: i32, metric: fn(Pos, Pos) -> i32) -> List<usize, 4> {
        let mut out = List::new();
        for (i, p) in self.heroes.iter().enumerate() {
            if p.alive() && distance_to(p.pos, &self.foes[foe], metric) <= d {
                out.push(i);
            }
        }
        out
    }

    /// A guardian's area attack; `false` if nobody is in range.
    fn area(
        &mut self,
        foe: usize,
        radius: i32,
        mult: i32,
        metric: fn(Pos, Pos) -> i32,
        freezes: bool,
    ) -> bool {
        let victims = self.near(foe, radius, metric);
        for &hero in victims.iter() {
            if self.heroes[hero].dead {
                continue;
            }
            self.strike(foe, hero, mult);
            if freezes && !self.heroes[hero].dead {
                self.heroes[hero].frozen = 1;
            }
        }
        !victims.is_empty()
    }

    fn summon(&mut self, foe: usize, kind: EnemyKind, count: i32) {
        let alive = self
            .foes
            .iter()
            .filter(|x| x.alive && x.role == EnemyRole::Summon)
            .count() as i32;
        let e = self.foes[foe];
        let occ = self.occupancy();
        // free tiles hugging the footprint, row by row
        let mut spots: List<Pos, 32> = List::new();
        for y in e.pos.y - 1..=e.pos.y + e.size {
            for x in e.pos.x - 1..=e.pos.x + e.size {
                let p = Pos::new(x, y);
                if !footprint(&e).any(|t| t == p) && in_bounds(p) && occ[idx(p)] == FREE {
                    spots.push(p);
                }
            }
        }
        let n = count.min(4 - alive).min(spots.len() as i32);
        for _ in 0..n.max(0) {
            let pick = self.rng.below(spots.len());
            let pos = spots[pick];
            spots.remove(pick);
            let st = enemy_stats(kind, EnemyRole::Summon, self.floor, self.floors);
            self.foes.push(Foe {
                tag: Tag::Summoned,
                num: self.uid,
                kind,
                role: EnemyRole::Summon,
                pos,
                size: 1,
                hp: st.hp,
                max_hp: st.hp,
                atk: st.atk,
                def: st.def,
                mov: st.mov,
                range: st.range,
                aggro: st.aggro,
                stunned: 0,
                alive: true,
            });
            self.uid += 1;
        }
    }

    /// Floor guardians never move: each has a signature move on a fixed rhythm.
    fn guardian_act(&mut self, foe: usize) {
        let r = self.round;
        let e = self.foes[foe];
        match e.kind {
            EnemyKind::Knight => {
                if r.is_multiple_of(2) && self.area(foe, 1, 125, chebyshev, false) {
                    return;
                }
            }
            EnemyKind::Golem => {
                if r.is_multiple_of(3) && self.area(foe, 2, 125, manhattan, false) {
                    return;
                }
            }
            EnemyKind::Wyrm => {
                if r.is_multiple_of(3) && self.area(foe, 3, 80, manhattan, true) {
                    return;
                }
            }
            EnemyKind::Spider => {
                if r.is_multiple_of(3) {
                    self.summon(foe, EnemyKind::Spiderling, 2);
                }
            }
            EnemyKind::Lich => {
                if e.hp * 2 <= e.max_hp && r.is_multiple_of(4) {
                    self.summon(foe, EnemyKind::Skeleton, 2);
                }
                if r.is_multiple_of(3) && self.area(foe, 2, 130, manhattan, false) {
                    return;
                }
            }
            _ => {}
        }
        // Basic attack: strikes every hero touching its footprint.
        let mut touching: List<usize, 4> = List::new();
        for (i, p) in self.heroes.iter().enumerate() {
            if p.alive() && distance_to(p.pos, &self.foes[foe], manhattan) == 1 {
                touching.push(i);
            }
        }
        for &hero in touching.iter() {
            if !self.foes[foe].alive {
                break;
            }
            self.strike(foe, hero, 100);
        }
    }

    pub(crate) fn enemy_phase(&mut self) {
        // Monsters summoned during this phase only act from the next one.
        for foe in 0..self.foes.len() {
            if !self.foes[foe].alive {
                continue;
            }
            if self.foes[foe].stunned > 0 {
                self.foes[foe].stunned -= 1;
                continue;
            }
            if self.foes[foe].role == EnemyRole::Guardian {
                self.guardian_act(foe);
            } else {
                self.minion_act(foe);
            }
            if self.boss_killed {
                // Thorns can finish the Lich during its own attack.
                self.over = true;
                return;
            }
        }
    }
}
