/**
 * Items lying on the floor (potions, relics on pedestals, weapons, armour,
 * gems) and the stairs that open when a floor guardian falls.
 */
import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ITEMS, TIER_COLOR } from '../../core/classes';
import type { ItemKind, LootState, Vec2 } from '../../core/types';
import { tileToWorld } from '../../store/fxStore';
import { Bake } from './bake';
import { handleBoardClick } from './interaction';

const noRaycast = () => null;
const hdr = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);

function Bottle({ color, round = true }: { color: string; round?: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.13, 0]} castShadow>
        {round ? <sphereGeometry args={[0.11, 14, 12]} /> : <cylinderGeometry args={[0.085, 0.1, 0.2, 10]} />}
        <meshStandardMaterial color={color} roughness={0.15} metalness={0.1} emissive={color} emissiveIntensity={0.55} />
      </mesh>
      <mesh position={[0, 0.27, 0]}>
        <cylinderGeometry args={[0.035, 0.045, 0.1, 8]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.2} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.04, 0.035, 0.05, 8]} />
        <meshStandardMaterial color="#92400e" roughness={0.9} />
      </mesh>
      <mesh position={[0.05, 0.17, 0.08]}>
        <sphereGeometry args={[0.025, 6, 4]} />
        <meshBasicMaterial color={hdr('#ffffff', 1.6)} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Bomb() {
  return (
    <group>
      <mesh position={[0, 0.13, 0]} castShadow>
        <sphereGeometry args={[0.13, 14, 12]} />
        <meshStandardMaterial color="#1e1b4b" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.13, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.132, 0.012, 4, 20]} />
        <meshBasicMaterial color={hdr('#a78bfa', 2.5)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.08, 5]} />
        <meshStandardMaterial color="#78716c" />
      </mesh>
      <mesh position={[0, 0.33, 0]}>
        <sphereGeometry args={[0.03, 8, 6]} />
        <meshBasicMaterial color={[4, 2, 0.6]} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Sword({ tier }: { tier: number }) {
  const c = TIER_COLOR[tier];
  return (
    <group rotation={[0, 0, 0.5]}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.06, 0.48, 0.015]} />
        <meshStandardMaterial color={c} metalness={0.95} roughness={0.15} emissive={c} emissiveIntensity={tier === 1 ? 0.05 : 0.6} />
      </mesh>
      <mesh position={[0, 0.56, 0]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.042, 0.042, 0.015]} />
        <meshStandardMaterial color={c} metalness={0.95} roughness={0.15} emissive={c} emissiveIntensity={tier === 1 ? 0.05 : 0.6} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[0.2, 0.035, 0.04]} />
        <meshStandardMaterial color="#a16207" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.03, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.15, 6]} />
        <meshStandardMaterial color="#4b3621" roughness={0.8} />
      </mesh>
      <mesh position={[0, -0.12, 0]}>
        <octahedronGeometry args={[0.035, 0]} />
        <meshBasicMaterial color={hdr(c, 2.4)} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Armor({ tier }: { tier: number }) {
  const c = TIER_COLOR[tier];
  return (
    <group position={[0, 0.05, 0]}>
      <mesh position={[0, 0.2, 0]} scale={[1, 1, 0.7]} castShadow>
        <cylinderGeometry args={[0.17, 0.13, 0.28, 10]} />
        <meshStandardMaterial color={c} metalness={0.85} roughness={0.25} emissive={c} emissiveIntensity={tier === 1 ? 0.04 : 0.35} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0.17 * s, 0.32, 0]} castShadow>
          <sphereGeometry args={[0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={c} metalness={0.85} roughness={0.25} />
        </mesh>
      ))}
      <mesh position={[0, 0.22, 0.12]}>
        <octahedronGeometry args={[0.04, 0]} />
        <meshBasicMaterial color={hdr(c, 2.6)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.04, 10]} />
        <meshStandardMaterial color="#78350f" roughness={0.8} />
      </mesh>
    </group>
  );
}

