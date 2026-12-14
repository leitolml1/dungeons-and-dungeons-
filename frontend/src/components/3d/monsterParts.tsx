/** Shared pieces of the procedural monsters: bone colours, ref helpers and the spider leg rig. */
import { useFrame } from '@react-three/fiber';
import { type RefObject, useRef } from 'react';
import * as THREE from 'three';
import { JOINT } from './bake';
import type { MotionFrame } from './useEntityMotion';

export const BONE = '#e7e2d3';
export const BONE_DARK = '#b9b29f';

export type G = RefObject<THREE.Group | null>;
export const useG = () => useRef<THREE.Group>(null);

export function SpiderLegs({
  frame,
  radius,
  len,
  thick,
  color,
  y,
  speed = 16,
}: {
  frame: RefObject<MotionFrame>;
  radius: number;
  len: number;
  thick: number;
  color: string;
  y: number;
  speed?: number;
}) {
  const legs = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const f = frame.current;
    legs.current.forEach((g, i) => {
      if (!g) return;
      const phase = (i % 2 ? Math.PI : 0) + i * 0.3;
      const k = f.walking ? Math.sin(f.time * speed + phase) * 0.35 : Math.sin(f.time * 2 + phase) * 0.05;
      g.rotation.z = (i < 4 ? 1 : -1) * k * 0.4;
      g.rotation.x = k * 0.3;
    });
  });
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => {
        const side = i < 4 ? -1 : 1;
        const a = ((i % 4) - 1.5) * 0.45;
        return (
          <group key={i} position={[side * radius * 0.35, y, Math.sin(a) * radius * 0.5]} rotation={[0, side * (Math.PI / 2 - a), 0]}>
            <group
              ref={(el) => {
                legs.current[i] = el;
              }}
              userData={JOINT}
            >
              <mesh position={[0, len * 0.22, len * 0.42]} rotation={[-1.05, 0, 0]} castShadow>
                <capsuleGeometry args={[thick, len * 0.5, 3, 6]} />
                <meshStandardMaterial color={color} roughness={0.5} />
              </mesh>
              <mesh position={[0, len * 0.22 - y * 0.5, len * 0.95]} rotation={[0.45, 0, 0]} castShadow>
                <capsuleGeometry args={[thick * 0.8, len * 0.62, 3, 6]} />
                <meshStandardMaterial color={color} roughness={0.5} />
              </mesh>
            </group>
          </group>
        );
      })}
    </>
  );
}
