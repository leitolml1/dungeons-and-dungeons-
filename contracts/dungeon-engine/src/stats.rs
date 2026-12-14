//! Monster, theme and item tables, mirroring `frontend/src/core/classes.ts`.

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub enum EnemyKind {
    #[default]
    Skeleton,
    Goblin,
    Slime,
    Imp,
    Wraith,
    Spiderling,
    Knight,
    Spider,
    Golem,
    Wyrm,
    Lich,
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub enum EnemyRole {
    #[default]
    Normal,
    Champion,
    Guardian,
    Summon,
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub enum Relic {
    #[default]
    Boots,
    Fang,
    Clover,
    Thorns,
    Crown,
    Phoenix,
    Heart,
    Hourglass,
}

pub const RELICS: [Relic; 8] = [
    Relic::Boots,
    Relic::Fang,
    Relic::Clover,
    Relic::Thorns,
    Relic::Crown,
    Relic::Phoenix,
    Relic::Heart,
    Relic::Hourglass,
];

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub enum Item {
    #[default]
    Potion,
    Fury,
    Stone,
    Bomb,
    Haste,
    Gem,
    /// Tier 1..=3.
    Weapon(u8),
    Armor(u8),
    Relic(Relic),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Theme {
    Crypt,
    Moss,
    Forge,
    Frost,
    Throne,
}

impl Theme {
    /// The last floor is always the Lich's throne.
    pub fn of(floor: u32, floors: u32) -> Self {
        const DESCENT: [Theme; 4] = [Theme::Crypt, Theme::Moss, Theme::Forge, Theme::Frost];
        if floor + 1 >= floors {
            Theme::Throne
        } else {
            DESCENT[floor as usize % DESCENT.len()]
        }
    }

    pub fn guardian(self) -> EnemyKind {
        match self {
            Theme::Crypt => EnemyKind::Knight,
            Theme::Moss => EnemyKind::Spider,
            Theme::Forge => EnemyKind::Golem,
            Theme::Frost => EnemyKind::Wyrm,
            Theme::Throne => EnemyKind::Lich,
        }
    }

    /// Wandering monsters of the floor, in spawn priority order.
    pub fn roster(self) -> [EnemyKind; 3] {
        use EnemyKind::{Goblin, Imp, Skeleton, Slime, Wraith};
        match self {
            Theme::Crypt => [Skeleton, Goblin, Skeleton],
            Theme::Moss => [Slime, Goblin, Skeleton],
            Theme::Forge => [Imp, Goblin, Slime],
            Theme::Frost => [Wraith, Skeleton, Imp],
            Theme::Throne => [Skeleton, Goblin, Wraith],
        }
    }

    pub fn champion(self) -> EnemyKind {
        match self {
            Theme::Crypt | Theme::Throne => EnemyKind::Skeleton,
            Theme::Moss => EnemyKind::Slime,
            Theme::Forge => EnemyKind::Goblin,
            Theme::Frost => EnemyKind::Wraith,
        }
    }
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub struct Stats {
    pub hp: i32,
    pub atk: i32,
    pub def: i32,
    pub mov: i32,
    pub range: i32,
    pub aggro: i32,
}

fn base_stats(kind: EnemyKind) -> Stats {
    let (hp, atk, def, mov, aggro, range) = match kind {
        EnemyKind::Skeleton => (40, 12, 3, 1, 4, 1),
        EnemyKind::Goblin => (30, 10, 2, 2, 5, 1),
        EnemyKind::Slime => (46, 9, 1, 1, 3, 1),
        EnemyKind::Imp => (26, 10, 2, 2, 5, 3),
        EnemyKind::Wraith => (30, 13, 2, 3, 6, 1),
        EnemyKind::Spiderling => (16, 8, 1, 3, 7, 1),
        EnemyKind::Knight => (230, 18, 10, 0, 1, 1),
        EnemyKind::Spider => (210, 17, 7, 0, 1, 1),
        EnemyKind::Golem => (260, 20, 12, 0, 1, 1),
        EnemyKind::Wyrm => (240, 19, 9, 0, 1, 1),
        EnemyKind::Lich => (320, 22, 10, 0, 1, 1),
    };
    Stats {
        hp,
        atk,
        def,
        mov,
        range,
        aggro,
    }
}

/// `Math.round(num / den)` for non-negative values.
fn round_div(num: i64, den: i64) -> i32 {
    ((2 * num + den) / (2 * den)) as i32
}

/// Stats of a monster spawned on `floor` (0-based) of a `floors`-deep raid.
pub fn enemy_stats(kind: EnemyKind, role: EnemyRole, floor: u32, floors: u32) -> Stats {
    let base = base_stats(kind);
    let floor = floor as i32;
    if role == EnemyRole::Guardian {
        // The Lich scales with the whole descent, the other guardians with their floor.
        let f = if kind == EnemyKind::Lich {
            floors as i32 - 1
        } else {
            floor
        };
        return Stats {
            hp: round_div(i64::from(base.hp) * i64::from(10 + 3 * f), 10),
            atk: round_div(i64::from(base.atk) * i64::from(10 + 2 * f), 10),
            def: base.def + f,
            ..base
        };
    }
    let (hp_mul, atk_mul, def_bonus, aggro_bonus) = if role == EnemyRole::Champion {
        (260, 135, 3, 1)
    } else {
        (100, 100, 0, 0)
    };
    Stats {
        hp: round_div(
            i64::from(base.hp) * hp_mul * i64::from(100 + 35 * floor),
            10_000,
        ),
        atk: round_div(
            i64::from(base.atk) * atk_mul * i64::from(100 + 25 * floor),
            10_000,
        ),
        def: base.def + def_bonus + floor,
        aggro: base.aggro + aggro_bonus + i32::from(floor >= 2),
        ..base
    }
}
