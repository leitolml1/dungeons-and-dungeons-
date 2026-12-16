/**
 * Floor guardians (3x3 bosses) and the champion crown. Same rig conventions as
 * monsters.tsx: animated parts are `userData={JOINT}` groups baked by <Bake>.
 */
import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { JOINT, KEEP } from './bake';
import { ModelOr } from './ModelLoader';
import { Limb } from './rig';
import type { MotionFrame } from './useEntityMotion';
import { BONE, type G, SpiderLegs, useG } from './monsterParts';

// ---------------------------------------------------------------------------
// The Lich King (3x3 boss)
// ---------------------------------------------------------------------------

export function LichKing({ frame }: { frame: RefObject<MotionFrame> }) {
  const orbs = useG();
  const lArm = useG();
  const rArm = useG();
  const head = useG();
  const robe = useG();
  const runes = useRef<THREE.Mesh>(null);
  const joints = useMemo(() => ({ robe, lArm, rArm, head, orbs }), [robe, lArm, rArm, head, orbs]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const f = frame.current;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (orbs.current) orbs.current.rotation.y = t * 0.9;
    if (lArm.current) {
      lArm.current.rotation.x = -0.4 + Math.sin(t * 1.2) * 0.15 - strike * 1.2;
      lArm.current.rotation.z = -0.35 - strike * 0.4;
    }
    if (rArm.current) {
      rArm.current.rotation.x = -0.3 + Math.sin(t * 1.2 + 1) * 0.1 - strike * 0.8;
      rArm.current.rotation.z = 0.3;
    }
    if (head.current) {
      head.current.rotation.y = Math.sin(t * 0.5) * 0.35;
      head.current.rotation.x = -strike * 0.3;
    }
    if (robe.current) robe.current.rotation.y = Math.sin(t * 0.8) * 0.06;
    if (runes.current) runes.current.rotation.z = -t * 0.4;
  });
  const purple = '#2e1a47';
  return (
    <group>
      <mesh ref={runes} userData={KEEP} position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[1.15, 1.32, 7]} />
        <meshBasicMaterial color={[1.6, 0.5, 2.6]} toneMapped={false} transparent opacity={0.8} />
      </mesh>
      <ModelOr name="lich" joints={joints}>
        <group ref={robe} userData={JOINT}>
          <mesh position={[0, 0.85, 0]} castShadow>
            <coneGeometry args={[0.95, 1.7, 14, 1, true]} />
            <meshStandardMaterial color={purple} roughness={0.85} side={THREE.DoubleSide} />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => {
            const a = (i / 9) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.sin(a) * 0.88, 0.02, Math.cos(a) * 0.88]} rotation={[Math.PI, a, 0]}>
                <coneGeometry args={[0.16, 0.3, 3]} />
                <meshStandardMaterial color={purple} roughness={0.85} />
              </mesh>
            );
          })}
          {[0.35, 1.25].map((y, i) => (
            <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[i ? 0.4 : 0.76, 0.045, 6, 28]} />
              <meshStandardMaterial color="#a16207" metalness={0.85} roughness={0.3} />
            </mesh>
          ))}
          {[1.32, 1.44, 1.56].map((y, i) => (
            <mesh key={y} position={[0, y, 0.16]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.6, 1]}>
              <torusGeometry args={[0.24 - i * 0.02, 0.028, 5, 16, Math.PI]} />
              <meshStandardMaterial color={BONE} roughness={0.5} />
            </mesh>
          ))}
          <mesh position={[0, 1.45, 0.2]}>
            <sphereGeometry args={[0.09, 10, 8]} />
            <meshBasicMaterial color={[0.4, 4, 1.6]} toneMapped={false} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[0.46 * s, 1.68, 0]}>
              <mesh castShadow>
                <sphereGeometry args={[0.26, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
                <meshStandardMaterial color="#3b2463" metalness={0.55} roughness={0.35} />
              </mesh>
              {[0, 1, 2].map((i) => (
                <mesh key={i} position={[0.08 * s * i, 0.2, (i - 1) * 0.1]} rotation={[0, 0, -s * 0.4]}>
                  <coneGeometry args={[0.04, 0.24, 5]} />
                  <meshStandardMaterial color={BONE} />
                </mesh>
              ))}
            </group>
          ))}
          {(
            [
              [lArm, -1],
              [rArm, 1],
            ] as [G, number][]
          ).map(([ref, s]) => (
            <group key={s} ref={ref} userData={JOINT} position={[0.56 * s, 1.62, 0]}>
              <Limb r={0.1} len={0.62} color={purple} rough={0.85} />
              <mesh position={[0, -0.62, 0]}>
                <sphereGeometry args={[0.08, 10, 8]} />
                <meshStandardMaterial color={BONE} />
              </mesh>
              {[-1, 0, 1].map((k) => (
                <mesh key={k} position={[k * 0.04, -0.72, 0.03]} rotation={[0.3, 0, k * 0.3]}>
                  <coneGeometry args={[0.018, 0.14, 4]} />
                  <meshStandardMaterial color={BONE} />
                </mesh>
              ))}
              {s === -1 && (
                <mesh position={[0, -0.82, 0.1]}>
                  <icosahedronGeometry args={[0.12, 1]} />
                  <meshBasicMaterial color={[2.2, 0.6, 4]} toneMapped={false} />
                </mesh>
              )}
              {s === 1 && (
                <group position={[0, -0.64, 0.05]}>
                  <mesh position={[0, 0.55, 0]} castShadow>
                    <cylinderGeometry args={[0.04, 0.05, 2.3, 6]} />
                    <meshStandardMaterial color="#1f1b2e" />
                  </mesh>
                  <mesh position={[0, 1.75, 0]}>
                    <torusGeometry args={[0.16, 0.03, 6, 16]} />
                    <meshStandardMaterial color="#a16207" metalness={0.85} roughness={0.3} />
                  </mesh>
                  <mesh position={[0, 1.78, 0]}>
                    <octahedronGeometry args={[0.18, 0]} />
                    <meshBasicMaterial color={[0.5, 3.5, 1.5]} toneMapped={false} />
                  </mesh>
                </group>
              )}
            </group>
          ))}
          <group ref={head} userData={JOINT} position={[0, 2.02, 0]}>
            <mesh castShadow>
              <sphereGeometry args={[0.3, 18, 14]} />
              <meshStandardMaterial color="#d6d0c0" roughness={0.5} />
            </mesh>
            <mesh position={[0, -0.18, 0.1]}>
              <boxGeometry args={[0.3, 0.12, 0.22]} />
              <meshStandardMaterial color="#c9c2ae" roughness={0.5} />
            </mesh>
            {[-0.11, 0.11].map((x) => (
              <group key={x}>
                <mesh position={[x, 0.02, 0.24]}>
                  <sphereGeometry args={[0.08, 10, 8]} />
                  <meshStandardMaterial color="#0a0a0a" />
                </mesh>
                <mesh position={[x, 0.02, 0.29]}>
                  <sphereGeometry args={[0.045, 8, 8]} />
                  <meshBasicMaterial color={[0.4, 4, 1.4]} toneMapped={false} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, 0.02, -0.05]}>
              <sphereGeometry args={[0.36, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
              <meshStandardMaterial color={purple} roughness={0.85} side={THREE.DoubleSide} />
            </mesh>
            {Array.from({ length: 7 }, (_, i) => {
              const a = (i / 7) * Math.PI * 2;
              return (
                <mesh key={i} position={[Math.sin(a) * 0.27, 0.3, Math.cos(a) * 0.27]}>
                  <coneGeometry args={[0.06, i % 2 ? 0.2 : 0.32, 4]} />
                  <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.2} emissive="#a16207" emissiveIntensity={0.5} />
                </mesh>
              );
            })}
            <mesh position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.28, 0.035, 6, 24]} />
              <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.2} emissive="#a16207" emissiveIntensity={0.5} />
            </mesh>
            <mesh position={[0, 0.3, 0.27]}>
              <octahedronGeometry args={[0.06, 0]} />
              <meshBasicMaterial color={[4, 0.4, 0.6]} toneMapped={false} />
            </mesh>
          </group>
        </group>
        <group ref={orbs} userData={JOINT} position={[0, 1.3, 0]}>
          {[0, 1, 2, 3].map((i) => {
            const a = (i / 4) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.sin(a) * 1.3, Math.sin(a * 2) * 0.3, Math.cos(a) * 1.3]}>
                <sphereGeometry args={[0.1, 10, 8]} />
                <meshBasicMaterial color={[2.2, 0.6, 4]} toneMapped={false} />
              </mesh>
            );
          })}
        </group>
      </ModelOr>
      <Sparkles count={40} scale={[2.8, 3, 2.8]} position={[0, 1.4, 0]} size={3} speed={0.4} color="#c084fc" />
    </group>
  );
}

