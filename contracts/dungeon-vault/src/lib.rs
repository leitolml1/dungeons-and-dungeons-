//! # DungeonVault
//!
//! Escrow + match registry for **Stellar Dungeon: Winner Takes All**.
//!
//! One-signature lifecycle (what the game uses):
//! 1. `open_match` – the creator picks a SEP-41 token (USDC / USDT0), entry fee,
//!    seats and raid depth (1-5 floors), and takes the first seat paying the
//!    entry fee: room + deposit in ONE transaction.
//! 2. `join_with_session` – each player locks `entry_fee` and picks a class
//!    (their only signature). The last seat starts the match: a deterministic
//!    `seed` is derived from the ledger and every client generates the exact
//!    same multi-floor dungeon from it.
//! 3. `submit_signed` – each player posts the WHOLE scoreboard (one score per
//!    seat) + `actions_hash` (SHA-256 of the action log, so any match can be
//!    replayed and audited) signed by the throw-away ed25519 *session key* they
//!    registered when paying. Anyone may relay it, so no wallet pops up mid-game.
//! 4. When the last result lands and every player posted the same one, 100 % of
//!    the pool is paid to the winner in that same call. If they differ, nobody is
//!    paid: the match is `Disputed`.
//! 5. `resolve` – the referee settles it. Anyone posts the action log with each
//!    player's *seal* over their own actions; a referee contract replays it and
//!    the pool goes to whoever really won. Unproven disputes are refunded.
//!
//! Nobody can raise their own score alone: it only counts when the players who
//! lose by it sign it too, or when the match itself replays to it.
//!
//! Wallet-signed equivalents remain (`create_match` + `join_match`, `start_match`,
//! `submit_result`, `claim_prize`), plus `start_signed` to start a room early.
//! Safety valves: `cancel_match` (refund while waiting) and `force_finish`
//! (close a stalled or disputed match after `RESULT_WINDOW_LEDGERS` per floor).
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    symbol_short, token, xdr::ToXdr, Address, Bytes, BytesN, Env, Vec,
};

/// ~30 minutes at 5s/ledger per dungeon floor. After this window a stalled
/// match can be force-settled.
pub const RESULT_WINDOW_LEDGERS: u32 = 360;
pub const MIN_FLOORS: u32 = 1;
pub const MAX_FLOORS: u32 = 5;
pub const MIN_PLAYERS: u32 = 2;
pub const MAX_PLAYERS: u32 = 4;
pub const MAX_CLASS_ID: u32 = 3;

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 7 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 30 * DAY_IN_LEDGERS;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum MatchStatus {
    Waiting = 0,
    InProgress = 1,
    Finished = 2,
    Cancelled = 3,
    /// The players posted different results; the pool stays locked until the
    /// result window closes and is then refunded.
    Disputed = 4,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PlayerEntry {
    pub address: Address,
    pub class_id: u32,
    pub score: u32,
    /// The scoreboard this player posted, by seat (empty until they do).
    pub claim: Vec<u32>,
    pub actions_hash: BytesN<32>,
    pub has_submitted: bool,
    /// 1-based submission order (0 = not submitted). Used as the tie-breaker:
    /// on equal scores, whoever reached/posted the score first wins.
    pub submit_rank: u32,
    /// ed25519 public key allowed to sign this player's result (all zeros: none).
    pub session: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MatchInfo {
    pub id: u64,
    pub creator: Address,
    /// SAC / SEP-41 contract address of USDC or USDT0.
    pub token: Address,
    pub entry_fee: i128,
    pub max_players: u32,
    /// Dungeon depth (1-5 floors). Part of the deterministic replay input.
    pub floors: u32,
    pub player_count: u32,
    pub status: MatchStatus,
    pub seed: u64,
    pub started_ledger: u32,
    pub winner: Option<Address>,
    pub prize_claimed: bool,
}

/// A player's signature over the first `len` bytes of the action log, which
/// vouches for every action of theirs in it.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Seal {
    pub len: u32,
    pub signature: BytesN<64>,
}

/// Mirrors the referee's answer (`dungeon-referee`), lists indexed by seat.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Verdict {
    pub scores: Vec<u32>,
    pub ends: Vec<u32>,
    pub last: u32,
}

