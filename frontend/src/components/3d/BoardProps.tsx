/**
 * Instanced dungeon props (door posts, spikes, boulders, candles…): each kind
 * is ONE draw call for the whole floor, and props of rooms still hidden by the
 * fog are left out of the instance list.
 */
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Children, isValidElement, type ReactNode, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CLASSES } from '../../core/classes';
import { cellOrigin, idx, inBounds } from '../../core/dungeonGen';
import { BOARD_SIZE, type GameState, ROOM_INNER, type Vec2 } from '../../core/types';
import { tileToWorld } from '../../store/fxStore';
import { col, type ScenePalette } from './themes';
import { DIR4, noise, noRaycast } from './boardShared';
import { hasModel } from './modelList';

// ---------------------------------------------------------------------------
// Instanced props
// ---------------------------------------------------------------------------

/** One instance of a prop: its matrix, optional colour and the tile that must be visible (-1 = always). */
interface Part {
  m: THREE.Matrix4;
  c?: THREE.Color;
  tile: number;
}

type BatchId =
  | 'doorPost'
  | 'doorLintel'
  | 'doorBand'
  | 'doorGem'
  | 'trapPlate'
  | 'trapSpike'
  | 'boulderBig'
  | 'boulderMid'
  | 'boulderSmall'
  | 'brazierCol'
  | 'brazierBowl'
  | 'brazierFlame'
  | 'carpet'
  | 'carpetTrim'
  | 'boneShaft'
  | 'boneSkull'
  | 'mushStem'
  | 'mushCap'
  | 'crack'
  | 'coal'
  | 'crystal'
  | 'candle'
  | 'candleFlame'
  | 'sconceStick'
  | 'sconceFlame'
  | 'spawnRing'
  | 'torchPole'
  | 'torchCup'
  | 'torchFlame';

type Parts = Partial<Record<BatchId, Part[]>>;

const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
type Xform = { rx?: number; ry?: number; rz?: number; s?: number };
function mat4(x: number, y: number, z: number, o: Xform = {}): THREE.Matrix4 {
  _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
  _q.setFromEuler(_e);
  const s = o.s ?? 1;
  return new THREE.Matrix4().compose(_v.set(x, y, z), _q, _s.set(s, s, s));
}

const isArenaPillar = (g: GameState, r: Vec2) => DIR4.filter(([dx, dy]) => g.map.roomOf[idx(r.x + dx, r.y + dy)] === 0).length >= 2;

/** Wall tile diagonal to the spawn, outside the room (board corner). */
function cornerTorch(g: GameState, spawn: Vec2): Vec2 | null {
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const x = spawn.x + dx;
    const y = spawn.y + dy;
    if (!inBounds(x, y)) continue;
    if (g.map.tiles[idx(x, y)] === 'wall' && g.map.tiles[idx(spawn.x + dx, spawn.y)] === 'wall' && g.map.tiles[idx(spawn.x, spawn.y + dy)] === 'wall')
      return { x, y };
  }
  return null;
}