/** Spider Queen — guardian of the catacombs. */
export function SpiderQueen({ frame }: { frame: RefObject<MotionFrame> }) {
  const body = useG();
  const head = useG();
  const joints = useMemo(() => ({ head }), [head]);
  useFrame(() => {
    const f = frame.current;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (body.current) body.current.position.y = Math.sin(f.time * 1.6) * 0.04;
    if (head.current) head.current.rotation.x = -strike * 0.5 + Math.sin(f.time * 1.2) * 0.05;
  });
  return (
    <group ref={body} userData={JOINT}>
      <ModelOr name="spider" joints={joints}>
        <mesh position={[0, 0.95, -0.55]} scale={[1, 0.82, 1.25]} castShadow>
          <sphereGeometry args={[0.8, 20, 16]} />
          <meshStandardMaterial color="#2e1065" roughness={0.4} metalness={0.15} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 1.55 - i * 0.12, -0.35 - i * 0.32]} rotation={[-0.4 - i * 0.35, 0, Math.PI / 4]} scale={[1, 1, 0.5]}>
            <torusGeometry args={[0.2 - i * 0.03, 0.035, 4, 4]} />
            <meshBasicMaterial color={[0.4, 3, 0.9]} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 0.85, 0.3]} castShadow>
          <sphereGeometry args={[0.5, 16, 12]} />
          <meshStandardMaterial color="#3b0764" roughness={0.45} />
        </mesh>
        <group ref={head} userData={JOINT} position={[0, 0.95, 0.75]}>
          <mesh castShadow>
            <sphereGeometry args={[0.32, 16, 12]} />
            <meshStandardMaterial color="#4c1d95" roughness={0.4} />
          </mesh>
          {[
            [-0.1, 0.1],
            [0.1, 0.1],
            [-0.17, 0.02],
            [0.17, 0.02],
            [-0.06, 0.18],
            [0.06, 0.18],
          ].map(([x, y], i) => (
            <mesh key={i} position={[x, y, 0.27]}>
              <sphereGeometry args={[i < 2 ? 0.05 : 0.032, 8, 6]} />
              <meshBasicMaterial color={[4, 0.3, 0.5]} toneMapped={false} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.08 * s, -0.22, 0.22]} rotation={[0.5, 0, s * 0.2]}>
              <coneGeometry args={[0.045, 0.22, 5]} />
              <meshStandardMaterial color="#e5e7eb" roughness={0.3} />
            </mesh>
          ))}
          {Array.from({ length: 5 }, (_, i) => {
            const a = ((i - 2) / 4) * 1.6;
            return (
              <mesh key={i} position={[Math.sin(a) * 0.2, 0.32, Math.cos(a) * 0.05 - 0.05]}>
                <coneGeometry args={[0.04, i % 2 ? 0.14 : 0.22, 4]} />
                <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.2} emissive="#a16207" emissiveIntensity={0.5} />
              </mesh>
            );
          })}
        </group>
      </ModelOr>
      <SpiderLegs frame={frame} radius={1.25} len={1.15} thick={0.06} color="#1e1b4b" y={0.85} speed={6} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Other floor guardians (3x3)
