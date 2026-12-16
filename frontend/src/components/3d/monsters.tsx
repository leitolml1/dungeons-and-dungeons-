/**
 * Procedural low-poly monsters (the common ones; floor guardians live in
 * bosses.tsx). Every animated part is a group flagged `userData={JOINT}` so
 * <Bake> can merge each rigid part into one draw call.
 */
import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo } from 'react';
import * as THREE from 'three';
import { JOINT } from './bake';
import { ModelOr } from './ModelLoader';
import { Limb, swing } from './rig';
import type { MotionFrame } from './useEntityMotion';
import { BONE, BONE_DARK, type G, SpiderLegs, useG } from './monsterParts';

// ---------------------------------------------------------------------------
// Skeleton warrior
// ---------------------------------------------------------------------------

export function Skeleton({ frame }: { frame: RefObject<MotionFrame> }) {
  const lLeg = useG();
  const rLeg = useG();
  const lArm = useG();
  const rArm = useG();
  const head = useG();
  const jaw = useG();
  const spine = useG();
  const joints = useMemo(() => ({ lLeg, rLeg, lArm, rArm, head, jaw, spine }), [lLeg, rLeg, lArm, rArm, head, jaw, spine]);
  useFrame(() => {
    const f = frame.current;
    const s = swing(f, 10, 0.6);
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (lLeg.current) lLeg.current.rotation.x = s;
    if (rLeg.current) rLeg.current.rotation.x = -s;
    if (lArm.current) lArm.current.rotation.x = -s * 0.6 - 0.3;
    if (rArm.current) rArm.current.rotation.x = s * 0.6 - 0.4 - strike * 1.9;
    if (spine.current) spine.current.rotation.z = Math.sin(f.time * 1.3) * 0.05;
    if (head.current) head.current.rotation.z = Math.sin(f.time * 1.7) * 0.12;
    if (jaw.current) jaw.current.rotation.x = 0.15 + Math.max(0, Math.sin(f.time * 6)) * 0.25 + strike * 0.4;
  });
  return (
    <group>
      <ModelOr name="skeleton" joints={joints}>
        {(
          [
            [lLeg, -0.08],
            [rLeg, 0.08],
          ] as [G, number][]
        ).map(([ref, x]) => (
          <group key={x} ref={ref} userData={JOINT} position={[x, 0.36, 0]}>
            <Limb r={0.024} len={0.17} color={BONE} rough={0.6} />
            <mesh position={[0, -0.17, 0]}>
              <sphereGeometry args={[0.03, 6, 6]} />
              <meshStandardMaterial color={BONE} />
            </mesh>
            <Limb r={0.022} len={0.17} color={BONE} rough={0.6} pos={[0, -0.17, 0]} />
            <mesh position={[0, -0.34, 0.04]}>
              <boxGeometry args={[0.07, 0.03, 0.12]} />
              <meshStandardMaterial color={BONE_DARK} />
            </mesh>
          </group>
        ))}
        <group ref={spine} userData={JOINT} position={[0, 0.36, 0]}>
          <mesh position={[0, 0.02, 0]} scale={[1, 0.6, 0.7]}>
            <torusGeometry args={[0.08, 0.03, 6, 10]} />
            <meshStandardMaterial color={BONE} />
          </mesh>
          <mesh position={[0, 0.17, -0.02]}>
            <cylinderGeometry args={[0.022, 0.022, 0.3, 5]} />
            <meshStandardMaterial color={BONE_DARK} />
          </mesh>
          {[0.14, 0.2, 0.26, 0.32].map((y, i) => (
            <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.8, 1]} castShadow>
              <torusGeometry args={[0.12 - Math.abs(i - 1.5) * 0.012, 0.016, 5, 14, Math.PI * 1.6]} />
              <meshStandardMaterial color={BONE} roughness={0.6} />
            </mesh>
          ))}
          <mesh position={[0, 0.38, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.3, 5]} />
            <meshStandardMaterial color={BONE} />
          </mesh>
          <mesh position={[-0.16, 0.39, 0]} castShadow>
            <sphereGeometry args={[0.06, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#6b5a45" metalness={0.6} roughness={0.7} />
          </mesh>
          {(
            [
              [lArm, -1],
              [rArm, 1],
            ] as [G, number][]
          ).map(([ref, s]) => (
            <group key={s} ref={ref} userData={JOINT} position={[0.155 * s, 0.37, 0]}>
              <Limb r={0.02} len={0.17} color={BONE} rough={0.6} />
              <Limb r={0.018} len={0.16} color={BONE} rough={0.6} pos={[0, -0.17, 0]} />
              {s === 1 ? (
                <group position={[0, -0.33, 0.03]} rotation={[Math.PI / 2 - 0.3, 0, 0]}>
                  <mesh position={[0, 0.2, 0]} castShadow>
                    <boxGeometry args={[0.045, 0.38, 0.012]} />
                    <meshStandardMaterial color="#8b7355" metalness={0.65} roughness={0.55} />
                  </mesh>
                  <mesh position={[0, 0.01, 0]}>
                    <boxGeometry args={[0.14, 0.03, 0.04]} />
                    <meshStandardMaterial color="#4b3621" />
                  </mesh>
                </group>
              ) : (
                <group position={[-0.02, -0.25, 0.05]} rotation={[0, -Math.PI / 2 + 0.3, Math.PI / 2]}>
                  <mesh castShadow>
                    <cylinderGeometry args={[0.14, 0.14, 0.025, 10, 1, false, 0, Math.PI * 1.6]} />
                    <meshStandardMaterial color="#5c4630" roughness={0.9} side={THREE.DoubleSide} />
                  </mesh>
                </group>
              )}
            </group>
          ))}
          <group ref={head} userData={JOINT} position={[0, 0.5, 0]}>
            <mesh castShadow>
              <sphereGeometry args={[0.12, 14, 12]} />
              <meshStandardMaterial color={BONE} roughness={0.5} />
            </mesh>
            {[-0.045, 0.045].map((x) => (
              <group key={x}>
                <mesh position={[x, 0.01, 0.095]}>
                  <sphereGeometry args={[0.032, 8, 8]} />
                  <meshStandardMaterial color="#111" />
                </mesh>
                <mesh position={[x, 0.01, 0.11]}>
                  <sphereGeometry args={[0.014, 6, 6]} />
                  <meshBasicMaterial color={[3.5, 0.5, 0.3]} toneMapped={false} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, -0.03, 0.115]} rotation={[0, 0, Math.PI]}>
              <coneGeometry args={[0.016, 0.03, 3]} />
              <meshStandardMaterial color="#111" />
            </mesh>
            <group ref={jaw} userData={JOINT} position={[0, -0.06, 0.02]}>
              <mesh position={[0, -0.03, 0.05]}>
                <boxGeometry args={[0.13, 0.04, 0.09]} />
                <meshStandardMaterial color={BONE} roughness={0.5} />
              </mesh>
            </group>
            <mesh position={[0, 0.04, -0.01]} castShadow>
              <sphereGeometry args={[0.128, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
              <meshStandardMaterial color="#6b5a45" metalness={0.6} roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.16, -0.01]}>
              <coneGeometry args={[0.025, 0.08, 5]} />
              <meshStandardMaterial color="#6b5a45" metalness={0.6} roughness={0.7} />
            </mesh>
          </group>
        </group>
      </ModelOr>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Goblin raider
// ---------------------------------------------------------------------------

export function Goblin({ frame }: { frame: RefObject<MotionFrame> }) {
  const skin = '#6aa84f';
  const skinDark = '#4d7f37';
  const lLeg = useG();
  const rLeg = useG();
  const lArm = useG();
  const rArm = useG();
  const body = useG();
  const lEar = useG();
  const rEar = useG();
  const joints = useMemo(() => ({ lLeg, rLeg, lArm, rArm, body, lEar, rEar }), [lLeg, rLeg, lArm, rArm, body, lEar, rEar]);
  useFrame(() => {
    const f = frame.current;
    const s = swing(f, 13, 0.8);
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (lLeg.current) lLeg.current.rotation.x = s;
    if (rLeg.current) rLeg.current.rotation.x = -s;
    if (lArm.current) lArm.current.rotation.x = -s * 0.7;
    if (rArm.current) rArm.current.rotation.x = s * 0.5 - 0.6 - strike * 2.2;
    if (body.current) body.current.rotation.x = 0.25 + (f.walking ? 0.1 : Math.sin(f.time * 2.5) * 0.04);
    const twitch = Math.sin(f.time * 9) > 0.92 ? 0.3 : 0;
    if (lEar.current) lEar.current.rotation.z = 1.2 + twitch;
    if (rEar.current) rEar.current.rotation.z = -1.2 - twitch;
  });
  return (
    <group>
      <ModelOr name="goblin" joints={joints}>
        {(
          [
            [lLeg, -0.08],
            [rLeg, 0.08],
          ] as [G, number][]
        ).map(([ref, x]) => (
          <group key={x} ref={ref} userData={JOINT} position={[x, 0.24, 0]}>
            <Limb r={0.045} len={0.2} color={skinDark} />
            <mesh position={[0, -0.22, 0.05]} castShadow>
              <boxGeometry args={[0.09, 0.05, 0.15]} />
              <meshStandardMaterial color="#3f2d1d" />
            </mesh>
          </group>
        ))}
        <group ref={body} userData={JOINT} position={[0, 0.24, 0]}>
          <mesh position={[0, 0.13, 0]} scale={[1, 0.95, 0.85]} castShadow>
            <sphereGeometry args={[0.17, 14, 12]} />
            <meshStandardMaterial color={skin} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.06, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.2, 0.16, 7, 1, true]} />
            <meshStandardMaterial color="#7c4a1f" roughness={0.95} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.14, 0]} rotation={[0, 0, 0.6]}>
            <torusGeometry args={[0.16, 0.02, 4, 12]} />
            <meshStandardMaterial color="#3f2d1d" />
          </mesh>
          {(
            [
              [lArm, -1],
              [rArm, 1],
            ] as [G, number][]
          ).map(([ref, s]) => (
            <group key={s} ref={ref} userData={JOINT} position={[0.17 * s, 0.22, 0]}>
              <Limb r={0.04} len={0.24} color={skin} />
              <mesh position={[0, -0.25, 0]}>
                <sphereGeometry args={[0.048, 8, 6]} />
                <meshStandardMaterial color={skinDark} />
              </mesh>
              {s === 1 && (
                <group position={[0, -0.26, 0.04]} rotation={[Math.PI / 2 - 0.3, 0, 0]}>
                  <mesh position={[0, 0.17, 0]} castShadow>
                    <cylinderGeometry args={[0.07, 0.025, 0.36, 7]} />
                    <meshStandardMaterial color="#6b4423" roughness={0.9} />
                  </mesh>
                  {[0, 1, 2, 3].map((i) => (
                    <mesh
                      key={i}
                      position={[Math.sin(i * 1.6) * 0.07, 0.28 + (i % 2) * 0.05, Math.cos(i * 1.6) * 0.07]}
                      rotation={[Math.cos(i * 1.6) * 1.4, 0, -Math.sin(i * 1.6) * 1.4]}
                    >
                      <coneGeometry args={[0.018, 0.07, 4]} />
                      <meshStandardMaterial color="#9ca3af" metalness={0.8} roughness={0.3} />
                    </mesh>
                  ))}
                </group>
              )}
            </group>
          ))}
          <group position={[0, 0.4, 0.03]}>
            <mesh castShadow scale={[1.1, 0.95, 1]}>
              <sphereGeometry args={[0.15, 14, 12]} />
              <meshStandardMaterial color={skin} roughness={0.65} />
            </mesh>
            <group ref={lEar} userData={JOINT} position={[-0.14, 0.02, 0]}>
              <mesh position={[0, 0.1, 0]} scale={[0.5, 1, 1]}>
                <coneGeometry args={[0.06, 0.22, 4]} />
                <meshStandardMaterial color={skin} />
              </mesh>
            </group>
            <group ref={rEar} userData={JOINT} position={[0.14, 0.02, 0]}>
              <mesh position={[0, 0.1, 0]} scale={[0.5, 1, 1]}>
                <coneGeometry args={[0.06, 0.22, 4]} />
                <meshStandardMaterial color={skin} />
              </mesh>
            </group>
            {[-0.055, 0.055].map((x) => (
              <mesh key={x} position={[x, 0.03, 0.13]}>
                <sphereGeometry args={[0.03, 8, 8]} />
                <meshBasicMaterial color={[3, 2.6, 0.2]} toneMapped={false} />
              </mesh>
            ))}
            <mesh position={[0, 0.07, 0.13]}>
              <boxGeometry args={[0.16, 0.025, 0.03]} />
              <meshStandardMaterial color={skinDark} />
            </mesh>
            <mesh position={[0, -0.01, 0.16]} rotation={[Math.PI / 2 - 0.3, 0, 0]}>
              <coneGeometry args={[0.035, 0.12, 6]} />
              <meshStandardMaterial color={skinDark} />
            </mesh>
            {[-0.05, 0.05].map((x) => (
              <mesh key={x} position={[x, -0.07, 0.12]}>
                <coneGeometry args={[0.012, 0.04, 4]} />
                <meshStandardMaterial color="#fef9c3" />
              </mesh>
            ))}
            <mesh position={[0, 0.09, -0.02]}>
              <sphereGeometry args={[0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.35]} />
              <meshStandardMaterial color="#57534e" metalness={0.4} roughness={0.8} />
            </mesh>
          </group>
        </group>
      </ModelOr>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Slime
// ---------------------------------------------------------------------------

export function Slime({ frame, tint = '#4ade80' }: { frame: RefObject<MotionFrame>; tint?: string }) {
  const body = useG();
  const dark = useMemo(() => new THREE.Color(tint).multiplyScalar(0.5), [tint]);
  const light = useMemo(() => new THREE.Color(tint).lerp(new THREE.Color('#ffffff'), 0.45), [tint]);
  const joints = useMemo(() => ({ body }), [body]);
  useFrame(() => {
    const f = frame.current;
    const sq = f.walking ? Math.abs(Math.sin(f.time * 10)) * 0.25 : Math.sin(f.time * 3) * 0.06;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    body.current?.scale.set(1 + sq * 0.5 + strike * 0.15, 1 - sq * 0.6 + strike * 0.35, 1 + sq * 0.5);
  });
  return (
    <ModelOr name="slime" joints={joints}>
      <group ref={body} userData={JOINT}>
        <mesh position={[0, 0.27, 0]} scale={[1, 0.8, 1]} castShadow>
          <sphereGeometry args={[0.34, 18, 14]} />
          <meshStandardMaterial color={tint} roughness={0.22} metalness={0.05} emissive={tint} emissiveIntensity={0.15} />
        </mesh>
        <mesh position={[0, 0.05, 0]} scale={[1, 0.22, 1]}>
          <sphereGeometry args={[0.4, 16, 8]} />
          <meshStandardMaterial color={dark} roughness={0.3} />
        </mesh>
        {[-0.1, 0.1].map((x) => (
          <group key={x} position={[x, 0.38, 0.25]}>
            <mesh>
              <sphereGeometry args={[0.065, 10, 8]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0.05]}>
              <sphereGeometry args={[0.032, 8, 6]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.25, 0.31]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.06, 0.012, 4, 10, Math.PI]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        {(
          [
            [0.13, 0.5, -0.05, 0.05],
            [-0.16, 0.44, 0.06, 0.035],
            [0.02, 0.53, 0.12, 0.03],
          ] as const
        ).map(([x, y, z, r]) => (
          <mesh key={x} position={[x, y, z]}>
            <sphereGeometry args={[r, 8, 6]} />
            <meshStandardMaterial color={light} roughness={0.15} />
          </mesh>
        ))}
      </group>
    </ModelOr>
  );
}

// ---------------------------------------------------------------------------
// Imp (ranged)
// ---------------------------------------------------------------------------

export function Imp({ frame }: { frame: RefObject<MotionFrame> }) {
  const body = useG();
  const lWing = useG();
  const rWing = useG();
  const lArm = useG();
  const rArm = useG();
  const tail = useG();
  const joints = useMemo(() => ({ body, lWing, rWing, lArm, rArm, tail }), [body, lWing, rWing, lArm, rArm, tail]);
  useFrame(() => {
    const f = frame.current;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (body.current) body.current.position.y = 0.18 + Math.sin(f.time * 3) * 0.05;
    const flap = Math.sin(f.time * 14) * 0.45;
    if (lWing.current) lWing.current.rotation.y = 0.6 + flap;
    if (rWing.current) rWing.current.rotation.y = -0.6 - flap;
    if (lArm.current) lArm.current.rotation.x = swing(f, 10, 0.4) - 0.2;
    if (rArm.current) rArm.current.rotation.x = -0.5 - strike * 2.2;
    if (tail.current) tail.current.rotation.y = Math.sin(f.time * 4) * 0.4;
  });
  const red = '#b91c1c';
  return (
    <ModelOr name="imp" joints={joints}>
      <group ref={body} userData={JOINT}>
        <mesh position={[0, 0.22, 0]} scale={[1, 1.05, 0.9]} castShadow>
          <sphereGeometry args={[0.15, 14, 12]} />
          <meshStandardMaterial color={red} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.2, 0.08]} scale={[0.8, 0.9, 0.5]}>
          <sphereGeometry args={[0.12, 12, 10]} />
          <meshStandardMaterial color="#f87171" roughness={0.6} />
        </mesh>
        {[-0.07, 0.07].map((x) => (
          <group key={x} position={[x, 0.09, 0]}>
            <Limb r={0.03} len={0.14} color="#7f1d1d" />
            <mesh position={[0, -0.15, 0.03]}>
              <coneGeometry args={[0.03, 0.06, 4]} />
              <meshStandardMaterial color="#1c1917" />
            </mesh>
          </group>
        ))}
        <group position={[0, 0.45, 0.02]}>
          <mesh castShadow>
            <sphereGeometry args={[0.13, 14, 12]} />
            <meshStandardMaterial color={red} roughness={0.5} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.08 * s, 0.11, -0.01]} rotation={[0.3, 0, -0.5 * s]}>
              <coneGeometry args={[0.03, 0.16, 6]} />
              <meshStandardMaterial color="#1c1917" roughness={0.4} />
            </mesh>
          ))}
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, 0.02, 0.11]}>
              <sphereGeometry args={[0.025, 8, 6]} />
              <meshBasicMaterial color={[4, 3, 0.2]} toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[0, -0.05, 0.11]} rotation={[0.2, 0, 0]}>
            <boxGeometry args={[0.09, 0.015, 0.02]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.13 * s, 0.01, 0]} rotation={[0, 0, -1.2 * s]} scale={[0.6, 1, 1]}>
              <coneGeometry args={[0.04, 0.12, 4]} />
              <meshStandardMaterial color={red} />
            </mesh>
          ))}
        </group>
        {(
          [
            [lWing, -1],
            [rWing, 1],
          ] as [G, number][]
        ).map(([ref, s]) => (
          <group key={s} ref={ref} userData={JOINT} position={[0.06 * s, 0.3, -0.1]}>
            <mesh position={[0.17 * s, 0.05, 0]} rotation={[0, 0, s * 0.3]}>
              <circleGeometry args={[0.2, 3]} />
              <meshStandardMaterial color="#7f1d1d" roughness={0.7} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0.12 * s, 0.1, 0]} rotation={[0, 0, s * 1.1]}>
              <cylinderGeometry args={[0.012, 0.012, 0.3, 4]} />
              <meshStandardMaterial color="#450a0a" />
            </mesh>
          </group>
        ))}
        {(
          [
            [lArm, -1],
            [rArm, 1],
          ] as [G, number][]
        ).map(([ref, s]) => (
          <group key={s} ref={ref} userData={JOINT} position={[0.15 * s, 0.3, 0]}>
            <Limb r={0.028} len={0.16} color={red} />
            {s === 1 && (
              <mesh position={[0, -0.2, 0.04]}>
                <icosahedronGeometry args={[0.06, 1]} />
                <meshBasicMaterial color={[4, 1.4, 0.2]} toneMapped={false} />
              </mesh>
            )}
          </group>
        ))}
        <group ref={tail} userData={JOINT} position={[0, 0.12, -0.12]}>
          <mesh position={[0, 0, -0.1]} rotation={[-1.1, 0, 0]}>
            <cylinderGeometry args={[0.012, 0.02, 0.22, 5]} />
            <meshStandardMaterial color="#7f1d1d" />
          </mesh>
          <mesh position={[0, 0.06, -0.21]} rotation={[-0.4, 0, 0]}>
            <coneGeometry args={[0.035, 0.07, 3]} />
            <meshStandardMaterial color="#1c1917" />
          </mesh>
        </group>
      </group>
    </ModelOr>
  );
}

