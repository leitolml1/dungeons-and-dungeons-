import { describe, expect, it } from 'vitest';
import { SHIPPED_MODELS, hasModel } from './modelList';

describe('optional .glb models', () => {
  it('ships none today, so the game never asks the server for one', () => {
    expect(SHIPPED_MODELS).toEqual([]);
    expect(hasModel('mage')).toBe(false);
    expect(hasModel('chest')).toBe(false);
  });

  it('uses a model only when it is on the list', () => {
    const shipped = ['mage', 'chest'];
    expect(hasModel('mage', shipped)).toBe(true);
    expect(hasModel('goblin', shipped)).toBe(false);
  });
});