// ---------------------------------------------------------------------------

/** Bone Knight — guardian of the crypts: a giant armoured skeleton. */
export function BoneKnight({ frame }: { frame: RefObject<MotionFrame> }) {
  const lArm = useG();
  const rArm = useG();
  const head = useG();
  const torso = useG();
  const cape = useG();
  const joints = useMemo(() => ({ lArm, rArm, head, torso, cape }), [lArm, rArm, head, torso, cape]);
  useFrame(() => {
    const f = frame.current;
    const t = f.time;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (rArm.current) {
      rArm.current.rotation.x = -0.35 + Math.sin(t * 1.1) * 0.06 - strike * 1.9;
      rArm.current.rotation.z = -0.15;
    }
    if (lArm.current) lArm.current.rotation.x = -0.5 + Math.sin(t * 1.1 + 1) * 0.05;
    if (torso.current) torso.current.rotation.y = Math.sin(t * 0.6) * 0.08 - strike * 0.4;
    if (head.current) head.current.rotation.y = Math.sin(t * 0.45) * 0.3;
    if (cape.current) cape.current.rotation.x = 0.15 + Math.sin(t * 1.4) * 0.05;
  });
  // Light satin steel: dark, mirror-like metal reads as a black blob in the dim arena.
  const iron = '#9aa3b2';
  const ironDark = '#667080';
  const rune: [number, number, number] = [0.6, 1.7, 4];
  return (
    <group scale={2.3}>
      <ModelOr name="knight" joints={joints}>
        {[-1, 1].map((s) => (
          <group key={s} position={[0.11 * s, 0.42, 0]}>
            <Limb r={0.05} len={0.2} color={BONE} rough={0.6} />
            <mesh position={[0, -0.27, 0.02]} castShadow>
              <cylinderGeometry args={[0.075, 0.09, 0.2, 8]} />
              <meshStandardMaterial color={iron} metalness={0.3} roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.39, 0.06]} castShadow>
              <boxGeometry args={[0.13, 0.06, 0.22]} />
              <meshStandardMaterial color={ironDark} metalness={0.3} roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.12, 0.06]}>
              <sphereGeometry args={[0.055, 8, 6]} />
              <meshStandardMaterial color={iron} metalness={0.3} roughness={0.45} />
            </mesh>
          </group>
        ))}
        <group ref={torso} userData={JOINT} position={[0, 0.44, 0]}>
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.17, 0.15, 0.12, 10]} />
            <meshStandardMaterial color={ironDark} metalness={0.3} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.25, 0]} scale={[1, 1, 0.8]} castShadow>
            <cylinderGeometry args={[0.24, 0.17, 0.34, 10]} />
            <meshStandardMaterial color={iron} metalness={0.3} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.27, 0.15]}>
            <boxGeometry args={[0.05, 0.22, 0.03]} />
            <meshBasicMaterial color={rune} toneMapped={false} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[0.25 * s, 0.4, 0]}>
              <mesh castShadow>
                <sphereGeometry args={[0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                <meshStandardMaterial color={iron} metalness={0.3} roughness={0.45} />
              </mesh>
              {[0, 1].map((i) => (
                <mesh key={i} position={[0.04 * s, 0.1, (i - 0.5) * 0.08]} rotation={[0, 0, -s * 0.35]}>
                  <coneGeometry args={[0.025, 0.14, 5]} />
                  <meshStandardMaterial color={BONE} />
                </mesh>
              ))}
            </group>
          ))}
          <group ref={cape} userData={JOINT} position={[0, 0.42, -0.16]}>
            <mesh position={[0, -0.3, -0.02]} castShadow>
              <boxGeometry args={[0.42, 0.62, 0.02]} />
              <meshStandardMaterial color="#1e3a8a" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          </group>
          {(
            [
              [lArm, -1],
              [rArm, 1],
            ] as [G, number][]
          ).map(([ref, s]) => (
            <group key={s} ref={ref} userData={JOINT} position={[0.28 * s, 0.38, 0]}>
              <Limb r={0.045} len={0.3} color={BONE} rough={0.6} />
              <mesh position={[0, -0.22, 0]} castShadow>
                <cylinderGeometry args={[0.065, 0.06, 0.16, 8]} />
                <meshStandardMaterial color={iron} metalness={0.3} roughness={0.45} />
              </mesh>
              {s === 1 ? (
                <group position={[0, -0.34, 0.05]} rotation={[Math.PI / 2 - 0.15, 0, 0]}>
                  <mesh position={[0, 0.5, 0]} castShadow>
                    <boxGeometry args={[0.08, 0.85, 0.02]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.25} />
                  </mesh>
                  <mesh position={[0, 0.5, 0.012]}>
                    <boxGeometry args={[0.02, 0.7, 0.004]} />
                    <meshBasicMaterial color={rune} toneMapped={false} />
                  </mesh>
                  <mesh position={[0, 0.06, 0]}>
                    <boxGeometry args={[0.28, 0.05, 0.06]} />
                    <meshStandardMaterial color={ironDark} metalness={0.3} roughness={0.45} />
                  </mesh>
                  <mesh position={[0, -0.04, 0]}>
                    <cylinderGeometry args={[0.025, 0.025, 0.14, 6]} />
                    <meshStandardMaterial color="#4b3621" />
                  </mesh>
                </group>
              ) : (
                <group position={[-0.06, -0.22, 0.12]} rotation={[0, -0.3, 0]}>
                  <mesh castShadow>
                    <boxGeometry args={[0.36, 0.5, 0.04]} />
                    <meshStandardMaterial color={ironDark} metalness={0.3} roughness={0.45} />
                  </mesh>
                  <mesh position={[0, 0, 0.025]}>
                    <boxGeometry args={[0.3, 0.06, 0.01]} />
                    <meshStandardMaterial color="#9ca3af" metalness={0.55} roughness={0.3} />
                  </mesh>
                  <mesh position={[0, 0.02, 0.03]}>
                    <sphereGeometry args={[0.06, 10, 8]} />
                    <meshStandardMaterial color={BONE} roughness={0.5} />
                  </mesh>
                </group>
              )}
            </group>
          ))}
          <group ref={head} userData={JOINT} position={[0, 0.58, 0.01]}>
            <mesh castShadow>
              <sphereGeometry args={[0.13, 14, 12]} />
              <meshStandardMaterial color={BONE} roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.03, 0]} castShadow>
              <sphereGeometry args={[0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
              <meshStandardMaterial color={iron} metalness={0.3} roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.0, 0.12]}>
              <boxGeometry args={[0.16, 0.03, 0.04]} />
              <meshBasicMaterial color={rune} toneMapped={false} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[0.13 * s, 0.1, 0]} rotation={[0, 0, -s * 0.9]}>
                <coneGeometry args={[0.03, 0.2, 6]} />
                <meshStandardMaterial color={BONE} roughness={0.4} />
              </mesh>
            ))}
          </group>
        </group>
      </ModelOr>
    </group>
  );
}

