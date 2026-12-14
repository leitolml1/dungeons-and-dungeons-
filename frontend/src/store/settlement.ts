/**
 * The end of an on-chain match. The vault pays only when every player signs the
 * same scoreboard, so each client signs all the scores, not just its own.
 * SDK-free: the chain calls are passed in.
 */
import type { FinalStanding } from '../core/types';
import { errorText } from '../stellar/errors';
import { MatchStatus, type MatchInfo, type PlayerEntry } from '../stellar/vaultTypes';

const POLL_MS = 4000;
/** ~6 minutes of waiting for the other players before giving control back. */
const MAX_POLLS = 90;
/** The vault's `WindowStillOpen`. */
const WINDOW_OPEN = /Error\(Contract, #15\)/;

/** The scoreboard every player signs: one score per on-chain seat. */
export function scoreboard(seats: PlayerEntry[], standings: FinalStanding[]): number[] {
  return seats.map(({ address }) => {
    const found = standings.find((st) => st.id === address);
    if (!found) throw new Error(`No score for seat ${address}`);
    return found.finalScore;
  });
}

export type Outcome = {
  kind: 'finished' | 'refunded' | 'disputed' | 'pending';
  info: MatchInfo;
  /** The referee replayed the match to settle it. */
  refereed: boolean;
};

export interface MatchAccess {
  getMatch: () => Promise<MatchInfo>;
  forceFinish: () => Promise<unknown>;
  /** Submits the action log to the referee (only matches with seals). */
  resolve?: () => Promise<unknown>;
  wait?: (ms: number) => Promise<void>;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const KIND: Record<MatchStatus, Outcome['kind']> = {
  [MatchStatus.Waiting]: 'pending',
  [MatchStatus.InProgress]: 'pending',
  [MatchStatus.Finished]: 'finished',
  [MatchStatus.Cancelled]: 'refunded',
  [MatchStatus.Disputed]: 'disputed',
};

const isOpen = (info: MatchInfo) => info.status === MatchStatus.InProgress || info.status === MatchStatus.Disputed;

/**
 * Waits for the match to settle. A disputed or stalled one goes to the referee
 * and, if the log cannot prove it, is force-closed, which the vault only allows
 * after its result window.
 */
export async function closeMatch({ getMatch, forceFinish, resolve, wait = sleep }: MatchAccess, polls = MAX_POLLS): Promise<Outcome> {
  let info = await getMatch();
  for (let i = 0; i < polls && info.status === MatchStatus.InProgress; i++) {
    await wait(POLL_MS);
    info = await getMatch();
  }
  let refereed = false;
  if (isOpen(info) && resolve) {
    try {
      await resolve();
      refereed = true;
      info = await getMatch();
    } catch (e) {
      // Not provable (yet): the window below still protects every deposit.
      console.warn('[stellar-dungeon] referee:', errorText(e));
    }
  }
  if (isOpen(info)) {
    try {
      await forceFinish();
      info = await getMatch();
    } catch (e) {
      if (!WINDOW_OPEN.test(errorText(e))) throw e;
    }
  }
  return { kind: KIND[info.status], info, refereed };
}
