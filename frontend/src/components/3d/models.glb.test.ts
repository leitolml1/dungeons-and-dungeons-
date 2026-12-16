import { describe, expect, it } from 'vitest';
import { SHIPPED_MODELS } from './modelList';

/**
 * The Blender models must carry the joints the procedural rigs animate
 * (art/blender). A renamed joint would not fail anywhere else: its ref would
 * stay empty and the model would just stand still.
 */
const HERO = ['lLeg', 'rLeg', 'torso', 'lArm', 'rArm', 'cape', 'head'];
const JOINTS: Record<string, string[]> = {
  warrior: HERO,
  mage: HERO,
  rogue: HERO,
  bard: HERO,
  skeleton: ['lLeg', 'rLeg', 'spine', 'lArm', 'rArm', 'head', 'jaw'],
  goblin: ['lLeg', 'rLeg', 'body', 'lArm', 'rArm', 'lEar', 'rEar'],
  slime: ['body'],
  imp: ['body', 'lWing', 'rWing', 'lArm', 'rArm', 'tail'],
  wraith: ['body', 'lArm', 'rArm'],
  spiderling: [],
  knight: ['torso', 'cape', 'lArm', 'rArm', 'head'],
  spider: ['head'],
  golem: ['torso', 'lArm', 'rArm', 'head'],
  wyrm: ['lWing', 'rWing', 'neck', 'jaw'],
  lich: ['robe', 'lArm', 'rArm', 'head', 'orbs'],
  chest: ['lid'],
  props: [],
};
/** Instanced prop batches that take a Blender shape (BoardProps.tsx). */
const PROP_SHAPES = ['doorPost', 'doorLintel', 'trapPlate', 'trapSpike', 'boulderBig', 'brazierCol', 'brazierFlame', 'torchPole', 'torchCup', 'torchFlame', 'candle', 'crystal'];

interface GltfNode {
  name?: string;
  extras?: { joint?: unknown };
}

/** The JSON chunk of a .glb (inlined by Vite as a base64 data URL). */
function gltfJson(dataUrl: string): { nodes: GltfNode[] } {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb');
  const length = view.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
}

const files = import.meta.glob<string>('../../../public/models/*.glb', { query: '?inline', import: 'default', eager: true });
const byName = new Map(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace('.glb', ''), gltfJson(url)]));

describe('Blender models', () => {
  it('has the expected joints for every shipped model', () => {
    for (const name of SHIPPED_MODELS) {
      const gltf = byName.get(name);
      const joints = (gltf?.nodes ?? []).filter((n) => n.extras?.joint === true || n.extras?.joint === 1).map((n) => n.name);
      expect({ name, found: !!gltf, joints: [...joints].sort() }).toEqual({ name, found: true, joints: [...(JOINTS[name] ?? [])].sort() });
    }
  });

  it('switches every hero weapon and armour tier', () => {
    for (const name of ['warrior', 'mage', 'rogue', 'bard']) {
      const names = byName.get(name)?.nodes.map((n) => n.name) ?? [];
      expect(names).toEqual(expect.arrayContaining(['weapon_t0', 'weapon_t1', 'weapon_t2', 'weapon_t3', 'armor_t0', 'armor_t1', 'armor_t2', 'armor_t3']));
    }
  });

  it('names the prop shapes after their batches', () => {
    const names = byName.get('props')?.nodes.map((n) => n.name) ?? [];
    expect(names).toEqual(expect.arrayContaining(PROP_SHAPES));
  });
});
