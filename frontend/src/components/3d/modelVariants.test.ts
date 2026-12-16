import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyVariants } from './modelVariants';

function hero(): THREE.Object3D {
  const root = new THREE.Group();
  const arm = new THREE.Group();
  arm.name = 'rArm';
  root.add(arm);
  for (let t = 0; t < 4; t++) {
    const weapon = new THREE.Group();
    weapon.name = `weapon_t${t}`;
    arm.add(weapon);
  }
  for (let t = 0; t < 2; t++) {
    const armor = new THREE.Group();
    armor.name = `armor_t${t}`;
    root.add(armor);
  }
  return root;
}

const shown = (root: THREE.Object3D, prefix: string) => {
  const names: string[] = [];
  root.traverse((o) => {
    if (o.name.startsWith(prefix) && o.visible) names.push(o.name);
  });
  return names;
};

describe('gear variants in a Blender model', () => {
  it('shows only the equipped tier of each slot', () => {
    const root = hero();
    applyVariants(root, { weapon: 2, armor: 0 });
    expect(shown(root, 'weapon_')).toEqual(['weapon_t2']);
    expect(shown(root, 'armor_')).toEqual(['armor_t0']);
  });

  it('falls back to the best modelled tier when the gear goes past it', () => {
    const root = hero();
    applyVariants(root, { weapon: 3, armor: 3 });
    expect(shown(root, 'weapon_')).toEqual(['weapon_t3']);
    expect(shown(root, 'armor_')).toEqual(['armor_t1']);
  });

  it('leaves slots it was not told about and other nodes alone', () => {
    const root = hero();
    applyVariants(root, { armor: 1 });
    expect(shown(root, 'weapon_')).toHaveLength(4);
    expect(root.getObjectByName('rArm')?.visible).toBe(true);
  });
});
