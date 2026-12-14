import { describe, expect, it, vi } from 'vitest';
import { MatchStatus, type MatchInfo, type PlayerEntry } from '../stellar/vaultTypes';
import type { FinalStanding } from '../core/types';
import { closeMatch, scoreboard } from './settlement';

const seat = (address: string) => ({ address }) as PlayerEntry;
const standing = (id: string, finalScore: number) => ({ id, finalScore }) as FinalStanding;
const match = (status: MatchStatus) => ({ status }) as MatchInfo;

/** A vault whose match goes through `statuses`, one per read. */
function chain(statuses: MatchStatus[], forceFinish: () => Promise<void> = async () => {}) {
  let reads = 0;
  return {
    getMatch: vi.fn<() => Promise<MatchInfo>>(async () => match(statuses[Math.min(reads++, statuses.length - 1)])),
    forceFinish: vi.fn<() => Promise<void>>(forceFinish),
    wait: vi.fn<() => Promise<void>>(async () => {}),
  };
}

/** The referee's answer to a dispute it can or cannot prove. */
const referee = (proves: boolean) =>
  vi.fn<() => Promise<void>>(async () => {
    if (!proves) throw new Error('Error(Contract, #21)');
  });

const windowOpen = async () => {
  throw new Error('HostError: Error(Contract, #15)');
};

describe('scoreboard', () => {
  it('lists every score in on-chain seat order, not in ranking order', () => {
    const ranking = [standing('B', 900), standing('C', 500), standing('A', 100)];

    expect(scoreboard([seat('A'), seat('B'), seat('C')], ranking)).toEqual([100, 900, 500]);
  });

  it('refuses to sign for a seat the local game does not know', () => {
    expect(() => scoreboard([seat('A'), seat('X')], [standing('A', 1)])).toThrow('X');
  });
});

describe('closing a match', () => {
  it('waits for the other players and reports the settled match', async () => {
    const vault = chain([MatchStatus.InProgress, MatchStatus.InProgress, MatchStatus.Finished]);

    const outcome = await closeMatch(vault);

    expect(outcome.kind).toBe('finished');
    expect(vault.wait).toHaveBeenCalledTimes(2);
    expect(vault.forceFinish).not.toHaveBeenCalled();
  });

  it('stays disputed while the result window is open', async () => {
    const vault = chain([MatchStatus.Disputed], windowOpen);

    await expect(closeMatch(vault)).resolves.toMatchObject({ kind: 'disputed' });
    expect(vault.wait).not.toHaveBeenCalled();
  });

  it('refunds a disputed match once the window has closed', async () => {
    const vault = chain([MatchStatus.Disputed, MatchStatus.Cancelled]);

    await expect(closeMatch(vault)).resolves.toMatchObject({ kind: 'refunded' });
    expect(vault.forceFinish).toHaveBeenCalledOnce();
  });

  it('gives up on a silent rival while the window is open', async () => {
    const vault = chain([MatchStatus.InProgress], windowOpen);

    await expect(closeMatch(vault, 3)).resolves.toMatchObject({ kind: 'pending' });
    expect(vault.wait).toHaveBeenCalledTimes(3);
  });

  it('asks the referee to settle a dispute before refunding anyone', async () => {
    const vault = { ...chain([MatchStatus.Disputed, MatchStatus.Finished]), resolve: referee(true) };

    await expect(closeMatch(vault)).resolves.toMatchObject({ kind: 'finished', refereed: true });
    expect(vault.forceFinish).not.toHaveBeenCalled();
  });

  it('falls back to the window when the referee cannot prove the match', async () => {
    const vault = { ...chain([MatchStatus.Disputed], windowOpen), resolve: referee(false) };

    await expect(closeMatch(vault)).resolves.toMatchObject({ kind: 'disputed', refereed: false });
    expect(vault.forceFinish).toHaveBeenCalledOnce();
  });

  it('does not bother the referee when everybody agreed', async () => {
    const vault = { ...chain([MatchStatus.Finished]), resolve: referee(true) };

    await expect(closeMatch(vault)).resolves.toMatchObject({ refereed: false });
    expect(vault.resolve).not.toHaveBeenCalled();
  });

  it('lets other contract errors through', async () => {
    const vault = chain([MatchStatus.Disputed], async () => {
      throw new Error('Error(Contract, #1)');
    });

    await expect(closeMatch(vault)).rejects.toThrow('#1');
  });
});
