import { Billboard } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, Suspense, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { CLASSES, TIER_COLOR } from '../../core/classes';
import type { ClassId, PlayerState } from '../../core/types';
import { Bake, JOINT } from './bake';
import { ModelOr } from './ModelLoader';
import { useOverlayAnchor } from './overlay';
import { Limb, swing, useHitFlash } from './rig';
import { useEntityMotion, type MotionFrame } from './useEntityMotion';

const STEEL = '#8d949f';
const GOLD = '#a8864a';

const BAR_GEO = new THREE.PlaneGeometry(1, 1);
const BAR_BG = new THREE.MeshBasicMaterial({ color: '#0b0e17', transparent: true, opacity: 0.85 });
const barMats = new Map<string, THREE.MeshBasicMaterial>();
const barMat = (color: string) => {
  let m = barMats.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    barMats.set(color, m);
  }
  return m;
};
const noRaycast = () => null;

/** Billboarded health bar; geometry and materials are shared by every bar. */
export function HealthBar({ hp, max, color, width = 0.8, y }: { hp: number; max: number; color: string; width?: number; y: number }) {
  const ratio = Math.max(0, Math.min(1, hp / max));
  return (
    <Billboard position={[0, y, 0]}>
      <mesh geometry={BAR_GEO} material={BAR_BG} scale={[width + 0.06, 0.13, 1]} raycast={noRaycast} dispose={null} />
      <mesh
        geometry={BAR_GEO}
        material={barMat(color)}
        position={[(-(1 - ratio) * width) / 2, 0, 0.001]}
        scale={[Math.max(0.001, width * ratio), 0.08, 1]}
        raycast={noRaycast}
        dispose={null}
      />
    </Billboard>
  );
}

interface Rig {
  lLeg: RefObject<THREE.Group | null>;
  rLeg: RefObject<THREE.Group | null>;
  lArm: RefObject<THREE.Group | null>;
  rArm: RefObject<THREE.Group | null>;
  torso: RefObject<THREE.Group | null>;
  head: RefObject<THREE.Group | null>;
  cape: RefObject<THREE.Group | null>;
}

function useRig(): Rig {
  return {
    lLeg: useRef<THREE.Group>(null),
    rLeg: useRef<THREE.Group>(null),
    lArm: useRef<THREE.Group>(null),
    rArm: useRef<THREE.Group>(null),
    torso: useRef<THREE.Group>(null),
    head: useRef<THREE.Group>(null),
    cape: useRef<THREE.Group>(null),
  };
}

/** Walk cycle, idle breathing and the weapon swing on attacks. */
function useHeroAnimation(rig: Rig, frame: RefObject<MotionFrame>, classId: ClassId) {
  useFrame(() => {
    const f = frame.current;
    if (!f) return;
    const s = swing(f, 11, 0.75);
    if (rig.lLeg.current) rig.lLeg.current.rotation.x = s;
    if (rig.rLeg.current) rig.rLeg.current.rotation.x = -s;
    const strike = f.lunge > 0 ? Math.sin(f.lunge * Math.PI) : 0;
    if (rig.lArm.current) {
      rig.lArm.current.rotation.x = -s * 0.8 - (classId === 2 ? strike * 1.6 : 0);
      rig.lArm.current.rotation.z = 0.12;
    }
    if (rig.rArm.current) {
      // raise and slash forward
      rig.rArm.current.rotation.x = s * 0.8 - strike * (classId === 1 ? 1.2 : 2.1);
      rig.rArm.current.rotation.z = -0.12 - strike * 0.3;
    }
    if (rig.torso.current) {
      const breathe = 1 + Math.sin(f.time * 2.2) * 0.02;
      rig.torso.current.scale.set(1, breathe, 1);
      rig.torso.current.rotation.y = strike * -0.5 + (f.walking ? Math.sin(f.time * 11) * 0.08 : 0);
    }
    if (rig.head.current) {
      rig.head.current.rotation.y = f.walking ? 0 : Math.sin(f.time * 0.7) * 0.25;
      rig.head.current.rotation.x = Math.sin(f.time * 2.2) * 0.03;
    }
    if (rig.cape.current) rig.cape.current.rotation.x = 0.12 + (f.walking ? 0.35 + Math.sin(f.time * 11) * 0.08 : Math.sin(f.time * 1.5) * 0.04);
  });
}

// ---------------------------------------------------------------------------
// Dark-fantasy diorama heroes: heroic ~3-head proportions, closed helms and
// deep hoods with ember eyes, worn plate and tattered cloth, finished like
// polished painted figures (see the sheen in bake.tsx).
// ---------------------------------------------------------------------------