function Gem() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} scale={[1, 1.4, 1]}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial color="#67e8f9" metalness={0.3} roughness={0.05} emissive="#06b6d4" emissiveIntensity={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0.2, 0]} scale={[0.5, 0.7, 0.5]}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshBasicMaterial color={[0.8, 3.5, 4]} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Distinct little silhouettes for the eight relics. */
function RelicShape({ item }: { item: ItemKind }) {
  const color = ITEMS[item].color;
  const mat = <meshStandardMaterial color={color} metalness={0.6} roughness={0.25} emissive={color} emissiveIntensity={0.55} />;
  const glow = <meshBasicMaterial color={hdr(color, 2.6)} toneMapped={false} />;
  switch (item) {
    case 'boots':
      return (
        <group>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.12, 0.2, 0.12]} />
            {mat}
          </mesh>
          <mesh position={[0, -0.08, 0.06]}>
            <boxGeometry args={[0.12, 0.06, 0.16]} />
            {mat}
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.1 * s, 0.05, -0.02]} rotation={[0, 0, -0.6 * s]}>
              <coneGeometry args={[0.05, 0.2, 3]} />
              {glow}
            </mesh>
          ))}
        </group>
      );
    case 'fang':
      return (
        <mesh rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.07, 0.3, 8]} />
          {mat}
        </mesh>
      );
    case 'clover':
      return (
        <group>
          {[0, 1, 2, 3].map((i) => {
            const a = (i / 4) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.sin(a) * 0.07, Math.cos(a) * 0.07, 0]}>
                <sphereGeometry args={[0.07, 10, 8]} />
                {mat}
              </mesh>
            );
          })}
          <mesh position={[0.02, -0.14, 0]} rotation={[0, 0, 0.3]}>
            <cylinderGeometry args={[0.012, 0.012, 0.12, 5]} />
            {mat}
          </mesh>
        </group>
      );
    case 'thorns':
      return (
        <group>
          <mesh>
            <icosahedronGeometry args={[0.1, 0]} />
            {mat}
          </mesh>
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0]} rotation={[0, 0, -a]}>
                <coneGeometry args={[0.025, 0.1, 4]} />
                {glow}
              </mesh>
            );
          })}
        </group>
      );
    case 'crown':
      return (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.11, 0.025, 6, 16]} />
            {mat}
          </mesh>
          {Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.sin(a) * 0.11, 0.06, Math.cos(a) * 0.11]}>
                <coneGeometry args={[0.028, 0.11, 4]} />
                {mat}
              </mesh>
            );
          })}
        </group>
      );
    case 'phoenix':
      return (
        <group rotation={[0, 0, 0.4]}>
          <mesh scale={[0.35, 1, 0.12]}>
            <sphereGeometry args={[0.16, 10, 8]} />
            {mat}
          </mesh>
          <mesh position={[0, -0.1, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.3, 4]} />
            {glow}
          </mesh>
        </group>
      );
    case 'heart':
      return (
        <group>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.055 * s, 0.04, 0]}>
              <sphereGeometry args={[0.08, 12, 10]} />
              {mat}
            </mesh>
          ))}
          <mesh position={[0, -0.06, 0]} rotation={[0, 0, Math.PI]}>
            <coneGeometry args={[0.125, 0.16, 12]} />
            {mat}
          </mesh>
        </group>
      );
    case 'hourglass':
      return (
        <group>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0, 0.065 * s, 0]} rotation={[s > 0 ? Math.PI : 0, 0, 0]}>
              <coneGeometry args={[0.08, 0.13, 10]} />
              {glow}
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0, 0.14 * s, 0]}>
              <cylinderGeometry args={[0.1, 0.1, 0.025, 10]} />
              <meshStandardMaterial color="#78350f" roughness={0.6} />
            </mesh>
          ))}
        </group>
      );
    default:
      return (
        <mesh>
          <icosahedronGeometry args={[0.12, 0]} />
          {mat}
        </mesh>
      );
  }
}

function Pedestal() {
  return (
    <group>
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.32, 0.36, 0.12, 8]} />
        <meshStandardMaterial color="#4b5563" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.2, 0.42, 8]} />
        <meshStandardMaterial color="#6b7280" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.56, 0]}>
        <cylinderGeometry args={[0.26, 0.2, 0.08, 8]} />
        <meshStandardMaterial color="#9ca3af" roughness={0.6} metalness={0.2} />
      </mesh>
    </group>
  );
}

/** The bobbing, spinning item model. */
function ItemModel({ item }: { item: ItemKind }) {
  const d = ITEMS[item];
  if (d.category === 'weapon') return <Sword tier={d.tier!} />;
  if (d.category === 'armor') return <Armor tier={d.tier!} />;
  if (d.category === 'relic')
    return (
      <group position={[0, 0.2, 0]}>
        <RelicShape item={item} />
      </group>
    );
  if (item === 'gem') return <Gem />;
  if (item === 'bomb') return <Bomb />;
  return <Bottle color={d.color} round={item !== 'stone'} />;
}

