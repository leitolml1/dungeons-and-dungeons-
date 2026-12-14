//! # DungeonReferee
//!
//! Re-runs a match from its action log with the same rules the game uses, so
//! `DungeonVault` can settle a dispute without trusting anybody's score. It is a
//! pure function of its arguments: no storage, no authorisations, no funds.
#![no_std]

use dungeon_engine::{replay, MAX_PLAYERS};
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Bytes, Env, Vec};

/// Longest log a match can produce, with room to spare.
pub const MAX_LOG: usize = 8192;

/// What the replay proves. The lists are indexed by seat.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Verdict {
    pub scores: Vec<u32>,
    /// Log length right after each seat's last action (0: it never acted).
    pub ends: Vec<u32>,
    /// The seat that played the final action.
    pub last: u32,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RefereeError {
    /// Another match, too long, or a move nobody could have made.
    IllegalLog = 1,
    /// The log stops before the match ends.
    Unfinished = 2,
}

#[contract]
pub struct DungeonReferee;

#[contractimpl]
impl DungeonReferee {
    pub fn replay(
        env: Env,
        seed: u64,
        floors: u32,
        classes: Vec<u32>,
        log: Bytes,
    ) -> Result<Verdict, RefereeError> {
        let len = log.len() as usize;
        let seats = classes.len() as usize;
        if len > MAX_LOG || seats > MAX_PLAYERS {
            return Err(RefereeError::IllegalLog);
        }
        let mut data = [0u8; MAX_LOG];
        log.copy_into_slice(&mut data[..len]);
        let mut ids = [0u32; MAX_PLAYERS];
        for (slot, id) in ids.iter_mut().zip(classes.iter()) {
            *slot = id;
        }

        let played = replay(seed, floors, &ids[..seats], &data[..len])
            .map_err(|_| RefereeError::IllegalLog)?;
        if !played.game.over {
            return Err(RefereeError::Unfinished);
        }
        let ends = played.ends.map(|end| end as u32);
        Ok(Verdict {
            scores: Vec::from_slice(&env, &played.game.scores()),
            ends: Vec::from_slice(&env, &ends[..seats]),
            last: played.last as u32,
        })
    }
}
