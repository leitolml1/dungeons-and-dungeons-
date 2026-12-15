/**
 * The first match's coach: one card at a time, gone as soon as the player does
 * what it asks (or dismisses it). Shown until finished once per browser.
 */
import type { LoggedAction } from '../core/types';

export const STEPS = ['goal', 'move', 'turn', 'fight', 'danger', 'stairs', 'lich'] as const;
export type StepId = (typeof STEPS)[number];

/** What the coach needs to know about the match besides the moves. */
export interface CoachFacts {
  /** The danger frames (D / ⚠) are on. */
  dangerOn: boolean;
  /** Floor being played, 0-based like the engine's. */
  floor: number;
  floors: number;
  lichDown: boolean;
}

const SEEN_KEY = 'stellar-dungeon:tutorial';

export function currentStep(log: LoggedAction[], seat: number, read: ReadonlySet<StepId>, facts: CoachFacts): StepId | null {
  const mine = log.filter((l) => l.p === seat).map((l) => l.a.type);
  const myFirst = log.findIndex((l) => l.p === seat);
  const done: Record<StepId, boolean> = {
    goal: false,
    move: mine.includes('move'),
    // Passing the turn, or someone else playing after us.
    turn: mine.includes('end') || (myFirst >= 0 && log.slice(myFirst).some((l) => l.p !== seat)),
    fight: mine.some((type) => type === 'attack' || type === 'open' || type === 'ability' || type === 'use'),
    danger: facts.dangerOn,
    // A one-floor raid has no stairs.
    stairs: facts.floors <= 1 || facts.floor > 0,
    lich: facts.lichDown,
  };
  return STEPS.find((step) => !read.has(step) && !done[step]) ?? null;
}

export function tutorialSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === 'seen';
  } catch {
    return false; // no storage (private mode): show it again
  }
}

export function setTutorialSeen(seen: boolean): void {
  try {
    if (seen) localStorage.setItem(SEEN_KEY, 'seen');
    else localStorage.removeItem(SEEN_KEY);
  } catch {
    /* nothing to remember it in */
  }
}
