/**
 * Every match the vault remembers, read straight from its storage in one RPC
 * call, for the open rooms list and the hall of fame. No server, no indexer.
 */
import { Address, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import { STELLAR } from './config';
import { vault } from './contractClient';
import type { MatchInfo, MatchRecord, PlayerEntry } from './vaultTypes';

/** `getLedgerEntries` takes at most 200 keys, and each match needs two. */
const MAX_MATCHES = 100;

/** Storage key of the vault's `DataKey::Match(id)` / `DataKey::Players(id)`. */
const recordKey = (tag: 'Match' | 'Players', id: bigint) =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(STELLAR.vault).toScAddress(),
      key: xdr.ScVal.scvVec([nativeToScVal(tag, { type: 'symbol' }), nativeToScVal(id, { type: 'u64' })]),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );

export interface ChainHistory {
  /** Newest first. */
  matches: MatchRecord[];
  latestLedger: number;
}

export async function recentMatches(): Promise<ChainHistory> {
  const next = await vault.nextMatchId();
  const count = Math.min(Number(next) - 1, MAX_MATCHES);
  const ids = Array.from({ length: count }, (_, i) => next - 1n - BigInt(i));
  if (!ids.length) return { matches: [], latestLedger: 0 };

  const server = new rpc.Server(STELLAR.rpcUrl);
  const res = await server.getLedgerEntries(...ids.flatMap((id) => [recordKey('Match', id), recordKey('Players', id)]));
  const infos = new Map<bigint, MatchInfo>();
  const players = new Map<bigint, PlayerEntry[]>();
  for (const { val } of res.entries) {
    if (val.type !== 'contractData') continue;
    const [tag, id] = scValToNative(val.contractData.key) as [string, bigint];
    const value: unknown = scValToNative(val.contractData.val);
    if (tag === 'Match') infos.set(id, value as MatchInfo);
    else players.set(id, value as PlayerEntry[]);
  }
  const matches = ids.flatMap((id) => {
    const info = infos.get(id);
    return info ? [{ info, players: players.get(id) ?? [] }] : [];
  });
  return { matches, latestLedger: res.latestLedger };
}
