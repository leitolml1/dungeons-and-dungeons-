//! Damage, rewards, items, traps and stairs (`rules.ts`).
//!
//! Points and XP are passed in **quarters**: the floor multiplier is
//! `(4 + floor) / 4`, so `value * (4 + floor)` is exact.

use crate::floor::Tile;
use crate::game::{Class, Game, BELT_SIZE};
use crate::layout::Pos;
use crate::stats::{EnemyKind, EnemyRole, Item, Relic};

const DEATH: i32 = -200;
const TRAP_DAMAGE: i32 = 12;
const MAX_LEVEL: i32 = 10;
pub(crate) const CRIT_PCT: u32 = 12;
const WEAPON_ATK: [i32; 4] = [0, 4, 8, 13];
const ARMOR_DEF: [i32; 4] = [0, 2, 4, 7];
const ARMOR_HP: [i32; 4] = [0, 10, 20, 35];

/// What earned the points, for class passives.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Source {
    Kill,
    Chest,
    Boss,
    Other,
}

pub(crate) enum Step {
    Ok,
    Stop,
    Stairs,
}

/// `Math.round(num / den)` for non-negative values.
pub(crate) fn round_div(num: i64, den: i64) -> i32 {
    ((2 * num + den) / (2 * den)) as i32
}

/// Total XP needed to reach `level`.
fn xp_for_level(level: i32) -> i32 {
    if level <= 1 {
        0
    } else {
        100 * (level - 1) + 25 * (level - 1) * (level - 2)
    }
}

fn gear_tier(floor: u32) -> u8 {
    (1 + floor / 2).min(3) as u8
}

impl Game {
    /// Damage spread of one blow, in thousandths: 900..1100.
    pub(crate) fn variance(&mut self) -> i64 {
        900 + self.rng.below(201) as i64
    }

    /// Returns the damage of a blow; `mult` is in percent.
    pub(crate) fn damage_roll(
        &mut self,
        atk: i32,
        def: i32,
        mult: i32,
        ignore_def: bool,
        crit_pct: u32,
    ) -> i32 {
        let (through, of) = if ignore_def {
            (1, 1)
        } else {
            (20, i64::from(def) + 20)
        };
        let spread = self.variance();
        let crit = self.rng.chance(crit_pct, 100);
        let whole = i64::from(atk) * i64::from(mult) * through * spread * if crit { 3 } else { 2 };
        round_div(whole, 100 * of * 1000 * 2).max(1)
    }

    fn award(&mut self, hero: usize, quarters: i32, source: Source) {
        let p = &mut self.heroes[hero];
        let passive = match (p.class, source) {
            (Class::Warrior, Source::Boss) => 120,
            (Class::Mage, Source::Kill) => 115,
            (Class::Rogue, Source::Chest) => 125,
            _ => 100,
        };
        let fortune = if p.fortune_active { 2 } else { 1 };
        let crown = if p.has(Relic::Crown) { 115 } else { 100 };
        p.score += round_div(i64::from(quarters) * passive * fortune * crown, 40_000);
    }

    pub(crate) fn heal(&mut self, hero: usize, amount: i32) {
        let p = &mut self.heroes[hero];
        let healed = amount.min(p.max_hp - p.hp);
        if healed > 0 && !p.dead {
            p.hp += healed;
        }
    }

    fn gain_xp(&mut self, hero: usize, quarters: i32) {
        let fortune = if self.heroes[hero].fortune_active {
            2
        } else {
            1
        };
        self.heroes[hero].xp += round_div(i64::from(quarters) * fortune, 4);
        loop {
            let p = &mut self.heroes[hero];
            if p.level >= MAX_LEVEL || p.xp < xp_for_level(p.level + 1) {
                return;
            }
            p.level += 1;
            p.max_hp += 12;
            p.hp += 12;
            p.atk += 3;
            p.def += 1;
            self.award(hero, 150 * 4, Source::Other);
        }
    }

    pub(crate) fn damage_hero(&mut self, hero: usize, amount: i32) {
        let p = &mut self.heroes[hero];
        p.hp -= amount;
        if p.hp > 0 {
            return;
        }
        if p.has(Relic::Phoenix) {
            p.relics &= !(1 << Relic::Phoenix as u8);
            p.hp = (p.max_hp + 1) / 2;
            return;
        }
        p.hp = 0;
        p.dead = true;
        p.deaths += 1;
        p.score += DEATH;
        p.ap = 0;
    }

    fn drop_item(&mut self, item: Item, pos: Pos) {
        self.loot.push(crate::game::LootState {
            pos,
            item,
            taken: false,
        });
        self.uid += 1;
    }

    fn drop_gear(&mut self, pos: Pos) {
        let tier = (gear_tier(self.floor) + 1).min(3);
        let gear = if self.rng.chance(1, 2) {
            Item::Weapon(tier)
        } else {
            Item::Armor(tier)
        };
        self.drop_item(gear, pos);
    }

    fn random_consumable(&mut self) -> Item {
        let draw = u64::from(self.rng.next_u32()) * 100;
        let below = |pct: u64| draw < pct << 32;
        if below(40) {
            Item::Potion
        } else if below(55) {
            Item::Fury
        } else if below(70) {
            Item::Stone
        } else if below(85) {
            Item::Bomb
        } else {
            Item::Haste
        }
    }