/** Where the hand sits below the shoulder pivot. */
const HAND_Y = -0.28;
/** Head gear is modelled for a 0.27-radius head and scaled down to this size. */
const HEAD_SCALE = 0.78;
/** Head centre above the neck pivot. */
const HEAD_Y = 0.2;

function Ball({
  r,
  at,
  color,
  scale,
  rough = 0.45,
  metal = 0,
  emissive,
  ei = 0,
  rot,
  seg = 20,
  cast = false,
}: {
  r: number;
  at: [number, number, number];
  color: THREE.ColorRepresentation;
  scale?: [number, number, number];
  rough?: number;
  metal?: number;
  emissive?: THREE.ColorRepresentation;
  ei?: number;
  rot?: [number, number, number];
  seg?: number;
  cast?: boolean;
}) {
  return (
    <mesh position={at} scale={scale} rotation={rot} castShadow={cast}>
      <sphereGeometry args={[r, seg, Math.round(seg * 0.75)]} />
      <meshStandardMaterial color={color} roughness={rough} metalness={metal} emissive={emissive ?? '#000'} emissiveIntensity={ei} />
    </mesh>
  );
}

/** The face hidden in shadow: a dark void with two embers for eyes (helmets and hoods frame it). */
function Shadowed({ eye, back, rim, at = 0.2, spread = 0.07, glow = 2.2 }: { eye: string; back: string; rim?: string; at?: number; spread?: number; glow?: number }) {
  const c = useMemo(() => new THREE.Color(eye).multiplyScalar(glow), [eye, glow]);
  return (
    <>
      {/* the back of the head is cloth / hair, only the face is lost in shadow */}
      <Ball r={0.235} at={[0, HEAD_Y, -0.01]} color={back} rough={0.85} seg={20} />
      <Ball r={0.17} at={[0, HEAD_Y - 0.02, 0.13]} scale={[1, 1.1, 0.4]} color="#060608" rough={0.9} seg={18} />
      {/* thick folded edge of the cowl framing the opening */}
      {rim && (
        <mesh position={[0, HEAD_Y - 0.01, 0.175]} rotation={[-0.18, 0, 0]} scale={[1, 1.18, 1]}>
          <torusGeometry args={[0.185, 0.045, 10, 30]} />
          <meshStandardMaterial color={rim} roughness={0.85} />
        </mesh>
      )}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[spread * s, HEAD_Y + 0.01, at]} scale={[1.4, 0.7, 0.6]}>
          <sphereGeometry args={[0.02, 10, 8]} />
          <meshBasicMaterial color={c} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

/** Weathered dark-fantasy palette per class; the class colour survives only as a muted accent. */
const LOOK: Record<ClassId, { tunic: string; pants: string; boots: string; sleeve: string; accent: string; eye: string }> = {
  0: { tunic: '#5c626c', pants: '#3a3f48', boots: '#3a3f48', sleeve: '#5c626c', accent: '#7a2a1c', eye: '#ffb347' },
  1: { tunic: '#2b2438', pants: '#1f1a29', boots: '#2a2018', sleeve: '#2b2438', accent: '#5b4a86', eye: '#8ec5ff' },
  2: { tunic: '#2e2a24', pants: '#1f1d1a', boots: '#231a12', sleeve: '#3a3229', accent: '#2f5a49', eye: '#ffcf6b' },
  3: { tunic: '#4a1f2c', pants: '#24161b', boots: '#2b1d14', sleeve: '#3d1a25', accent: '#b08d57', eye: '#ff8a5c' },
};

/** Shared body: boots, legs, armoured torso, gloved hands, head. Class parts plug into the slots. */
function HeroBody({ classId, frame, weapon, armor }: { classId: ClassId; frame: RefObject<MotionFrame>; weapon: number; armor: number }) {
  const c = CLASSES[classId];
  const rig = useRig();
  useHeroAnimation(rig, frame, classId);
  const { lLeg, rLeg, lArm, rArm, torso, head, cape } = rig;
  const joints = useMemo(() => ({ lLeg, rLeg, lArm, rArm, torso, head, cape }), [lLeg, rLeg, lArm, rArm, torso, head, cape]);
  const variants = useMemo(() => ({ weapon, offhand: weapon, armor }), [weapon, armor]);
  const look = LOOK[classId];
  // the bright UI colour, dimmed and desaturated into worn cloth
  const cloth = useMemo(() => new THREE.Color(c.color).lerp(new THREE.Color('#2a2622'), 0.55), [c.color]);
  const dark = useMemo(() => new THREE.Color(look.accent).multiplyScalar(0.75), [look.accent]);
  const plate = classId === 0;

  return (
    <group>
      <ModelOr name={HERO_MODEL[classId]} joints={joints} variants={variants}>
        {/* legs + boots */}
        {(['lLeg', 'rLeg'] as const).map((k, i) => (
          <group key={k} ref={rig[k]} userData={JOINT} position={[i ? 0.085 : -0.085, 0.38, 0]}>
            <Limb r={0.064} len={0.27} color={look.pants} rough={0.6} metal={plate ? 0.5 : 0} />
            <Ball r={0.08} at={[0, -0.3, 0.03]} scale={[1, 0.72, 1.4]} color={look.boots} rough={0.5} metal={plate ? 0.5 : 0} cast />
            <mesh position={[0, -0.2, 0]}>
              <cylinderGeometry args={[0.078, 0.07, 0.12, 14]} />
              <meshStandardMaterial color={look.boots} roughness={0.5} metalness={plate ? 0.5 : 0} />
            </mesh>
            {plate && <Ball r={0.05} at={[0, -0.12, 0.05]} scale={[1, 0.8, 0.7]} color={look.tunic} metal={0.55} rough={0.35} seg={12} />}
          </group>
        ))}

        <group ref={rig.torso} userData={JOINT} position={[0, 0.38, 0]}>
          {/* torso (broad shoulders, narrow waist) + skirt */}
          <mesh position={[0, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.155, 0.3, 24]} />
            <meshStandardMaterial color={look.tunic} roughness={plate ? 0.35 : 0.7} metalness={plate ? 0.55 : 0} />
          </mesh>
          <Ball r={0.2} at={[0, 0.4, 0]} scale={[1, 0.42, 0.85]} color={look.tunic} rough={plate ? 0.35 : 0.7} metal={plate ? 0.55 : 0} />
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.235, 0.18, 24]} />
            <meshStandardMaterial color={plate ? look.pants : look.tunic} roughness={0.7} metalness={plate ? 0.4 : 0} />
          </mesh>
          <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.162, 0.026, 8, 28]} />
            <meshStandardMaterial color="#3b2a1c" roughness={0.6} />
          </mesh>
          <Ball r={0.032} at={[0, 0.1, 0.18]} scale={[1.2, 1, 0.5]} color="#8a7650" metal={0.6} rough={0.35} seg={12} />

          {/* arms with gloves / gauntlets */}
          {(['lArm', 'rArm'] as const).map((k, i) => {
            const sx = i ? 1 : -1;
            return (
              <group key={k} ref={rig[k]} userData={JOINT} position={[0.225 * sx, 0.38, 0]}>
                <Limb r={0.054} len={0.24} color={look.sleeve} rough={plate ? 0.35 : 0.7} metal={plate ? 0.55 : 0} />
                <Ball r={0.058} at={[0, HAND_Y + 0.01, 0]} color={plate ? '#4a4f58' : '#2b211a'} rough={0.5} metal={plate ? 0.5 : 0} seg={14} />
                {i === 1 && <RightHandProp classId={classId} cloth={cloth} tier={weapon} />}
                {i === 0 && <LeftHandProp classId={classId} cloth={cloth} tier={weapon} />}
              </group>
            );
          })}

          {/* long tattered capes */}
          <group ref={rig.cape} userData={JOINT} position={[0, 0.44, -0.12]}>
            <mesh position={[0, -0.3, -0.04]} castShadow>
              <cylinderGeometry args={[0.16, 0.27, 0.62, 18, 1, true, Math.PI * 0.6, Math.PI * 0.8]} />
              <meshStandardMaterial color={classId === 0 ? dark : look.accent} roughness={0.85} side={THREE.DoubleSide} />
            </mesh>
            {/* ragged hem */}
            {[-0.17, -0.06, 0.05, 0.16].map((x, j) => (
              <mesh key={x} position={[x, -0.63 - (j % 2) * 0.04, -0.15 - Math.abs(x) * 0.3]} rotation={[0.15, 0, 0]}>
                <coneGeometry args={[0.045, 0.1 + (j % 2) * 0.05, 4]} />
                <meshStandardMaterial color={classId === 0 ? dark : look.accent} roughness={0.85} />
              </mesh>
            ))}
          </group>

          <TorsoDetails classId={classId} cloth={cloth} dark={dark} />

          {/* pauldrons: worn iron, then the tier's colour on upgrades */}
          {[-1, 1].map((s) => (
            <group key={s} position={[0.22 * s, 0.4, 0]} rotation={[0, 0, -0.35 * s]}>
              {(plate || armor > 0) &&
                [0, 1].map((layer) => (
                  <mesh key={layer} position={[0.02 * s * layer, -0.03 * layer, 0]} castShadow>
                    <sphereGeometry args={[0.105 + armor * 0.012 - layer * 0.012, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
                    <meshStandardMaterial
                      color={armor > 0 ? TIER_COLOR[armor] : look.tunic}
                      metalness={0.6}
                      roughness={0.32}
                      emissive={armor > 0 ? TIER_COLOR[armor] : '#000'}
                      emissiveIntensity={armor === 3 ? 0.3 : armor > 0 ? 0.05 : 0}
                    />
                  </mesh>
                ))}
            </group>
          ))}
          {armor > 0 && (
            <mesh position={[0, 0.28, 0.19]}>
              <octahedronGeometry args={[0.032 + armor * 0.006, 0]} />
              <meshBasicMaterial color={new THREE.Color(TIER_COLOR[armor]).multiplyScalar(2.2)} toneMapped={false} />
            </mesh>
          )}

          {/* head */}
          <group ref={rig.head} userData={JOINT} position={[0, 0.48, 0]}>
            <group scale={HEAD_SCALE}>
              <HeadGear classId={classId} cloth={cloth} dark={dark} look={look} />
            </group>
          </group>
        </group>
      </ModelOr>
    </group>
  );
}

