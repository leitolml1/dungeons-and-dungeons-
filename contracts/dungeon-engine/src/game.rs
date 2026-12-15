//! Match state, setup and turn order: `combatEngine.ts`.

use crate::board::{walls_of, FREE};
use crate::floor::{generate_floor, idx, Tile};
use crate::layout::{Pos, TILES};
use crate::list::List;
use crate::rng::{fold_seed, Rng};
use crate::stats::{EnemyKind, EnemyRole, Item, Relic};
use crate::MAX_FLOORS;

pub const MAX_PLAYERS: usize = 4;
pub(crate) const AP_PER_TURN: i32 = 2;
pub(crate) const BELT_SIZE: usize = 3;
pub(crate) const ABILITY_AP_COST: i32 = 2;

/// The action was not allowed in that state: the log is not a real match.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Illegal;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Action {
    End,
    Move(Pos),
    /// The target's [`Foe::code`].
    Attack(u16),
    /// The number of the chest on this floor.
    Open(u8),
    Use(u8),
    Ability {
        target: Option<u16>,
        to: Option<Pos>,
    },
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Class {
    #[default]
    Warrior,
    Mage,
    Rogue,
    Bard,
}

impl Class {
    pub fn from_id(id: u32) -> Option<Self> {
        [Class::Warrior, Class::Mage, Class::Rogue, Class::Bard]
            .get(id as usize)
            .copied()
    }

    /// (hp, attack, defence, movement)
    fn base(self) -> (i32, i32, i32, i32) {
        match self {
            Class::Warrior => (120, 20, 8, 3),
            Class::Mage => (75, 24, 3, 2),
            Class::Rogue => (90, 18, 5, 3),
            Class::Bard => (95, 19, 6, 3),
        }
    }

    /// Basic attack range.
    pub(crate) fn range(self) -> i32 {
        if self == Class::Mage {
            2
        } else {
            1
        }
    }
}

#[derive(Clone, Copy, Default)]
pub struct Hero {
    pub class: Class,
    pub pos: Pos,
    pub spawn: Pos,
    pub hp: i32,
    pub max_hp: i32,
    pub atk: i32,
    pub def: i32,
    pub mov: i32,
    pub level: i32,
    pub xp: i32,
    pub score: i32,
    pub deaths: u32,
    pub ap: i32,
    pub cooldown: i32,
    pub dead: bool,
    /// Warrior: extra defence until their next turn.
    pub def_bonus: i32,
    /// Bard: the next turn doubles XP and points.
    pub fortune_pending: bool,
    pub fortune_active: bool,
    pub weapon: usize,
    pub armor: usize,
    /// One bit per [`Relic`].
    pub relics: u8,
    pub belt: List<Item, BELT_SIZE>,
    pub fury: i32,
    pub stone: i32,
    pub frozen: i32,
}

impl Hero {
    pub fn has(&self, relic: Relic) -> bool {
        self.relics >> relic as u8 & 1 == 1
    }

    pub(crate) fn alive(&self) -> bool {
        !self.dead
    }
}

/// How a monster came to be, part of the name an action uses to target it.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Tag {
    #[default]
    Spawned,
    Guardian,
    Summoned,
}

#[derive(Clone, Copy, Default)]
pub struct Foe {
    pub tag: Tag,
    pub num: u16,
    pub kind: EnemyKind,
    pub role: EnemyRole,
    pub pos: Pos,
    pub size: i32,
    pub hp: i32,
    pub max_hp: i32,
    pub atk: i32,
    pub def: i32,
    pub mov: i32,
    pub range: i32,
    pub aggro: i32,
    pub stunned: i32,
    pub alive: bool,
}

impl Foe {
    pub fn code(&self) -> u16 {
        (self.tag as u16) << 14 | self.num
    }
}

#[derive(Clone, Copy, Default)]
pub struct ChestState {
    pub pos: Pos,
    pub item: Item,
    pub opened: bool,
}

#[derive(Clone, Copy, Default)]
pub struct LootState {
    pub pos: Pos,
    pub item: Item,
    pub taken: bool,
}

pub struct Game {
    pub seed: u64,
    pub floors: u32,
    pub floor: u32,
    pub rng: Rng,
    pub tiles: [Tile; TILES],
    pub(crate) walls: [u8; TILES],
    pub(crate) stairs_at: Pos,
    pub heroes: List<Hero, MAX_PLAYERS>,
    pub foes: List<Foe, 192>,
    pub chests: List<ChestState, 16>,
    pub loot: List<LootState, 128>,
    /// Open stairs down, once the floor guardian has died.
    pub stairs: Option<Pos>,
    pub round: u32,
    pub max_rounds: u32,
    pub current: usize,
    pub over: bool,
    /// The Lich King has fallen.
    pub(crate) boss_killed: bool,
    /// Counter naming drops and summons.
    pub(crate) uid: u16,
}