    fn reward_kill(&mut self, hero: usize, foe: usize) {
        let e = self.foes[foe];
        let floor = self.floor as i32;
        // value * depth multiplier, in quarters
        let deep = |value: i32| value * (4 + floor);
        match e.role {
            EnemyRole::Guardian if e.kind == EnemyKind::Lich => {
                self.boss_killed = true;
                let points = 500 + 120 * (self.floors as i32 - 1);
                self.award(hero, points * 4, Source::Boss);
            }
            EnemyRole::Guardian => {
                self.award(hero, (350 + 100 * floor) * 4, Source::Boss);
                self.gain_xp(hero, deep(300));
                let stairs = self.stairs_at;
                self.stairs = Some(stairs);
                self.drop_gear(Pos::new(stairs.x - 1, stairs.y));
                self.drop_item(Item::Potion, Pos::new(stairs.x + 1, stairs.y));
            }
            EnemyRole::Champion => {
                self.award(hero, deep(260), Source::Kill);
                self.gain_xp(hero, deep(150));
                self.drop_gear(e.pos);
            }
            EnemyRole::Summon => {
                self.award(hero, deep(40), Source::Kill);
                self.gain_xp(hero, deep(20));
            }
            EnemyRole::Normal => {
                self.award(hero, deep(100), Source::Kill);
                self.gain_xp(hero, deep(50));
                if self.rng.chance(22, 100) {
                    let item = self.random_consumable();
                    self.drop_item(item, e.pos);
                }
            }
        }
    }

    /// Damage dealt by a hero (attacks, abilities, bombs, thorns).
    pub(crate) fn damage_foe(&mut self, hero: usize, foe: usize, amount: i32, lifesteal: bool) {
        let e = &mut self.foes[foe];
        e.hp = (e.hp - amount).max(0);
        let fallen = e.hp == 0;
        if lifesteal && self.heroes[hero].has(Relic::Fang) {
            self.heal(hero, round_div(amount.into(), 5).max(1));
        }
        if fallen {
            self.foes[foe].alive = false;
            self.reward_kill(hero, foe);
        }
    }

    /// A hero's blow on a monster; `mult` is in percent.
    pub(crate) fn hit_foe(&mut self, hero: usize, foe: usize, mult: i32, ignore_def: bool) {
        let p = self.heroes[hero];
        let atk = round_div(i64::from(p.atk) * if p.fury > 0 { 140 } else { 100 }, 100);
        let crit = if p.has(Relic::Clover) { 25 } else { CRIT_PCT };
        let amount = self.damage_roll(atk, self.foes[foe].def, mult, ignore_def, crit);
        self.damage_foe(hero, foe, amount, true);
    }

    /// Belt, relic shelf, equipment — or salvage for points.
    fn gain_item(&mut self, hero: usize, item: Item) {
        let p = &mut self.heroes[hero];
        // `None` keeps the item; otherwise it is melted down for this many points.
        let melted = match item {
            Item::Potion | Item::Fury | Item::Stone | Item::Bomb | Item::Haste => {
                if p.belt.len() < BELT_SIZE {
                    p.belt.push(item);
                    None
                } else {
                    Some(30)
                }
            }
            Item::Relic(relic) => {
                if p.has(relic) {
                    Some(80)
                } else {
                    p.relics |= 1 << relic as u8;
                    if relic == Relic::Boots {
                        p.mov += 1;
                    }
                    if relic == Relic::Heart {
                        p.max_hp += 25;
                        p.hp += 25;
                    }
                    None
                }
            }
            Item::Weapon(tier) => {
                let t = usize::from(tier);
                if t > p.weapon {
                    p.atk += WEAPON_ATK[t] - WEAPON_ATK[p.weapon];
                    p.weapon = t;
                    None
                } else {
                    Some(40 * i32::from(tier))
                }
            }
            Item::Armor(tier) => {
                let t = usize::from(tier);
                if t > p.armor {
                    p.def += ARMOR_DEF[t] - ARMOR_DEF[p.armor];
                    let gained = ARMOR_HP[t] - ARMOR_HP[p.armor];
                    p.max_hp += gained;
                    p.hp += gained;
                    p.armor = t;
                    None
                } else {
                    Some(40 * i32::from(tier))
                }
            }
            Item::Gem => Some(100),
        };
        if let Some(value) = melted {
            let quarters = value * (4 + self.floor as i32);
            self.award(hero, quarters, Source::Chest);
        }
    }

    pub(crate) fn loot_chest(&mut self, hero: usize, chest: usize) {
        self.chests[chest].opened = true;
        let item = self.chests[chest].item;
        let quarters = 120 * (4 + self.floor as i32);
        self.award(hero, quarters, Source::Chest);
        self.gain_item(hero, item);
    }

    pub(crate) fn step_on(&mut self, hero: usize, at: Pos) -> Step {
        self.heroes[hero].pos = at;
        if self.tile(at) == Tile::Trap {
            self.damage_hero(hero, TRAP_DAMAGE);
            if self.heroes[hero].dead {
                return Step::Stop;
            }
        }
        let mut i = 0;
        while i < self.loot.len() {
            let l = self.loot[i];
            if !l.taken && l.pos == at {
                self.loot[i].taken = true;
                self.gain_item(hero, l.item);
            }
            i += 1;
        }
        if self.stairs == Some(at) {
            Step::Stairs
        } else {
            Step::Ok
        }
    }

    /// The whole party goes one floor down; whoever took the stairs earns a bonus.
    pub(crate) fn descend(&mut self, hero: usize) -> Option<()> {
        let quarters = 200 * (4 + self.floor as i32);
        self.award(hero, quarters, Source::Other);
        self.floor += 1;
        let spawns = self.load_floor()?;
        for (q, &spawn) in spawns.iter().enumerate().take(self.heroes.len()) {
            let p = &mut self.heroes[q];
            p.spawn = spawn;
            p.pos = p.spawn;
            if !p.dead {
                let rest = round_div(p.max_hp.into(), 4);
                self.heal(q, rest);
            }
        }
        self.heroes[hero].ap = 0;
        Some(())
    }
}
