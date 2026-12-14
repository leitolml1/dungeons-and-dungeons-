/**
 * <Bake> merges the static meshes of a procedural model into a handful of
 * draw calls.
 *
 * The procedural heroes and monsters are built from dozens of tiny meshes
 * (a hero has ~45, the Lich ~80), each with its own material: that was most
 * of the frame time. After mount, every rigid part of the model — the root
 * and every group flagged `userData.joint` because an animation moves it —
 * is merged into one lit mesh and one unlit (glowing) mesh that carry colour,
 * roughness, metalness and emission per vertex.
 *
 * The original meshes stay in the React tree but are hidden and ignore
 * raycasts, so animations keep driving the joints. Remount (change `key`)
 * when the model's look changes. Meshes flagged `userData.keep`, transparent
 * ones and meshes that start hidden are left untouched.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** userData flags for the procedural models. */
export const JOINT = { joint: true } as const;
export const KEEP = { keep: true } as const;

const noRaycast = () => {};
/** Merged parts smaller than this (world units) do not cast shadows. */
const MIN_SHADOW_RADIUS = 0.16;

/**
 * Procedural surface detail, computed in model space so it sticks to the
 * animated parts: hammered and scratched metal with worn bright edges,
 * woven cloth, mottled leather and skin, plus a bump from the same noise.
 * Material type comes from the baked roughness / metalness.
 */
const DETAIL_PARS = /* glsl */ `
varying vec3 vSdPos;
float sdHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sdNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sdHash(i), sdHash(i + vec3(1,0,0)), f.x), mix(sdHash(i + vec3(0,1,0)), sdHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sdHash(i + vec3(0,0,1)), sdHash(i + vec3(1,0,1)), f.x), mix(sdHash(i + vec3(0,1,1)), sdHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 sdBump(vec3 pos, vec3 n, float h) {
  vec3 sx = dFdx(pos); vec3 sy = dFdy(pos);
  vec3 r1 = cross(sy, n); vec3 r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - grad);
}
`;

const DETAIL_SURFACE = /* glsl */ `
float sdMetal = smoothstep(0.25, 0.5, vBakeRM.y);
float sdCloth = smoothstep(0.62, 0.8, vBakeRM.x) * (1.0 - sdMetal);
vec3 sdP = vSdPos;
float sdN1 = sdNoise(sdP * 9.0);
float sdN2 = sdNoise(sdP * 31.0);
float sdScratch = smoothstep(0.78, 0.95, sdNoise(sdP * vec3(70.0, 6.0, 70.0)));
float sdWeave = sin(sdP.x * 260.0) * sin(sdP.y * 260.0) * 0.5 + 0.5;
// colour: grime blotches everywhere, weave on cloth, scratches on metal
float sdGrime = smoothstep(0.35, 0.8, sdN1);
diffuseColor.rgb *= 1.0 - 0.22 * sdGrime;
diffuseColor.rgb *= 1.0 + sdCloth * (sdWeave - 0.5) * 0.16 + (sdN2 - 0.5) * 0.12;
diffuseColor.rgb += sdMetal * sdScratch * 0.12;
float sdHeight = sdMetal * (sdN1 * 0.0035 + sdN2 * 0.0015) + sdCloth * sdWeave * 0.0012 + (1.0 - sdMetal - sdCloth) * sdN2 * 0.002;
`;

