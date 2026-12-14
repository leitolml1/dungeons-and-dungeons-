import { describe, expect, it } from 'vitest';
import type { Action, LoggedAction } from '../core/types';
import { currentStep, type StepId } from './tutorial';

const log = (...entries: [number, Action['type']][]) => entries.map(([p, type]) => ({ p, a: { type } }) as LoggedAction);
const read = (...steps: StepId[]) => new Set<StepId>(steps);

describe('first-turn tutorial', () => {
  it('starts with the goal and stays there until it is read', () => {
    expect(currentStep([], 0, read())).toBe('goal');
    expect(currentStep(log([0, 'move']), 0, read())).toBe('goal');
  });

  it('moves on when the player does what the card asks', () => {
    expect(currentStep([], 0, read('goal'))).toBe('move');
    expect(currentStep(log([0, 'move']), 0, read('goal'))).toBe('turn');
    expect(currentStep(log([0, 'move'], [0, 'end']), 0, read('goal'))).toBe('fight');
    expect(currentStep(log([0, 'move'], [0, 'end'], [0, 'attack']), 0, read('goal'))).toBeNull();
  });

  it('counts a turn that ran out of action points as ended', () => {
    expect(currentStep(log([0, 'move'], [0, 'move'], [1, 'move']), 0, read('goal'))).toBe('fight');
  });

  it('only watches the local player', () => {
    expect(currentStep(log([1, 'move'], [1, 'end']), 0, read('goal'))).toBe('move');
  });

  it('can be dismissed card by card', () => {
    expect(currentStep([], 0, read('goal', 'move', 'turn', 'fight'))).toBeNull();
  });
});
