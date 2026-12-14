/**
 * Two browsers play a whole P2P match: two real copies of the store talking
 * through an in-memory room, against a stand-in vault that applies the same
 * checks as the contract (signatures, seals, replay and endorsement).
 */
import { Keypair, StrKey, hash } from '@stellar/stellar-sdk';
import { Buffer } from 'buffer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseBotAction } from '../core/botAI';
import { applyAction, createGame, finalStandings, toHex } from '../core/combatEngine';
import { HEADER_BYTES, readAction } from '../core/log';
import type { ClassId } from '../core/types';
import type { P2PMessage } from '../stellar/p2pSync';
import { MatchStatus, type MatchInfo, type PlayerEntry, type Seal } from '../stellar/vaultTypes';
import type { WalletSigner } from '../stellar/wallet';

const world = vi.hoisted(() => ({
  match: null as unknown,
  players: [] as unknown[],
  rooms: [] as { inbox: ((msg: unknown) => void)[] }[],
  refereeCalls: 0,
  /** A cheater's client would not ask the referee to expose them. */
  cheater: '',
  disputed: false,
}));

vi.mock('../stellar/chain', async () => {
  const session = await vi.importActual<typeof import('../stellar/session')>('../stellar/session');
  const match = () => world.match as MatchInfo;
  const players = () => world.players as PlayerEntry[];
  const done = <T>(value: T) => Promise.resolve({ value, hash: 'tx' });
  const refuse = (code: number) => {
    throw new Error(`Error(Contract, #${code})`);
  };

  const seat = (address: string, classId: number, key: Uint8Array) =>
    players().push({ address, class_id: classId, score: 0, claim: [], actions_hash: new Uint8Array(32), has_submitted: false, submit_rank: 0, session: key });

  const pay = (scores: number[]) => {
    const winner = players()[scores.indexOf(Math.max(...scores))].address;
    world.match = { ...match(), status: MatchStatus.Finished, winner, prize_claimed: true };
  };

  /** What `dungeon-referee` + `resolve` check, run with the TypeScript engine. */
  function resolve(log: Uint8Array, seals: Seal[]) {
    let state = createGame(match().seed, players().map((p) => ({ id: p.address, name: p.address, classId: p.class_id as ClassId })), match().floors);
    const ends = players().map(() => 0);
    let last = 0;
    for (let at = HEADER_BYTES; at < log.length; ) {
      const { entry, next } = readAction(log, at, state.floor);
      if (entry.p !== state.current) refuse(20);
      state = applyAction(state, entry.a).state;
      ends[entry.p] = next;
      last = entry.p;
      at = next;
    }
    if (state.phase !== 'over') refuse(20);
    const logHash = toHex(hash(Buffer.from(log)));
    if (!players().some((p, i) => i !== last && p.has_submitted && toHex(p.actions_hash) === logHash)) refuse(21);
    players().forEach((p, i) => {
      const { len, signature } = seals[i];
      if (len < ends[i] || !session.isSealValid(p.session, match().id, p.address, log.slice(0, len), signature)) refuse(22);
    });
    pay(finalStandings(state).sort((a, b) => a.idx - b.idx).map((s) => s.finalScore));
  }

  const vault = {
    openMatch: (s: WalletSigner, token: string, fee: bigint, max: number, floors: number, classId: number, key: Uint8Array) => {
      world.match = { id: 1n, creator: s.address, token, entry_fee: fee, max_players: max, floors, player_count: 1, status: MatchStatus.Waiting, seed: 0n, started_ledger: 0, prize_claimed: false };
      seat(s.address, classId, key);
      return done(1n);
    },
    joinWithSession: (s: WalletSigner, _id: bigint, classId: number, key: Uint8Array) => {
      seat(s.address, classId, key);
      world.match = { ...match(), player_count: players().length, status: MatchStatus.InProgress, seed: 42n };
      return done(42n);
    },
    getMatch: () => Promise.resolve({ ...match() }),
    getPlayers: () => Promise.resolve(players().map((p) => ({ ...p }))),
    submitSigned: (_r: WalletSigner, id: bigint, address: string, scores: number[], logHash: Uint8Array, signature: Uint8Array) => {
      const me = players().find((p) => p.address === address)!;
      const signer = Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(Buffer.from(me.session)));
      if (!signer.verify(Buffer.from(session.resultMessage(id, address, scores, logHash)), Buffer.from(signature))) refuse(14);
      Object.assign(me, { has_submitted: true, claim: scores, actions_hash: logHash });
      if (players().every((p) => p.has_submitted)) {
        const [first, ...rest] = players();
        const agree = rest.every((p) => String(p.claim) === String(first.claim) && toHex(p.actions_hash) === toHex(first.actions_hash));
        if (agree) pay(first.claim);
        else {
          world.disputed = true;
          world.match = { ...match(), status: MatchStatus.Disputed };
        }
      }
      return done(undefined);
    },
    resolve: (relayer: WalletSigner, _id: bigint, log: Uint8Array, seals: Seal[]) => {
      if (relayer.label === world.cheater) return Promise.reject(new Error('the cheater keeps quiet'));
      world.refereeCalls++;
      try {
        if (match().status === MatchStatus.Finished) refuse(9);
        resolve(log, seals);
        return done(undefined);
      } catch (e) {
        return Promise.reject(e);
      }
    },
    forceFinish: () => Promise.reject(new Error('Error(Contract, #15)')),
  };

  class Room {
    inbox: ((msg: unknown) => void)[] = [];
    readonly isHost: boolean;
    constructor(isHost: boolean) {
      this.isHost = isHost;
      world.rooms.push(this);
    }
    static host = () => Promise.resolve(new Room(true));
    static join = () => Promise.resolve(new Room(false));
    send(msg: P2PMessage) {
      for (const other of world.rooms)
        if (other !== this) queueMicrotask(() => other.inbox.forEach((cb) => cb(structuredClone(msg))));
    }
    onMessage(cb: (msg: unknown) => void) {
      this.inbox.push(cb);
    }
    close() {}
  }

  return {
    ...session,
    vault,
    P2PRoom: Room,
    probeHost: () => Promise.resolve('online'),
    token: { balance: () => Promise.resolve(10n ** 12n) },
    ensureFunded: () => Promise.resolve(),
    // only used when a balance is short, which never happens here
    keypairSigner: undefined,
    loadBurnerKeypair: undefined,
  };
});

