import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloneState, createGame } from '../core/combatEngine';
import { setLang } from '../core/i18n';
import type { PlayerSetup } from '../core/types';
import { ALERT_MS, rivalryFeed, useRivalry } from './rivalryFeed';

const played: string[] = [];
vi.mock('../audio/sfx', () => ({ playSfx: (name: string) => played.push(name) }));

const setups: PlayerSetup[] = [
  { id: 'you', name: 'Hero', classId: 0 },
  { id: 'bot', name: 'Bot', classId: 1, isBot: true },
];
const base = createGame('777', setups, 1);
const mine = (seat: number) => seat === 0;

describe('rivalry feed', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    played.length = 0;
    rivalryFeed.reset();
    setLang('es');
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('waits for the animations, then shows call-outs one after another', () => {
    const lines: string[] = [];
    const say = (text: string) => lines.push(text);
    const next = cloneState(base);
    next.players[0].score = 100;
    next.round = base.maxRounds;
    rivalryFeed.track(base, next, mine, 500, say);

    expect(useRivalry.getState().alert).toBeNull();
    vi.advanceTimersByTime(500);
    expect(useRivalry.getState().alert?.kind).toBe('lead');
    vi.advanceTimersByTime(ALERT_MS);
    expect(useRivalry.getState().alert?.kind).toBe('rounds');
    vi.advanceTimersByTime(ALERT_MS);
    expect(useRivalry.getState().alert).toBeNull();
    expect(played).toEqual(['leadGain', 'lastRounds']);
    expect(lines).toEqual(['👑 ¡Tomas la delantera, Hero!', '⌛ ¡Última ronda!']);
  });

  it('drops what was pending when the match is left', () => {
    const next = cloneState(base);
    next.players[1].score = 100;
    rivalryFeed.track(base, next, mine, 500, () => {});
    rivalryFeed.reset();
    vi.advanceTimersByTime(2 * ALERT_MS);
    expect(useRivalry.getState().alert).toBeNull();
    expect(played).toEqual([]);
  });
});
