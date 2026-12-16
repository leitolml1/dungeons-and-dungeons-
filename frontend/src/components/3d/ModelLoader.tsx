/**
 * Blender-made models (built by art/blender, listed in modelList.ts) that
 * plug into the procedural rigs. A .glb carries the same joints as the
 * procedural model, named like its refs (`lid`, `head`, `lArm`...), so the
 * existing animations keep driving them and <Bake> merges their parts like
 * any other mesh. Every model not on the list renders the procedural version.
 *
 * Models suspend while they load: keep a <Suspense> outside the <Bake> that
 * holds them, so the bake runs once the model is in place.
 */
import { useGLTF } from '@react-three/drei';
import { useLayoutEffect, useMemo, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { hasModel, SHIPPED_MODELS } from './modelList';
import { applyVariants, type Variants } from './modelVariants';

export type Joints = Readonly<Record<string, RefObject<THREE.Object3D | null>>>;

const modelUrl = (name: string) => `/models/${name}.glb`;

/**
 * Floor guardians only appear on their own floor, hidden in the fog until the
 * lair is found: they load when that floor starts. Everything else is fetched
 * as soon as this module loads (while the player is still in the lobby).
 */
const ON_DEMAND = new Set(['knight', 'spider', 'golem', 'wyrm', 'lich']);
for (const name of SHIPPED_MODELS) if (!ON_DEMAND.has(name)) useGLTF.preload(modelUrl(name));

/**
 * Once per loaded file: shadows on, and the `glow*` materials (eyes, runes,
 * gems) turned into unlit HDR ones like the procedural glows, so they bloom.
 * The flag lives on the cached scene itself, so a hot reload never converts
 * a material twice.
 */
function prepare(scene: THREE.Object3D) {
  if (scene.userData.sdPrepared) return;
  scene.userData.sdPrepared = true;
  const glows = new Map<THREE.Material, THREE.MeshBasicMaterial>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat.isMeshStandardMaterial || !mat.name.startsWith('glow')) return;
    let unlit = glows.get(mat);
    if (!unlit) {
      unlit = new THREE.MeshBasicMaterial({ name: mat.name, color: mat.emissive.clone().multiplyScalar(mat.emissiveIntensity), toneMapped: false });
      glows.set(mat, unlit);
    }
    mesh.material = unlit;
  });
}

type MutableRef = { current: THREE.Object3D | null };

/** One instance of a Blender model, with its joints handed to the rig's refs. */
export function GlbRig({ name, joints, variants }: { name: string; joints?: Joints; variants?: Variants }) {
  const { scene } = useGLTF(modelUrl(name));
  const object = useMemo(() => {
    prepare(scene);
    const copy = scene.clone(true);
    if (variants) applyVariants(copy, variants);
    return copy;
  }, [scene, variants]);
  useLayoutEffect(() => {
    if (!joints) return;
    const refs = Object.entries(joints) as [string, MutableRef][];
    for (const [key, ref] of refs) ref.current = object.getObjectByName(key) ?? null;
    return () => {
      for (const [, ref] of refs) ref.current = null;
    };
  }, [object, joints]);
  return <primitive object={object} />;
}

/** The Blender model `name` when this build ships it, else the procedural `children`. */
export function ModelOr({ name, joints, variants, children }: { name: string; joints?: Joints; variants?: Variants; children: ReactNode }) {
  return hasModel(name) ? <GlbRig name={name} joints={joints} variants={variants} /> : <>{children}</>;
}
