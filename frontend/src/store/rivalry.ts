/**
 * Rivalry call-outs: who just took the lead, how many rounds are left, and
 * when the Lich King is about to fall. Pure: the caller keeps the memory
 * between actions (see rivalryFeed.ts).
 */
import type { SfxName } from '../audio/sfx';
import { SCORE } from '../core/classes';
import { tr } from '../core/i18n';
import type { GameState } from '../core/types';

export type AlertKind = 'lead' | 'overtaken' | 'rounds' | 'lich';

export interface RivalryAlert {
  kind: AlertKind;
  text: string;
  color: string;
  sound: SfxName;
}

export interface RivalryMemory {
  /** Seat that last held the lead alone (null before anyone did). */
  leader: number | null;
  /** The "Lich King is weak" warning was already given this match. */
  lichWarned: boolean;
}

export const FRESH_RIVALRY: RivalryMemory = { leader: null, lichWarned: false };

/** Rounds left (counting the one starting) that get called out. */
export const ROUND_CALLS = [3, 1];
/** Share of max HP under which the Lich King counts as weak. */
export const LICH_WEAK = 0.3;

/** The seat alone at the top of the scoreboard, or null on a tie. */
export function leaderOf(g: GameState): number | null {
  const top = Math.max(...g.players.map((p) => p.score));
  const best = g.players.filter((p) => p.score === top);
  return best.length === 1 ? best[0].idx : null;
}

function leadAlert(g: GameState, seat: number, before: number | null, isLocal: (seat: number) => boolean): RivalryAlert {
  const name = g.players[seat].name;
  if (isLocal(seat)) return { kind: 'lead', text: tr(`👑 ¡Tomas la delantera, ${name}!`, `👑 You take the lead, ${name}!`), color: '#fde68a', sound: 'leadGain' };
  if (before !== null && isLocal(before)) return { kind: 'overtaken', text: tr(`⚠ ¡${name} te pasa y va primero!`, `⚠ ${name} overtakes you!`), color: '#fca5a5', sound: 'leadLost' };
  return { kind: 'lead', text: tr(`👑 ${name} toma la delantera`, `👑 ${name} takes the lead`), color: '#e2e8f0', sound: 'leadLost' };
}

function roundsAlert(left: number): RivalryAlert {
  const text = left === 1 ? tr('⌛ ¡Última ronda!', '⌛ Last round!') : tr(`⌛ Quedan ${left} rondas`, `⌛ ${left} rounds left`);
  return { kind: 'rounds', text, color: '#fdba74', sound: 'lastRounds' };
}

function lichAlert(g: GameState): RivalryAlert {
  const pts = SCORE.boss + SCORE.bossPerFloor * (g.floors - 1);
  return {
    kind: 'lich',
    text: tr(`☠ ¡El Rey Liche está débil! Rematarlo da +${pts} pts y termina la incursión`, `☠ The Lich King is weak! The final blow is worth +${pts} pts and ends the raid`),
    color: '#c4b5fd',
    sound: 'lichWeak',
  };
}

/** What changed between two states that the players should hear about. */
export function rivalryAlerts(
  prev: GameState,
  next: GameState,
  memory: RivalryMemory,
  isLocal: (seat: number) => boolean,
): { alerts: RivalryAlert[]; memory: RivalryMemory } {
  const alerts: RivalryAlert[] = [];
  const playing = next.phase === 'playing';
  let { leader, lichWarned } = memory;

  const top = leaderOf(next);
  if (top !== null && top !== leader) {
    if (playing && next.players.length > 1) alerts.push(leadAlert(next, top, leader, isLocal));
    leader = top;
  }

  if (playing && next.round !== prev.round) {
    const left = next.maxRounds - next.round + 1;
    if (ROUND_CALLS.includes(left)) alerts.push(roundsAlert(left));
  }

  if (!lichWarned) {
    const lich = next.enemies.find((e) => e.kind === 'lich' && e.role === 'guardian' && e.alive);
    if (lich && lich.hp <= lich.maxHp * LICH_WEAK) {
      lichWarned = true;
      if (playing) alerts.push(lichAlert(next));
    }
  }

  return { alerts, memory: { leader, lichWarned } };
}
