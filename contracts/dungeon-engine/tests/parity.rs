//! The Rust port must build exactly the floors the TypeScript engine builds.
//! The fixtures come from `scripts/gen-engine-fixtures.ts`.

use dungeon_engine::{
    enemy_stats, generate_floor, read_entry, replay, EnemyKind, EnemyRole, Game, Item, Pos, Tag,
    Tile, BOARD_SIZE, HEADER_BYTES,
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

/// The same text as `digest` in `frontend/src/core/parity.ts`.
fn digest(g: &Game) -> String {
    let heroes = joined(&g.heroes, " ", |p| {
        let belt = joined(&p.belt, "+", |&i| item(i));
        [
            at(&p.pos),
            joined(
                &[p.hp, p.max_hp, p.atk, p.def, p.mov, p.level, p.xp, p.score],
                ",",
                i32::to_string,
            ),
            format!("{},{},{}", p.ap, p.cooldown, u8::from(p.dead)),
            format!(
                "{},{},{}",
                p.def_bonus,
                u8::from(p.fortune_pending),
                u8::from(p.fortune_active)
            ),
            format!("{},{},{},{belt}", p.weapon, p.armor, p.relics),
            format!("{},{},{},{}", p.fury, p.stone, p.frozen, p.deaths),
        ]
        .join(",")
    });
    let foes = joined(&g.foes, " ", |e| {
        let id = match e.tag {
            Tag::Spawned => format!("f{}e{}", g.floor, e.num),
            Tag::Guardian => format!("f{}g", g.floor),
            Tag::Summoned => format!("f{}s{}", g.floor, e.num),
        };
        format!(
            "{id},{},{},{},{}",
            at(&e.pos),
            e.hp,
            e.stunned,
            u8::from(e.alive)
        )
    });
    [
        format!(
            "{},{},{},{},{}",
            g.floor,
            g.round,
            g.current,
            u8::from(g.over),
            g.rng.state
        ),
        heroes,
        foes,
        joined(&g.chests, " ", |c| {
            format!("{},{},{}", item(c.item), at(&c.pos), u8::from(c.opened))
        }),
        joined(&g.loot, " ", |l| {
            format!("{},{},{}", item(l.item), at(&l.pos), u8::from(l.taken))
        }),
        g.stairs.map_or_else(|| "-".to_string(), |p| at(&p)),
    ]
    .join("\n")
}

struct Recorded {
    seed: u64,
    floors: u32,
    classes: Vec<u32>,
    log: Vec<u8>,
    hashes: Vec<String>,
    scores: Vec<u32>,
}

fn recorded_matches() -> Vec<Recorded> {
    let text = lines(include_str!("fixtures/matches.txt"));
    let rows: Vec<&str> = text.lines().collect();
    rows.chunks(3)
        .map(|block| {
            let head: Vec<&str> = block[0].split(' ').collect();
            Recorded {
                seed: head[1].parse().expect("seed"),
                floors: head[2].parse().expect("floors"),
                classes: head[3].split(',').map(|c| c.parse().unwrap()).collect(),
                log: (0..head[4].len())
                    .step_by(2)
                    .map(|i| u8::from_str_radix(&head[4][i..i + 2], 16).unwrap())
                    .collect(),
                hashes: block[1].split(' ').skip(1).map(String::from).collect(),
                scores: block[2][2..]
                    .split(',')
                    .map(|c| c.parse().unwrap())
                    .collect(),
            }
        })
        .collect()
}

#[test]
fn recorded_matches_play_out_the_same() {
    for (n, m) in recorded_matches().iter().enumerate() {
        let mut game = Game::new(m.seed, m.floors, &m.classes).expect("a game");
        let mut offset = HEADER_BYTES;
        for (turn, expected) in m.hashes.iter().enumerate() {
            let (entry, next) = read_entry(&m.log, offset).expect("a readable action");
            assert_eq!(entry.player, game.current, "match {n}, action {turn}");
            game.apply(entry.action)
                .unwrap_or_else(|_| panic!("match {n}, action {turn}: {:?}", entry.action));
            let actual = format!("{:016x}", fnv1a64(&digest(&game)));
            assert_eq!(
                &actual[..8],
                expected,
                "match {n}, action {turn} {:?}\n{}",
                entry.action,
                digest(&game)
            );
            offset = next;
        }
        assert!(game.over, "match {n} should be over");
        assert_eq!(&game.scores()[..], &m.scores[..], "match {n}");
    }
}

#[test]
fn a_replay_rejects_logs_that_are_not_this_match() {
    let m = &recorded_matches()[1];
    let ok = replay(m.seed, m.floors, &m.classes, &m.log).expect("the real log");
    assert_eq!(&ok.game.scores()[..], &m.scores[..]);
    assert_eq!(ok.ends[ok.last], m.log.len());

    let rejected = |seed, floors, log: &[u8]| replay(seed, floors, &m.classes, log).is_err();
    assert!(rejected(m.seed + 1, m.floors, &m.log), "another seed");
    assert!(rejected(m.seed, m.floors + 1, &m.log), "another depth");
    assert!(
        rejected(m.seed, m.floors, &m.log[..m.log.len() - 1])
            || !replay(m.seed, m.floors, &m.classes, &m.log[..m.log.len() - 1])
                .is_ok_and(|r| r.game.over),
        "a cut log never reaches the end"
    );
    let mut forged = m.log.clone();
    forged[HEADER_BYTES] |= 1 << 6; // the first move claimed by the other seat
    assert!(rejected(m.seed, m.floors, &forged), "out of turn");
}
