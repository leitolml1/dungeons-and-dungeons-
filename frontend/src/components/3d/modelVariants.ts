/**
 * Gear switches inside a Blender model: a hero's .glb holds every weapon and
 * armour tier as hidden nodes named `<slot>_t<tier>` (art/blender/hero.py).
 */
import type * as THREE from 'three';

/** Gear tiers to show, by variant name: `{ weapon: 2 }` shows `weapon_t2` and hides the other `weapon_t*`. */
export type Variants = Readonly<Record<string, number>>;

const VARIANT = /^([a-z]+)_t(\d)$/i;

/** Shows one tier of every switched gear slot (the highest modelled one if the tier goes past it). */
export function applyVariants(root: THREE.Object3D, variants: Variants) {
  const slots = new Map<string, THREE.Object3D[]>();
  root.traverse((o) => {
    const hit = VARIANT.exec(o.name);
    if (hit && hit[1] in variants) slots.set(hit[1], [...(slots.get(hit[1]) ?? []), o]);
  });
  for (const [slot, nodes] of slots) {
    const tiers = nodes.map((n) => Number(VARIANT.exec(n.name)?.[2] ?? 0));
    const want = Math.min(variants[slot], Math.max(...tiers));
    nodes.forEach((n, i) => (n.visible = tiers[i] === want));
  }
}
