/**
 * Small toolkit for the procedural low-poly models: capsule limbs, shared
 * materials and a hit-flash that tints every material of a model at once.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import type { MotionFrame } from './useEntityMotion';

type V3 = [number, number, number];

/** Shared default so every <Limb> does not allocate a fresh array per render. */
const ORIGIN: V3 = [0, 0, 0];

export function Limb({
  r,
  len,
  color,
  pos = ORIGIN,
  rot = ORIGIN,
  metal = 0,
  rough = 0.75,
  emissive,
}: {
  r: number;
  len: number;
  color: THREE.ColorRepresentation;
  pos?: V3;
  rot?: V3;
  metal?: number;
  rough?: number;
  emissive?: THREE.ColorRepresentation;
}) {
  // capsule hanging down from its pivot
  return (
    <mesh position={[pos[0], pos[1] - len / 2, pos[2]]} rotation={rot} castShadow>
      <capsuleGeometry args={[r, Math.max(0.001, len - r * 2), 4, 8]} />
      <meshStandardMaterial color={color} metalness={metal} roughness={rough} emissive={emissive ?? '#000'} />
    </mesh>
  );
}

/** A pivot group (shoulder, hip, neck…) whose rotation is driven by animation. */
export function Joint({ at, children, jref }: { at: V3; children: ReactNode; jref?: RefObject<THREE.Group | null> }) {
  return (
    <group position={at} ref={jref}>
      {children}
    </group>
  );
}

type Flashable = { m: THREE.MeshStandardMaterial; e: THREE.Color; i: number };

/** The lit materials under `root`, with their resting glow. */
function collect(root: THREE.Object3D | null): Flashable[] {
  const out: Flashable[] = [];
  root?.traverse((o) => {
    if (!o.visible) return; // meshes merged by <Bake> stay hidden
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && 'emissive' in m && !out.some((x) => x.m === m)) out.push({ m, e: m.emissive.clone(), i: m.emissiveIntensity });
  });
  return out;
}

/** Tints every standard material under `root` red while `frame.hit` > 0. */
export function useHitFlash(root: RefObject<THREE.Object3D | null>, frame: RefObject<MotionFrame>) {
  const mats = useRef<Flashable[]>([]);
  useEffect(() => {
    mats.current = collect(root.current);
  });
  const red = useRef(new THREE.Color('#ff2a2a'));
  useFrame(() => {
    const h = frame.current?.hit ?? 0;
    // a model that suspended while it loaded (a Blender .glb) mounts after the effect ran
    if (h > 0 && !mats.current.length) mats.current = collect(root.current);
    for (const { m, e, i } of mats.current) {
      if (h > 0) {
        m.emissive.copy(e).lerp(red.current, h);
        m.emissiveIntensity = Math.max(i, h * 1.6);
      } else if (m.emissiveIntensity !== i || !m.emissive.equals(e)) {
        m.emissive.copy(e);
        m.emissiveIntensity = i;
      }
    }
  });
}

/** Walk-cycle helper: returns swing angle for limbs. */
export const swing = (f: MotionFrame, speed = 9, amp = 0.7, phase = 0) =>
  f.walking ? Math.sin(f.time * speed + phase) * amp : Math.sin(f.time * 1.6 + phase) * 0.05;
