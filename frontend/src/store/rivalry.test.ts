import { beforeEach, describe, expect, it } from 'vitest';
import { cloneState, createGame } from '../core/combatEngine';
import { setLang } from '../core/i18n';
import type { GameState, PlayerSetup } from '../core/types';
import { FRESH_RIVALRY, leaderOf, rivalryAlerts, type RivalryMemory } from './rivalry';

const setups: PlayerSetup[] = [
  { id: 'you', name: 'Hero', classId: 0 },
  { id: 'bot', name: 'Bot', classId: 1, isBot: true },
  { id: 'bot2', name: 'Bot2', classId: 2, isBot: true },
];
const base = createGame('777', setups, 1);
const mine = (seat: number) => seat === 0;

function withScores(scores: number[], from: GameState = base): GameState {
  const s = cloneState(from);
  scores.forEach((v, i) => {
    s.players[i].score = v;
  });
  return s;
}

const run = (prev: GameState, next: GameState, memory: RivalryMemory = FRESH_RIVALRY) => rivalryAlerts(prev, next, memory, mine);

describe('rivalry call-outs', () => {
  beforeEach(() => setLang('es'));

  it('finds the seat alone at the top, and nobody on a tie', () => {
    expect(leaderOf(withScores([0, 0, 0]))).toBeNull();
    expect(leaderOf(withScores([10, 300, 40]))).toBe(1);
    expect(leaderOf(withScores([300, 300, 40]))).toBeNull();
  });

  it('cheers when we take the lead and warns when a rival passes us', () => {
    const first = run(base, withScores([100, 0, 0]));
    expect(first.alerts.map((a) => a.kind)).toEqual(['lead']);
    expect(first.alerts[0].text).toContain('Tomas la delantera');
    expect(first.alerts[0].sound).toBe('leadGain');

    const passed = run(withScores([100, 0, 0]), withScores([100, 150, 0]), first.memory);
    expect(passed.alerts.map((a) => a.kind)).toEqual(['overtaken']);
    expect(passed.alerts[0].text).toContain('Bot te pasa');
    expect(passed.memory.leader).toBe(1);
  });

  it('stays quiet while the leader holds on, or only ties', () => {
    const memory = { ...FRESH_RIVALRY, leader: 1 };
    expect(run(withScores([0, 200, 0]), withScores([0, 260, 0]), memory).alerts).toEqual([]);
    // A tie is not a new leader; the old one pulling ahead again is no news either.
    const tied = run(withScores([0, 200, 0]), withScores([200, 200, 0]), memory);
    expect(tied.alerts).toEqual([]);
    expect(run(withScores([200, 200, 0]), withScores([200, 320, 0]), tied.memory).alerts).toEqual([]);
  });

  it('reports one rival passing another without saying it passed us', () => {
    const memory = { ...FRESH_RIVALRY, leader: 1 };
    const out = run(withScores([0, 200, 0]), withScores([0, 200, 260]), memory);
    expect(out.alerts.map((a) => a.kind)).toEqual(['lead']);
    expect(out.alerts[0].text).toBe('👑 Bot2 toma la delantera');
  });

  it('counts down the last rounds', () => {
    const at = (round: number) => Object.assign(cloneState(base), { round });
    const calls = (round: number) => run(at(round - 1), at(round)).alerts.map((a) => a.text);
    const last = base.maxRounds;
    expect(calls(last - 3)).toEqual([]);
    expect(calls(last - 2)).toEqual(['⌛ Quedan 3 rondas']);
    expect(calls(last)).toEqual(['⌛ ¡Última ronda!']);
    // Only when a new round starts, not on every action inside it.
    expect(run(at(last), at(last)).alerts).toEqual([]);
  });

  it('warns once when the Lich King is weak, with what the final blow is worth', () => {
    const prev = cloneState(base);
    const next = cloneState(base);
    const lich = next.enemies.find((e) => e.kind === 'lich' && e.role === 'guardian');
    expect(lich).toBeDefined();
    if (!lich) return;
    lich.hp = Math.floor(lich.maxHp * 0.25);
    const out = run(prev, next);
    expect(out.alerts.map((a) => a.kind)).toEqual(['lich']);
    expect(out.alerts[0].text).toContain('+500 pts');
    expect(run(next, cloneState(next), out.memory).alerts).toEqual([]);
  });

  it('says nothing once the match is over', () => {
    const over = Object.assign(withScores([0, 500, 0]), { phase: 'over' as const });
    const out = run(base, over);
    expect(out.alerts).toEqual([]);
    expect(out.memory.leader).toBe(1);
  });
});
