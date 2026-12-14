/** DungeonVault data shapes (SDK-free, so UI code can use them without loading the Stellar SDK). */
export enum MatchStatus {
  Waiting = 0,
  InProgress = 1,
  Finished = 2,
  Cancelled = 3,
  /** The players signed different results: nobody is paid, deposits come back. */
  Disputed = 4,
}

export interface MatchInfo {
  id: bigint;
  creator: string;
  token: string;
  entry_fee: bigint;
  max_players: number;
  /** Raid depth: 1-5 dungeon floors (part of the replay input). */
  floors: number;
  player_count: number;
  status: MatchStatus;
  seed: bigint;
  started_ledger: number;
  winner?: string;
  prize_claimed: boolean;
}

export interface PlayerEntry {
  address: string;
  class_id: number;
  score: number;
  /** The scoreboard this player signed, by seat (empty until they do). */
  claim: number[];
  /** 32 bytes (a Buffer at runtime, typed as its base class). */
  actions_hash: Uint8Array;
  has_submitted: boolean;
  submit_rank: number;
  /** ed25519 session key allowed to sign this player's result (zeros: none). */
  session: Uint8Array;
}

/** A player's signature over the first `len` bytes of the action log. */
export interface Seal {
  len: number;
  signature: Uint8Array;
}

/** A match with its seats, as the lobby lists it. */
export interface MatchRecord {
  info: MatchInfo;
  players: PlayerEntry[];
}

export interface TxResult<T> {
  value: T;
  hash: string;
}
