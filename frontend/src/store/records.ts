/** What the lobby shows from the vault's history. Pure and SDK-free. */
import { MatchStatus, type MatchRecord } from '../stellar/vaultTypes';

/** Stellar closes a ledger about every five seconds. */
const LEDGER_SECONDS = 5;

export const secondsSince = (ledger: number, latest: number) => Math.max(0, latest - ledger) * LEDGER_SECONDS;

export const openRooms = (matches: MatchRecord[]) =>
  matches.filter(({ info }) => info.status === MatchStatus.Waiting && info.player_count < info.max_players);

const pot = ({ info }: MatchRecord) => info.entry_fee * BigInt(info.player_count);

const settled = (matches: MatchRecord[]) => matches.filter(({ info }) => info.status === MatchStatus.Finished);

export interface Champion {
  address: string;
  wins: number;
  played: number;
  winnings: bigint;
}

/** Players of settled matches, richest first (the test stablecoins count alike). */
export function champions(matches: MatchRecord[]): Champion[] {
  const table = new Map<string, Champion>();
  for (const match of settled(matches)) {
    for (const { address } of match.players) {
      const row = table.get(address) ?? { address, wins: 0, played: 0, winnings: 0n };
      const won = match.info.winner === address;
      table.set(address, { address, played: row.played + 1, wins: row.wins + Number(won), winnings: row.winnings + (won ? pot(match) : 0n) });
    }
  }
  return [...table.values()].sort((a, b) => Number(b.winnings - a.winnings) || b.wins - a.wins || a.address.localeCompare(b.address));
}

export const finished = (matches: MatchRecord[], count: number) =>
  settled(matches)
    .slice(0, count)
    .map((match) => ({
      id: match.info.id,
      winner: match.info.winner,
      prize: pot(match),
      floors: match.info.floors,
      players: match.info.player_count,
      startedLedger: match.info.started_ledger,
      token: match.info.token,
    }));
