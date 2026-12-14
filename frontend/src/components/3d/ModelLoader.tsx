/**
 * Optional .glb support (KayKit / Quaternius packs). If `/models/<name>.glb`
 * exists it replaces the procedural mesh; otherwise the procedural fallback
 * is rendered, so the game always looks complete.
 */
import { useGLTF } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

const availability = new Map<string, Promise<boolean>>();

function checkModel(name: string): Promise<boolean> {
  if (!availability.has(name)) {
    availability.set(
      name,
      fetch(`/models/${name}.glb`, { method: 'HEAD' })
        .then((r) => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html'))
        .catch(() => false),
    );
  }
  return availability.get(name)!;
}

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
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let alive = true;
    checkModel(name).then((ok) => alive && setAvailable(ok));
    return () => {
      alive = false;
    };
  }, [name]);
  if (!available) return <>{children}</>;
  return (
    <Suspense fallback={children}>
      <GlbModel name={name} height={height} />
    </Suspense>
  );
}
