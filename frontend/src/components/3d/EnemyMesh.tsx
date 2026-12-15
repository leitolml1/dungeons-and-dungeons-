/**
 * Monsters (minions, champions, summons, floor guardians) and treasure chests.
 * Every procedural model is wrapped in <Bake>, which merges its rigid parts
 * into a couple of draw calls; an invisible box takes the clicks.
 */
import { useFrame } from '@react-three/fiber';
import { memo, useRef, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { THEMES } from '../../core/classes';
import type { ChestState, EnemyKind, EnemyState, ThemeId } from '../../core/types';
import { tileToWorld, useHover } from '../../store/fxStore';
import { Bake, JOINT } from './bake';
import { HealthBar } from './CharacterMesh';
import { handleBoardClick } from './interaction';
import { OptionalModel } from './ModelLoader';
import { BoneKnight, ChampionCrown, FrostWyrm, LichKing, MagmaGolem, SpiderQueen } from './bosses';
import { Goblin, Imp, Skeleton, Slime, Spiderling, Wraith } from './monsters';
import { useHitFlash } from './rig';
import { useEntityMotion, type MotionFrame } from './useEntityMotion';

interface ModelDef {
  /** Optional .glb override name (see ModelLoader) and its height. */
  glb: string;
  height: number;
  /** Height of the health bar / where a champion's crown floats. */
  bar: number;
  crown: number;
  /** Click box (width, height). */
  hit: [number, number];
  /** Floor glow under guardians. */
  theme?: ThemeId;
  render: (frame: RefObject<MotionFrame>) => ReactNode;
}

const MODELS: Record<EnemyKind, ModelDef> = {
  skeleton: { glb: 'skeleton', height: 1.0, bar: 1.2, crown: 1.05, hit: [0.7, 1.1], render: (f) => <Skeleton frame={f} /> },
  goblin: { glb: 'goblin', height: 0.85, bar: 1.05, crown: 0.84, hit: [0.7, 0.95], render: (f) => <Goblin frame={f} /> },
  slime: { glb: 'slime', height: 0.6, bar: 0.85, crown: 0.66, hit: [0.75, 0.7], render: (f) => <Slime frame={f} /> },
  imp: { glb: 'imp', height: 0.8, bar: 1.1, crown: 0.92, hit: [0.6, 0.95], render: (f) => <Imp frame={f} /> },
  wraith: { glb: 'wraith', height: 1.1, bar: 1.4, crown: 1.25, hit: [0.7, 1.25], render: (f) => <Wraith frame={f} /> },
  spiderling: { glb: 'spiderling', height: 0.4, bar: 0.7, crown: 0.5, hit: [0.7, 0.5], render: (f) => <Spiderling frame={f} /> },
  knight: { glb: 'knight', height: 2.7, bar: 3.15, crown: 3, hit: [2.4, 2.8], theme: 'crypt', render: (f) => <BoneKnight frame={f} /> },
  spider: { glb: 'spider', height: 1.8, bar: 2.4, crown: 2.2, hit: [2.6, 1.9], theme: 'moss', render: (f) => <SpiderQueen frame={f} /> },
  golem: { glb: 'golem', height: 2.9, bar: 3.35, crown: 3.1, hit: [2.4, 3], theme: 'forge', render: (f) => <MagmaGolem frame={f} /> },
  wyrm: { glb: 'wyrm', height: 2.7, bar: 3.2, crown: 3, hit: [2.6, 2.8], theme: 'frost', render: (f) => <FrostWyrm frame={f} /> },
  lich: {
    glb: 'boss',
    height: 2.6,
    bar: 3.6,
    crown: 3.3,
    hit: [2.4, 3.2],
    theme: 'throne',
    render: (f) => (
      <group scale={1.25}>
        <LichKing frame={f} />
      </group>
    ),
  },
};

const GUARDIAN_GLOW: Record<ThemeId, string> = {
  crypt: '#1e3a8a',
  moss: '#14532d',
  forge: '#7c2d12',
  frost: '#0c4a6e',
  throne: '#4c1d95',
};

const CHAMPION_SCALE = 1.35;
const SUMMON_SCALE = 0.85;
const noRaycast = () => null;

/** The model never changes for an enemy: render (and bake) it once. */
const BakedModel = memo(function BakedModel({ kind, frame }: { kind: EnemyKind; frame: RefObject<MotionFrame> }) {
  const def = MODELS[kind];
  return (
    <OptionalModel name={def.glb} height={def.height}>
      <Bake>{def.render(frame)}</Bake>
    </OptionalModel>
  );
});

/** A crown spinning above champions (mini-bosses). */
function FloatingCrown({ y, color }: { y: number; color: string }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    g.rotation.y = clock.elapsedTime * 1.4;
    g.position.y = y + Math.sin(clock.elapsedTime * 2.2) * 0.04;
  });
  return (
    <group ref={ref} position={[0, y, 0]}>
      <Bake shared>
        <ChampionCrown y={0} color={color} />
      </Bake>
    </group>
  );
}

