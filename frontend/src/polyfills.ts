// Must be imported before anything that pulls in @stellar/stellar-sdk.
import { Buffer } from 'buffer';

const g = globalThis as unknown as { Buffer?: typeof Buffer };
g.Buffer ??= Buffer;
