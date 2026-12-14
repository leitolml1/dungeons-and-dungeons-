//! What a hero can do on their turn (the `switch` of `applyAction`).

use crate::board::{chebyshev, distance_to, footprint, in_bounds, manhattan, FREE};
use crate::floor::idx;
use crate::game::{Class, Game, Illegal, ABILITY_AP_COST};
use crate::layout::Pos;
use crate::list::List;
use crate::rules::Step;
use crate::stats::{EnemyRole, Item, Relic};

type Picks = List<usize, 192>;

fn need(ok: bool) -> Result<(), Illegal> {
    if ok {
        Ok(())
    } else {
        Err(Illegal)
    }
}

impl Game {
    /// Living monsters matching `test`, listed before any of them is hurt.
    fn foes_where(&self, test: impl Fn(&Game, usize) -> bool) -> Picks {
        let mut out = Picks::new();
        for i in 0..self.foes.len() {
            if self.foes[i].alive && test(self, i) {
                out.push(i);
            }
        }
        out
    }

    fn can_reach(&self, from: Pos, foe: usize, range: i32) -> bool {
        self.in_reach(from, footprint(&self.foes[foe]), range)
    }

    fn foe_by_code(&self, code: u16, range: i32) -> Option<usize> {
        let from = self.heroes[self.current].pos;
        (0..self.foes.len()).find(|&i| {
            self.foes[i].alive && self.foes[i].code() == code && self.can_reach(from, i, range)
        })
    }

    fn take_stairs(&mut self) -> Result<(), Illegal> {
        self.descend(self.current).ok_or(Illegal)
    }

    pub(crate) fn act_move(&mut self, to: Pos) -> Result<(), Illegal> {
        let me = self.current;
        need(self.heroes[me].ap >= 1)?;
        let path = self.walk(me, to).ok_or(Illegal)?;
        self.heroes[me].ap -= 1;
        for &step in path.iter() {
            match self.step_on(me, step) {
                Step::Ok => {}
                Step::Stop => break,
                Step::Stairs => return self.take_stairs(),
            }
        }
        Ok(())
    }

    pub(crate) fn act_attack(&mut self, code: u16) -> Result<(), Illegal> {
        let me = self.current;
        let p = self.heroes[me];
        need(p.ap >= 1 && !p.dead)?;
        let foe = self.foe_by_code(code, p.class.range()).ok_or(Illegal)?;
        self.heroes[me].ap -= 1;
        self.hit_foe(me, foe, 100, false);
        Ok(())
    }

    pub(crate) fn act_open(&mut self, number: u8) -> Result<(), Illegal> {
        let me = self.current;
        let p = self.heroes[me];
        need(p.ap >= 1)?;
        let chest = usize::from(number);
        need(
            chest < self.chests.len()
                && !self.chests[chest].opened
                && manhattan(self.chests[chest].pos, p.pos) == 1,
        )?;
        self.heroes[me].ap -= 1;
        self.loot_chest(me, chest);
        Ok(())
    }

    pub(crate) fn act_use(&mut self, slot: usize) -> Result<(), Illegal> {
        let me = self.current;
        need(self.heroes[me].ap >= 1 && slot < self.heroes[me].belt.len())?;
        let p = &mut self.heroes[me];
        let item = p.belt[slot];
        p.ap -= 1;
        p.belt.remove(slot);
        match item {
            Item::Potion => {
                let amount = crate::rules::round_div(i64::from(p.max_hp) * 2, 5).max(30);
                self.heal(me, amount);
            }
            Item::Fury => p.fury = 3,
            Item::Stone => p.stone = 3,
            Item::Haste => p.ap += 2,
            Item::Bomb => {
                let from = p.pos;
                let base = i64::from(26 + 6 * self.floor);
                for &foe in self.foes_where(|g, i| g.can_reach(from, i, 2)).iter() {
                    if !self.foes[foe].alive {
                        continue;
                    }
                    let amount = crate::rules::round_div(base * self.variance(), 1000);
                    self.damage_foe(me, foe, amount, false);
                }
            }
            _ => return Err(Illegal),
        }
        Ok(())
    }

    pub(crate) fn act_ability(
        &mut self,
        target: Option<u16>,
        to: Option<Pos>,
    ) -> Result<(), Illegal> {
        let me = self.current;
        let p = self.heroes[me];
        need(!p.dead && p.cooldown <= 0 && p.ap >= ABILITY_AP_COST)?;
        let cooldown = 4 - i32::from(p.has(Relic::Hourglass));
        let beside = |g: &Game, i: usize| distance_to(g.heroes[me].pos, &g.foes[i], chebyshev) <= 1;
        match p.class {
            Class::Warrior => {
                self.heroes[me].def_bonus = 5;
                for &foe in self.foes_where(beside).iter() {
                    if self.foes[foe].alive {
                        self.hit_foe(me, foe, 120, false);
                    }
                }
            }
            Class::Mage => {
                let foe = target.and_then(|c| self.foe_by_code(c, 3)).ok_or(Illegal)?;
                self.hit_foe(me, foe, 100, true);
            }
            Class::Rogue => {
                let to = to.ok_or(Illegal)?;
                let d = manhattan(to, p.pos);
                need((1..=3).contains(&d) && in_bounds(to) && self.occupancy()[idx(to)] == FREE)?;
                match self.step_on(me, to) {
                    Step::Ok => self.open_adjacent(),
                    Step::Stairs => {
                        self.heroes[me].cooldown = cooldown;
                        self.take_stairs()?;
                    }
                    Step::Stop => {}
                }
            }
            Class::Bard => {
                self.heroes[me].fortune_pending = true;
                for &foe in self.foes_where(beside).iter() {
                    let e = &mut self.foes[foe];
                    if e.role != EnemyRole::Guardian {
                        e.stunned = e.stunned.max(1);
                    }
                }
            }
        }
        self.heroes[me].cooldown = cooldown;
        self.heroes[me].ap = 0;
        Ok(())
    }

    /// Shadow Step opens every chest next to the landing tile for free.
    fn open_adjacent(&mut self) {
        let me = self.current;
        let from = self.heroes[me].pos;
        let mut near: List<usize, 16> = List::new();
        for (i, c) in self.chests.iter().enumerate() {
            if !c.opened && manhattan(c.pos, from) == 1 {
                near.push(i);
            }
        }
        for &chest in near.iter() {
            self.loot_chest(me, chest);
        }
    }
}