/** Magma Golem — guardian of the forge. */
export function MagmaGolem({ frame }: { frame: RefObject<MotionFrame> }) {
  const lArm = useG();
  const rArm = useG();
  const torso = useG();
  const head = useG();
  const joints = useMemo(() => ({ lArm, rArm, torso, head }), [lArm, rArm, torso, head]);
  useFrame(() => {
    const f = frame.current;
    const t = f.time;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (lArm.current) lArm.current.rotation.x = -0.15 + Math.sin(t * 0.9) * 0.08 - strike * 1.6;
    if (rArm.current) rArm.current.rotation.x = -0.15 + Math.sin(t * 0.9 + 1.5) * 0.08 - strike * 1.6;
    if (torso.current) torso.current.rotation.y = Math.sin(t * 0.5) * 0.08;
    if (head.current) head.current.rotation.y = Math.sin(t * 0.7) * 0.25;
  });
  const rock = '#292524';
  const rock2 = '#3f3a36';
  const lava: [number, number, number] = [4, 1.2, 0.15];
  return (
    <group>
      <ModelOr name="golem" joints={joints}>
        {[-1, 1].map((s) => (
          <group key={s} position={[0.42 * s, 0, 0]}>
            <mesh position={[0, 0.3, 0]} castShadow>
              <dodecahedronGeometry args={[0.32, 0]} />
              <meshStandardMaterial color={rock} roughness={0.95} flatShading />
            </mesh>
            <mesh position={[0, 0.72, 0]} castShadow>
              <dodecahedronGeometry args={[0.3, 0]} />
              <meshStandardMaterial color={rock2} roughness={0.95} flatShading />
            </mesh>
            <mesh position={[0, 0.52, 0.2]}>
              <octahedronGeometry args={[0.07, 0]} />
              <meshBasicMaterial color={lava} toneMapped={false} />
            </mesh>
          </group>
        ))}
        <group ref={torso} userData={JOINT} position={[0, 1.0, 0]}>
          <mesh position={[0, 0.55, 0]} scale={[1.15, 1, 0.9]} castShadow>
            <dodecahedronGeometry args={[0.75, 0]} />
            <meshStandardMaterial color={rock} roughness={0.95} flatShading />
          </mesh>
          <mesh position={[0, 0.55, 0.52]}>
            <icosahedronGeometry args={[0.24, 1]} />
            <meshBasicMaterial color={lava} toneMapped={false} />
          </mesh>
          {[
            [0.35, 0.85, 0.5, 0.6],
            [-0.4, 0.4, 0.5, -0.5],
            [0.15, 0.1, 0.55, 0.2],
            [-0.2, 0.95, 0.45, -0.9],
          ].map(([x, y, z, r], i) => (
            <mesh key={i} position={[x, y, z]} rotation={[0, 0, r]}>
              <boxGeometry args={[0.04, 0.32, 0.04]} />
              <meshBasicMaterial color={lava} toneMapped={false} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.72 * s, 1.0, 0]} castShadow>
              <dodecahedronGeometry args={[0.36, 0]} />
              <meshStandardMaterial color={rock2} roughness={0.95} flatShading />
            </mesh>
          ))}
          {(
            [
              [lArm, -1],
              [rArm, 1],
            ] as [G, number][]
          ).map(([ref, s]) => (
            <group key={s} ref={ref} userData={JOINT} position={[0.82 * s, 0.95, 0.05]}>
              <mesh position={[0.05 * s, -0.4, 0]} castShadow>
                <dodecahedronGeometry args={[0.27, 0]} />
                <meshStandardMaterial color={rock} roughness={0.95} flatShading />
              </mesh>
              <mesh position={[0.06 * s, -0.85, 0.05]} castShadow>
                <dodecahedronGeometry args={[0.36, 0]} />
                <meshStandardMaterial color={rock2} roughness={0.95} flatShading />
              </mesh>
              <mesh position={[0.06 * s, -0.62, 0.22]}>
                <octahedronGeometry args={[0.08, 0]} />
                <meshBasicMaterial color={lava} toneMapped={false} />
              </mesh>
            </group>
          ))}
          <group ref={head} userData={JOINT} position={[0, 1.38, 0.15]}>
            <mesh castShadow>
              <dodecahedronGeometry args={[0.3, 0]} />
              <meshStandardMaterial color={rock2} roughness={0.95} flatShading />
            </mesh>
            {[-0.1, 0.1].map((x) => (
              <mesh key={x} position={[x, 0.02, 0.25]}>
                <boxGeometry args={[0.09, 0.04, 0.04]} />
                <meshBasicMaterial color={[4, 2.6, 0.3]} toneMapped={false} />
              </mesh>
            ))}
            {Array.from({ length: 5 }, (_, i) => {
              const a = ((i - 2) / 4) * 1.8;
              return (
                <mesh key={i} position={[Math.sin(a) * 0.22, 0.24, Math.cos(a) * 0.06 - 0.05]} rotation={[0, 0, -Math.sin(a) * 0.4]}>
                  <coneGeometry args={[0.06, 0.28, 4]} />
                  <meshStandardMaterial color="#0c0a09" roughness={0.3} metalness={0.4} />
                </mesh>
              );
            })}
          </group>
        </group>
      </ModelOr>
    </group>
  );
}

