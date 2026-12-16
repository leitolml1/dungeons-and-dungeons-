import { OrbitControls, PerformanceMonitor, Sparkles } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, Vignette } from '@react-three/postprocessing';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { THEMES } from '../../core/classes';
import { idx } from '../../core/dungeonGen';
import type { EnemyState, GameState } from '../../core/types';
import { BOARD_CENTER, BOARD_SIZE } from '../../core/types';
import { tileToWorld } from '../../store/fxStore';
import { useGameStore, useSceneState } from '../../store/useGameStore';
import { BoardTiles } from './BoardTiles';
import { CameraShake } from './CameraShake';
import { CharacterMesh } from './CharacterMesh';
import { Effects } from './Effects';
import { ChestMesh, EnemyMesh } from './EnemyMesh';
import { LootMesh, Stairs } from './Loot';
import { anchorObject, OverlayProjector } from './overlay';
import { PALETTES } from './themes';
import { visibilityMask } from './visibility';

/** How long a dead monster stays mounted for its death animation. */
const DYING_MS = 4000;

/**
 * Keeps dead monsters only while they play their death animation: the engine
 * keeps every enemy (and summon) of the floor in its state.
 */
function useLivingEnemies(g: GameState | null): EnemyState[] {
  const seenAlive = useRef(new Set<string>());
  const diedAt = useRef(new Map<string, number>());
  if (!g) return [];
  const now = performance.now();
  return g.enemies.filter((e) => {
    if (e.alive) {
      seenAlive.current.add(e.id);
      return true;
    }
    if (!seenAlive.current.has(e.id)) return false;
    let at = diedAt.current.get(e.id);
    if (at === undefined) {
      at = now;
      diedAt.current.set(e.id, at);
    }
    return now - at < DYING_MS;
  });
}

function Entities() {
  const g = useSceneState();
  const mask = useMemo(() => (g ? visibilityMask(g) : null), [g]);
  const enemies = useLivingEnemies(g);
  if (!g || !mask) return null;
  const seen = (x: number, y: number) => !!mask[idx(x, y)];
  return (
    <group>
      {g.chests.map((c) => (
        <ChestMesh key={c.id} chest={c} hidden={!seen(c.pos.x, c.pos.y)} />
      ))}
      {g.loot.map((l) => (l.taken ? null : <LootMesh key={l.id} loot={l} hidden={!seen(l.pos.x, l.pos.y)} />))}
      {g.stairs && <Stairs pos={g.stairs} color={THEMES[g.map.theme].color} />}
      {enemies.map((e) => (
        <EnemyMesh key={e.id} enemy={e} hidden={!seen(e.pos.x, e.pos.y)} />
      ))}
      {g.players.map((p) => (
        <CharacterMesh key={p.id} player={p} active={g.phase === 'playing' && g.current === p.idx} />
      ))}
    </group>
  );
}

/** Local (no network) image-based lighting so metals and gems actually shine. */
export function SceneEnvironment() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.32;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** Floor-themed lights, background and fog. */
export function ThemeLights() {
  const theme = useSceneState()?.map.theme ?? 'crypt';
  const pal = PALETTES[theme];
  return (
    <>
      <color attach="background" args={[pal.bg]} />
      <fog attach="fog" args={[pal.bg, 22, 55]} />
      <ambientLight intensity={0.55} color={pal.ambient} />
      <hemisphereLight args={[pal.hemiSky, pal.hemiGround, 0.55]} />
      <directionalLight
        position={[10, 22, 14]}
        intensity={1.5}
        color={pal.sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-BOARD_SIZE / 2 - 2}
        shadow-camera-right={BOARD_SIZE / 2 + 2}
        shadow-camera-top={BOARD_SIZE / 2 + 2}
        shadow-camera-bottom={-BOARD_SIZE / 2 - 2}
        shadow-camera-far={60}
        shadow-bias={-0.0005}
      />
      {/* back light: a cool rim that cuts the silhouettes out of the dark */}
      <directionalLight position={[-6, 9, -16]} intensity={0.8} color="#a9b8ff" />
      <Sparkles count={140} scale={[BOARD_SIZE, 4, BOARD_SIZE]} position={[0, 2, 0]} size={2.2} speed={0.25} opacity={0.5} color={pal.dust} />
    </>
  );
}

/**
 * The shadow map covers the whole board (600+ wall blocks): re-render it at
 * half the frame rate. Characters still cast moving shadows, one frame late.
 */
