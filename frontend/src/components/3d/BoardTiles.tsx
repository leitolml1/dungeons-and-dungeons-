/**
 * The dungeon board: rock mass, floors, fog of war, input and highlights.
 * Static props are drawn by BoardProps.tsx. Colours come from the floor's
 * theme palette.
 */
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { idx, inBounds } from '../../core/dungeonGen';
import { BOARD_SIZE, type GameState, type Vec2 } from '../../core/types';
import { tileToWorld } from '../../store/fxStore';
import { useGameStore, useMyTurn, useSceneState } from '../../store/useGameStore';
import { FogOfWar } from './FogOfWar';
import { computeHighlights, handleBoardClick } from './interaction';
import { col, PALETTES, type ScenePalette } from './themes';
import { visibilityMask } from './visibility';
import { dummy, FOG_MS, N, noise, noRaycast, tmpColor, WALL_H, ZERO } from './boardShared';
import { Arena, Props } from './BoardProps';

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------

/** Tile metadata computed once per map. */
function useTerrain(g: GameState, pal: ScenePalette) {
  return useMemo(() => {
    const { tiles, roomOf, rooms } = g.map;
    const rockSet = new Set(g.map.rocks.map((r) => idx(r.x, r.y)));
    const doorSet = new Set(g.map.doors.map((d) => idx(d.x, d.y)));
    const walls: number[] = [];
    const floors: number[] = [];
    for (let i = 0; i < N; i++) {
      if (tiles[i] === 'wall') {
        if (!rockSet.has(i)) walls.push(i);
      } else floors.push(i);
    }
    // wall → neighbouring walkable tiles (8-neighbourhood), to light it up with its rooms
    const wallNeighbours = walls.map((i) => {
      const x = i % BOARD_SIZE;
      const y = (i - x) / BOARD_SIZE;
      const out: number[] = [];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (inBounds(x + dx, y + dy) && tiles[idx(x + dx, y + dy)] !== 'wall') out.push(idx(x + dx, y + dy));
        }
      return out;
    });
    const floorColor = (i: number) => {
      const x = i % BOARD_SIZE;
      const y = (i - x) / BOARD_SIZE;
      if (doorSet.has(i)) return col(pal.door).clone();
      const kind = rooms[roomOf[i]]?.kind;
      const base =
        kind === 'start'
          ? pal.start
          : kind === 'treasure'
            ? pal.treasure
            : kind === 'boss'
              ? pal.boss
              : kind === 'elite'
                ? pal.elite
                : (x + y) % 2
                  ? pal.floorA
                  : pal.floorB;
      return col(base).clone().offsetHSL(0, 0, (noise(x, y) - 0.5) * 0.035);
    };
    return { walls, floors, wallNeighbours, floorColor };
  }, [g.map, pal]);
}

