import { describe, expect, it } from 'vitest';
import { SHIPPED_MODELS, hasModel } from './modelList';

/** The .glb files in public/models (Vite resolves the pattern at build time). */
const files = Object.keys(import.meta.glob('../../../public/models/*.glb')).map((p) => p.split('/').pop()?.replace('.glb', ''));

describe('Blender .glb models', () => {
  it('ships a file for every listed model, so the game never asks for a missing one', () => {
    expect(files).toEqual(expect.arrayContaining([...SHIPPED_MODELS]));
  });

  it('uses a model only when it is on the list', () => {
    const shipped = ['mage', 'chest'];
    expect(hasModel('mage', shipped)).toBe(true);
    expect(hasModel('goblin', shipped)).toBe(false);
  });
});
