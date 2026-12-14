/**
 * Session keys: the "sign once" part of the game.
 *
 * When a player pays the entry fee (their single wallet signature) they also
 * register the public half of a throw-away ed25519 key that lives only in this
 * browser. At the end of the raid that key signs the final scoreboard, and any
 * funded account relays it to `submit_signed`, so the wallet never pops up
 * again. The contract pays the winner in the same call as the last result, as
 * long as every player signed the same scoreboard.
 *
 * The key can only ever sign *this player's result in this match*: the signed
 * message binds the vault address, the match id and the player address.
 */
import { Address, Keypair, StrKey, hash, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { Buffer } from 'buffer';
import { STELLAR } from './config';
import type { Seal } from './vaultTypes';

export interface SessionKey {
  keypair: Keypair;
  /** 32-byte ed25519 public key registered on-chain. */
  publicKey: Uint8Array;
}

export const newSessionKey = (): SessionKey => {
  const keypair = Keypair.random();
  return { keypair, publicKey: keypair.rawPublicKey() };
};

/** XDR of `("result", vault, match_id, player, scores, actions_hash)`, exactly as the contract builds it. */
export function resultMessage(matchId: bigint, player: string, scores: readonly number[], actionsHash: Uint8Array): Uint8Array {
  return xdr.ScVal.scvVec([
    nativeToScVal('result', { type: 'symbol' }),
    Address.fromString(STELLAR.vault).toScVal(),
    nativeToScVal(matchId, { type: 'u64' }),
    Address.fromString(player).toScVal(),
    xdr.ScVal.scvVec(scores.map((score) => nativeToScVal(score, { type: 'u32' }))),
    nativeToScVal(Buffer.from(actionsHash), { type: 'bytes' }),
  ]).toXDR();
}

/** XDR of `("start", vault, match_id, player)`. */
export function startMessage(matchId: bigint, player: string): Uint8Array {
  return xdr.ScVal.scvVec([
    nativeToScVal('start', { type: 'symbol' }),
    Address.fromString(STELLAR.vault).toScVal(),
    nativeToScVal(matchId, { type: 'u64' }),
    Address.fromString(player).toScVal(),
  ]).toXDR();
}

export const signWith = (key: SessionKey, msg: Uint8Array): Uint8Array => key.keypair.sign(Buffer.from(msg));

/**
 * What the referee checks: XDR of
 * `("seal", vault, match_id, player, len, sha256(log[..len]))`.
 */
export function sealMessage(matchId: bigint, player: string, prefix: Uint8Array): Uint8Array {
  return xdr.ScVal.scvVec([
    nativeToScVal('seal', { type: 'symbol' }),
    Address.fromString(STELLAR.vault).toScVal(),
    nativeToScVal(matchId, { type: 'u64' }),
    Address.fromString(player).toScVal(),
    nativeToScVal(prefix.length, { type: 'u32' }),
    nativeToScVal(hash(Buffer.from(prefix)), { type: 'bytes' }),
  ]).toXDR();
}

/** Vouches for every action of `player` in the log so far. */
export const sealLog = (key: SessionKey, matchId: bigint, player: string, prefix: Uint8Array): Seal => ({
  len: prefix.length,
  signature: signWith(key, sealMessage(matchId, player, prefix)),
});

/** Checks another player's seal against the session key they registered. */
export function isSealValid(publicKey: Uint8Array, matchId: bigint, player: string, prefix: Uint8Array, signature: Uint8Array): boolean {
  try {
    const signer = Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(Buffer.from(publicKey)));
    return signer.verify(Buffer.from(sealMessage(matchId, player, prefix)), Buffer.from(signature));
  } catch {
    return false;
  }
}