/** Rock mass, room floors and the fog that hides unexplored rooms. */
function Terrain({ g, mask, pal }: { g: GameState; mask: Uint8Array; pal: ScenePalette }) {
  const t = useTerrain(g, pal);
  const wallRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);
  const floorRef = useRef<THREE.InstancedMesh>(null);
  const fogRef = useRef<THREE.InstancedMesh>(null);
  /** reveal start time per floor instance (0 = hidden, -1 = visible from the start) */
  const revealAt = useRef<Float64Array>(new Float64Array(0));
  const animating = useRef(false);
  const stairs = g.stairs ? idx(g.stairs.x, g.stairs.y) : -1;

  // A new map starts with nothing revealed (rooms visible at once pop in without the wave).
  useLayoutEffect(() => {
    revealAt.current = new Float64Array(t.floors.length);
  }, [t]);

  // Static layout: walls, caps, floors (the floor tile under open stairs is removed).
  useLayoutEffect(() => {
    const w = wallRef.current;
    const c = capRef.current;
    const f = floorRef.current;
    if (!w || !c || !f) return;
    t.walls.forEach((i, k) => {
      const x = i % BOARD_SIZE;
      const y = (i - x) / BOARD_SIZE;
      const [wx, , wz] = tileToWorld({ x, y });
      const h = WALL_H + (t.wallNeighbours[k].length ? noise(x, y, 2) * 0.12 : 0);
      dummy.position.set(wx, h / 2 - 0.2, wz);
      dummy.scale.set(1, h, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      w.setMatrixAt(k, dummy.matrix);
      dummy.position.set(wx, h - 0.2 + 0.04, wz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      c.setMatrixAt(k, dummy.matrix);
    });
    t.floors.forEach((i, k) => {
      const x = i % BOARD_SIZE;
      const y = (i - x) / BOARD_SIZE;
      const [wx, , wz] = tileToWorld({ x, y });
      dummy.position.set(wx, -0.1, wz);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, (Math.floor(noise(x, y, 5) * 4) * Math.PI) / 2, 0);
      dummy.updateMatrix();
      f.setMatrixAt(k, i === stairs ? ZERO : dummy.matrix);
      f.setColorAt(k, t.floorColor(i));
    });
    w.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
    f.instanceMatrix.needsUpdate = true;
    if (f.instanceColor) f.instanceColor.needsUpdate = true;
  }, [t, stairs]);

  // Lighting of walls + fog reveal whenever exploration changes.
  useLayoutEffect(() => {
    const w = wallRef.current;
    const c = capRef.current;
    const fog = fogRef.current;
    if (!w || !c || !fog) return;
    const now = performance.now();
    const first = revealAt.current.every((v) => v === 0);
    t.walls.forEach((i, k) => {
      const x = i % BOARD_SIZE;
      const y = (i - x) / BOARD_SIZE;
      const lit = t.wallNeighbours[k].some((n) => mask[n]);
      w.setColorAt(
        k,
        lit ? tmpColor.copy(col((x * 7 + y * 3) % 5 === 0 ? pal.wallB : pal.wallA)).offsetHSL(0, 0, (noise(x, y, 9) - 0.5) * 0.05) : col(pal.rockDeep),
      );
      c.setColorAt(k, lit ? col(pal.capLit) : tmpColor.copy(col(pal.rockDeep)).offsetHSL(0, 0, 0.012));
    });
    if (w.instanceColor) w.instanceColor.needsUpdate = true;
    if (c.instanceColor) c.instanceColor.needsUpdate = true;

    t.floors.forEach((i, k) => {
      if (!mask[i] || revealAt.current[k] !== 0) return;
      const x = i % BOARD_SIZE;
      const y = (i - x) / BOARD_SIZE;
      // reveal wave: tiles nearer to a hero appear first
      let d = 99;
      for (const p of g.players) d = Math.min(d, Math.abs(p.pos.x - x) + Math.abs(p.pos.y - y));
      revealAt.current[k] = first ? -1 : now + Math.min(d, 8) * 45;
    });
    animating.current = true;
  }, [mask, t, g.players, pal]);

  useFrame(() => {
    const fog = fogRef.current;
    if (!fog || !animating.current) return;
    const now = performance.now();
    let still = false;
    const fogCol = col(pal.fog);
    t.floors.forEach((i, k) => {
      const at = revealAt.current[k];
      let h = 1;
      if (at === -1) h = 0;
      else if (at > 0) {
        const p = Math.min(1, Math.max(0, (now - at) / FOG_MS));
        h = 1 - p * p * (3 - 2 * p);
        if (p < 1) still = true;
      }
      if (h <= 0) {
        fog.setMatrixAt(k, ZERO);
        return;
      }
      const x = i % BOARD_SIZE;
      const y = (i - x) / BOARD_SIZE;
      const [wx, , wz] = tileToWorld({ x, y });
      const height = (WALL_H + 0.02) * h;
      dummy.position.set(wx, height / 2 - 0.2, wz);
      dummy.scale.set(1.001, Math.max(0.0001, height), 1.001);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      fog.setMatrixAt(k, dummy.matrix);
      fog.setColorAt(k, tmpColor.copy(fogCol).offsetHSL(0, 0, h < 1 ? (1 - h) * 0.04 : 0));
    });
    fog.instanceMatrix.needsUpdate = true;
    if (fog.instanceColor) fog.instanceColor.needsUpdate = true;
    animating.current = still;
  });

  return (
    <group>
      <instancedMesh ref={wallRef} args={[undefined, undefined, t.walls.length]} castShadow receiveShadow raycast={noRaycast} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={capRef} args={[undefined, undefined, t.walls.length]} receiveShadow raycast={noRaycast} frustumCulled={false}>
        <boxGeometry args={[1, 0.08, 1]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={floorRef} args={[undefined, undefined, t.floors.length]} receiveShadow raycast={noRaycast} frustumCulled={false}>
        <boxGeometry args={[0.96, 0.2, 0.96]} />
        <meshStandardMaterial roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={fogRef} args={[undefined, undefined, t.floors.length]} raycast={noRaycast} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={1} />
      </instancedMesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Input + highlights
// ---------------------------------------------------------------------------

/** One invisible plane catches every click / hover on the board. */
function PickPlane({ g, mask }: { g: GameState; mask: Uint8Array }) {
  const [hover, setHover] = useState<Vec2 | null>(null);
  const toTile = (e: ThreeEvent<PointerEvent | MouseEvent>): Vec2 | null => {
    const [ox, , oz] = tileToWorld({ x: 0, y: 0 });
    const x = Math.round(e.point.x - ox);
    const y = Math.round(e.point.z - oz);
    if (!inBounds(x, y) || g.map.tiles[idx(x, y)] === 'wall' || !mask[idx(x, y)]) return null;
    return { x, y };
  };
  const hx = hover ? tileToWorld(hover) : null;
  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.001, 0]}
        onClick={(e) => {
          const tile = toTile(e);
          if (!tile) return;
          e.stopPropagation();
          handleBoardClick(tile);
        }}
        onPointerMove={(e) => {
          const tile = toTile(e);
          setHover((h) => (h?.x === tile?.x && h?.y === tile?.y ? h : tile));
        }}
        onPointerOut={() => setHover(null)}
      >
        <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {hx && (
        <mesh position={[hx[0], 0.02, hx[2]]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <ringGeometry args={[0.36, 0.46, 4, 1, Math.PI / 4]} />
          <meshBasicMaterial color="#e2e8f0" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

const HL = {
  move: new THREE.Color('#38bdf8').multiplyScalar(0.8),
  attack: new THREE.Color('#f43f5e').multiplyScalar(1.3),
  ability: new THREE.Color('#f59e0b').multiplyScalar(1.2),
  chest: new THREE.Color('#fde047').multiplyScalar(1.2),
  item: new THREE.Color('#fbbf24'),
  stairs: new THREE.Color('#c084fc').multiplyScalar(1.6),
};

/** Reachable / attackable tiles of the hero to play: one instanced draw call. */
function HighlightLayer() {
  const g = useGameStore((s) => s.game);
  const view = useGameStore((s) => s.view);
  const uiAction = useGameStore((s) => s.uiAction);
  const animUntil = useGameStore((s) => s.animUntil);
  const myTurn = useMyTurn();
  const ref = useRef<THREE.InstancedMesh>(null);
  const [, force] = useState(0);
  // Re-render once the current animation ends so highlights reappear.
  useEffect(() => {
    const wait = animUntil - 150 - performance.now();
    if (wait <= 0) return;
    const tm = setTimeout(() => force((n) => n + 1), wait + 20);
    return () => clearTimeout(tm);
  }, [animUntil]);
  const ready = myTurn !== null && !view && performance.now() >= animUntil - 150;
  const h = useMemo(() => computeHighlights(g, ready, uiAction === 'ability'), [g, ready, uiAction]);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    if (!g) {
      m.count = 0;
      return;
    }
    const items = new Set(g.loot.filter((l) => !l.taken).map((l) => idx(l.pos.x, l.pos.y)));
    const stairs = g.stairs ? idx(g.stairs.x, g.stairs.y) : -1;
    let n = 0;
    const put = (p: Vec2, c: THREE.Color) => {
      const [x, , z] = tileToWorld(p);
      dummy.position.set(x, 0.015, z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(n, dummy.matrix);
      m.setColorAt(n, c);
      n++;
    };
    for (const p of h.move) {
      const i = idx(p.x, p.y);
      put(p, i === stairs ? HL.stairs : items.has(i) ? HL.item : HL.move);
    }
    for (const p of h.attack) put(p, HL.attack);
    for (const p of h.ability) put(p, HL.ability);
    for (const p of h.loot) put(p, HL.chest);
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [h, g]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} raycast={noRaycast} frustumCulled={false} renderOrder={1}>
      <planeGeometry args={[0.9, 0.9]} />
      <meshBasicMaterial transparent opacity={0.42} toneMapped={false} depthWrite={false} />
    </instancedMesh>
  );
}

/** Diorama plinth under the whole floor. */
function Plinth({ pal }: { pal: ScenePalette }) {
  return (
    <group>
      <mesh position={[0, -0.85, 0]} receiveShadow>
        <boxGeometry args={[BOARD_SIZE + 1.2, 1.3, BOARD_SIZE + 1.2]} />
        <meshStandardMaterial color={pal.plinth} roughness={0.9} />
      </mesh>
      <mesh position={[0, -1.56, 0]}>
        <boxGeometry args={[BOARD_SIZE + 1.8, 0.14, BOARD_SIZE + 1.8]} />
        <meshStandardMaterial color={pal.plinthBase} roughness={1} />
      </mesh>
    </group>
  );
}

const EMPTY_MASK = new Uint8Array(N);

export function BoardTiles() {
  const g = useSceneState();
  const mask = useMemo(() => (g ? visibilityMask(g) : EMPTY_MASK), [g]);
  if (!g) return null;
  const pal = PALETTES[g.map.theme];
  return (
    <group>
      <Plinth pal={pal} />
      <Terrain g={g} mask={mask} pal={pal} />
      <Props g={g} mask={mask} pal={pal} />
      <Arena g={g} pal={pal} />
      <FogOfWar g={g} mask={mask} />
      <PickPlane g={g} mask={mask} />
      <HighlightLayer />
    </group>
  );
}