/** Every prop of a floor, computed once per map. */
function buildParts(g: GameState, pal: ScenePalette): Parts {
  const parts: Parts = {};
  const add = (id: BatchId, m: THREE.Matrix4, tile: number, c?: THREE.Color) => (parts[id] ??= []).push({ m, tile, c });
  const local = (parent: THREE.Matrix4, x: number, y: number, z: number, o?: Xform) => parent.clone().multiply(mat4(x, y, z, o));
  const { tiles, roomOf, rooms } = g.map;

  // Doors: two posts + lintel; plain doors get iron bands, guardian doors glowing gems.
  for (const d of g.map.doors) {
    const vertical = tiles[idx(d.x - 1, d.y)] === 'wall';
    const boss = DIR4.some(([dx, dy]) => roomOf[idx(d.x + dx, d.y + dy)] === 0);
    const [x, , z] = tileToWorld(d);
    const P = mat4(x, 0, z, { ry: vertical ? 0 : Math.PI / 2 });
    const tile = idx(d.x, d.y);
    const wood = col(boss ? pal.doorBoss : '#6b4526');
    for (const s of [-1, 1]) {
      add('doorPost', local(P, 0.45 * s, 0.5, 0), tile, wood);
      if (boss) add('doorGem', local(P, 0.45 * s, 1.14, 0), tile);
      else add('doorBand', local(P, 0.45 * s, 0.62, 0), tile);
    }
    add('doorLintel', local(P, 0, 1.03, 0), tile, wood);
  }

  // Traps: plate + 3x3 spikes.
  tiles.forEach((t, i) => {
    if (t !== 'trap') return;
    const p = { x: i % BOARD_SIZE, y: Math.floor(i / BOARD_SIZE) };
    const [x, , z] = tileToWorld(p);
    add('trapPlate', mat4(x, 0.005, z, { rx: -Math.PI / 2 }), i);
    for (const dx of [-0.2, 0, 0.2]) for (const dz of [-0.2, 0, 0.2]) add('trapSpike', mat4(x + dx, 0.12, z + dz), i);
  });

  // Rock pillars: boulders in rooms, braziers around the arena.
  for (const r of g.map.rocks) {
    const [x, , z] = tileToWorld(r);
    if (isArenaPillar(g, r)) {
      // shown with the lair, once someone finds it
      const [ax, ay] = DIR4.find(([dx, dy]) => roomOf[idx(r.x + dx, r.y + dy)] === 0)!;
      const lairTile = idx(r.x + ax, r.y + ay);
      add('brazierCol', mat4(x, 0.55, z), lairTile);
      add('brazierBowl', mat4(x, 1.15, z), lairTile);
      add('brazierFlame', mat4(x, 1.42, z), lairTile);
      continue;
    }
    // rocks are wall tiles: they show with the room next to them
    let tile = -1;
    for (const [dx, dy] of DIR4) {
      if (!inBounds(r.x + dx, r.y + dy)) continue;
      const j = idx(r.x + dx, r.y + dy);
      if (roomOf[j] > 0) {
        tile = j;
        break;
      }
    }
    const P = mat4(x, 0, z, { ry: noise(r.x, r.y) * 6 });
    add('boulderBig', local(P, 0, 0.3, 0), tile);
    add('boulderMid', local(P, 0.28, 0.12, 0.2), tile);
    add('boulderSmall', local(P, -0.25, 0.1, -0.22), tile);
  }

  for (const room of rooms) {
    if (room.kind === 'boss') continue;
    const o = cellOrigin(room.cells[0]);
    const center = { x: o.x + (ROOM_INNER - 1) / 2, y: o.y + (ROOM_INNER - 1) / 2 };
    const centerTile = idx(center.x, center.y);
    const [cx, , cz] = tileToWorld(center);
    if (room.kind === 'treasure') {
      add('carpet', mat4(cx, 0.006, cz, { rx: -Math.PI / 2 }), centerTile);
      add('carpetTrim', mat4(cx, 0.009, cz, { rx: -Math.PI / 2 }), centerTile);
    }
    // themed clutter in monster rooms
    if (room.kind === 'monster' || room.kind === 'elite') {
      room.cells.forEach((cell) => {
        const co = cellOrigin(cell);
        const n = noise(co.x, co.y, 11);
        const bx = co.x + Math.floor(n * ROOM_INNER);
        const by = co.y + Math.floor(noise(co.x, co.y, 12) * ROOM_INNER);
        const tile = idx(bx, by);
        if (tiles[tile] !== 'floor') return;
        const [x, , z] = tileToWorld({ x: bx, y: by });
        const P = mat4(x + 0.2, 0.01, z - 0.15, { ry: n * 6 });
        switch (pal.scatter) {
          case 'bones':
            add('boneShaft', local(P, 0, 0.03, 0, { rz: Math.PI / 2 }), tile);
            add('boneSkull', local(P, 0.17, 0.05, 0.05), tile);
            break;
          case 'mushrooms':
            for (const [lx, lz, s] of [
              [0, 0, 1],
              [0.15, 0.1, 0.7],
              [-0.1, 0.14, 0.55],
            ]) {
              add('mushStem', local(P, lx, 0.08 * s, lz, { s }), tile);
              add('mushCap', local(P, lx, 0.15 * s, lz, { s }), tile);
            }
            break;
          case 'embers':
            add('crack', local(P, 0, 0.006, 0), tile);
            add('crack', local(P, 0.1, 0.006, 0.12, { ry: 1.1, s: 0.7 }), tile);
            add('crack', local(P, -0.12, 0.006, -0.05, { ry: -0.7, s: 0.6 }), tile);
            add('coal', local(P, 0.16, 0.05, -0.1), tile);
            add('coal', local(P, -0.05, 0.04, 0.2, { s: 0.7 }), tile);
            break;
          case 'crystals':
            add('crystal', local(P, 0, 0.18, 0, { rz: 0.15 }), tile);
            add('crystal', local(P, 0.13, 0.13, 0.08, { rz: -0.4, s: 0.7 }), tile);
            add('crystal', local(P, -0.1, 0.11, 0.12, { rx: 0.35, s: 0.6 }), tile);
            break;
          case 'candles':
            for (const [lx, lz, s] of [
              [0, 0, 1.2],
              [0.13, 0.08, 0.8],
              [-0.08, 0.13, 0.6],
            ]) {
              add('candle', local(P, lx, 0.09 * s, lz, { s }), tile);
              add('candleFlame', local(P, lx, 0.21 * s, lz, { s }), tile);
            }
            break;
        }
      });
    }
    // a sconce on the north wall of every room
    const north = { x: o.x + 1, y: o.y - 1 };
    if (inBounds(north.x, north.y) && tiles[idx(north.x, north.y)] === 'wall') {
      const [x, , z] = tileToWorld(north);
      add('sconceStick', mat4(x, 0.6, z + 0.42, { rx: 0.5 }), centerTile);
      add('sconceFlame', mat4(x, 0.77, z + 0.5), centerTile);
    }
  }

  // spawn rune circles + corner torches
  for (const p of g.players) {
    const tile = idx(p.spawn.x, p.spawn.y);
    const [x, , z] = tileToWorld(p.spawn);
    add('spawnRing', mat4(x, 0.012, z, { rx: -Math.PI / 2 }), tile, new THREE.Color(CLASSES[p.classId].color).multiplyScalar(1.8));
    const torch = cornerTorch(g, p.spawn);
    if (torch) {
      const [tx, , tz] = tileToWorld(torch);
      add('torchPole', mat4(tx, 0.5, tz), tile);
      add('torchCup', mat4(tx, 1.02, tz), tile);
      add('torchFlame', mat4(tx, 1.2, tz), tile);
    }
  }
  return parts;
}