function LootMeshImpl({ loot, hidden }: { loot: LootState; hidden: boolean }) {
  const spin = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const d = ITEMS[loot.item];
  const base = loot.pedestal ? 0.62 : 0.08;
  const glowColor = useMemo(() => hdr(d.color, 1.8), [d.color]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + loot.pos.x * 0.7 + loot.pos.y;
    if (spin.current) {
      spin.current.rotation.y = t * 1.2;
      spin.current.position.y = base + Math.sin(t * 2) * 0.05;
    }
    if (ring.current) {
      const s = 1 + Math.sin(t * 3) * 0.08;
      ring.current.scale.set(s, s, s);
    }
  });
  const [x, , z] = tileToWorld(loot.pos);
  return (
    <group position={[x, 0, z]} visible={!hidden}>
      {loot.pedestal && (
        <Bake shared>
          <Pedestal />
        </Bake>
      )}
      <mesh ref={ring} position={[0, loot.pedestal ? 0.605 : 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <ringGeometry args={[0.2, 0.3, 20]} />
        <meshBasicMaterial color={glowColor} toneMapped={false} transparent opacity={0.6} depthWrite={false} />
      </mesh>
      <group ref={spin}>
        <Bake shared>
          <ItemModel item={loot.item} />
        </Bake>
      </group>
      <mesh
        position={[0, 0.35, 0]}
        visible={false}
        onClick={(e) => {
          if (hidden) return;
          e.stopPropagation();
          handleBoardClick(loot.pos);
        }}
      >
        <boxGeometry args={[0.7, 0.8, 0.7]} />
      </mesh>
    </group>
  );
}

export const LootMesh = memo(LootMeshImpl, (a, b) => a.hidden === b.hidden && a.loot.id === b.loot.id && a.loot.item === b.loot.item);

// ---------------------------------------------------------------------------
// Stairs down
// ---------------------------------------------------------------------------

const STEPS = 4;

/** A square shaft with steps spiralling down into light, plus a beacon beam. */
function StairsImpl({ pos, color }: { pos: Vec2; color: string }) {
  const beam = useRef<THREE.Mesh>(null);
  const rune = useRef<THREE.Mesh>(null);
  const born = useRef(performance.now());
  const glow = useMemo(() => hdr(color, 1.3), [color]);
  const beamColor = useMemo(() => hdr(color, 0.7), [color]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const k = Math.min(1, (performance.now() - born.current) / 900);
    if (beam.current) {
      beam.current.scale.set(1, k * (1 + Math.sin(t * 2) * 0.05), 1);
      (beam.current.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 3) * 0.04;
    }
    if (rune.current) {
      rune.current.rotation.z = t * 0.5;
      rune.current.scale.setScalar(0.5 + k * 0.5);
    }
  });
  const [x, , z] = tileToWorld(pos);
  return (
    <group position={[x, 0, z]}>
      <Bake shared>
        {/* shaft walls (the floor tile is removed under the stairs) */}
        {[0, 1, 2, 3].map((i) => (
          <mesh key={`w${i}`} position={[Math.sin((i * Math.PI) / 2) * 0.48, -0.1, Math.cos((i * Math.PI) / 2) * 0.48]} rotation={[0, (i * Math.PI) / 2, 0]}>
            <boxGeometry args={[0.98, 0.2, 0.03]} />
            <meshStandardMaterial color="#111827" roughness={0.9} />
          </mesh>
        ))}
        {/* rim */}
        {[0, 1, 2, 3].map((i) => (
          <mesh key={`r${i}`} position={[Math.sin((i * Math.PI) / 2) * 0.5, 0.04, Math.cos((i * Math.PI) / 2) * 0.5]} rotation={[0, (i * Math.PI) / 2, 0]} castShadow>
            <boxGeometry args={[1.08, 0.08, 0.08]} />
            <meshStandardMaterial color="#6b7280" roughness={0.7} />
          </mesh>
        ))}
        {/* steps going down, each one darker */}
        {Array.from({ length: STEPS }, (_, i) => (
          <mesh key={`s${i}`} position={[0.36 - i * 0.16, -0.035 - i * 0.04 - 0.05, 0]}>
            <boxGeometry args={[0.16, 0.1, 0.9]} />
            <meshStandardMaterial color={new THREE.Color('#9ca3af').multiplyScalar(1 - i / (STEPS + 1))} roughness={0.8} />
          </mesh>
        ))}
        {/* light from below */}
        <mesh position={[-0.3, -0.19, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.36, 0.9]} />
          <meshBasicMaterial color={glow} toneMapped={false} />
        </mesh>
      </Bake>
      <mesh ref={rune} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <ringGeometry args={[0.7, 0.8, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color={glow} toneMapped={false} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={beam} position={[0, 2, 0]} raycast={noRaycast}>
        <cylinderGeometry args={[0.32, 0.42, 4, 16, 1, true]} />
        <meshBasicMaterial color={beamColor} toneMapped={false} transparent opacity={0.25} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh
        position={[0, 0.3, 0]}
        visible={false}
        onClick={(e) => {
          e.stopPropagation();
          handleBoardClick(pos);
        }}
      >
        <boxGeometry args={[1, 0.6, 1]} />
      </mesh>
    </group>
  );
}

export const Stairs = memo(StairsImpl);
