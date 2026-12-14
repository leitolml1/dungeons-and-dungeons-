/**
 * Binary form of the action log: what `actions_hash` commits to and what the
 * vault's referee replays, so it has to be cheap to parse on-chain.
 *
 * Header: version, floors, then the u64 seed. Every action is one byte
 * (`player:2 | type:3 | flags:3`) followed by its operands. Monsters and chests
 * are named by the number in their id, without the floor prefix.
 */
import type { SeedLike } from './prng';
import type { Action, LoggedAction } from './types';

const VERSION = 1;
const TYPES = ['end', 'move', 'attack', 'open', 'use', 'ability'] as const;
/** `f0e3` (spawned with the floor), `f0g` (its guardian), `f0s7` (summoned). */
const FOE_TAGS = ['e', 'g', 's'] as const;
const HAS_TARGET = 1;
const HAS_TILE = 2;

const idNumber = (id: string) => Number(/\d+$/.exec(id.slice(2))?.[0] ?? 0);

function foe(id: string): [number, number] {
  const tag = FOE_TAGS.findIndex((t) => id.slice(1).replace(/^\d+/, '').startsWith(t));
  const code = (tag << 14) | (tag === 1 ? 0 : idNumber(id));
  return [code >> 8, code & 0xff];
}

function seedBytes(seed: SeedLike): number[] {
  const text = String(seed);
  // Only on-chain (u64) seeds reach the contract; other strings are for tests.
  if (!/^\d+$/.test(text)) return [...new TextEncoder().encode(text)];
  const value = BigInt(text);
  return Array.from({ length: 8 }, (_, i) => Number((value >> BigInt(56 - 8 * i)) & 0xffn));
}

export function encodeAction({ p, a }: LoggedAction): number[] {
  const head = (flags = 0) => (p << 6) | (TYPES.indexOf(a.type) << 3) | flags;
  switch (a.type) {
    case 'end':
      return [head()];
    case 'move':
      return [head(), a.to.x, a.to.y];
    case 'attack':
      return [head(), ...foe(a.target)];
    case 'open':
      return [head(), idNumber(a.chest.replace('c', 's'))];
    case 'use':
      return [head(), a.slot];
    case 'ability': {
      const flags = (a.target ? HAS_TARGET : 0) | (a.to ? HAS_TILE : 0);
      return [head(flags), ...(a.target ? foe(a.target) : []), ...(a.to ? [a.to.x, a.to.y] : [])];
    }
  }
}

export function encodeLog(seed: SeedLike, log: LoggedAction[], floors = 1): Uint8Array {
  return Uint8Array.from([VERSION, floors, ...seedBytes(seed), ...log.flatMap(encodeAction)]);
}

/** Bytes before the first action of a log with a u64 seed. */
export const HEADER_BYTES = 10;

/**
 * Reads the action at `at`. `floor` is the floor being played at that point,
 * needed to rebuild the ids.
 */
export function readAction(data: Uint8Array, at: number, floor: number): { entry: LoggedAction; next: number } {
  let i = at;
  const byte = () => data[i++];
  const head = byte();
  const p = head >> 6;
  const type = TYPES[(head >> 3) & 7];
  const foeId = () => {
    const code = (byte() << 8) | byte();
    const tag = FOE_TAGS[code >> 14];
    return `f${floor}${tag}${tag === 'g' ? '' : code & 0x3fff}`;
  };
  const tile = () => ({ x: byte(), y: byte() });
  let a: Action;
  switch (type) {
    case 'move':
      a = { type, to: tile() };
      break;
    case 'attack':
      a = { type, target: foeId() };
      break;
    case 'open':
      a = { type, chest: `f${floor}c${byte()}` };
      break;
    case 'use':
      a = { type, slot: byte() };
      break;
    case 'ability': {
      const target = head & HAS_TARGET ? foeId() : undefined;
      const to = head & HAS_TILE ? tile() : undefined;
      a = { type, ...(target && { target }), ...(to && { to }) };
      break;
    }
    default:
      a = { type: 'end' };
  }
  return { entry: { p, a }, next: i };
}
