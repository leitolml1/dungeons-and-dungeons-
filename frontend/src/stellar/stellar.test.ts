import { Address, Keypair, scValToNative, xdr } from '@stellar/stellar-sdk';
import { Buffer } from 'buffer';
import { afterEach, describe, expect, it } from 'vitest';
import { setLang } from '../core/i18n';
import { STELLAR, fromUnits, shortAddr, toUnits } from './config';
import { errorText, friendlyError, isModalClosed } from './contractClient';
import { newSessionKey, resultMessage, signWith, startMessage } from './session';

const PLAYER = Keypair.random().publicKey();
const HASH = Uint8Array.from({ length: 32 }, (_, i) => i);

const decode = (msg: Uint8Array) => scValToNative(xdr.ScVal.fromXDR(Buffer.from(msg)));

describe('session keys (sign once, settle without the wallet)', () => {
  it('creates a 32-byte ed25519 public key', () => {
    const key = newSessionKey();
    expect(key.publicKey).toHaveLength(32);
    expect(Buffer.from(key.publicKey).equals(key.keypair.rawPublicKey())).toBe(true);
  });

  it('encodes the result exactly as the contract rebuilds it', () => {
    const [tag, vault, matchId, player, scores, hash] = decode(resultMessage(7n, PLAYER, [1234, 56], HASH));
    expect(tag).toBe('result');
    expect(vault).toBe(Address.fromString(STELLAR.vault).toString());
    expect(matchId).toBe(7n);
    expect(player).toBe(PLAYER);
    expect(scores).toEqual([1234, 56]);
    expect(Buffer.from(hash).equals(Buffer.from(HASH))).toBe(true);
  });

  it('binds the start message to vault, match and player', () => {
    const [tag, vault, matchId, player] = decode(startMessage(3n, PLAYER));
    expect([tag, vault, matchId, player]).toEqual(['start', STELLAR.vault, 3n, PLAYER]);
  });

  it('produces a signature only the registered key verifies, for that exact message', () => {
    const key = newSessionKey();
    const msg = resultMessage(1n, PLAYER, [500, 20], HASH);
    const sig = signWith(key, msg);
    expect(sig).toHaveLength(64);
    expect(key.keypair.verify(Buffer.from(msg), Buffer.from(sig))).toBe(true);
    // A different score (a forged result) does not match the signature.
    expect(key.keypair.verify(Buffer.from(resultMessage(1n, PLAYER, [9999, 20], HASH)), Buffer.from(sig))).toBe(false);
    expect(newSessionKey().keypair.verify(Buffer.from(msg), Buffer.from(sig))).toBe(false);
  });
});

describe('token units', () => {
  it('converts decimal stakes to 7-decimal integer units and back', () => {
    expect(toUnits('1')).toBe(10_000_000n);
    expect(toUnits('1.5')).toBe(15_000_000n);
    expect(toUnits(' 10 ')).toBe(100_000_000n);
    expect(toUnits('0.12345678')).toBe(1_234_567n); // extra precision is cut, not rounded
    expect(fromUnits(15_000_000n)).toBe('1.50');
    expect(fromUnits(-25_000_000n, 1)).toBe('-2.5');
    expect(fromUnits(100_000_000n, 0)).toBe('10');
  });

  it('shortens long addresses only', () => {
    expect(shortAddr(PLAYER)).toMatch(/^G\w{3}…\w{4}$/);
    expect(shortAddr('short')).toBe('short');
  });
});

describe('player-facing errors', () => {
  afterEach(() => setLang('es'));

  it('maps contract error codes to readable text in both languages', () => {
    const err = new Error('HostError: Error(Contract, #6)');
    setLang('es');
    expect(friendlyError(err)).toBe('La sala está llena');
    setLang('en');
    expect(friendlyError(err)).toBe('The room is full');
    expect(friendlyError(new Error('Error(Contract, #4)'), 'token')).toMatch(/faucet/i);
    expect(friendlyError(new Error('Error(Contract, #999)'))).toBe('Contract error #999');
  });

  it('recognises wallet rejections and missing funds', () => {
    setLang('en');
    expect(friendlyError({ code: -4, message: 'User declined access' })).toBe('Signature rejected in the wallet');
    expect(friendlyError(new Error('resulting balance is not within the allowed range'))).toMatch(/Insufficient balance/);
  });

  it('extracts text from any thrown shape and truncates long dumps', () => {
    expect(errorText('plain')).toBe('plain');
    expect(errorText({ error: { message: 'nested' } })).toBe('nested');
    expect(errorText({ code: 1 })).toBe('{"code":1}');
    expect(friendlyError(new Error('x'.repeat(500)))).toHaveLength(221);
    expect(isModalClosed(new Error('The user closed the modal'))).toBe(true);
    expect(isModalClosed(new Error('boom'))).toBe(false);
  });
});