/** Blender-made shapes for the props (art/blender/models/props.py), by batch name. */
type Shapes = ReadonlyMap<string, THREE.BufferGeometry>;

/** Drops the primitive geometry from a batch's children when a Blender shape replaces it. */
const withoutGeometry = (children: ReactNode) =>
  Children.toArray(children).filter((c) => !(isValidElement(c) && typeof c.type === 'string' && c.type.endsWith('Geometry')));

/** One instanced draw call for a list of parts; hidden ones are left out. */
function Batch({
  parts,
  mask,
  children,
  cast = false,
  receive = false,
  shape,
}: {
  parts?: Part[];
  mask: Uint8Array;
  children: ReactNode;
  cast?: boolean;
  receive?: boolean;
  /** Replaces the primitive geometry among the children. */
  shape?: THREE.BufferGeometry;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m || !parts) return;
    let n = 0;
    for (const p of parts) {
      if (p.tile >= 0 && !mask[p.tile]) continue;
      m.setMatrixAt(n, p.m);
      if (p.c) m.setColorAt(n, p.c);
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [parts, mask]);
  if (!parts?.length) return null;
  return (
    <instancedMesh ref={ref} args={[shape, undefined, parts.length]} castShadow={cast} receiveShadow={receive} raycast={noRaycast} frustumCulled={false}>
      {shape ? withoutGeometry(children) : children}
    </instancedMesh>
  );
}

