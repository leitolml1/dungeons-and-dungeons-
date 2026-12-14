/**
 * Thin typed wrapper over the DungeonVault and test-token contracts.
 *
 * Uses `contract.Client` from @stellar/stellar-sdk: the contract spec is read
 * from the deployed WASM once and cached, so no generated bindings are needed.
 */
import { contract } from '@stellar/stellar-sdk';
import { Buffer } from 'buffer';
import { STELLAR } from './config';
import type { MatchInfo, PlayerEntry, Seal, TxResult } from './vaultTypes';
import type { WalletSigner } from './wallet';

export { MatchStatus, type MatchInfo, type PlayerEntry, type Seal, type TxResult } from './vaultTypes';
export { errorText, friendlyError, isModalClosed } from './errors';

const specCache = new Map<string, Promise<contract.Spec>>();

async function clientFor(contractId: string, signer?: WalletSigner | null): Promise<contract.Client> {
  if (!specCache.has(contractId)) {
    specCache.set(
      contractId,
      contract.Client.from({
        contractId,
        networkPassphrase: STELLAR.networkPassphrase,
        rpcUrl: STELLAR.rpcUrl,
      }).then((c) => c.spec),
    );
  }
  const spec = await specCache.get(contractId)!;
  return new contract.Client(spec, {
    contractId,
    networkPassphrase: STELLAR.networkPassphrase,
    rpcUrl: STELLAR.rpcUrl,
    publicKey: signer?.address,
    signTransaction: signer?.signTransaction,
    signAuthEntry: signer?.signAuthEntry,
  });
}

type Unwrappable<T> = { isErr(): boolean; unwrap(): T; unwrapErr(): { message: string } };

