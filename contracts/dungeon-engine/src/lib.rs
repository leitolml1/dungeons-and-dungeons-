//! Integer-only Rust port of the deterministic engine in `frontend/src/core`,
//! so a contract can replay a run instead of trusting a reported score.
//!
//! Soroban rejects floating point and every byte of memory costs fees, so this
//! crate is `no_std`, allocation-free and integer-only. Parity with the
//! TypeScript engine is checked against fixtures generated from it
//! (`scripts/gen-engine-fixtures.ts`).
//!
//! Ported so far: the PRNG, monster stats and floor generation.
#![no_std]

mod floor;
mod layout;
mod list;
mod rng;
mod stats;

pub use floor::{generate_floor, Chest, Enemy, Floor, Loot, Room, RoomKind, Tile};
pub use layout::{Pos, BOARD_SIZE, TILES};
pub use list::List;
pub use rng::{fold_seed, Rng};
pub use stats::{enemy_stats, EnemyKind, EnemyRole, Item, Relic, Stats, Theme};

/// Deepest dungeon a match creator can pick.
pub const MAX_FLOORS: u32 = 5;