/** The Blender model of each class (art/blender/models). */
const HERO_MODEL: Record<ClassId, string> = { 0: 'warrior', 1: 'mage', 2: 'rogue', 3: 'bard' };

/** Re-rendering the body is wasted work once it is baked: only the gear changes it. */
const HeroBodyMemo = memo(HeroBody);

function TorsoDetails({ classId, cloth, dark }: { classId: ClassId; cloth: THREE.Color; dark: THREE.Color }) {
  switch (classId) {
    case 0:
      return (
        <>
          {/* breastplate, plackart ridge, tasset plates and a faded tabard */}
          <Ball r={0.185} at={[0, 0.28, 0.03]} scale={[1.05, 1.05, 0.8]} color="#6b717c" metal={0.6} rough={0.3} />
          <mesh position={[0, 0.27, 0.17]} rotation={[0, Math.PI / 4, 0]}>
            <boxGeometry args={[0.03, 0.26, 0.03]} />
            <meshStandardMaterial color="#7d848f" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.02, 0.17]} rotation={[0.12, 0, 0]}>
            <boxGeometry args={[0.13, 0.26, 0.02]} />
            <meshStandardMaterial color={dark} roughness={0.85} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.15 * s, -0.01, 0.06]} rotation={[0.1, 0, 0.18 * s]} castShadow>
              <boxGeometry args={[0.11, 0.17, 0.2]} />
              <meshStandardMaterial color="#555b65" metalness={0.6} roughness={0.35} />
            </mesh>
          ))}
        </>
      );
    case 1:
      return (
        <>
          {/* long robe to the floor, frayed hem, mantle and a hanging tome */}
          <mesh position={[0, -0.16, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.3, 0.38, 24]} />
            <meshStandardMaterial color="#2b2438" roughness={0.8} />
          </mesh>
          {Array.from({ length: 8 }, (_, j) => {
            const a = (j / 8) * Math.PI * 2;
            return (
              <mesh key={j} position={[Math.sin(a) * 0.28, -0.36, Math.cos(a) * 0.28]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.05, 0.08 + (j % 3) * 0.02, 4]} />
                <meshStandardMaterial color="#2b2438" roughness={0.8} />
              </mesh>
            );
          })}
          <mesh position={[0, 0.39, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.27, 0.16, 20]} />
            <meshStandardMaterial color={cloth} roughness={0.8} />
          </mesh>
          <mesh position={[0.17, 0.05, 0.1]} rotation={[0, -0.5, 0.15]} castShadow>
            <boxGeometry args={[0.1, 0.13, 0.04]} />
            <meshStandardMaterial color="#4a3423" roughness={0.6} />
          </mesh>
        </>
      );
    case 2:
      return (
        <>
          {/* leather harness with belts and throwing knives */}
          {[0.32, 0.2].map((y, j) => (
            <mesh key={y} position={[0, y, 0.01]} rotation={[0, 0, j ? -0.55 : 0.55]}>
              <torusGeometry args={[0.19, 0.016, 6, 24, Math.PI]} />
              <meshStandardMaterial color="#1b1510" roughness={0.6} />
            </mesh>
          ))}
          {[-0.06, 0, 0.06].map((x) => (
            <mesh key={x} position={[x + 0.05, 0.3, 0.17]} rotation={[0, 0, 0.55]}>
              <boxGeometry args={[0.02, 0.09, 0.01]} />
              <meshStandardMaterial color="#9aa2ad" metalness={0.6} roughness={0.3} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <Ball key={s} r={0.05} at={[0.15 * s, 0.08, 0.13]} scale={[1, 0.9, 0.7]} color="#3a2a1c" rough={0.6} seg={12} />
          ))}
        </>
      );
    case 3:
      return (
        <>
          {/* high collar, brass buttons, lute slung on the back */}
          <mesh position={[0, 0.48, -0.02]} castShadow>
            <cylinderGeometry args={[0.16, 0.12, 0.14, 18, 1, true]} />
            <meshStandardMaterial color="#3d1a25" roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
          {[0.32, 0.24, 0.16].map((y) => (
            <Ball key={y} r={0.018} at={[0, y, 0.19]} color="#b08d57" metal={0.6} rough={0.3} seg={10} />
          ))}
          <group position={[0.02, 0.24, -0.2]} rotation={[0.1, 0, 0.7]}>
            <Ball r={0.14} at={[0, 0, 0]} scale={[1, 1.2, 0.5]} color="#5e3a1d" rough={0.45} cast />
            <mesh position={[0, 0.27, 0]}>
              <boxGeometry args={[0.045, 0.28, 0.035]} />
              <meshStandardMaterial color="#3a2210" roughness={0.5} />
            </mesh>
            <Ball r={0.04} at={[0, 0, 0.065]} scale={[1, 1, 0.2]} color="#120c08" seg={12} />
          </group>
        </>
      );
  }
}