impl Game {
    /// `None` if the classes are not 1-4 valid ids or a floor cannot be built.
    pub fn new(seed: u64, floors: u32, classes: &[u32]) -> Option<Self> {
        if classes.is_empty() || classes.len() > MAX_PLAYERS {
            return None;
        }
        let depth = floors.clamp(1, MAX_FLOORS);
        let mut game = Game {
            seed,
            floors: depth,
            floor: 0,
            // Combat rolls use a stream decorrelated from map generation.
            rng: Rng::new(fold_seed(seed) ^ 0xa5a5_a5a5),
            tiles: [Tile::Wall; TILES],
            walls: [FREE; TILES],
            stairs_at: Pos::default(),
            heroes: List::new(),
            foes: List::new(),
            chests: List::new(),
            loot: List::new(),
            stairs: None,
            round: 1,
            max_rounds: 32 + 30 * (depth - 1),
            current: 0,
            over: false,
            boss_killed: false,
            uid: 0,
        };
        let spawns = game.load_floor()?;
        for (i, &id) in classes.iter().enumerate() {
            let class = Class::from_id(id)?;
            let (hp, atk, def, mov) = class.base();
            game.heroes.push(Hero {
                class,
                pos: spawns[i],
                spawn: spawns[i],
                hp,
                max_hp: hp,
                atk,
                def,
                mov,
                level: 1,
                ap: if i == 0 { AP_PER_TURN } else { 0 },
                ..Hero::default()
            });
        }
        Some(game)
    }

    /// Replaces the board with `self.floor`; returns the party's spawn tiles.
    pub(crate) fn load_floor(&mut self) -> Option<[Pos; MAX_PLAYERS]> {
        let map = generate_floor(self.seed, self.floor, self.floors)?;
        self.tiles = map.tiles;
        self.walls = walls_of(&map.tiles);
        self.stairs_at = map.stairs_at;
        self.stairs = None;
        self.foes = List::new();
        for (i, e) in map.enemies.iter().enumerate() {
            let guardian = e.role == EnemyRole::Guardian;
            self.foes.push(Foe {
                tag: if guardian {
                    Tag::Guardian
                } else {
                    Tag::Spawned
                },
                num: if guardian { 0 } else { i as u16 },
                kind: e.kind,
                role: e.role,
                pos: e.pos,
                size: e.size,
                hp: e.stats.hp,
                max_hp: e.stats.hp,
                atk: e.stats.atk,
                def: e.stats.def,
                mov: e.stats.mov,
                range: e.stats.range,
                aggro: e.stats.aggro,
                stunned: 0,
                alive: true,
            });
        }
        self.chests = List::new();
        for c in map.chests.iter() {
            self.chests.push(ChestState {
                pos: c.pos,
                item: c.item,
                opened: false,
            });
        }
        self.loot = List::new();
        for l in map.loot.iter() {
            self.loot.push(LootState {
                pos: l.pos,
                item: l.item,
                taken: false,
            });
        }
        Some(map.spawns)
    }

    pub(crate) fn tile(&self, p: Pos) -> Tile {
        self.tiles[idx(p)]
    }

    fn begin_turn(&mut self) {
        let i = self.current;
        if self.heroes[i].dead {
            self.heroes[i].dead = false;
            self.heroes[i].hp = (self.heroes[i].max_hp + 1) / 2;
            // The risen hero still counts as standing where they fell.
            self.heroes[i].pos = self.nearest_free(self.heroes[i].spawn);
        }
        let p = &mut self.heroes[i];
        p.ap = AP_PER_TURN;
        if p.frozen > 0 {
            p.ap -= 1;
            p.frozen -= 1;
        }
        p.def_bonus = 0;
        p.cooldown = (p.cooldown - 1).max(0);
        p.fury = (p.fury - 1).max(0);
        p.stone = (p.stone - 1).max(0);
        if p.fortune_pending {
            p.fortune_pending = false;
            p.fortune_active = true;
        }
    }

    fn end_turn(&mut self) {
        let p = &mut self.heroes[self.current];
        p.ap = 0;
        p.fortune_active = false;
        if self.current + 1 < self.heroes.len() {
            self.current += 1;
        } else {
            self.enemy_phase();
            if self.over {
                return;
            }
            if self.round >= self.max_rounds {
                self.over = true;
                return;
            }
            self.round += 1;
            self.current = 0;
        }
        self.begin_turn();
    }

    /// Applies the current hero's action. After `Illegal` the state must be
    /// thrown away.
    pub fn apply(&mut self, action: Action) -> Result<(), Illegal> {
        if self.over {
            return Err(Illegal);
        }
        let me = self.current;
        match action {
            Action::End => self.heroes[me].ap = 0,
            Action::Move(to) => self.act_move(to)?,
            Action::Attack(target) => self.act_attack(target)?,
            Action::Open(chest) => self.act_open(chest)?,
            Action::Use(slot) => self.act_use(slot.into())?,
            Action::Ability { target, to } => self.act_ability(target, to)?,
        }
        if self.boss_killed {
            self.over = true;
        } else if self.heroes[me].ap <= 0 || self.heroes[me].dead {
            self.end_turn();
        }
        Ok(())
    }

    /// Final score of every seat, bonuses included.
    pub fn scores(&self) -> List<u32, MAX_PLAYERS> {
        let mut out = List::new();
        for p in self.heroes.iter() {
            let survivor = p.class == Class::Bard && p.deaths == 0;
            let bonus = if survivor {
                (p.score.max(0) * 15 * 2 + 100) / 200
            } else {
                0
            };
            out.push((p.score + bonus).max(0) as u32);
        }
        out
    }
}