function unwrap<T>(v: unknown): T {
  const r = v as Unwrappable<T>;
  if (r && typeof r === 'object' && typeof r.unwrap === 'function' && typeof r.isErr === 'function') {
    if (r.isErr()) throw new Error(r.unwrapErr().message);
    return r.unwrap();
  }
  return v as T;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = Record<string, (args?: any) => Promise<contract.AssembledTransaction<unknown>>>;

/** Contract errors and wallet rejections are final; anything else (RPC hiccups) is retried. */
const isRetryable = (e: unknown) => {
  const msg = e instanceof Error ? e.message : String(e);
  return !/Error\(Contract|rejected|declined|denied|cancel|insufficient|Account not found/i.test(msg);
};

async function invokeOnce<T>(contractId: string, signer: WalletSigner, method: string, args: object): Promise<TxResult<T>> {
  const c = (await clientFor(contractId, signer)) as unknown as AnyClient;
  const tx = await c[method](args);
  // Surface simulation errors before asking the wallet to sign.
  unwrap(tx.result);
  const sent = await tx.signAndSend();
  const hash = sent.sendTransactionResponse?.hash ?? '';
  return { value: unwrap<T>(sent.result), hash };
}

async function invoke<T>(contractId: string, signer: WalletSigner, method: string, args: object, attempts = 3): Promise<TxResult<T>> {
  for (let i = 1; ; i++) {
    try {
      return await invokeOnce<T>(contractId, signer, method, args);
    } catch (e) {
      // Browser wallets would prompt again on retry: only burner/bot keys retry silently.
      if (i >= attempts || signer.kind !== 'burner' || !isRetryable(e)) throw e;
      console.warn(`[stellar] ${method} attempt ${i} failed, retrying`, e);
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}

async function view<T>(contractId: string, method: string, args: object = {}): Promise<T> {
  const c = (await clientFor(contractId)) as unknown as AnyClient;
  const tx = await c[method](args);
  return unwrap<T>(tx.result);
}

// ---------------------------------------------------------------------------
// DungeonVault
// ---------------------------------------------------------------------------

export const vault = {
  createMatch: (s: WalletSigner, token: string, entryFee: bigint, maxPlayers: number, floors: number) =>
    invoke<bigint>(STELLAR.vault, s, 'create_match', {
      creator: s.address,
      token,
      entry_fee: entryFee,
      max_players: maxPlayers,
      floors,
    }),

  /** Room + creator's seat + deposit in one transaction (the host's only signature). */
  openMatch: (s: WalletSigner, token: string, entryFee: bigint, maxPlayers: number, floors: number, classId: number, session: Uint8Array) =>
    invoke<bigint>(STELLAR.vault, s, 'open_match', {
      creator: s.address,
      token,
      entry_fee: entryFee,
      max_players: maxPlayers,
      floors,
      class_id: classId,
      session: Buffer.from(session),
    }),

  /** Deposit + session key (a guest's only signature). Returns the seed when this filled the room, else 0. */
  joinWithSession: (s: WalletSigner, matchId: bigint, classId: number, session: Uint8Array) =>
    invoke<bigint>(STELLAR.vault, s, 'join_with_session', {
      player: s.address,
      match_id: matchId,
      class_id: classId,
      session: Buffer.from(session),
    }),

  /** A result signed by `player`'s session key, relayed (and paid for) by `relayer`. */
  submitSigned: (relayer: WalletSigner, matchId: bigint, player: string, scores: number[], actionsHash: Uint8Array, signature: Uint8Array) =>
    invoke<void>(STELLAR.vault, relayer, 'submit_signed', {
      match_id: matchId,
      player,
      scores,
      actions_hash: Buffer.from(actionsHash),
      signature: Buffer.from(signature),
    }),

  /** Early start signed by a seated player's session key. */
  startSigned: (relayer: WalletSigner, matchId: bigint, player: string, signature: Uint8Array) =>
    invoke<bigint>(STELLAR.vault, relayer, 'start_signed', { match_id: matchId, player, signature: Buffer.from(signature) }),

  joinMatch: (s: WalletSigner, matchId: bigint, classId: number) =>
    invoke<void>(STELLAR.vault, s, 'join_match', { player: s.address, match_id: matchId, class_id: classId }),

  startMatch: (s: WalletSigner, matchId: bigint) =>
    invoke<bigint>(STELLAR.vault, s, 'start_match', { caller: s.address, match_id: matchId }),

  submitResult: (s: WalletSigner, matchId: bigint, scores: number[], actionsHash: Uint8Array) =>
    invoke<void>(STELLAR.vault, s, 'submit_result', {
      player: s.address,
      match_id: matchId,
      scores,
      actions_hash: Buffer.from(actionsHash),
    }),

  /** The referee replays the log and pays whoever really won. */
  resolve: (relayer: WalletSigner, matchId: bigint, log: Uint8Array, seals: Seal[]) =>
    invoke<void>(STELLAR.vault, relayer, 'resolve', {
      match_id: matchId,
      log: Buffer.from(log),
      seals: seals.map((s) => ({ len: s.len, signature: Buffer.from(s.signature) })),
    }),

  /** Refunds (or settles) a match stuck past its result window. */
  forceFinish: (relayer: WalletSigner, matchId: bigint) => invoke<void>(STELLAR.vault, relayer, 'force_finish', { match_id: matchId }),

  claimPrize: (s: WalletSigner, matchId: bigint) => invoke<bigint>(STELLAR.vault, s, 'claim_prize', { match_id: matchId }),

  cancelMatch: (s: WalletSigner, matchId: bigint) =>
    invoke<void>(STELLAR.vault, s, 'cancel_match', { creator: s.address, match_id: matchId }),

  getMatch: (matchId: bigint) => view<MatchInfo>(STELLAR.vault, 'get_match', { match_id: matchId }),

  getPlayers: (matchId: bigint) => view<PlayerEntry[]>(STELLAR.vault, 'get_players', { match_id: matchId }),

  nextMatchId: () => view<bigint>(STELLAR.vault, 'next_match_id'),
};

// ---------------------------------------------------------------------------
// SEP-41 test tokens (tUSDC / tUSDT0)
// ---------------------------------------------------------------------------

export const token = {
  faucet: (s: WalletSigner, tokenId: string) => invoke<bigint>(tokenId, s, 'faucet', { to: s.address }),
  transfer: (s: WalletSigner, tokenId: string, to: string, amount: bigint) =>
    invoke<void>(tokenId, s, 'transfer', { from: s.address, to, amount }),
  balance: (tokenId: string, address: string) => view<bigint>(tokenId, 'balance', { id: address }),
  symbol: (tokenId: string) => view<string>(tokenId, 'symbol'),
};
