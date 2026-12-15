/**
 * Optional .glb support (KayKit / Quaternius packs). A model listed in
 * `modelList.ts` replaces the procedural mesh; every other name renders the
 * procedural fallback, so the game always looks complete.
 */
import { useGLTF } from '@react-three/drei';
import { Suspense, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { hasModel } from './modelList';

function GlbModel({ name, height }: { name: string; height: number }) {
  const { scene } = useGLTF(`/models/${name}.glb`);
  const object = useMemo(() => {
    const obj = cloneSkinned(scene);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const s = height / Math.max(size.y, 0.001);
    obj.scale.setScalar(s);
    obj.position.y = -box.min.y * s;
    obj.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return obj;
  }, [scene, height]);
  return <primitive object={object} />;
}

export function OptionalModel({ name, height, children }: { name: string; height: number; children: ReactNode }) {
  if (!hasModel(name)) return <>{children}</>;
  return (
    <Suspense fallback={children}>
      <GlbModel name={name} height={height} />
    </Suspense>
  );
}