/** Frost Wyrm — guardian of the frozen abyss. */
export function FrostWyrm({ frame }: { frame: RefObject<MotionFrame> }) {
  const neck = useG();
  const jaw = useG();
  const lWing = useG();
  const rWing = useG();
  const joints = useMemo(() => ({ neck, jaw, lWing, rWing }), [neck, jaw, lWing, rWing]);
  useFrame(() => {
    const f = frame.current;
    const t = f.time;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (neck.current) {
      neck.current.rotation.y = Math.sin(t * 0.6) * 0.3;
      neck.current.rotation.x = Math.sin(t * 0.9) * 0.05 + strike * 0.35;
    }
    if (jaw.current) jaw.current.rotation.x = 0.15 + Math.max(0, Math.sin(t * 1.7)) * 0.15 + strike * 0.5;
    const flap = Math.sin(t * 1.8) * 0.3;
    if (lWing.current) lWing.current.rotation.z = 0.5 + flap;
    if (rWing.current) rWing.current.rotation.z = -0.5 - flap;
  });
  // Saturated blues: pale scales wash out to white under the frost lights and bloom.
  const scale = '#0e8fd6';
  const belly = '#b6e3fb';
  const ice: [number, number, number] = [1.2, 3.2, 4];
  const coil = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => {
        const a = i * 0.72;
        const r = 0.95 - i * 0.05;
        return { x: Math.cos(a) * r, z: Math.sin(a) * r - 0.1, s: 0.42 - i * 0.025 };
      }),
    [],
  );
  return (
    <group>
      <ModelOr name="wyrm" joints={joints}>
        {coil.map((c, i) => (
          <group key={i} position={[c.x, c.s * 0.8, c.z]}>
            <mesh castShadow>
              <sphereGeometry args={[c.s, 14, 10]} />
              <meshStandardMaterial color={scale} roughness={0.35} metalness={0.2} />
            </mesh>
            {i % 2 === 0 && (
              <mesh position={[0, c.s * 0.95, 0]}>
                <octahedronGeometry args={[0.1, 0]} />
                <meshBasicMaterial color={ice} toneMapped={false} />
              </mesh>
            )}
          </group>
        ))}
        <mesh position={[coil[8].x - 0.2, 0.2, coil[8].z + 0.15]} rotation={[0, 0, 1.4]}>
          <coneGeometry args={[0.16, 0.5, 6]} />
          <meshStandardMaterial color={scale} roughness={0.35} />
        </mesh>
        {(
          [
            [lWing, -1],
            [rWing, 1],
          ] as [G, number][]
        ).map(([ref, s]) => (
          <group key={s} ref={ref} userData={JOINT} position={[0.35 * s, 1.2, -0.2]}>
            <mesh position={[0.6 * s, 0.25, 0]} rotation={[Math.PI / 2, 0, s * 0.2]}>
              <circleGeometry args={[0.7, 3]} />
              <meshStandardMaterial color="#5cc4f5" roughness={0.5} side={THREE.DoubleSide} emissive="#0369a1" emissiveIntensity={0.2} />
            </mesh>
            <mesh position={[0.45 * s, 0.4, 0]} rotation={[0, 0, s * 1.2]}>
              <cylinderGeometry args={[0.035, 0.05, 0.95, 5]} />
              <meshStandardMaterial color="#0c4a6e" />
            </mesh>
          </group>
        ))}
        <group ref={neck} userData={JOINT} position={[0, 0.6, 0.5]}>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} position={[0, 0.3 + i * 0.36, 0.08 + i * 0.12]} castShadow>
              <sphereGeometry args={[0.34 - i * 0.04, 14, 10]} />
              <meshStandardMaterial color={i % 2 ? scale : belly} roughness={0.35} metalness={0.15} />
            </mesh>
          ))}
          <group position={[0, 1.75, 0.55]}>
            <mesh castShadow scale={[1, 0.8, 1.45]}>
              <sphereGeometry args={[0.3, 16, 12]} />
              <meshStandardMaterial color={scale} roughness={0.3} metalness={0.2} />
            </mesh>
            {[-1, 1].map((s) => (
              <group key={s}>
                <mesh position={[0.15 * s, 0.22, -0.2]} rotation={[-0.9, 0, s * 0.25]}>
                  <coneGeometry args={[0.05, 0.45, 6]} />
                  <meshStandardMaterial color={belly} roughness={0.3} />
                </mesh>
                <mesh position={[0.14 * s, 0.08, 0.28]}>
                  <sphereGeometry args={[0.045, 8, 6]} />
                  <meshBasicMaterial color={[2.5, 4, 4]} toneMapped={false} />
                </mesh>
              </group>
            ))}
            <group ref={jaw} userData={JOINT} position={[0, -0.12, 0.1]}>
              <mesh position={[0, -0.04, 0.22]} scale={[0.85, 0.35, 1.2]}>
                <sphereGeometry args={[0.24, 12, 8]} />
                <meshStandardMaterial color={belly} roughness={0.4} />
              </mesh>
              {[-0.08, 0, 0.08].map((x) => (
                <mesh key={x} position={[x, 0.04, 0.42]} rotation={[Math.PI, 0, 0]}>
                  <coneGeometry args={[0.02, 0.07, 4]} />
                  <meshStandardMaterial color="#f8fafc" />
                </mesh>
              ))}
            </group>
            <mesh position={[0, 0.18, 0.05]}>
              <octahedronGeometry args={[0.09, 0]} />
              <meshBasicMaterial color={ice} toneMapped={false} />
            </mesh>
          </group>
        </group>
      </ModelOr>
    </group>
  );
}

/** Golden crown worn by champions (mini-bosses). */
export function ChampionCrown({ y, color }: { y: number; color: string }) {
  return (
    <group position={[0, y, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.11, 0.022, 6, 16]} />
        <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.2} emissive="#a16207" emissiveIntensity={0.6} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.sin(a) * 0.11, 0.06, Math.cos(a) * 0.11]}>
            <coneGeometry args={[0.025, 0.1, 4]} />
            <meshStandardMaterial color="#facc15" metalness={0.9} roughness={0.2} emissive="#a16207" emissiveIntensity={0.6} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.04, 0.11]}>
        <octahedronGeometry args={[0.03, 0]} />
        <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(3)} toneMapped={false} />
      </mesh>
    </group>
  );
}
