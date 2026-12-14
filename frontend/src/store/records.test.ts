import { describe, expect, it } from 'vitest';
import { MatchStatus, type MatchRecord } from '../stellar/vaultTypes';
import { champions, finished, openRooms, secondsSince } from './records';

const match = (id: number, status: MatchStatus, seats: string[], extra: { winner?: string; max?: number } = {}): MatchRecord => ({
  info: {
    id: BigInt(id),
    status,
    entry_fee: 10n,
    player_count: seats.length,
    max_players: extra.max ?? 2,
    winner: extra.winner,
  } as MatchRecord['info'],
  players: seats.map((address) => ({ address }) as MatchRecord['players'][number]),
});

const history = [
  match(5, MatchStatus.Waiting, ['A']),
  match(4, MatchStatus.Finished, ['A', 'B'], { winner: 'B' }),
  match(3, MatchStatus.Cancelled, ['A', 'B']),
  match(2, MatchStatus.Finished, ['B', 'C', 'A'], { winner: 'B' }),
  match(1, MatchStatus.Finished, ['A', 'C'], { winner: 'A' }),
];

describe('open rooms', () => {
  it('lists the rooms still waiting for a player, newest first', () => {
    const full = match(6, MatchStatus.Waiting, ['A', 'B']);

    expect(openRooms([full, ...history]).map((m) => m.info.id)).toEqual([5n]);
  });
});

describe('hall of fame', () => {
  it('ranks by money won, counting only settled matches', () => {
    expect(champions(history)).toEqual([
      { address: 'B', wins: 2, played: 2, winnings: 50n },
      { address: 'A', wins: 1, played: 3, winnings: 20n },
      { address: 'C', wins: 0, played: 2, winnings: 0n },
    ]);
  });

  it('keeps the latest results with their pot', () => {
    expect(finished(history, 2).map((r) => [r.id, r.winner, r.prize])).toEqual([
      [4n, 'B', 20n],
      [2n, 'B', 30n],
    ]);
  });

  it('dates a match from the ledgers since it started', () => {
    expect(secondsSince(1_000, 1_120)).toBe(600);
    expect(secondsSince(1_000, 990)).toBe(0);
  });
});