/** A second, independent copy of the store: another browser. */
async function browser(name: string) {
  vi.resetModules();
  const { useGameStore } = await import('./useGameStore');
  const wallet = { address: Keypair.random().publicKey(), kind: 'burner', label: name } as WalletSigner;
  useGameStore.setState({ wallet, mode: 'p2p', floors: 1, maxPlayers: 2, playerName: name });
  return useGameStore;
}

type Store = Awaited<ReturnType<typeof browser>>;

async function startMatch() {
  const host = await browser('Ana');
  const guest = await browser('Beto');
  await host.getState().hostP2P();
  await guest.getState().previewMatch('1');
  await guest.getState().joinP2P();
  await vi.advanceTimersByTimeAsync(4000);
  expect([host.getState().screen, guest.getState().screen]).toEqual(['game', 'game']);
  return { host, guest };
}

/** Lets every store that is `playing` take its own turns until all have settled. */
async function playOut(all: Store[], playing: Store[], stepMs = 500) {
  for (let i = 0; i < 6000; i++) {
    for (const store of playing) {
      const { game, localSeats, dispatch } = store.getState();
      if (game?.phase === 'playing' && localSeats.includes(game.current)) dispatch(chooseBotAction(game));
    }
    await vi.advanceTimersByTimeAsync(stepMs);
    const settled = all.every((s) => ['done', 'disputed', 'refunded', 'error'].includes(s.getState().result?.phase ?? ''));
    if (settled) return;
  }
  throw new Error('the match never settled');
}

/** This browser signs a scoreboard with its own score raised. */
function cheat(store: Store) {
  world.cheater = store.getState().playerName;
  let lied = false;
  store.subscribe(({ game, localSeats }) => {
    if (lied || game?.phase !== 'over') return;
    lied = true;
    store.setState({ game: { ...game, players: game.players.map((p) => (p.idx === localSeats[0] ? { ...p, score: p.score + 99_999 } : p)) } });
  });
}

/** Whoever really scored most, read before anyone tampers with it. */
function realWinner(store: Store) {
  let winner = '';
  store.subscribe(({ game }) => {
    if (!winner && game?.phase === 'over') winner = finalStandings(game)[0].id;
  });
  return () => winner;
}

describe('a P2P match between two browsers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(world, { match: null, players: [], rooms: [], refereeCalls: 0, cheater: '', disputed: false });
  });

  it('settles by agreement when both are honest', async () => {
    const { host, guest } = await startMatch();
    const winner = realWinner(host);

    await playOut([host, guest], [host, guest]);

    expect(host.getState().result).toMatchObject({ phase: 'done', refereed: false, winner: winner() });
    expect(guest.getState().result).toMatchObject({ phase: 'done', winner: winner() });
    expect(world.refereeCalls).toBe(0);
  });

  it('pays the real winner through the referee when the guest lies', async () => {
    const { host, guest } = await startMatch();
    const winner = realWinner(host);
    cheat(guest);

    await playOut([host, guest], [host, guest]);

    expect(world.disputed).toBe(true);
    expect(host.getState().result).toMatchObject({ phase: 'done', refereed: true, winner: winner() });
    expect((world.match as MatchInfo).status).toBe(MatchStatus.Finished);
  });

  it('stays provable when an idle guest has every turn skipped', async () => {
    const { host, guest } = await startMatch();
    const winner = realWinner(host);
    cheat(guest);

    // The guest never acts: the host skips them after a minute, and the guest seals it.
    await playOut([host, guest], [host], 5000);

    expect(world.disputed).toBe(true);
    expect(host.getState().result).toMatchObject({ phase: 'done', refereed: true, winner: winner() });
  });
});