function EnemyMeshImpl({ enemy, hidden = false }: { enemy: EnemyState; hidden?: boolean }) {
  const def = MODELS[enemy.kind];
  const guardian = enemy.role === 'guardian';
  const champion = enemy.role === 'champion';
  const summon = enemy.role === 'summon';
  const h = (enemy.size - 1) / 2;
  const { group, frame } = useEntityMotion(enemy.id, enemy.pos, { x: h, y: h });
  const body = useRef<THREE.Group>(null);
  const stunRing = useRef<THREE.Mesh>(null);
  const aura = useRef<THREE.Mesh>(null);
  useHitFlash(body, frame);
  const floats = enemy.kind === 'lich';

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (floats && body.current) body.current.position.y = 0.2 + Math.sin(t * 1.3) * 0.1;
    if (stunRing.current) stunRing.current.rotation.z = t * 3;
    if (aura.current) {
      const s = 1 + Math.sin(t * 3) * 0.06;
      aura.current.scale.set(s, s, s);
      aura.current.rotation.z = t * 0.6;
    }
  });

  const scale = champion ? CHAMPION_SCALE : summon ? SUMMON_SCALE : 1;
  const barY = def.bar * scale + (champion ? 0.25 : 0);
  const [hitW, hitH] = def.hit;
  const glow = guardian ? GUARDIAN_GLOW[def.theme ?? 'throne'] : champion ? '#713f12' : '#3f0d12';
  const barColor = guardian ? THEMES[def.theme ?? 'throne'].color : champion ? '#fbbf24' : '#ef4444';

  return (
    <group visible={!hidden}>
      <group ref={group}>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <circleGeometry args={[guardian ? 1.4 : 0.36 * scale, guardian ? 32 : 20]} />
          <meshBasicMaterial color={glow} transparent opacity={0.55} depthWrite={false} />
        </mesh>
        {champion && (
          <mesh ref={aura} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
            <ringGeometry args={[0.44, 0.52, 24]} />
            <meshBasicMaterial color={[2.4, 1.7, 0.3]} toneMapped={false} transparent opacity={0.75} depthWrite={false} />
          </mesh>
        )}
        <group ref={body}>
          <group scale={scale}>
            <BakedModel kind={enemy.kind} frame={frame} />
          </group>
        </group>
        {champion && <FloatingCrown y={def.crown * scale + 0.1} color={THEMES[def.theme ?? 'throne'].color} />}
        {/* click target: the baked meshes ignore raycasts */}
        <mesh
          position={[0, (hitH * scale) / 2, 0]}
          visible={false}
          onClick={(e) => {
            if (hidden) return;
            e.stopPropagation();
            handleBoardClick({ x: enemy.pos.x + h, y: enemy.pos.y + h });
          }}
          onPointerMove={(e) => {
            if (hidden || !enemy.alive) return;
            // The body stands above the floor: point at its own tile, not the one behind it.
            e.stopPropagation();
            useHover.getState().point({ x: enemy.pos.x + h, y: enemy.pos.y + h }, e.nativeEvent.clientX, e.nativeEvent.clientY);
          }}
        >
          <boxGeometry args={[hitW * scale, hitH * scale, hitW * scale]} />
        </mesh>
        {enemy.stunned > 0 && (
          <mesh ref={stunRing} position={[0, barY - 0.3, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
            <torusGeometry args={[guardian ? 0.35 : 0.18, 0.025, 6, 16]} />
            <meshBasicMaterial color={[2, 1.6, 3]} toneMapped={false} />
          </mesh>
        )}
        {/* plain minions show their bar once hurt; bosses always */}
        {enemy.alive && (guardian || champion || enemy.hp < enemy.maxHp) && (
          <HealthBar hp={enemy.hp} max={enemy.maxHp} color={barColor} width={guardian ? 2.4 : champion ? 0.95 : 0.7} y={barY} />
        )}
      </group>
    </group>
  );
}

/** The store clones the state on every action: compare what the mesh actually shows. */
const sameEnemy = (a: EnemyState, b: EnemyState) =>
  a.id === b.id &&
  a.kind === b.kind &&
  a.role === b.role &&
  a.hp === b.hp &&
  a.maxHp === b.maxHp &&
  a.alive === b.alive &&
  a.stunned === b.stunned &&
  a.pos.x === b.pos.x &&
  a.pos.y === b.pos.y;

export const EnemyMesh = memo(EnemyMeshImpl, (a, b) => a.hidden === b.hidden && sameEnemy(a.enemy, b.enemy));

// ---------------------------------------------------------------------------
// Chests
// ---------------------------------------------------------------------------

const ChestBody = memo(function ChestBody({ lid }: { lid: RefObject<THREE.Group | null> }) {
  return (
    <Bake shared>
      <mesh position={[0, 0.17, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.32, 0.4]} />
        <meshStandardMaterial color="#7c4a1f" roughness={0.7} />
      </mesh>
      {[-0.08, 0.08].map((py) => (
        <mesh key={py} position={[0, 0.17 + py, 0.201]}>
          <boxGeometry args={[0.55, 0.008, 0.002]} />
          <meshStandardMaterial color="#4a2c12" />
        </mesh>
      ))}
      {[-0.22, 0.22].map((bx) => (
        <mesh key={bx} position={[bx, 0.17, 0]}>
          <boxGeometry args={[0.05, 0.34, 0.42]} />
          <meshStandardMaterial color="#d4a017" metalness={0.9} roughness={0.25} />
        </mesh>
      ))}
      <group ref={lid} userData={JOINT} position={[0, 0.33, -0.2]}>
        <mesh position={[0, 0, 0.2]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.2, 0.2, 0.56, 12, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#8b5a2b" roughness={0.7} />
        </mesh>
        {[-0.22, 0.22].map((bx) => (
          <mesh key={bx} position={[bx, 0, 0.2]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.21, 0.21, 0.05, 12, 1, false, 0, Math.PI]} />
            <meshStandardMaterial color="#d4a017" metalness={0.9} roughness={0.25} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0.27, 0.21]}>
        <boxGeometry args={[0.09, 0.11, 0.03]} />
        <meshStandardMaterial color="#d4a017" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.25, 0.226]}>
        <circleGeometry args={[0.018, 8]} />
        <meshBasicMaterial color={[3, 2.2, 0.4]} toneMapped={false} />
      </mesh>
    </Bake>
  );
});

