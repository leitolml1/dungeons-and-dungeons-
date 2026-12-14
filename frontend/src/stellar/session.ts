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
import { Address, Keypair, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { Buffer } from 'buffer';
import { STELLAR } from './config';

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
