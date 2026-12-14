import { describe, expect, it } from 'vitest';
import { toHex } from '../core/combatEngine';
import { encodeLog } from '../core/log';
import type { LoggedAction } from '../core/types';
import type { SessionKey } from '../stellar/session';
import { createMatchSeals, createSealBook } from './seals';

const seal = (len: number) => ({ len, signature: new Uint8Array(64).fill(len) });

describe('seal book', () => {
  it('keeps the longest seal of each seat, whatever order they arrive in', () => {
    const book = createSealBook();
    book.keep(1, seal(20));
    book.keep(1, seal(12));
    book.keep(0, seal(14));

    expect(book.forSeats(3).map((s) => s.len)).toEqual([14, 20, 0]);
  });

  it('starts over for a new match', () => {
    const book = createSealBook();
    book.keep(0, seal(10));

    book.clear();

    expect(book.forSeats(1)[0].len).toBe(0);
  });
});

/** A stand-in signer: the "signature" is the length it signed, repeated. */
const signing = {
  sealLog: (_key: SessionKey, _id: bigint, _player: string, prefix: Uint8Array) => ({ len: prefix.length, signature: new Uint8Array(64).fill(prefix.length) }),
  isSealValid: (_key: Uint8Array, _id: bigint, _player: string, prefix: Uint8Array, signature: Uint8Array) => signature[0] === prefix.length,
};
const seats = [
  { address: 'A', session: new Uint8Array(32).fill(1) },
  { address: 'B', session: new Uint8Array(32) }, // joined without a session key
];
const match = { seed: '7', floors: 1, matchId: 1n, seats };
const log: LoggedAction[] = [
  { p: 0, a: { type: 'end' } },
  { p: 1, a: { type: 'end' } },
];
const sigFor = (upTo: LoggedAction[]) => toHex(new Uint8Array(64).fill(encodeLog('7', upTo, 1).length));

describe('seals of a match', () => {
  it('signs its own moves and hands the referee the log with one seal per seat', () => {
    const seals = createMatchSeals(signing, match);
    const sent = seals.sign(0, log.slice(0, 1), {} as SessionKey);
    const proof = seals.proof(log);

    expect(sent).toEqual({ len: 11, sig: sigFor(log.slice(0, 1)) });
    expect(proof.log).toEqual(encodeLog('7', log, 1));
    expect(proof.seals.map((s) => s.len)).toEqual([11, 0]);
  });

  it('keeps a rival seal only if it checks out against that much of the log', () => {
    const seals = createMatchSeals(signing, match);

    expect(seals.accept(0, log, 'ff'.repeat(64))).toBe(false);
    expect(seals.accept(0, log, undefined)).toBe(false);
    expect(seals.accept(0, log, sigFor(log.slice(0, 1)), 11)).toBe(true);
    expect(seals.accept(0, log, sigFor(log), 999)).toBe(false);
    expect(seals.proof(log).seals[0].len).toBe(11);
  });

  it('cannot demand a seal from a seat that has no session key', () => {
    expect(createMatchSeals(signing, match).accept(1, log, undefined)).toBe(true);
  });
});
