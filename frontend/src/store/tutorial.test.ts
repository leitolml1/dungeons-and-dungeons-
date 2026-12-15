import { describe, expect, it } from 'vitest';
import type { Action, LoggedAction } from '../core/types';
import { currentStep, STEPS, type CoachFacts, type StepId } from './tutorial';

const log = (...entries: [number, Action['type']][]) => entries.map(([p, type]) => ({ p, a: { type } }) as LoggedAction);
const read = (...steps: StepId[]) => new Set<StepId>(steps);
const facts = (patch: Partial<CoachFacts> = {}): CoachFacts => ({ dangerOn: false, floor: 0, floors: 1, lichDown: false, ...patch });
/** A first turn that moved, passed and fought: the basic cards are done. */
const played = log([0, 'move'], [0, 'end'], [0, 'attack']);

describe('first-turn tutorial', () => {
  it('starts with the goal and stays there until it is read', () => {
    expect(currentStep([], 0, read(), facts())).toBe('goal');
    expect(currentStep(log([0, 'move']), 0, read(), facts())).toBe('goal');
  });

  it('moves on when the player does what the card asks', () => {
    expect(currentStep([], 0, read('goal'), facts())).toBe('move');
    expect(currentStep(log([0, 'move']), 0, read('goal'), facts())).toBe('turn');
    expect(currentStep(log([0, 'move'], [0, 'end']), 0, read('goal'), facts())).toBe('fight');
    expect(currentStep(played, 0, read('goal'), facts())).toBe('danger');
  });

  it('counts a turn that ran out of action points as ended', () => {
    expect(currentStep(log([0, 'move'], [0, 'move'], [1, 'move']), 0, read('goal'), facts())).toBe('fight');
  });

  it('only watches the local player', () => {
    expect(currentStep(log([1, 'move'], [1, 'end']), 0, read('goal'), facts())).toBe('move');
  });

  it('warns about the monsters until the danger frames are turned on', () => {
    expect(currentStep(played, 0, read('goal'), facts({ dangerOn: true }))).toBe('lich');
  });

  it('skips the stairs in a one-floor raid and shows them in deeper ones until the party goes down', () => {
    const deep = facts({ dangerOn: true, floors: 3 });
    expect(currentStep(played, 0, read('goal'), deep)).toBe('stairs');
    expect(currentStep(played, 0, read('goal'), { ...deep, floor: 1 })).toBe('lich');
  });

  it('stops once the Lich King has fallen', () => {
    expect(currentStep(played, 0, read('goal'), facts({ dangerOn: true, lichDown: true }))).toBeNull();
  });

  it('can be dismissed card by card', () => {
    expect(currentStep([], 0, read(...STEPS), facts({ floors: 3 }))).toBeNull();
  });
});