// ---------------------------------------------------------------------------
// Wraith (fast)
// ---------------------------------------------------------------------------

export function Wraith({ frame }: { frame: RefObject<MotionFrame> }) {
  const body = useG();
  const lArm = useG();
  const rArm = useG();
  const joints = useMemo(() => ({ body, lArm, rArm }), [body, lArm, rArm]);
  useFrame(() => {
    const f = frame.current;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (body.current) {
      body.current.position.y = 0.22 + Math.sin(f.time * 2.2) * 0.07;
      body.current.rotation.x = f.walking ? 0.25 : Math.sin(f.time * 1.3) * 0.04;
    }
    if (lArm.current) lArm.current.rotation.x = -0.9 + Math.sin(f.time * 2) * 0.15 - strike * 0.9;
    if (rArm.current) rArm.current.rotation.x = -0.9 + Math.sin(f.time * 2 + 1) * 0.15 - strike * 1.4;
  });
  const cloak = '#1e293b';
  return (
    <ModelOr name="wraith" joints={joints}>
      <group ref={body} userData={JOINT}>
        <mesh position={[0, 0.38, 0]} castShadow>
          <coneGeometry args={[0.3, 0.8, 12, 1, true]} />
          <meshStandardMaterial color={cloak} roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
        {Array.from({ length: 7 }, (_, i) => {
          const a = (i / 7) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.sin(a) * 0.26, -0.06 - (i % 2) * 0.05, Math.cos(a) * 0.26]} rotation={[Math.PI, a, 0]}>
              <coneGeometry args={[0.06, 0.2 + (i % 3) * 0.05, 3]} />
              <meshStandardMaterial color="#0f172a" roughness={0.9} />
            </mesh>
          );
        })}
        <group position={[0, 0.78, 0]}>
          <mesh position={[0, 0.02, -0.02]} castShadow>
            <sphereGeometry args={[0.19, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            <meshStandardMaterial color={cloak} roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.17, -0.1]} rotation={[-0.8, 0, 0]}>
            <coneGeometry args={[0.08, 0.2, 6]} />
            <meshStandardMaterial color={cloak} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.02, 0.02]}>
            <sphereGeometry args={[0.15, 12, 10]} />
            <meshStandardMaterial color="#020617" roughness={1} />
          </mesh>
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, 0.0, 0.15]}>
              <sphereGeometry args={[0.026, 8, 6]} />
              <meshBasicMaterial color={[0.6, 3.6, 4]} toneMapped={false} />
            </mesh>
          ))}
        </group>
        {(
          [
            [lArm, -1],
            [rArm, 1],
          ] as [G, number][]
        ).map(([ref, s]) => (
          <group key={s} ref={ref} userData={JOINT} position={[0.2 * s, 0.62, 0.02]}>
            <Limb r={0.035} len={0.3} color={cloak} rough={0.9} />
            {[-1, 0, 1].map((k) => (
              <mesh key={k} position={[k * 0.025, -0.36, 0.02]} rotation={[0.3, 0, k * 0.25]}>
                <coneGeometry args={[0.012, 0.1, 4]} />
                <meshStandardMaterial color={BONE} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </ModelOr>
  );
}

export function Spiderling({ frame }: { frame: RefObject<MotionFrame> }) {
  const body = useG();
  useFrame(() => {
    const f = frame.current;
    if (body.current) body.current.position.y = f.walking ? Math.abs(Math.sin(f.time * 16)) * 0.03 : 0;
  });
  return (
    <group ref={body} userData={JOINT}>
      <ModelOr name="spiderling">
        <mesh position={[0, 0.22, -0.14]} scale={[1, 0.85, 1.2]} castShadow>
          <sphereGeometry args={[0.15, 12, 10]} />
          <meshStandardMaterial color="#3b0764" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.3, -0.14]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.07, 0.015, 4, 12]} />
          <meshBasicMaterial color={[0.4, 2.6, 0.8]} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.18, 0.06]} castShadow>
          <sphereGeometry args={[0.1, 12, 10]} />
          <meshStandardMaterial color="#4c1d95" roughness={0.45} />
        </mesh>
        {[-0.04, 0.04, -0.02, 0.02].map((x, i) => (
          <mesh key={i} position={[x, 0.22 + (i > 1 ? 0.03 : 0), 0.15]}>
            <sphereGeometry args={[0.016, 6, 4]} />
            <meshBasicMaterial color={[4, 0.4, 0.4]} toneMapped={false} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0.03 * s, 0.12, 0.15]} rotation={[0.6, 0, 0]}>
            <coneGeometry args={[0.014, 0.06, 4]} />
            <meshStandardMaterial color="#e5e7eb" />
          </mesh>
        ))}
      </ModelOr>
      <SpiderLegs frame={frame} radius={0.28} len={0.32} thick={0.018} color="#2e1065" y={0.18} />
    </group>
  );
}
