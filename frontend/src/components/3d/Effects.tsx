import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { animNow } from '../../store/animClock';
import { tileToWorld, useFx, type Fx } from '../../store/fxStore';

const hdr = (hex: string, k = 2.5) => new THREE.Color(hex).multiplyScalar(k);

// Shared geometries: effects come and go every turn, geometries never change.
const RING = new THREE.RingGeometry(0.85, 1, 48);
const SPARK = new THREE.OctahedronGeometry(1, 0);
const ORB = new THREE.IcosahedronGeometry(1, 1);
const BEAM = new THREE.CylinderGeometry(0.35, 0.45, 2, 20, 1, true);

function useFxMaterial(color: string, k = 2.5, doubleSide = false) {
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: hdr(color, k),
        transparent: true,
        toneMapped: false,
        depthWrite: false,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      }),
    [color, k, doubleSide],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return mat;
}

/** Expanding ring on the floor (whirlwind, chord, slam, trap). */
function Ring({ fx, radius, color, rings = 1 }: { fx: Fx; radius: number; color: string; rings?: number }) {
  const group = useRef<THREE.Group>(null);
  const mats = useMemo(
    () =>
      Array.from(
        { length: rings },
        () => new THREE.MeshBasicMaterial({ color: hdr(color), transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }),
      ),
    [color, rings],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useFrame(() => {
    const t = (animNow() - fx.born) / 700;
    if (!group.current) return;
    group.current.children.forEach((c, i) => {
      const local = Math.max(0, Math.min(1, t - i * 0.18));
      const s = 0.2 + local * radius;
      c.scale.set(s, s, s);
      mats[i].opacity = (1 - local) * 0.9;
    });
  });
  const [x, , z] = tileToWorld(fx.pos);
  return (
    <group ref={group} position={[x, 0.08, z]}>
      {mats.map((m, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} geometry={RING} material={m} />
      ))}
    </group>
  );
}

/** Projectile travelling from `pos` to `to`, then bursting. */
function Projectile({ fx, color, size }: { fx: Fx; color: string; size: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useFxMaterial(color, 4);
  const from = useMemo(() => new THREE.Vector3(...tileToWorld(fx.pos, 0.8)), [fx.pos]);
  const to = useMemo(() => new THREE.Vector3(...tileToWorld(fx.to ?? fx.pos, 0.7)), [fx.to, fx.pos]);
  useFrame(() => {
    const t = (animNow() - fx.born) / 320;
    if (!ref.current) return;
    if (t <= 1) {
      ref.current.position.lerpVectors(from, to, t);
      ref.current.position.y += Math.sin(t * Math.PI) * 0.4;
      ref.current.scale.setScalar(size);
    } else {
      const b = Math.min(1, (t - 1) / 1.2);
      ref.current.position.copy(to);
      ref.current.scale.setScalar(size * (1 + b * 3));
      mat.opacity = 1 - b;
    }
  });
  return <mesh ref={ref} geometry={ORB} material={mat} scale={size} />;
}

/** Small particle burst (chest sparkle, death puff, shadow smoke, loot). One material per burst. */
function Burst({ fx, color, count, up, spread, size = 0.06 }: { fx: Fx; color: string; count: number; up: number; spread: number; size?: number }) {
  const group = useRef<THREE.Group>(null);
  const mat = useFxMaterial(color, 3);
  const dirs = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + i * 0.37;
        return new THREE.Vector3(Math.cos(a) * spread, up * (0.6 + ((i * 7) % 5) / 10), Math.sin(a) * spread);
      }),
    [count, up, spread],
  );
  useFrame(() => {
    const t = Math.min(1, (animNow() - fx.born) / 900);
    group.current?.children.forEach((c, i) => {
      c.position.copy(dirs[i]).multiplyScalar(t);
      c.position.y -= t * t * 0.3;
    });
    mat.opacity = 1 - t;
  });
  const [x, , z] = tileToWorld(fx.pos);
  return (
    <group ref={group} position={[x, 0.5, z]}>
      {dirs.map((_, i) => (
        <mesh key={i} geometry={SPARK} material={mat} scale={size} />
      ))}
    </group>
  );
}

function Pillar({ fx, color, height = 1 }: { fx: Fx; color: string; height?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useFxMaterial(color, 2.5, true);
  useFrame(() => {
    const t = Math.min(1, (animNow() - fx.born) / 1100);
    if (!ref.current) return;
    ref.current.scale.set(1 - t * 0.5, (0.2 + t * 1.5) * height, 1 - t * 0.5);
    mat.opacity = (1 - t) * 0.7;
  });
  const [x, , z] = tileToWorld(fx.pos);
  return <mesh ref={ref} position={[x, height, z]} geometry={BEAM} material={mat} />;
}

function FxView({ fx }: { fx: Fx }) {
  switch (fx.kind) {
    case 'whirl':
      return <Ring fx={fx} radius={1.6 * (fx.radius ?? 1)} color={fx.color ?? '#f59e0b'} rings={2} />;
    case 'chord':
      return <Ring fx={fx} radius={1.8} color={fx.color ?? '#f472b6'} rings={3} />;
    case 'slam':
      return <Ring fx={fx} radius={fx.radius ? fx.radius + 1.6 : 3.2} color={fx.color ?? '#a855f7'} rings={2} />;
    case 'trap':
      return <Burst fx={fx} color="#f43f5e" count={8} up={0.6} spread={0.4} />;
    case 'nova':
      return <Projectile fx={fx} color="#a78bfa" size={0.16} />;
    case 'bolt':
      return <Projectile fx={fx} color={fx.color ?? '#a78bfa'} size={0.08} />;
    case 'shadow':
      return (
        <>
          <Burst fx={fx} color="#10b981" count={10} up={0.5} spread={0.5} size={0.08} />
          {fx.to && <Burst fx={{ ...fx, pos: fx.to }} color="#34d399" count={10} up={0.7} spread={0.4} size={0.08} />}
        </>
      );
    case 'levelup':
      return <Pillar fx={fx} color={fx.color ?? '#38bdf8'} />;
    case 'death':
      return <Burst fx={fx} color={fx.color ?? '#94a3b8'} count={12} up={0.8} spread={0.6} size={0.07} />;
    case 'chest':
      return <Burst fx={fx} color="#fbbf24" count={14} up={1.6} spread={0.45} size={0.05} />;
    case 'pickup':
      return (
        <>
          <Burst fx={fx} color={fx.color ?? '#fde68a'} count={10} up={1.3} spread={0.35} size={0.05} />
          <Pillar fx={fx} color={fx.color ?? '#fde68a'} height={0.55} />
        </>
      );
  }
}

export function Effects() {
  const effects = useFx((s) => s.effects);
  return (
    <group>
      {effects.map((fx) => (
        <FxView key={fx.id} fx={fx} />
      ))}
    </group>
  );
}
