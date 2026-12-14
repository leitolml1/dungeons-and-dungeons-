//! The binary action log written by `frontend/src/core/log.ts`, and its replay.

use crate::game::{Action, Game, Illegal, MAX_PLAYERS};
use crate::layout::Pos;

const VERSION: u8 = 1;
/// Version, floors and the u64 seed.
pub const HEADER_BYTES: usize = 10;
const HAS_TARGET: u8 = 1;
const HAS_TILE: u8 = 2;

/// One logged action and who played it.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Entry {
    pub player: usize,
    pub action: Action,
}

struct Reader<'a> {
    data: &'a [u8],
    at: usize,
}

impl Reader<'_> {
    fn byte(&mut self) -> Result<u8, Illegal> {
        let b = *self.data.get(self.at).ok_or(Illegal)?;
        self.at += 1;
        Ok(b)
    }

    fn code(&mut self) -> Result<u16, Illegal> {
        Ok(u16::from_be_bytes([self.byte()?, self.byte()?]))
    }

    fn tile(&mut self) -> Result<Pos, Illegal> {
        let x = i32::from(self.byte()?);
        Ok(Pos::new(x, i32::from(self.byte()?)))
    }

    fn entry(&mut self) -> Result<Entry, Illegal> {
        let head = self.byte()?;
        let action = match head >> 3 & 7 {
            0 => Action::End,
            1 => Action::Move(self.tile()?),
            2 => Action::Attack(self.code()?),
            3 => Action::Open(self.byte()?),
            4 => Action::Use(self.byte()?),
            5 => Action::Ability {
                target: (head & HAS_TARGET != 0).then(|| self.code()).transpose()?,
                to: (head & HAS_TILE != 0).then(|| self.tile()).transpose()?,
            },
            _ => return Err(Illegal),
        };
        Ok(Entry {
            player: (head >> 6).into(),
            action,
        })
    }
}

/// Reads the action starting at byte `at`; returns it and where the next starts.
pub fn read_entry(data: &[u8], at: usize) -> Result<(Entry, usize), Illegal> {
    let mut reader = Reader { data, at };
    let entry = reader.entry()?;
    Ok((entry, reader.at))
}

/// A replayed log.
pub struct Replay {
    pub game: Game,
    /// Log length right after each seat's last action (0: it never acted).
    pub ends: [usize; MAX_PLAYERS],
    /// The seat that played the final action.
    pub last: usize,
}

/// Re-runs a whole match. `Illegal` if the log belongs to another match or
/// holds a move nobody could have made.
pub fn replay(seed: u64, floors: u32, classes: &[u32], log: &[u8]) -> Result<Replay, Illegal> {
    let mut game = Game::new(seed, floors, classes).ok_or(Illegal)?;
    let header = log.get(..HEADER_BYTES).ok_or(Illegal)?;
    if header[0] != VERSION || u32::from(header[1]) != floors || header[2..] != seed.to_be_bytes() {
        return Err(Illegal);
    }
    let mut at = HEADER_BYTES;
    let mut ends = [0; MAX_PLAYERS];
    let mut last = 0;
    while at < log.len() {
        let (entry, next) = read_entry(log, at)?;
        if entry.player != game.current {
            return Err(Illegal);
        }
        game.apply(entry.action)?;
        at = next;
        ends[entry.player] = at;
        last = entry.player;
    }
    Ok(Replay { game, ends, last })
}