function HeadGear({ classId, cloth, dark, look }: { classId: ClassId; cloth: THREE.Color; dark: THREE.Color; look: (typeof LOOK)[ClassId] }) {
  const y = HEAD_Y;
  switch (classId) {
    case 0:
      return (
        <>
          {/* closed great helm: barrel, domed top, visor slit, breathing holes, crest, gorget */}
          <mesh geometry={GREAT_HELM} position={[0, y, 0]} castShadow>
            <meshStandardMaterial color="#666c77" metalness={0.65} roughness={0.3} />
          </mesh>
          {/* riveted brow band */}
          <mesh position={[0, y + 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.238, 0.014, 6, 32]} />
            <meshStandardMaterial color="#7a808b" metalness={0.65} roughness={0.28} />
          </mesh>
          {Array.from({ length: 8 }, (_, j) => {
            const a = (j / 8) * Math.PI * 2;
            return <Ball key={j} r={0.012} at={[Math.sin(a) * 0.25, y + 0.1, Math.cos(a) * 0.25]} color="#9097a2" metal={0.65} rough={0.25} seg={6} />;
          })}
          <mesh position={[0, y + 0.03, 0.235]}>
            <boxGeometry args={[0.3, 0.035, 0.04]} />
            <meshStandardMaterial color="#050506" roughness={0.9} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.07 * s, y + 0.03, 0.258]} scale={[1.6, 0.6, 0.5]}>
              <sphereGeometry args={[0.014, 8, 6]} />
              <meshBasicMaterial color={new THREE.Color(look.eye).multiplyScalar(2)} toneMapped={false} />
            </mesh>
          ))}
          {[-0.08, -0.04, 0, 0.04, 0.08].map((x) => (
            <mesh key={x} position={[x, y - 0.09, 0.245]}>
              <boxGeometry args={[0.012, 0.06, 0.02]} />
              <meshStandardMaterial color="#050506" />
            </mesh>
          ))}
          <mesh position={[0, y + 0.04, 0.245]}>
            <boxGeometry args={[0.035, 0.32, 0.03]} />
            <meshStandardMaterial color="#7a808b" metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh position={[0, y + 0.36, -0.02]} rotation={[0, Math.PI / 2, 0]}>
            <boxGeometry args={[0.42, 0.07, 0.03]} />
            <meshStandardMaterial color="#7a808b" metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh position={[0, y - 0.22, 0]}>
            <cylinderGeometry args={[0.2, 0.27, 0.1, 22]} />
            <meshStandardMaterial color="#555b65" metalness={0.6} roughness={0.35} />
          </mesh>
        </>
      );
    case 1:
      return (
        <>
          {/* deep cowl: face lost in darkness, cold blue eyes; tall pointed hat over it */}
          <Shadowed eye={look.eye} back="#2b2438" rim="#2b2438" glow={2.6} />
          <mesh position={[0, y + 0.01, -0.03]} rotation={[-0.75, 0, 0]} castShadow>
            <sphereGeometry args={[0.3, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.64]} />
            <meshStandardMaterial color="#2b2438" roughness={0.85} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, y + 0.19, 0]} rotation={[-0.12, 0, 0]} castShadow>
            <cylinderGeometry args={[0.42, 0.44, 0.03, 30]} />
            <meshStandardMaterial color="#1f1a29" roughness={0.85} />
          </mesh>
          <group position={[0, y + 0.2, -0.02]} rotation={[-0.2, 0, 0.06]}>
            <mesh position={[0, 0.22, 0]} castShadow>
              <coneGeometry args={[0.2, 0.46, 24]} />
              <meshStandardMaterial color="#1f1a29" roughness={0.85} />
            </mesh>
            <group position={[0, 0.43, 0]} rotation={[-1.0, 0, 0]}>
              <mesh position={[0, 0.07, 0]}>
                <coneGeometry args={[0.07, 0.18, 12]} />
                <meshStandardMaterial color="#1f1a29" roughness={0.85} />
              </mesh>
            </group>
            <mesh position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.19, 0.022, 8, 26]} />
              <meshStandardMaterial color={cloth} roughness={0.7} />
            </mesh>
          </group>
        </>
      );
    case 2:
      return (
        <>
          {/* cowl and a cloth mask: only the eyes catch the light */}
          <Shadowed eye={look.eye} back={`#${dark.getHexString()}`} rim={`#${dark.getHexString()}`} glow={1.8} spread={0.065} />
          <mesh position={[0, y - 0.09, 0.12]} castShadow>
            <sphereGeometry args={[0.2, 22, 14, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.5]} />
            <meshStandardMaterial color="#1b1814" roughness={0.85} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, y + 0.01, -0.04]} rotation={[-0.85, 0, 0]} castShadow>
            <sphereGeometry args={[0.3, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
            <meshStandardMaterial color={dark} roughness={0.85} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, y + 0.05, -0.32]} rotation={[-2.2, 0, 0]} castShadow>
            <coneGeometry args={[0.1, 0.3, 14]} />
            <meshStandardMaterial color={dark} roughness={0.85} />
          </mesh>
        </>
      );
    case 3:
      return (
        <>
          {/* wide-brimmed hat with a broken plume, high collar over the mouth */}
          <Shadowed eye={look.eye} back="#2a1a12" glow={2} />
          <mesh position={[0, y - 0.12, 0.05]} castShadow>
            <cylinderGeometry args={[0.2, 0.17, 0.16, 20]} />
            <meshStandardMaterial color="#3d1a25" roughness={0.75} />
          </mesh>
          <mesh position={[0, y + 0.16, 0]} rotation={[-0.1, 0, 0.12]} castShadow>
            <cylinderGeometry args={[0.44, 0.45, 0.03, 30]} />
            <meshStandardMaterial color="#1f1418" roughness={0.8} />
          </mesh>
          <mesh position={[0.02, y + 0.27, -0.01]} rotation={[-0.1, 0, 0.12]} castShadow>
            <cylinderGeometry args={[0.17, 0.21, 0.22, 22]} />
            <meshStandardMaterial color="#1f1418" roughness={0.8} />
          </mesh>
          <mesh position={[0.02, y + 0.2, -0.01]} rotation={[Math.PI / 2 - 0.1, 0.12, 0]}>
            <torusGeometry args={[0.205, 0.022, 8, 26]} />
            <meshStandardMaterial color="#b08d57" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[-0.2, y + 0.34, -0.08]} rotation={[0.35, 0, 0.9]}>
            <coneGeometry args={[0.045, 0.48, 10]} />
            <meshStandardMaterial color="#cfc6b0" roughness={0.7} />
          </mesh>
        </>
      );
  }
}