function ShadowThrottle() {
  const gl = useThree((s) => s.gl);
  const frame = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);
  useFrame(() => {
    frame.current = (frame.current + 1) % 2;
    if (frame.current === 0) gl.shadowMap.needsUpdate = true;
  });
  return null;
}

/** Dev-only handle for profiling from the console (draw calls, programs…). */
function DevProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    Object.assign(window, { __sd_gl: gl, __sd_scene: scene, __sd_camera: camera, __sd_controls: controls, __sd_store: useGameStore });
  }, [gl, scene, camera, controls]);
  return null;
}

const CAM_OFFSET = { x: 2.5, up: 12.5, z: 8 };

/**
 * Follows the hero whose turn it is (when it is one of ours), otherwise our
 * own hero — the classic "camera locked on the current room" feel. The user
 * can still orbit/zoom; following only translates camera + target together.
 * A new match or a new floor re-centres the camera on our hero's spawn.
 */
function CameraRig() {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const seed = useGameStore((s) => s.seed);
  const floor = useSceneState()?.floor ?? 0;
  const focus = useRef(new THREE.Vector3());
  const tmp = useRef(new THREE.Vector3());

  useEffect(() => {
    const { game, view, localSeats } = useGameStore.getState();
    const scene = view ?? game;
    const spawn = scene?.players[localSeats[0] ?? 0]?.spawn ?? { x: 0, y: 0 };
    const [tx, , tz] = tileToWorld(spawn);
    focus.current.set(tx, 0, tz);
    // classic top-down-ish view from the south, nudged toward the board centre
    const dx = spawn.x < BOARD_CENTER ? -1 : 1;
    camera.position.set(tx + dx * CAM_OFFSET.x, CAM_OFFSET.up, tz + CAM_OFFSET.z);
    camera.lookAt(tx, 0, tz);
    if (controls) {
      controls.target.set(tx, 0, tz);
      controls.update();
    }
    // seed / floor are triggers: re-frame the camera on every new floor.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [seed, floor, camera, controls]);

  useFrame(() => {
    const { game, localSeats } = useGameStore.getState();
    if (!game || !controls) return;
    const seat = localSeats.includes(game.current) ? game.current : (localSeats[0] ?? game.current);
    const hero = game.players[seat];
    const obj = hero && anchorObject(`label:${hero.id}`);
    if (!obj) return;
    obj.getWorldPosition(tmp.current);
    tmp.current.y = 0;
    const before = focus.current.clone();
    focus.current.lerp(tmp.current, 0.05);
    const delta = focus.current.clone().sub(before);
    if (delta.lengthSq() < 1e-8) return;
    camera.position.add(delta);
    controls.target.add(delta);
  });
  return null;
}

export function DungeonScene() {
  // Adaptive resolution: drop to 1x when the GPU struggles, go back up when it recovers.
  const maxDpr = Math.min(1.5, window.devicePixelRatio || 1);
  const [dpr, setDpr] = useState(maxDpr);
  return (
    <Canvas
      // three r18x dropped PCFSoftShadowMap; ask for plain PCF instead of letting it warn and fall back.
      shadows="percentage"
      dpr={dpr}
      camera={{ position: [0, 15.5, 15.5], fov: 40, near: 0.1, far: 140 }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      onPointerMissed={() => useGameStore.getState().set({ uiAction: 'move' })}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(maxDpr)} flipflops={3} onFallback={() => setDpr(1)} />
      <ThemeLights />

      <Suspense fallback={null}>
        <BoardTiles />
        <Entities />
        <Effects />
      </Suspense>

      <SceneEnvironment />
      <ShadowThrottle />
      <DevProbe />
      <CameraRig />
      <CameraShake />
      <OverlayProjector />
      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={4.5}
        maxDistance={42}
        minPolarAngle={0.35}
        maxPolarAngle={1.12}
        enableDamping
        dampingFactor={0.08}
      />

      <EffectComposer multisampling={4}>
        {/* contact shadows in folds, joints and where models meet the floor */}
        <N8AO halfRes quality="performance" aoRadius={0.55} distanceFalloff={0.6} intensity={2.4} color="#05040a" />
        <Bloom luminanceThreshold={0.8} intensity={0.6} mipmapBlur />
        <Vignette eskil={false} offset={0.25} darkness={0.7} />
      </EffectComposer>
    </Canvas>
  );
}
