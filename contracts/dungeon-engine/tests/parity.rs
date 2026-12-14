//! The Rust port must build exactly the floors the TypeScript engine builds.
//! The fixtures come from `scripts/gen-engine-fixtures.ts`.

use dungeon_engine::{
    enemy_stats, generate_floor, EnemyKind, EnemyRole, Item, Pos, Tile, BOARD_SIZE,
};

fn lower(value: impl std::fmt::Debug) -> String {
    format!("{value:?}").to_lowercase()
}

fn at(p: &Pos) -> String {
    format!("{},{}", p.x, p.y)
}

fn item(item: Item) -> String {
    match item {
        Item::Weapon(tier) => format!("weapon{tier}"),
        Item::Armor(tier) => format!("armor{tier}"),
        Item::Relic(relic) => lower(relic),
        other => lower(other),
    }
}

fn joined<T>(items: &[T], sep: &str, f: impl Fn(&T) -> String) -> String {
    items.iter().map(f).collect::<Vec<_>>().join(sep)
}

fn dump(seed: u64, floor: u32, floors: u32) -> String {
    let m = generate_floor(seed, floor, floors).expect("a floor");
    assert_eq!(m.tiles.len(), (BOARD_SIZE * BOARD_SIZE) as usize);
    let tiles: String = m
        .tiles
        .iter()
        .map(|t| match t {
            Tile::Wall => '#',
            Tile::Floor => '.',
            Tile::Trap => '^',
        })
        .collect();
    let room_of: String = m
        .room_of
        .iter()
        .map(|&r| {
            u32::try_from(r)
                .ok()
                .and_then(|r| char::from_digit(r, 32))
                .unwrap_or('-')
        })
        .collect();
    [
        lower(m.theme),
        tiles,
        room_of,
        joined(&m.rooms, " ", |r| {
            format!(
                "{}:{}:{}",
                lower(r.kind),
                r.depth,
                joined(&r.cells, ";", at)
            )
        }),
        joined(&m.doors, " ", at),
        joined(&m.rocks, " ", at),
        joined(&m.spawns, " ", at),
        at(&m.stairs_at),
        joined(&m.enemies, " ", |e| {
            let s = e.stats;
            format!(
                "{},{},{},{},{},{},{},{},{},{}",
                lower(e.kind),
                lower(e.role),
                at(&e.pos),
                e.size,
                s.hp,
                s.atk,
                s.def,
                s.mov,
                s.range,
                s.aggro
            )
        }),
        joined(&m.chests, " ", |c| {
            format!("{},{}", item(c.item), at(&c.pos))
        }),
        joined(&m.loot, " ", |l| {
            format!("{},{},{}", item(l.item), at(&l.pos), u8::from(l.pedestal))
        }),
    ]
    .join("\n")
}

fn fnv1a64(text: &str) -> u64 {
    text.bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x100_0000_01b3)
    })
}

fn case(line: &str) -> (u64, u32, u32) {
    let mut parts = line.split(' ');
    let mut next = || parts.next().expect("a field");
    let seed = next().parse().expect("seed");
    let floors = next().parse().expect("floors");
    let floor = next().parse().expect("floor");
    (seed, floor, floors)
}

fn lines(text: &str) -> String {
    text.replace("\r\n", "\n")
}

#[test]
fn sample_floors_match_line_by_line() {
    let fixture = lines(include_str!("fixtures/floors-sample.txt"));
    for block in fixture.split("== ").filter(|b| !b.is_empty()) {
        let (header, expected) = block.split_once('\n').expect("header");
        let (seed, floor, floors) = case(header);
        let actual = dump(seed, floor, floors);
        for (i, (a, e)) in actual.split('\n').zip(expected.split('\n')).enumerate() {
            assert_eq!(a, e, "seed {seed} floor {floor}/{floors}, line {i}");
        }
    }
}

#[test]
fn every_hashed_floor_matches() {
    let fixture = lines(include_str!("fixtures/floor-hashes.txt"));
    let mut wrong = Vec::new();
    for line in fixture.lines() {
        let (seed, floor, floors) = case(line);
        let expected = line.rsplit(' ').next().expect("hash");
        let actual = format!("{:016x}", fnv1a64(&dump(seed, floor, floors)));
        if actual != expected {
            wrong.push(format!("seed {seed} floor {floor}/{floors}"));
        }
    }
    assert!(
        wrong.is_empty(),
        "{} floors differ, e.g. {:?}",
        wrong.len(),
        &wrong[..wrong.len().min(5)]
    );
}

#[test]
fn monster_stats_match() {
    use EnemyKind::*;
    use EnemyRole::*;
    let kinds = [
        Skeleton, Goblin, Slime, Imp, Wraith, Spiderling, Knight, Spider, Golem, Wyrm, Lich,
    ];
    let fixture = lines(include_str!("fixtures/monster-stats.txt"));
    for line in fixture.lines() {
        let f: Vec<&str> = line.split(' ').collect();
        let kind = *kinds
            .iter()
            .find(|k| lower(k) == f[0])
            .expect("a known kind");
        let role = *[Normal, Champion, Guardian, Summon]
            .iter()
            .find(|r| lower(r) == f[1])
            .expect("a known role");
        let s = enemy_stats(kind, role, f[2].parse().unwrap(), f[3].parse().unwrap());
        let actual = format!(
            "{} {} {} {} {} {}",
            s.hp, s.atk, s.def, s.mov, s.range, s.aggro
        );
        assert_eq!(actual, f[4..].join(" "), "{line}");
    }
}