function ChestMeshImpl({ chest, hidden = false }: { chest: ChestState; hidden?: boolean }) {
  const lid = useRef<THREE.Group>(null);
  const root = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const openedAt = useRef<number | null>(null);
  useFrame(({ clock }) => {
    if (chest.opened && openedAt.current === null) openedAt.current = performance.now();
    const t = openedAt.current ? Math.min(1, (performance.now() - openedAt.current) / 900) : 0;
    if (lid.current) lid.current.rotation.x = -Math.min(1, t * 2) * 1.9;
    if (root.current) {
      root.current.position.y = t > 0.5 ? -(t - 0.5) * (t - 0.5) * 2.4 : Math.sin(clock.elapsedTime * 2 + chest.pos.x) * 0.015;
      root.current.visible = t < 1;
    }
    if (glow.current) {
      glow.current.visible = t > 0 && t < 1;
      glow.current.scale.set(1, 0.2 + t * 2.5, 1);
    }
  });
  const [x, , z] = tileToWorld(chest.pos);
  return (
    <group position={[x, 0, z]} visible={!hidden}>
      <group ref={root}>
        <OptionalModel name="chest" height={0.5}>
          <ChestBody lid={lid} />
        </OptionalModel>
        <mesh
          position={[0, 0.25, 0]}
          visible={false}
          onClick={(e) => {
            if (hidden) return;
            e.stopPropagation();
            handleBoardClick(chest.pos);
          }}
        >
          <boxGeometry args={[0.7, 0.55, 0.6]} />
        </mesh>
        <mesh ref={glow} position={[0, 0.4, 0]} visible={false} raycast={noRaycast}>
          <cylinderGeometry args={[0.18, 0.28, 0.4, 12, 1, true]} />
          <meshBasicMaterial color={[3, 2.4, 0.6]} toneMapped={false} transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

export const ChestMesh = memo(
  ChestMeshImpl,
  (a, b) => a.hidden === b.hidden && a.chest.id === b.chest.id && a.chest.opened === b.chest.opened && a.chest.pos.x === b.chest.pos.x && a.chest.pos.y === b.chest.pos.y,
);