function patchLit(shader: { vertexShader: string; fragmentShader: string }) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 bakeRM;\nattribute vec3 bakeEm;\nvarying vec2 vBakeRM;\nvarying vec3 vBakeEm;\nvarying vec3 vSdPos;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBakeRM = bakeRM;\nvBakeEm = bakeEm;\nvSdPos = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vBakeRM;\nvarying vec3 vBakeEm;' + DETAIL_PARS)
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + DETAIL_SURFACE)
    .replace(
      '#include <roughnessmap_fragment>',
      // scratched metal is rougher in streaks, polished elsewhere; grime dulls everything
      'float roughnessFactor = clamp(vBakeRM.x + sdMetal * (sdScratch * 0.25 + (sdN2 - 0.5) * 0.2) + sdGrime * 0.12, 0.04, 1.0);',
    )
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vBakeRM.y;')
    .replace(
      '#include <normal_fragment_maps>',
      [
        '#include <normal_fragment_maps>',
        // worn edges: where the surface curves tightly (per world unit, so it holds at any zoom)
        // metal is rubbed bright and cloth frays lighter
        'float sdCurv = length(fwidth(normal)) / max(length(fwidth(vViewPosition)), 1e-4);',
        'float sdEdge = smoothstep(9.0, 30.0, sdCurv);',
        'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.06 * sdMetal, sdEdge * (0.25 + 0.5 * sdMetal));',
        'normal = sdBump(-vViewPosition, normal, sdHeight);',
      ].join('\n'),
    )
    .replace(
      '#include <emissivemap_fragment>',
      [
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += vBakeEm;',
        // figure sheen: a soft rim of light that lifts the models off the dark board
        'float sdRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);',
        'totalEmissiveRadiance += diffuseColor.rgb * sdRim * 0.22 + vec3(0.035, 0.032, 0.03) * sdRim;',
      ].join('\n'),
    );
}

/** One per baked model (so a hit flash tints only that model); the GPU program is shared. */
export function bakedLitMaterial(): THREE.MeshStandardMaterial {
  // A light clear coat over every model: the polished finish of a painted diorama figure.
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  m.onBeforeCompile = patchLit;
  m.customProgramCacheKey = () => 'sd-baked-lit';
  return m;
}

/** Glowing parts (eyes, orbs, flames): HDR vertex colours, no lighting, no tone mapping. */
const BAKED_UNLIT = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

type Bucket = { geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean };

/** Swaps the 2nd and 3rd vertex of every triangle (non-indexed geometry). */
function flipWinding(g: THREE.BufferGeometry) {
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name] as THREE.BufferAttribute;
    const n = a.itemSize;
    const arr = a.array as Float32Array;
    for (let t = 0; t < a.count; t += 3) {
      for (let k = 0; k < n; k++) {
        const i1 = (t + 1) * n + k;
        const i2 = (t + 2) * n + k;
        const tmp = arr[i1];
        arr[i1] = arr[i2];
        arr[i2] = tmp;
      }
    }
    a.needsUpdate = true;
  }
}

function negateNormals(g: THREE.BufferGeometry) {
  const n = g.attributes.normal as THREE.BufferAttribute | undefined;
  if (!n) return;
  const arr = n.array as Float32Array;
  for (let i = 0; i < arr.length; i++) arr[i] = -arr[i];
}

function fill(count: number, values: number[]): THREE.BufferAttribute {
  const k = values.length;
  const arr = new Float32Array(count * k);
  for (let i = 0; i < count; i++) for (let j = 0; j < k; j++) arr[i * k + j] = values[j];
  return new THREE.BufferAttribute(arr, k);
}

/** Copy of `mesh`'s geometry in `owner` space, with its material baked into vertex attributes. */
function bakeMesh(mesh: THREE.Mesh, toOwner: THREE.Matrix4, lit: boolean): THREE.BufferGeometry[] {
  const src = mesh.geometry;
  const mat = mesh.material as THREE.MeshStandardMaterial & THREE.MeshBasicMaterial;
  const base = src.index ? src.toNonIndexed() : src.clone();
  for (const name of Object.keys(base.attributes)) if (name !== 'position' && name !== 'normal') base.deleteAttribute(name);
  base.morphAttributes = {};
  base.clearGroups();
  if (lit && (mat.flatShading || !base.attributes.normal)) base.computeVertexNormals();
  if (!lit) base.deleteAttribute('normal');
  base.applyMatrix4(toOwner);
  if (toOwner.determinant() < 0) flipWinding(base);
  if (mat.side === THREE.BackSide) {
    flipWinding(base);
    negateNormals(base);
  }
  const count = base.attributes.position.count;
  const c = mat.color;
  base.setAttribute('color', fill(count, [c.r, c.g, c.b]));
  if (lit) {
    base.setAttribute('bakeRM', fill(count, [mat.roughness, mat.metalness]));
    const e = mat.emissive;
    const k = mat.emissiveIntensity;
    base.setAttribute('bakeEm', fill(count, [e.r * k, e.g * k, e.b * k]));
  }
  const out = [base];
  if (mat.side === THREE.DoubleSide) {
    const back = base.clone();
    flipWinding(back);
    negateNormals(back);
    out.push(back);
  }
  return out;
}

