/**
 * Planning aids drawn on the floor: the path the hero will walk to the hovered
 * tile, and (when switched on) every tile the monsters can strike in their
 * next phase. Presentation only; the numbers come from core/forecast.ts.
 */
import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { isTrap, reachableTiles } from '../../core/combatEngine';
import { idx } from '../../core/dungeonGen';
import { BOARD_SIZE, type GameState } from '../../core/types';
import { tileToWorld, useHover } from '../../store/fxStore';
import { usePlayPrefs } from '../../store/playPrefs';
import { useGameStore } from '../../store/useGameStore';
import { dummy, N, noRaycast } from './boardShared';
import { dangerFor, previewSeat, useBoardReady } from './interaction';

const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0];
const glow = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);
const flatMaterial = (hex: string, k: number, opacity: number) =>
  new THREE.MeshBasicMaterial({ color: glow(hex, k), transparent: true, opacity, toneMapped: false, depthWrite: false });

const DOT = new THREE.CircleGeometry(0.085, 16);
/** A diamond marking where the walk ends. */
const END = new THREE.CircleGeometry(0.2, 4);
const STEP_MAT = flatMaterial('#e0f2fe', 1.4, 0.85);
const TRAP_MAT = flatMaterial('#fb7185', 1.8, 0.95);
const SAFE_END_MAT = flatMaterial('#7dd3fc', 1.6, 0.9);
const RISKY_END_MAT = flatMaterial('#fb7185', 2, 0.95);

const DANGER = {
  one: glow('#f43f5e', 0.8),
  many: glow('#f43f5e', 1.5),
  deadly: glow('#ff1744', 2.6),
};

/** Dots along the walk to the hovered tile; the end turns red when monsters can reach it. */
function WalkPreview({ g }: { g: GameState }) {
  const tile = useHover((s) => s.tile);
  const uiAction = useGameStore((s) => s.uiAction);
  const ready = useBoardReady();
  if (!ready || uiAction !== 'move' || !tile) return null;
  const reach = reachableTiles(g, g.current).get(idx(tile.x, tile.y));
  if (!reach) return null;
  const end = reach.pos;
  const risky = dangerFor(g, g.current).hits[idx(end.x, end.y)] > 0;
  const [ex, , ez] = tileToWorld(end);
  return (
    <group>
      {reach.path.slice(0, -1).map((p) => {
        const [x, , z] = tileToWorld(p);
        return <mesh key={`${p.x},${p.y}`} position={[x, 0.03, z]} rotation={FLAT} geometry={DOT} material={isTrap(g, p) ? TRAP_MAT : STEP_MAT} raycast={noRaycast} renderOrder={3} />;
      })}
      <mesh position={[ex, 0.035, ez]} rotation={FLAT} geometry={END} material={risky ? RISKY_END_MAT : SAFE_END_MAT} raycast={noRaycast} renderOrder={3} />
    </group>
  );
}

/** Red frames on every seen tile a monster can strike next phase (brighter where it could kill). */
function DangerLayer({ g, mask }: { g: GameState; mask: Uint8Array }) {
  const { danger: on } = usePlayPrefs();
  const ref = useRef<THREE.InstancedMesh>(null);
  const seat = previewSeat(g);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    if (!on || g.phase !== 'playing') {
      m.count = 0;
      return;
    }
    const d = dangerFor(g, seat);
    const hp = g.players[seat].hp;
    let n = 0;
    for (let k = 0; k < N; k++) {
      if (!d.hits[k] || !mask[k]) continue;
      const x = k % BOARD_SIZE;
      const [wx, , wz] = tileToWorld({ x, y: (k - x) / BOARD_SIZE });
      dummy.position.set(wx, 0.025, wz);
      dummy.rotation.set(...FLAT);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(n, dummy.matrix);
      m.setColorAt(n, d.dmg[k] >= hp ? DANGER.deadly : d.hits[k] > 1 ? DANGER.many : DANGER.one);
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [g, seat, on, mask]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} raycast={noRaycast} frustumCulled={false} renderOrder={2}>
      {/* a square frame hugging the tile edge, so the move highlight still shows inside */}
      <ringGeometry args={[0.55, 0.64, 4, 1, Math.PI / 4]} />
      <meshBasicMaterial transparent opacity={0.85} toneMapped={false} depthWrite={false} />
    </instancedMesh>
  );
}

export function PlanLayer({ mask }: { mask: Uint8Array }) {
  const g = useGameStore((s) => s.game);
  const view = useGameStore((s) => s.view);
  // While the scene lags behind (a descent), the previews would describe the wrong floor.
  if (!g || view) return null;
  return (
    <group>
      <DangerLayer g={g} mask={mask} />
      <WalkPreview g={g} />
    </group>
  );
}