/// The contract that replays a match.
#[contractclient(name = "RefereeClient")]
pub trait Referee {
    fn replay(env: Env, seed: u64, floors: u32, classes: Vec<u32>, log: Bytes) -> Verdict;
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Referee,
    NextId,
    Match(u64),
    Players(u64),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    MatchNotFound = 1,
    InvalidPlayerCount = 2,
    InvalidEntryFee = 3,
    InvalidClass = 4,
    NotWaiting = 5,
    MatchFull = 6,
    AlreadyJoined = 7,
    NotEnoughPlayers = 8,
    NotInProgress = 9,
    NotAPlayer = 10,
    AlreadySubmitted = 11,
    NotFinished = 12,
    AlreadyClaimed = 13,
    Unauthorized = 14,
    WindowStillOpen = 15,
    NoWinner = 16,
    InvalidFloors = 17,
    /// The player joined without a session key, so only a wallet-signed call works.
    NoSessionKey = 18,
    /// A result needs exactly one score per seat.
    InvalidScores = 19,
    /// The referee cannot replay that log to the end of this match.
    InvalidLog = 20,
    /// Somebody other than the last player to act must have posted this log.
    NotEndorsed = 21,
    /// Every player needs a seal covering all of their own actions.
    UnsealedActions = 22,
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MatchCreated {
    #[topic]
    pub match_id: u64,
    pub creator: Address,
    pub token: Address,
    pub entry_fee: i128,
    pub max_players: u32,
    pub floors: u32,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PlayerJoined {
    #[topic]
    pub match_id: u64,
    pub player: Address,
    pub class_id: u32,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MatchStarted {
    #[topic]
    pub match_id: u64,
    pub seed: u64,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ResultSubmitted {
    #[topic]
    pub match_id: u64,
    pub player: Address,
    pub scores: Vec<u32>,
    pub actions_hash: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MatchDisputed {
    #[topic]
    pub match_id: u64,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MatchRefereed {
    #[topic]
    pub match_id: u64,
    pub log_hash: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MatchFinished {
    #[topic]
    pub match_id: u64,
    pub winner: Option<Address>,
    pub pool: i128,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PrizeClaimed {
    #[topic]
    pub match_id: u64,
    pub winner: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MatchCancelled {
    #[topic]
    pub match_id: u64,
    pub refunded: i128,
}

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------

#[contract]
pub struct DungeonVault;

#[contractimpl]
impl DungeonVault {
    /// `referee` is fixed for the life of the vault.
    pub fn __constructor(env: Env, referee: Address) {
        env.storage().instance().set(&DataKey::Referee, &referee);
    }

    /// Opens a new room for a `floors`-deep raid. Returns the `match_id`.
    pub fn create_match(
        env: Env,
        creator: Address,
        token: Address,
        entry_fee: i128,
        max_players: u32,
        floors: u32,
    ) -> Result<u64, Error> {
        creator.require_auth();
        new_match(&env, creator, token, entry_fee, max_players, floors)
    }

    /// Opens a room AND seats the creator (paying the entry fee) in one
    /// transaction, registering their session key. Returns the `match_id`.
    #[allow(clippy::too_many_arguments)]
    pub fn open_match(
        env: Env,
        creator: Address,
        token: Address,
        entry_fee: i128,
        max_players: u32,
        floors: u32,
        class_id: u32,
        session: BytesN<32>,
    ) -> Result<u64, Error> {
        creator.require_auth();
        if class_id > MAX_CLASS_ID {
            return Err(Error::InvalidClass);
        }
        let id = new_match(&env, creator.clone(), token, entry_fee, max_players, floors)?;
        seat(&env, creator, id, class_id, session, true)?;
        Ok(id)
    }

    /// Locks `entry_fee` from `player` into the vault and takes a seat.
    pub fn join_match(
        env: Env,
        player: Address,
        match_id: u64,
        class_id: u32,
    ) -> Result<(), Error> {
        player.require_auth();
        seat(
            &env,
            player,
            match_id,
            class_id,
            BytesN::from_array(&env, &[0u8; 32]),
            false,
        )?;
        Ok(())
    }

    /// Like `join_match`, also registering the player's session key. When this
    /// fills the last seat the match starts right away; returns the seed (0 while
    /// the room is still waiting for players).
    pub fn join_with_session(
        env: Env,
        player: Address,
        match_id: u64,
        class_id: u32,
        session: BytesN<32>,
    ) -> Result<u64, Error> {
        player.require_auth();
        seat(&env, player, match_id, class_id, session, true)
    }

    /// Starts the match and fixes the on-chain dungeon seed. Callable by the
    /// creator or by any seated player once at least 2 players joined.
    pub fn start_match(env: Env, caller: Address, match_id: u64) -> Result<u64, Error> {
        caller.require_auth();
        let mut info = load_match(&env, match_id)?;
        let players = load_players(&env, match_id);
        if caller != info.creator && !players.iter().any(|p| p.address == caller) {
            return Err(Error::Unauthorized);
        }
        begin(&env, &mut info, &players)
    }

    /// `start_match` authorised by a seated player's session key instead of a
    /// wallet (anyone may relay it). Lets a host start before the room is full.
    pub fn start_signed(
        env: Env,
        match_id: u64,
        player: Address,
        signature: BytesN<64>,
    ) -> Result<u64, Error> {
        let mut info = load_match(&env, match_id)?;
        let players = load_players(&env, match_id);
        let entry = players
            .iter()
            .find(|p| p.address == player)
            .ok_or(Error::Unauthorized)?;
        let msg = (
            symbol_short!("start"),
            env.current_contract_address(),
            match_id,
            player,
        )
            .to_xdr(&env);
        verify_session(&env, &entry.session, &msg, &signature)?;
        begin(&env, &mut info, &players)
    }

    /// Posts the final scoreboard (one score per seat) and the SHA-256 hash of
    /// the action log. When the last player submits, a unanimous result is paid
    /// out automatically; any difference marks the match as disputed.
    pub fn submit_result(
        env: Env,
        player: Address,
        match_id: u64,
        scores: Vec<u32>,
        actions_hash: BytesN<32>,
    ) -> Result<(), Error> {
        player.require_auth();
        record_result(&env, player, match_id, scores, actions_hash)
    }

    /// `submit_result` signed with the player's session key: anyone may relay
    /// it, so the player's wallet is not asked to sign again at the end. The
    /// signed message is the XDR of
    /// `("result", vault_address, match_id, player, scores, actions_hash)`.
    pub fn submit_signed(
        env: Env,
        match_id: u64,
        player: Address,
        scores: Vec<u32>,
        actions_hash: BytesN<32>,
        signature: BytesN<64>,
    ) -> Result<(), Error> {
        let players = load_players(&env, match_id);
        let entry = players
            .iter()
            .find(|p| p.address == player)
            .ok_or(Error::NotAPlayer)?;
        let msg = (
            symbol_short!("result"),
            env.current_contract_address(),
            match_id,
            player.clone(),
            scores.clone(),
            actions_hash.clone(),
        )
            .to_xdr(&env);
        verify_session(&env, &entry.session, &msg, &signature)?;
        record_result(&env, player, match_id, scores, actions_hash)
    }

    /// Pays 100 % of the pool to the winner if it was not paid automatically
    /// (matches settle and pay in the same call, so this is a fallback).
    /// Anyone may trigger it; funds can only ever go to the recorded winner, once.
    pub fn claim_prize(env: Env, match_id: u64) -> Result<i128, Error> {
        let mut info = load_match(&env, match_id)?;
        if info.status != MatchStatus::Finished {
            return Err(Error::NotFinished);
        }
        if info.prize_claimed {
            return Err(Error::AlreadyClaimed);
        }
        pay_winner(&env, &mut info)
    }

    /// Creator can cancel a room that has not started; every deposit is refunded.
    pub fn cancel_match(env: Env, creator: Address, match_id: u64) -> Result<(), Error> {
        creator.require_auth();
        let mut info = load_match(&env, match_id)?;
        if info.creator != creator {
            return Err(Error::Unauthorized);
        }
        if info.status != MatchStatus::Waiting {
            return Err(Error::NotWaiting);
        }
        let players = load_players(&env, match_id);
        info.status = MatchStatus::Cancelled;
        info.prize_claimed = true;
        save_match(&env, &info);

        let refunded = refund_all(&env, &info, &players);
        MatchCancelled { match_id, refunded }.publish(&env);
        Ok(())
    }

    /// Settles a match by replaying it: anyone may call, with the action log and
    /// one seal per seat. It is accepted when the replay reaches the end of this
    /// match, every player sealed their own actions, and a player other than the
    /// last one to act posted this log's hash. That last condition is what stops
    /// somebody from rewriting their own final turn: nobody else ever signed it.
    pub fn resolve(env: Env, match_id: u64, log: Bytes, seals: Vec<Seal>) -> Result<(), Error> {
        let mut info = load_match(&env, match_id)?;
        if info.status != MatchStatus::InProgress && info.status != MatchStatus::Disputed {
            return Err(Error::NotInProgress);
        }
        let players = load_players(&env, match_id);
        if seals.len() != players.len() {
            return Err(Error::UnsealedActions);
        }
        let verdict = replay(&env, &info, &players, &log)?;

        let log_hash = env.crypto().sha256(&log).to_bytes();
        let endorsed = players.iter().enumerate().any(|(i, p)| {
            i as u32 != verdict.last && p.has_submitted && p.actions_hash == log_hash
        });
        if !endorsed {
            return Err(Error::NotEndorsed);
        }
        check_seals(&env, match_id, &players, &log, &seals, &verdict.ends)?;

        MatchRefereed { match_id, log_hash }.publish(&env);
        finalize(&env, &mut info, &players, &verdict.scores);
        Ok(())
    }

    /// Closes a match that could not settle by itself, after the result window
    /// (longer for deeper raids). A stalled match is paid if at least half the
    /// seats posted and they all agree, so leaving does not veto a result.
    /// Otherwise (disputed, silent or contradictory) every deposit is refunded.
    pub fn force_finish(env: Env, match_id: u64) -> Result<(), Error> {
        let mut info = load_match(&env, match_id)?;
        let disputed = info.status == MatchStatus::Disputed;
        if !disputed && info.status != MatchStatus::InProgress {
            return Err(Error::NotInProgress);
        }
        if env.ledger().sequence() < info.started_ledger.saturating_add(result_window(&info)) {
            return Err(Error::WindowStillOpen);
        }
        let players = load_players(&env, match_id);
        let posted = players.iter().filter(|p| p.has_submitted).count() as u32;
        let agreed = if !disputed && posted * 2 >= players.len() {
            agreed_claim(&players)
        } else {
            None
        };
        match agreed {
            Some(scores) => finalize(&env, &mut info, &players, &scores),
            None => {
                info.status = MatchStatus::Cancelled;
                info.prize_claimed = true;
                save_match(&env, &info);
                let refunded = refund_all(&env, &info, &players);
                MatchCancelled { match_id, refunded }.publish(&env);
            }
        }
        Ok(())
    }

    // ----------------------------- queries --------------------------------

    pub fn get_match(env: Env, match_id: u64) -> Result<MatchInfo, Error> {
        load_match(&env, match_id)
    }

    pub fn get_players(env: Env, match_id: u64) -> Result<Vec<PlayerEntry>, Error> {
        load_match(&env, match_id)?;
        Ok(load_players(&env, match_id))
    }

    /// Id that the next `create_match` will return (useful for lobbies).
    pub fn next_match_id(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::NextId).unwrap_or(1)
    }
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

/// `seed = timestamp ^ rotl(sequence, 17)` (per spec), additionally mixed with the
/// match id so two matches started in the same ledger still get different maps.
fn derive_seed(env: &Env, match_id: u64) -> u64 {
    let ts = env.ledger().timestamp();
    let seq = env.ledger().sequence() as u64;
    let base = ts ^ seq.rotate_left(17);
    base ^ match_id.wrapping_mul(0x9E37_79B9_7F4A_7C15)
}

/// Ledgers a raid gets before it can be force-settled (scales with its depth).
pub fn result_window(info: &MatchInfo) -> u32 {
    RESULT_WINDOW_LEDGERS.saturating_mul(info.floors.max(1))
}

fn new_match(
    env: &Env,
    creator: Address,
    token: Address,
    entry_fee: i128,
    max_players: u32,
    floors: u32,
) -> Result<u64, Error> {
    if !(MIN_PLAYERS..=MAX_PLAYERS).contains(&max_players) {
        return Err(Error::InvalidPlayerCount);
    }
    if entry_fee <= 0 {
        return Err(Error::InvalidEntryFee);
    }
    if !(MIN_FLOORS..=MAX_FLOORS).contains(&floors) {
        return Err(Error::InvalidFloors);
    }

    let id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(1);
    env.storage().instance().set(&DataKey::NextId, &(id + 1));
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

    let info = MatchInfo {
        id,
        creator: creator.clone(),
        token: token.clone(),
        entry_fee,
        max_players,
        floors,
        player_count: 0,
        status: MatchStatus::Waiting,
        seed: 0,
        started_ledger: 0,
        winner: None,
        prize_claimed: false,
    };
    save_match(env, &info);
    save_players(env, id, &Vec::new(env));

    MatchCreated {
        match_id: id,
        creator,
        token,
        entry_fee,
        max_players,
        floors,
    }
    .publish(env);
    Ok(id)
}

/// Seats `player` (auth already checked) and takes the entry fee. With
/// `auto_start`, filling the last seat starts the match; returns the seed (0 if
/// the match has not started).
fn seat(
    env: &Env,
    player: Address,
    match_id: u64,
    class_id: u32,
    session: BytesN<32>,
    auto_start: bool,
) -> Result<u64, Error> {
    if class_id > MAX_CLASS_ID {
        return Err(Error::InvalidClass);
    }
    let mut info = load_match(env, match_id)?;
    if info.status != MatchStatus::Waiting {
        return Err(Error::NotWaiting);
    }
    let mut players = load_players(env, match_id);
    if players.len() >= info.max_players {
        return Err(Error::MatchFull);
    }
    if players.iter().any(|p| p.address == player) {
        return Err(Error::AlreadyJoined);
    }

    // Effects before interaction.
    players.push_back(PlayerEntry {
        address: player.clone(),
        class_id,
        score: 0,
        claim: Vec::new(env),
        actions_hash: BytesN::from_array(env, &[0u8; 32]),
        has_submitted: false,
        submit_rank: 0,
        session,
    });
    info.player_count = players.len();
    save_players(env, match_id, &players);
    save_match(env, &info);

    token::Client::new(env, &info.token).transfer(
        &player,
        env.current_contract_address(),
        &info.entry_fee,
    );

    PlayerJoined {
        match_id,
        player,
        class_id,
    }
    .publish(env);

    if auto_start && players.len() == info.max_players {
        return begin(env, &mut info, &players);
    }
    Ok(0)
}

/// Waiting -> InProgress with the ledger-derived seed.
fn begin(env: &Env, info: &mut MatchInfo, players: &Vec<PlayerEntry>) -> Result<u64, Error> {
    if info.status != MatchStatus::Waiting {
        return Err(Error::NotWaiting);
    }
    if players.len() < MIN_PLAYERS {
        return Err(Error::NotEnoughPlayers);
    }
    let seed = derive_seed(env, info.id);
    info.seed = seed;
    info.status = MatchStatus::InProgress;
    info.started_ledger = env.ledger().sequence();
    save_match(env, info);
    MatchStarted {
        match_id: info.id,
        seed,
    }
    .publish(env);
    Ok(seed)
}

/// Traps unless `signature` is `session`'s ed25519 signature of `msg`.
fn verify_session(
    env: &Env,
    session: &BytesN<32>,
    msg: &Bytes,
    signature: &BytesN<64>,
) -> Result<(), Error> {
    if session.to_array() == [0u8; 32] {
        return Err(Error::NoSessionKey);
    }
    env.crypto().ed25519_verify(session, msg, signature);
    Ok(())
}

fn record_result(
    env: &Env,
    player: Address,
    match_id: u64,
    scores: Vec<u32>,
    actions_hash: BytesN<32>,
) -> Result<(), Error> {
    let mut info = load_match(env, match_id)?;
    if info.status != MatchStatus::InProgress {
        return Err(Error::NotInProgress);
    }
    let mut players = load_players(env, match_id);
    let idx = players
        .iter()
        .position(|p| p.address == player)
        .ok_or(Error::NotAPlayer)? as u32;
    if scores.len() != players.len() {
        return Err(Error::InvalidScores);
    }

    let mut entry = players.get_unchecked(idx);
    if entry.has_submitted {
        return Err(Error::AlreadySubmitted);
    }
    let rank = players.iter().filter(|p| p.has_submitted).count() as u32 + 1;
    entry.score = scores.get_unchecked(idx);
    entry.claim = scores.clone();
    entry.actions_hash = actions_hash.clone();
    entry.has_submitted = true;
    entry.submit_rank = rank;
    players.set(idx, entry);
    save_players(env, match_id, &players);

    ResultSubmitted {
        match_id,
        player,
        scores,
        actions_hash,
    }
    .publish(env);

    if rank == players.len() {
        match agreed_claim(&players) {
            Some(agreed) => finalize(env, &mut info, &players, &agreed),
            None => {
                info.status = MatchStatus::Disputed;
                save_match(env, &info);
                MatchDisputed { match_id }.publish(env);
            }
        }
    }
    Ok(())
}

/// The scoreboard every posted result states, `None` if two differ (in scores or
/// action log) or nobody posted.
fn agreed_claim(players: &Vec<PlayerEntry>) -> Option<Vec<u32>> {
    let mut posted = players.iter().filter(|p| p.has_submitted);
    let first = posted.next()?;
    posted
        .all(|p| p.claim == first.claim && p.actions_hash == first.actions_hash)
        .then_some(first.claim)
}

/// Transfers the whole pool to the recorded winner and marks it paid.
fn pay_winner(env: &Env, info: &mut MatchInfo) -> Result<i128, Error> {
    let winner = info.winner.clone().ok_or(Error::NoWinner)?;
    let pool = info.entry_fee * info.player_count as i128;
    info.prize_claimed = true;
    save_match(env, info);
    token::Client::new(env, &info.token).transfer(&env.current_contract_address(), &winner, &pool);
    PrizeClaimed {
        match_id: info.id,
        winner,
        amount: pool,
    }
    .publish(env);
    Ok(pool)
}

/// Asks the referee what the log really says about this match.
fn replay(
    env: &Env,
    info: &MatchInfo,
    players: &Vec<PlayerEntry>,
    log: &Bytes,
) -> Result<Verdict, Error> {
    let referee: Address = env
        .storage()
        .instance()
        .get(&DataKey::Referee)
        .ok_or(Error::InvalidLog)?;
    let mut classes = Vec::new(env);
    for p in players.iter() {
        classes.push_back(p.class_id);
    }
    match RefereeClient::new(env, &referee).try_replay(&info.seed, &info.floors, &classes, log) {
        Ok(Ok(verdict)) => Ok(verdict),
        _ => Err(Error::InvalidLog),
    }
}

/// Every seat that acted must have signed a prefix of the log reaching past its
/// last action. The signed message is the XDR of
/// `("seal", vault_address, match_id, player, len, sha256(log[..len]))`.
fn check_seals(
    env: &Env,
    match_id: u64,
    players: &Vec<PlayerEntry>,
    log: &Bytes,
    seals: &Vec<Seal>,
    ends: &Vec<u32>,
) -> Result<(), Error> {
    for ((player, seal), end) in players.iter().zip(seals.iter()).zip(ends.iter()) {
        if end == 0 {
            continue;
        }
        if seal.len < end || seal.len > log.len() {
            return Err(Error::UnsealedActions);
        }
        let msg = (
            symbol_short!("seal"),
            env.current_contract_address(),
            match_id,
            player.address,
            seal.len,
            env.crypto().sha256(&log.slice(..seal.len)).to_bytes(),
        )
            .to_xdr(env);
        verify_session(env, &player.session, &msg, &seal.signature)?;
    }
    Ok(())
}

/// Highest score wins; ties go to the lowest `submit_rank` (first to post),
/// and a seat that never posted loses a tie against one that did.
fn pick_winner(players: &Vec<PlayerEntry>, scores: &Vec<u32>) -> Option<Address> {
    let rank = |p: &PlayerEntry| {
        if p.has_submitted {
            p.submit_rank
        } else {
            u32::MAX
        }
    };
    let mut best: Option<(u32, u32, Address)> = None;
    for (p, score) in players.iter().zip(scores.iter()) {
        let better = best
            .as_ref()
            .is_none_or(|(top, first, _)| score > *top || (score == *top && rank(&p) < *first));
        if better {
            best = Some((score, rank(&p), p.address));
        }
    }
    best.map(|(_, _, winner)| winner)
}

/// Records the agreed scores, decides the winner and pays them in the same call
/// (winner takes all).
fn finalize(env: &Env, info: &mut MatchInfo, players: &Vec<PlayerEntry>, scores: &Vec<u32>) {
    let mut settled = Vec::new(env);
    for (mut p, score) in players.iter().zip(scores.iter()) {
        p.score = score;
        settled.push_back(p);
    }
    save_players(env, info.id, &settled);

    info.winner = pick_winner(players, scores);
    info.status = MatchStatus::Finished;
    save_match(env, info);
    MatchFinished {
        match_id: info.id,
        winner: info.winner.clone(),
        pool: info.entry_fee * info.player_count as i128,
    }
    .publish(env);
    if info.winner.is_some() {
        let _ = pay_winner(env, info);
    }
}

fn refund_all(env: &Env, info: &MatchInfo, players: &Vec<PlayerEntry>) -> i128 {
    let client = token::Client::new(env, &info.token);
    let mut total = 0i128;
    for p in players.iter() {
        client.transfer(&env.current_contract_address(), &p.address, &info.entry_fee);
        total += info.entry_fee;
    }
    total
}

fn load_match(env: &Env, id: u64) -> Result<MatchInfo, Error> {
    env.storage()
        .persistent()
        .get(&DataKey::Match(id))
        .ok_or(Error::MatchNotFound)
}

fn save_match(env: &Env, info: &MatchInfo) {
    let key = DataKey::Match(info.id);
    env.storage().persistent().set(&key, info);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn load_players(env: &Env, id: u64) -> Vec<PlayerEntry> {
    env.storage()
        .persistent()
        .get(&DataKey::Players(id))
        .unwrap_or_else(|| Vec::new(env))
}

fn save_players(env: &Env, id: u64, players: &Vec<PlayerEntry>) {
    let key = DataKey::Players(id);
    env.storage().persistent().set(&key, players);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

#[cfg(test)]
mod test;
