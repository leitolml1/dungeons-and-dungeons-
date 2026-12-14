/**
 * Volumetric-looking fog of war: two drifting layers of procedural mist float
 * over every tile no hero has uncovered yet. Visibility is a tiny per-tile
 * texture (29x29) that eases toward the explored mask, so rooms "clear up"
 * when someone walks in. Purely presentational: the engine knows the floor.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { THEMES } from '../../core/classes';
import { idx, inBounds } from '../../core/dungeonGen';
import { BOARD_CENTER, BOARD_SIZE, type GameState } from '../../core/types';

const N = BOARD_SIZE * BOARD_SIZE;
const MARGIN = 10;
const noRaycast = () => null;

const vertex = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uVis;
  uniform float uTime;
  uniform float uSeed;
  uniform float uOpacity;
  uniform vec3 uDark;
  uniform vec3 uLight;
  uniform float uSize;
  uniform float uCenter;
  varying vec2 vWorld;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
    return v;
  }

  void main() {
    vec2 uv = (vWorld + uCenter + 0.5) / uSize;
    float vis = 0.0;
    if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) vis = texture2D(uVis, uv).r;
    vec2 p = vWorld * 0.32 + vec2(uSeed * 3.1, uSeed * 1.7);
    vec2 drift = vec2(uTime * 0.035, uTime * 0.021);
    float n = fbm(p + drift + fbm(p * 0.7 - drift) * 0.9);
    float wisps = fbm(vWorld * 0.9 - drift * 2.2);
    // ragged border: the mist creeps a little into uncovered tiles and back
    float fog = smoothstep(0.32, 0.92, (1.0 - vis) + (n - 0.5) * 0.55);
    float density = fog * (0.62 + 0.38 * n) * (0.85 + 0.3 * wisps);
    vec3 col = mix(uDark, uLight, smoothstep(0.25, 0.85, n * 0.7 + wisps * 0.5));
    gl_FragColor = vec4(col, clamp(density * uOpacity, 0.0, 1.0));
  }
`;

function targetMask(g: GameState, mask: Uint8Array): Float32Array {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (mask[i]) {
      out[i] = 1;
      continue;
    }
    // walls bordering an uncovered tile stay clear too
    if (g.map.tiles[i] !== 'wall') continue;
    const x = i % BOARD_SIZE;
    const y = (i - x) / BOARD_SIZE;
    for (let dy = -1; dy <= 1 && !out[i]; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if (inBounds(x + dx, y + dy) && mask[idx(x + dx, y + dy)]) {
          out[i] = 1;
          break;
        }
  }
  return out;
}

export function FogOfWar({ g, mask }: { g: GameState; mask: Uint8Array }) {
  const texture = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(N * 4), BOARD_SIZE, BOARD_SIZE, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);

  const current = useRef(new Float32Array(N));
  const target = useMemo(() => targetMask(g, mask), [g, mask]);
  const animating = useRef(true);
  const mapRef = useRef(g.map);

  // A new floor starts clean: no reveal animation for what is visible right away.
  if (mapRef.current !== g.map) {
    mapRef.current = g.map;
    current.current = Float32Array.from(target);
  }
  // `target` is the trigger: a new visibility mask restarts the fade.
  useEffect(() => {
    animating.current = true;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [target]);

  const theme = THEMES[g.map.theme];
  const materials = useMemo(() => {
    const tint = new THREE.Color(theme.color);
    const dark = new THREE.Color('#05060a').lerp(tint, 0.05);
    const light = new THREE.Color('#262c3b').lerp(tint, 0.2);
    return [0, 1].map(
      (layer) =>
        new THREE.ShaderMaterial({
          vertexShader: vertex,
          fragmentShader: fragment,
          transparent: true,
          depthWrite: false,
          uniforms: {
            uVis: { value: texture },
            uTime: { value: 0 },
            uSeed: { value: layer * 5.3 },
            uOpacity: { value: layer === 0 ? 0.97 : 0.55 },
            uDark: { value: dark },
            uLight: { value: layer === 0 ? light : light.clone().multiplyScalar(1.35) },
            uSize: { value: BOARD_SIZE },
            uCenter: { value: BOARD_CENTER },
          },
        }),
    );
  }, [texture, theme.color]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);

  useFrame(({ clock }, dt) => {
    for (const m of materials) m.uniforms.uTime.value = clock.elapsedTime;
    if (!animating.current) return;
    const cur = current.current;
    const data = texture.image.data as Uint8Array;
    const k = Math.min(1, dt * 2.6);
    let moving = false;
    for (let i = 0; i < N; i++) {
      const d = target[i] - cur[i];
      if (Math.abs(d) > 0.004) {
        cur[i] += d * k;
        moving = true;
      } else cur[i] = target[i];
      data[i * 4] = Math.round(cur[i] * 255);
    }
    texture.needsUpdate = true;
    animating.current = moving;
  });

  const size = BOARD_SIZE + MARGIN * 2;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.9, 0]} material={materials[0]} raycast={noRaycast} renderOrder={5} frustumCulled={false}>
        <planeGeometry args={[size, size]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.55, 0]} material={materials[1]} raycast={noRaycast} renderOrder={6} frustumCulled={false}>
        <planeGeometry args={[size, size]} />
      </mesh>
    </group>
  );
}