/** A unit blade (1 long, 1 wide at the base) with bevelled cutting edges, base at y = 0. */
function bladeGeometry(point: number) {
  const sh = new THREE.Shape();
  sh.moveTo(-0.5, 0);
  sh.lineTo(-0.46, 1 - point);
  sh.lineTo(0, 1);
  sh.lineTo(0.46, 1 - point);
  sh.lineTo(0.5, 0);
  sh.lineTo(-0.5, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.12, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -0.02);
  return g;
}
const SWORD_BLADE = bladeGeometry(0.16);
const DAGGER_BLADE = bladeGeometry(0.4);

/** Great helm: flared at the neck, straight cheeks, rounded crown (lathe profile, head-centre space). */
const GREAT_HELM = (() => {
  const pts = [
    [0.255, -0.2], [0.262, -0.17], [0.245, -0.12], [0.238, 0.02], [0.236, 0.14],
    [0.222, 0.24], [0.19, 0.31], [0.13, 0.365], [0.06, 0.392], [0.0, 0.398],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, 32);
})();

/** Blade look per weapon tier: steel, runic blue, stellar gold. */
function bladeLook(tier: number, base: string) {
  if (tier <= 1) return { color: base, emissive: '#000000', emissiveIntensity: 0 };
  return { color: TIER_COLOR[tier], emissive: TIER_COLOR[tier], emissiveIntensity: tier === 3 ? 0.9 : 0.55 };
}

