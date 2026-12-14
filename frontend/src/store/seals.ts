/**
 * The seals gathered during a match: each player's signature over the action log
 * up to their latest move. The referee needs one per seat, and a longer one
 * covers everything a shorter one did, so only the longest is kept.
 */
import { toHex } from '../core/combatEngine';
import { encodeLog } from '../core/log';
import type { LoggedAction } from '../core/types';
import type { SessionKey } from '../stellar/session';
import type { Seal } from '../stellar/vaultTypes';

const NONE: Seal = { len: 0, signature: new Uint8Array(64) };
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

export function createSealBook() {
  const seals = new Map<number, Seal>();
  return {
    keep(seat: number, seal: Seal) {
      if (seal.len > (seals.get(seat)?.len ?? 0)) seals.set(seat, seal);
    },
    /** One per seat, in order; an empty one where nothing arrived. */
    forSeats: (count: number): Seal[] => Array.from({ length: count }, (_, seat) => seals.get(seat) ?? NONE),
    clear: () => seals.clear(),
  };
}

type Signing = Pick<typeof import('../stellar/chain'), 'sealLog' | 'isSealValid'>;

export interface SealedMatch {
  seed: string;
  floors: number;
  matchId: bigint;
  /** On-chain seats, in order. */
  seats: { address: string; session: Uint8Array }[];
}

/**
 * Signs this browser's moves and checks everyone else's during a P2P match, so
 * the referee can later prove who played what. Seals travel as hex strings.
 */
export function createMatchSeals(chain: Signing, { seed, floors, matchId, seats }: SealedMatch) {
  const book = createSealBook();
  const bytes = (log: LoggedAction[]) => encodeLog(seed, log, floors);
  /** A seat that joined without a session key cannot seal anything. */
  const keyless = (seat: number) => seats[seat].session.every((b) => b === 0);

  return {
    /** Seals `log`, whose last moves belong to `seat`; returns what to send. */
    sign(seat: number, log: LoggedAction[], key: SessionKey) {
      const seal = chain.sealLog(key, matchId, seats[seat].address, bytes(log));
      book.keep(seat, seal);
      return { len: seal.len, sig: toHex(seal.signature) };
    },
    /**
     * Keeps a seal received for `seat` over the first `len` bytes of `log` (all
     * of it by default). False when the move should not be believed.
     */
    accept(seat: number, log: LoggedAction[], sig: string | undefined, len?: number): boolean {
      if (keyless(seat)) return true;
      if (!sig) return false;
      const prefix = bytes(log).slice(0, len);
      const signature = fromHex(sig);
      if (prefix.length !== (len ?? prefix.length) || !chain.isSealValid(seats[seat].session, matchId, seats[seat].address, prefix, signature)) return false;
      book.keep(seat, { len: prefix.length, signature });
      return true;
    },
    /** What the referee needs. */
    proof: (log: LoggedAction[]) => ({ log: bytes(log), seals: book.forSeats(seats.length) }),
  };
}

export type MatchSeals = ReturnType<typeof createMatchSeals>;
