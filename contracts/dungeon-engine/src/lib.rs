//! Integer-only Rust port of the deterministic engine in `frontend/src/core`,
//! so a contract can replay a run instead of trusting a reported score.
//!
//! Soroban rejects floating point and every byte of memory costs fees, so this
//! crate is `no_std`, allocation-free and integer-only. Parity with the
//! TypeScript engine is checked against fixtures generated from it
//! (`scripts/gen-engine-fixtures.ts`).
//!
//! Everything that decides who wins is ported: floor generation, the rules,
//! the monsters and the binary action log ([`replay`]).
#![no_std]

mod actions;
mod board;
mod enemy;
mod floor;
mod game;
mod layout;
mod list;
mod log;
mod rng;
mod rules;
mod stats;

pub use floor::{generate_floor, Chest, Enemy, Floor, Loot, Room, RoomKind, Tile};
pub use game::{Action, ChestState, Class, Foe, Game, Hero, Illegal, LootState, Tag, MAX_PLAYERS};
pub use layout::{Pos, BOARD_SIZE, TILES};
pub use list::List;
pub use log::{read_entry, replay, Entry, Replay, HEADER_BYTES};
pub use rng::{fold_seed, Rng};
pub use stats::{enemy_stats, EnemyKind, EnemyRole, Item, Relic, Stats, Theme};

/// Deepest dungeon a match creator can pick.
pub const MAX_FLOORS: u32 = 5;