function RightHandProp({ classId, cloth, tier }: { classId: ClassId; cloth: THREE.Color; tier: number }) {
  const blade = bladeLook(tier, '#aab1bc');
  switch (classId) {
    case 0: // chunky toy sword
      return (
        <group position={[0, HAND_Y, 0.04]} rotation={[Math.PI / 2 - 0.2, 0, 0]}>
          {/* bevelled blade with a dark fuller down the middle */}
          <mesh geometry={SWORD_BLADE} position={[0, 0.075, 0]} scale={[0.075 + tier * 0.008, 0.56 + tier * 0.06, 0.15]} castShadow>
            <meshStandardMaterial {...blade} metalness={0.6} roughness={0.22} />
          </mesh>
          {[-1, 1].map((sd) => (
            <mesh key={sd} position={[0, 0.3 + tier * 0.025, 0.009 * sd]}>
              <boxGeometry args={[0.014, 0.36 + tier * 0.04, 0.006]} />
              <meshStandardMaterial color="#3e434b" metalness={0.6} roughness={0.4} />
            </mesh>
          ))}
          {/* crossguard with down-turned quillons */}
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[0.2, 0.03, 0.04]} />
            <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.32} />
          </mesh>
          {[-1, 1].map((sd) => (
            <mesh key={sd} position={[0.105 * sd, 0.045, 0]} rotation={[0, 0, -0.5 * sd]}>
              <coneGeometry args={[0.02, 0.06, 6]} />
              <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.32} />
            </mesh>
          ))}
          {/* leather-wrapped grip */}
          {[0.025, -0.005, -0.035, -0.065].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <cylinderGeometry args={[0.026, 0.024, 0.026, 10]} />
              <meshStandardMaterial color="#2b1d14" roughness={0.75} />
            </mesh>
          ))}
          <Ball r={0.036} at={[0, -0.1, 0]} scale={[1, 0.85, 1]} color={GOLD} metal={0.6} rough={0.3} seg={12} />
        </group>
      );
    case 1: // gnarled staff with a glowing orb
      return (
        <group position={[0, HAND_Y, 0.03]}>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.032, 0.95, 8]} />
            <meshStandardMaterial color="#3a2a1c" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.7, 0]}>
            <torusGeometry args={[0.08, 0.022, 8, 18]} />
            <meshStandardMaterial color={GOLD} metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.72, 0]}>
            <sphereGeometry args={[0.075 + tier * 0.012, 18, 14]} />
            <meshBasicMaterial
              color={tier >= 2 ? new THREE.Color(TIER_COLOR[tier]).multiplyScalar(3) : new THREE.Color(1.4, 1.0, 4.0)}
              toneMapped={false}
            />
          </mesh>
        </group>
      );
    case 2: // dagger
      return (
        <group position={[0, HAND_Y, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh geometry={DAGGER_BLADE} position={[0, 0.03, 0]} scale={[0.06 + tier * 0.006, 0.24 + tier * 0.03, 0.12]} castShadow>
            <meshStandardMaterial
              {...bladeLook(tier, '#d1fae5')}
              {...(tier <= 1 ? { emissive: cloth, emissiveIntensity: 0.25 } : {})}
              metalness={0.5}
              roughness={0.15}
            />
          </mesh>
          <mesh position={[0, 0.01, 0]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.018, 0.08, 4, 8]} />
            <meshStandardMaterial color="#4b5563" metalness={0.4} roughness={0.35} />
          </mesh>
        </group>
      );
    case 3: // magic flute
      return (
        <group position={[0, HAND_Y, 0.05]} rotation={[Math.PI / 2 - 0.4, 0, 0]}>
          <mesh position={[0, 0.13, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.32, 10]} />
            <meshStandardMaterial color="#cbb994" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.3, 0]}>
            <sphereGeometry args={[0.035 + tier * 0.008, 12, 10]} />
            <meshBasicMaterial
              color={tier >= 2 ? new THREE.Color(TIER_COLOR[tier]).multiplyScalar(3) : new THREE.Color(3, 2.2, 0.6)}
              toneMapped={false}
            />
          </mesh>
        </group>
      );
  }
}