const PROPS_URL = '/models/props.glb';

function PropsWithShapes(props: { g: GameState; mask: Uint8Array; pal: ScenePalette }) {
  const { scene } = useGLTF(PROPS_URL);
  const shapes = useMemo(() => {
    const out = new Map<string, THREE.BufferGeometry>();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) out.set(mesh.name, mesh.geometry);
    });
    return out;
  }, [scene]);
  return <PropBatches {...props} shapes={shapes} />;
}

/** The floor's props: Blender shapes when this build ships them, primitives otherwise. */
export function Props(props: { g: GameState; mask: Uint8Array; pal: ScenePalette }) {
  return hasModel('props') ? <PropsWithShapes {...props} /> : <PropBatches {...props} shapes={null} />;
}

function PropBatches({ g, mask, pal, shapes }: { g: GameState; mask: Uint8Array; pal: ScenePalette; shapes: Shapes | null }) {
  const spawnKey = g.players.map((p) => `${p.classId}:${p.spawn.x},${p.spawn.y}`).join('|');
  // Rebuilt per map / spawn layout only: `g` changes every action, the props do not.
  // oxlint-disable-next-line react/memo-dependencies, react-hooks/exhaustive-deps
  const P = useMemo(() => buildParts(g, pal), [g.map, pal, spawnKey]);
  const spikes = useRef<THREE.Group>(null);
  const flames = useRef<THREE.MeshBasicMaterial>(null);
  const flameBase = useMemo(() => new THREE.Color(...pal.flame), [pal]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (spikes.current) spikes.current.position.y = -0.06 + Math.max(0, Math.sin(t * 1.6)) * 0.08;
    if (flames.current) flames.current.color.copy(flameBase).multiplyScalar(0.85 + Math.sin(t * 7) * 0.08 + Math.sin(t * 16.1) * 0.06);
  });
  const [b0, b1, b2] = pal.boulder;
  return (
    <group>
      {/* doors */}
      <Batch parts={P.doorPost} shape={shapes?.get('doorPost')} mask={mask} cast>
        <boxGeometry args={[0.1, 1.0, 0.26]} />
        <meshStandardMaterial roughness={0.8} />
      </Batch>
      <Batch parts={P.doorLintel} shape={shapes?.get('doorLintel')} mask={mask} cast>
        <boxGeometry args={[1.0, 0.1, 0.28]} />
        <meshStandardMaterial roughness={0.8} />
      </Batch>
      <Batch parts={P.doorBand} shape={shapes?.get('doorBand')} mask={mask}>
        <boxGeometry args={[0.13, 0.05, 0.28]} />
        <meshStandardMaterial color="#9ca3af" metalness={0.8} roughness={0.3} />
      </Batch>
      <Batch parts={P.doorGem} shape={shapes?.get('doorGem')} mask={mask}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <meshBasicMaterial color={pal.accent} toneMapped={false} />
      </Batch>

      {/* traps */}
      <Batch parts={P.trapPlate} shape={shapes?.get('trapPlate')} mask={mask}>
        <planeGeometry args={[0.8, 0.8]} />
        <meshStandardMaterial color="#3d1f2a" emissive="#5c0f1f" emissiveIntensity={0.4} roughness={0.7} />
      </Batch>
      <group ref={spikes}>
        <Batch parts={P.trapSpike} shape={shapes?.get('trapSpike')} mask={mask}>
          <coneGeometry args={[0.05, 0.22, 4]} />
          <meshStandardMaterial color="#9ca3af" metalness={0.8} roughness={0.3} />
        </Batch>
      </group>

      {/* boulders */}
      <Batch parts={P.boulderBig} shape={shapes?.get('boulderBig')} mask={mask} cast receive>
        <dodecahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color={b0} roughness={0.95} flatShading />
      </Batch>
      <Batch parts={P.boulderMid} shape={shapes?.get('boulderMid')} mask={mask} cast>
        <dodecahedronGeometry args={[0.18, 0]} />
        <meshStandardMaterial color={b1} roughness={0.95} flatShading />
      </Batch>
      <Batch parts={P.boulderSmall} shape={shapes?.get('boulderSmall')} mask={mask} cast>
        <icosahedronGeometry args={[0.14, 0]} />
        <meshStandardMaterial color={b2} roughness={0.95} flatShading />
      </Batch>

      {/* arena braziers */}
      <Batch parts={P.brazierCol} shape={shapes?.get('brazierCol')} mask={mask} cast receive>
        <cylinderGeometry args={[0.3, 0.38, 1.1, 8]} />
        <meshStandardMaterial color={pal.wallB} roughness={0.9} />
      </Batch>
      <Batch parts={P.brazierBowl} shape={shapes?.get('brazierBowl')} mask={mask} cast>
        <cylinderGeometry args={[0.36, 0.22, 0.2, 8]} />
        <meshStandardMaterial color="#27272a" metalness={0.7} roughness={0.4} />
      </Batch>
      <Batch parts={P.brazierFlame} shape={shapes?.get('brazierFlame')} mask={mask}>
        <coneGeometry args={[0.2, 0.5, 8]} />
        <meshBasicMaterial ref={flames} toneMapped={false} />
      </Batch>

      {/* treasure rooms */}
      <Batch parts={P.carpet} shape={shapes?.get('carpet')} mask={mask} receive>
        <planeGeometry args={[2.3, 2.3]} />
        <meshStandardMaterial color="#7f1d1d" roughness={0.9} />
      </Batch>
      <Batch parts={P.carpetTrim} shape={shapes?.get('carpetTrim')} mask={mask}>
        <ringGeometry args={[1.0, 1.08, 4, 1, Math.PI / 4]} />
        <meshStandardMaterial color="#d4a017" metalness={0.8} roughness={0.3} />
      </Batch>

      {/* themed clutter */}
      <Batch parts={P.boneShaft} shape={shapes?.get('boneShaft')} mask={mask}>
        <cylinderGeometry args={[0.025, 0.025, 0.3, 5]} />
        <meshStandardMaterial color="#d6d0c0" roughness={0.7} />
      </Batch>
      <Batch parts={P.boneSkull} shape={shapes?.get('boneSkull')} mask={mask}>
        <sphereGeometry args={[0.07, 8, 6]} />
        <meshStandardMaterial color="#d6d0c0" roughness={0.7} />
      </Batch>
      <Batch parts={P.mushStem} shape={shapes?.get('mushStem')} mask={mask}>
        <cylinderGeometry args={[0.025, 0.035, 0.16, 6]} />
        <meshStandardMaterial color="#d6d3c4" roughness={0.8} />
      </Batch>
      <Batch parts={P.mushCap} shape={shapes?.get('mushCap')} mask={mask}>
        <sphereGeometry args={[0.09, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#4ade80" emissive="#16a34a" emissiveIntensity={0.9} roughness={0.5} />
      </Batch>
      <Batch parts={P.crack} shape={shapes?.get('crack')} mask={mask}>
        <boxGeometry args={[0.5, 0.012, 0.05]} />
        <meshBasicMaterial color={[4, 1.2, 0.2]} toneMapped={false} />
      </Batch>
      <Batch parts={P.coal} shape={shapes?.get('coal')} mask={mask}>
        <dodecahedronGeometry args={[0.08, 0]} />
        <meshStandardMaterial color="#1c1917" emissive="#7c2d12" emissiveIntensity={0.6} roughness={0.9} flatShading />
      </Batch>
      <Batch parts={P.crystal} shape={shapes?.get('crystal')} mask={mask}>
        <coneGeometry args={[0.07, 0.4, 5]} />
        <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.5} metalness={0.2} roughness={0.1} flatShading />
      </Batch>
      <Batch parts={P.candle} shape={shapes?.get('candle')} mask={mask}>
        <cylinderGeometry args={[0.035, 0.035, 0.18, 8]} />
        <meshStandardMaterial color="#e7e2d3" roughness={0.6} />
      </Batch>
      <Batch parts={P.candleFlame} shape={shapes?.get('candleFlame')} mask={mask}>
        <coneGeometry args={[0.025, 0.07, 6]} />
        <meshBasicMaterial color={pal.flame} toneMapped={false} />
      </Batch>

      {/* wall sconces */}
      <Batch parts={P.sconceStick} shape={shapes?.get('sconceStick')} mask={mask}>
        <cylinderGeometry args={[0.035, 0.03, 0.3, 5]} />
        <meshStandardMaterial color="#4b3621" />
      </Batch>
      <Batch parts={P.sconceFlame} shape={shapes?.get('sconceFlame')} mask={mask}>
        <coneGeometry args={[0.06, 0.18, 6]} />
        <meshBasicMaterial color={[4, 1.8, 0.5]} toneMapped={false} />
      </Batch>

      {/* spawns */}
      <Batch parts={P.spawnRing} shape={shapes?.get('spawnRing')} mask={mask}>
        <ringGeometry args={[0.36, 0.46, 6]} />
        <meshBasicMaterial toneMapped={false} transparent opacity={0.6} depthWrite={false} />
      </Batch>
      <Batch parts={P.torchPole} shape={shapes?.get('torchPole')} mask={mask} cast>
        <cylinderGeometry args={[0.05, 0.07, 1, 6]} />
        <meshStandardMaterial color="#4b3621" roughness={0.9} />
      </Batch>
      <Batch parts={P.torchCup} shape={shapes?.get('torchCup')} mask={mask}>
        <cylinderGeometry args={[0.13, 0.08, 0.12, 8]} />
        <meshStandardMaterial color="#3f3f46" metalness={0.7} roughness={0.4} />
      </Batch>
      <Batch parts={P.torchFlame} shape={shapes?.get('torchFlame')} mask={mask}>
        <coneGeometry args={[0.1, 0.32, 8]} />
        <meshBasicMaterial color={[4, 1.6, 0.4]} toneMapped={false} />
      </Batch>
    </group>
  );
}

/** Rune circle and the floor's single point light, at the guardian's lair (once found). */
export function Arena({ g, pal }: { g: GameState; pal: ScenePalette }) {
  const light = useRef<THREE.PointLight>(null);
  const runes = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (light.current) light.current.intensity = 24 * (0.88 + Math.sin(t * 7) * 0.06 + Math.sin(t * 15.3) * 0.04);
    if (runes.current) runes.current.rotation.z = t * 0.05;
  });
  if (!g.explored[0]) return null;
  const c = tileToWorld(g.map.stairsAt);
  return (
    <group>
      <group ref={runes} position={[c[0], 0.012, c[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh raycast={noRaycast}>
          <ringGeometry args={[2.6, 2.75, 64]} />
          <meshBasicMaterial color={pal.accent} toneMapped={false} transparent opacity={0.85} depthWrite={false} />
        </mesh>
        <mesh raycast={noRaycast}>
          <ringGeometry args={[2.0, 2.06, 5]} />
          <meshBasicMaterial color={pal.accent} toneMapped={false} transparent opacity={0.6} depthWrite={false} />
        </mesh>
      </group>
      <pointLight ref={light} position={[c[0], 2.4, c[2]]} color={pal.light} distance={11} decay={1.5} />
    </group>
  );
}