interface BakeResult {
  added: THREE.Mesh[];
  hidden: THREE.Mesh[];
}

function bakeTree(root: THREE.Object3D, litMat: THREE.Material): BakeResult {
  root.updateWorldMatrix(true, true);
  const buckets = new Map<THREE.Object3D, { lit: Bucket; unlit: Bucket }>();
  const hidden: THREE.Mesh[] = [];
  const inv = new THREE.Matrix4();
  const rel = new THREE.Matrix4();

  const visit = (o: THREE.Object3D, owner: THREE.Object3D) => {
    if (o !== root && o.userData.keep) return;
    if (!o.visible) return;
    const own = o !== root && o.userData.joint && !(o as THREE.Mesh).isMesh ? o : owner;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !Array.isArray(mesh.material)) {
      const mat = mesh.material as THREE.Material;
      const lit = mat.type === 'MeshStandardMaterial';
      const unlit = mat.type === 'MeshBasicMaterial';
      if ((lit || unlit) && !mat.transparent && mat.opacity >= 1 && mesh.geometry.attributes.position) {
        inv.copy(own.matrixWorld).invert();
        rel.multiplyMatrices(inv, mesh.matrixWorld);
        let b = buckets.get(own);
        if (!b) {
          b = { lit: { geos: [], cast: false, receive: false }, unlit: { geos: [], cast: false, receive: false } };
          buckets.set(own, b);
        }
        const bucket = lit ? b.lit : b.unlit;
        bucket.geos.push(...bakeMesh(mesh, rel, lit));
        bucket.cast ||= mesh.castShadow;
        bucket.receive ||= mesh.receiveShadow;
        hidden.push(mesh);
      }
    }
    for (const child of o.children) visit(child, own);
  };
  visit(root, root);

  const added: THREE.Mesh[] = [];
  const scale = new THREE.Vector3();
  for (const [owner, b] of buckets) {
    for (const [bucket, material] of [
      [b.lit, litMat],
      [b.unlit, BAKED_UNLIT],
    ] as const) {
      if (!bucket.geos.length) continue;
      const merged = bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
      if (bucket.geos.length > 1) bucket.geos.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, material);
      // Tiny rigid parts (jaws, ears, fingers) cast shadows nobody sees but each costs a shadow draw call.
      const radius = (merged.boundingSphere?.radius ?? 0) * owner.getWorldScale(scale).x;
      m.castShadow = bucket.cast && radius > MIN_SHADOW_RADIUS;
      m.receiveShadow = bucket.receive;
      m.raycast = noRaycast;
      m.userData.baked = true;
      owner.add(m);
      added.push(m);
    }
  }
  for (const mesh of hidden) {
    mesh.visible = false;
    mesh.raycast = noRaycast;
  }
  return { added, hidden };
}

/** For models that never flash (props, chests, crowns): one material for all of them. */
const SHARED_LIT = bakedLitMaterial();

/**
 * Merges the static meshes below it after mount. `shared` uses one material
 * for every such model (cheaper, but a hit flash would tint them all).
 */
export function Bake({ children, shared = false }: { children: ReactNode; shared?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mat = shared ? SHARED_LIT : bakedLitMaterial();
    const { added, hidden } = bakeTree(root, mat);
    return () => {
      for (const m of added) {
        m.removeFromParent();
        m.geometry.dispose();
      }
      for (const m of hidden) m.visible = true;
      if (!shared) mat.dispose();
    };
  }, [shared]);
  return <group ref={ref}>{children}</group>;
}