function LeftHandProp({ classId, cloth, tier }: { classId: ClassId; cloth: THREE.Color; tier: number }) {
  switch (classId) {
    case 0: // round buckler with a gold rim and boss
      return (
        <group position={[-0.06, HAND_Y + 0.06, 0.05]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.18, 0.18, 0.045, 28]} />
            <meshStandardMaterial color="#4a4f58" metalness={0.55} roughness={0.38} />
          </mesh>
          <mesh position={[0, 0.026, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.17, 0.022, 8, 28]} />
            <meshStandardMaterial color={cloth} metalness={0.3} roughness={0.45} />
          </mesh>
          <Ball r={0.055} at={[0, 0.03, 0]} scale={[1, 0.6, 1]} color={STEEL} metal={0.5} rough={0.2} seg={14} />
        </group>
      );
    case 1: // floating spark in the off hand
      return (
        <mesh position={[0, HAND_Y - 0.06, 0.05]}>
          <sphereGeometry args={[0.045, 12, 10]} />
          <meshBasicMaterial color={[0.8, 1.6, 4]} toneMapped={false} />
        </mesh>
      );
    case 2:
      return (
        <group position={[0, HAND_Y, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh position={[0, 0.12, 0]} castShadow>
            <coneGeometry args={[0.035 + tier * 0.004, 0.2 + tier * 0.03, 4]} />
            <meshStandardMaterial
              {...bladeLook(tier, '#d1fae5')}
              {...(tier <= 1 ? { emissive: cloth, emissiveIntensity: 0.25 } : {})}
              metalness={0.5}
              roughness={0.15}
            />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

/** Bard's floating music notes. */
function Notes({ color }: { color: string }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    g.children.forEach((n, i) => {
      const t = (clock.elapsedTime * 0.5 + i / 3) % 1;
      n.position.set(Math.sin((t + i) * 5) * 0.25, 0.9 + t * 0.7, Math.cos((t + i) * 5) * 0.2);
      n.scale.setScalar(Math.sin(t * Math.PI) * 1 + 0.001);
    });
  });
  return (
    <group ref={ref}>
      {[0, 1, 2].map((i) => (
        <group key={i}>
          <mesh>
            <sphereGeometry args={[0.035, 8, 6]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
          <mesh position={[0.03, 0.07, 0]}>
            <boxGeometry args={[0.012, 0.14, 0.012]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CharacterMeshImpl({ player, active, hidden = false }: { player: PlayerState; active: boolean; hidden?: boolean }) {
  const { group, frame } = useEntityMotion(player.id, player.pos);
  const body = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const color = CLASSES[player.classId].color;
  useOverlayAnchor(`label:${player.id}`, group, 1.65);
  useHitFlash(body, frame);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (body.current) body.current.position.y = frame.current.walking ? 0 : Math.sin(t * 2.2 + player.idx) * 0.015;
    if (ring.current) {
      const s = active ? 1 + Math.sin(t * 5) * 0.08 : 1;
      ring.current.scale.set(s, s, s);
      ring.current.rotation.z = t * (active ? 0.8 : 0.2);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = active ? 0.95 : 0.45;
    }
  });

  return (
    <group visible={!hidden}>
    <group ref={group}>
      <mesh ref={ring} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.34, 0.44, 6]} />
        <meshBasicMaterial color={active ? new THREE.Color(color).multiplyScalar(2.2) : color} transparent toneMapped={false} />
      </mesh>
      <group ref={body}>
        <Suspense fallback={null}>
          <Bake key={`${player.weapon}-${player.armor}`}>
            <HeroBodyMemo classId={player.classId} frame={frame} weapon={player.weapon} armor={player.armor} />
          </Bake>
        </Suspense>
        {player.classId === 3 && <Notes color="#fde68a" />}
      </group>
      {!player.dead && <HealthBar hp={player.hp} max={player.maxHp} color={player.hp / player.maxHp > 0.35 ? '#4ade80' : '#f87171'} y={1.48} />}
    </group>
    </group>
  );
}

const samePlayer = (a: PlayerState, b: PlayerState) =>
  a.id === b.id &&
  a.idx === b.idx &&
  a.classId === b.classId &&
  a.hp === b.hp &&
  a.maxHp === b.maxHp &&
  a.dead === b.dead &&
  a.weapon === b.weapon &&
  a.armor === b.armor &&
  a.pos.x === b.pos.x &&
  a.pos.y === b.pos.y;

/** The store clones the state on every action: re-render only when the hero visibly changes. */
export const CharacterMesh = memo(CharacterMeshImpl, (a, b) => a.active === b.active && a.hidden === b.hidden && samePlayer(a.player, b.player));
