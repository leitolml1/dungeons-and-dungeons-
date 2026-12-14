//! Measurement only, never deployed by the game: how many instructions does the
//! engine cost when it runs as contract wasm?
//!
//!   stellar contract build --package engine-probe --out-dir wasm
//!   cargo test -p engine-probe -- --ignored --nocapture
#![no_std]

use dungeon_engine::{generate_floor, Pos, Tile, BOARD_SIZE, MAX_PLAYERS, TILES};
use soroban_sdk::{contract, contractimpl, Bytes, Env, Vec};

#[contract]
pub struct EngineProbe;

/// Longest action log the probe accepts.
const MAX_LOG: usize = 8192;

#[contractimpl]
impl EngineProbe {
    /// Re-runs a whole match from its binary log, as the referee would, and
    /// returns the final scores by seat.
    pub fn replay(env: Env, seed: u64, floors: u32, classes: Vec<u32>, log: Bytes) -> Vec<u32> {
        let len = log.len() as usize;
        let mut data = [0u8; MAX_LOG];
        log.copy_into_slice(&mut data[..len]);
        let mut ids = [0u32; MAX_PLAYERS];
        for (slot, id) in ids.iter_mut().zip(classes.iter()) {
            *slot = id;
        }
        let seats = &ids[..classes.len() as usize];
        match dungeon_engine::replay(seed, floors, seats, &data[..len]) {
            Ok(game) => Vec::from_slice(&env, &game.scores()),
            Err(_) => Vec::new(&env),
        }
    }

    /// Builds every floor of a raid; returns the number of monsters.
    pub fn floors(_env: Env, seed: u64, floors: u32) -> u32 {
        (0..floors)
            .filter_map(|floor| generate_floor(seed, floor, floors))
            .map(|f| f.enemies.len() as u32)
            .sum()
    }

    /// `count` path searches of up to `steps` tiles on the first floor, the work
    /// monsters repeat every turn (their reach is their aggro, at most 9).
    /// Returns the tiles visited.
    pub fn searches(_env: Env, seed: u64, count: u32, steps: u32) -> u32 {
        let Some(floor) = generate_floor(seed, 0, 1) else {
            return 0;
        };
        let mut visited = 0;
        for i in 0..count {
            let from = floor.spawns[i as usize % floor.spawns.len()];
            visited += reach(&floor.tiles, from, steps);
        }
        visited
    }
}

fn reach(tiles: &[Tile; TILES], from: Pos, steps: u32) -> u32 {
    let index = |p: Pos| (p.y * BOARD_SIZE + p.x) as usize;
    let mut seen = [false; TILES];
    let mut depth = [0u8; TILES];
    let mut queue = [Pos::default(); TILES];
    queue[0] = from;
    seen[index(from)] = true;
    let (mut head, mut tail) = (0, 1);
    while head < tail {
        let p = queue[head];
        head += 1;
        if u32::from(depth[index(p)]) >= steps {
            continue;
        }
        for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
            let n = Pos {
                x: p.x + dx,
                y: p.y + dy,
            };
            if n.x < 0 || n.y < 0 || n.x >= BOARD_SIZE || n.y >= BOARD_SIZE {
                continue;
            }
            let ni = index(n);
            if seen[ni] || tiles[ni] == Tile::Wall {
                continue;
            }
            seen[ni] = true;
            depth[ni] = depth[index(p)] + 1;
            queue[tail] = n;
            tail += 1;
        }
    }
    tail as u32
}

#[cfg(test)]
mod test {
    extern crate std;
    use super::*;
    use std::println;

    /// Current Stellar per-transaction limit (Testnet and Mainnet settings).
    const TX_LIMIT: i64 = 400_000_000;
    const SEEDS: u64 = 40;

    /// Cost of replaying each recorded match of the parity fixtures.
    #[test]
    #[ignore = "needs wasm/engine_probe.wasm, see the crate docs"]
    fn measure_replays() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../wasm/engine_probe.wasm");
        let wasm = std::fs::read(path).expect("build the probe wasm first");
        let env = Env::default();
        let client = EngineProbeClient::new(&env, &env.register(wasm.as_slice(), ()));
        let fixtures = include_str!("../../dungeon-engine/tests/fixtures/matches.txt");
        let rows: std::vec::Vec<&str> = fixtures.lines().collect();
        for block in rows.chunks(3) {
            let head: std::vec::Vec<&str> = block[0].split(' ').collect();
            let (seed, floors) = (head[1].parse().unwrap(), head[2].parse().unwrap());
            let mut classes = Vec::new(&env);
            for c in head[3].split(',') {
                classes.push_back(c.parse().unwrap());
            }
            let mut log = Bytes::new(&env);
            for i in (0..head[4].len()).step_by(2) {
                log.push_back(u8::from_str_radix(&head[4][i..i + 2], 16).unwrap());
            }

            env.cost_estimate().budget().reset_unlimited();
            let scores = client.replay(&seed, &floors, &classes, &log);
            let used = env.cost_estimate().resources();

            assert!(!scores.is_empty(), "the replay must accept a real log");
            println!(
                "{} players, {floors} floors, {} actions: {} instructions ({:.0}% of the limit), {} bytes of log, memory {}",
                classes.len(),
                block[1].split(' ').count() - 1,
                used.instructions,
                used.instructions as f64 * 100.0 / TX_LIMIT as f64,
                log.len(),
                used.mem_bytes
            );
        }
    }

    #[test]
    #[ignore = "needs wasm/engine_probe.wasm, see the crate docs"]
    fn measure() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../wasm/engine_probe.wasm");
        let wasm = std::fs::read(path).expect("build the probe wasm first");
        let env = Env::default();
        let client = EngineProbeClient::new(&env, &env.register(wasm.as_slice(), ()));
        let cost = |call: &dyn Fn() -> u32| {
            env.cost_estimate().budget().reset_unlimited();
            call();
            let used = env.cost_estimate().resources();
            (used.instructions, used.mem_bytes)
        };

        let empty = cost(&|| client.floors(&0, &0)).0;
        println!("empty call: {empty} instructions");
        for floors in 1..=5u32 {
            let runs: std::vec::Vec<_> = (0..SEEDS)
                .map(|seed| cost(&|| client.floors(&(seed * 7919 + 1), &floors)))
                .collect();
            let mean = runs.iter().map(|r| r.0).sum::<i64>() / SEEDS as i64;
            let worst = runs.iter().map(|r| r.0).max().unwrap_or(0);
            let mem = runs.iter().map(|r| r.1).max().unwrap_or(0);
            println!(
                "{floors} floor(s): mean {mean}, worst {worst} ({:.1}% of the limit), memory {mem}",
                worst as f64 * 100.0 / TX_LIMIT as f64
            );
        }
        for steps in [5, 9, 255] {
            let one = cost(&|| client.searches(&1, &1, &steps)).0;
            let many = cost(&|| client.searches(&1, &101, &steps)).0;
            println!(
                "one path search of {steps} steps: {} instructions",
                (many - one) / 100
            );
        }
    }
}
