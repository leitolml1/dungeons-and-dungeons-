/**
 * Lightweight 3D→DOM overlay. DOM labels (names, floating numbers) live in a
 * normal React tree above the canvas; a single `useFrame` projects their 3D
 * anchors to screen space and moves them with `transform` (no re-renders).
 */
import { tr } from '../../core/i18n';
import { useLang } from '../ui/useLang';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { CLASSES } from '../../core/classes';
import { tileToWorld, useFx } from '../../store/fxStore';
import { useGameStore } from '../../store/useGameStore';

const objects = new Map<string, { obj: RefObject<THREE.Object3D | null>; y: number }>();
const points = new Map<string, THREE.Vector3>();
const elements = new Map<string, HTMLElement>();

/** Anchor a DOM label to a moving 3D object. */
export function useOverlayAnchor(id: string, obj: RefObject<THREE.Object3D | null>, y: number) {
  useEffect(() => {
    objects.set(id, { obj, y });
    return () => {
      objects.delete(id);
    };
  }, [id, obj, y]);
}

/** The 3D object behind an anchor (used by the camera to follow heroes). */
export const anchorObject = (id: string) => objects.get(id)?.obj.current ?? null;

const bindEl = (id: string) => (el: HTMLElement | null) => {
  if (el) elements.set(id, el);
  else elements.delete(id);
};

function isShown(o: THREE.Object3D): boolean {
  for (let cur: THREE.Object3D | null = o; cur; cur = cur.parent) if (!cur.visible) return false;
  return true;
}

/** Mounted inside the <Canvas>: projects every anchor once per frame. */
export function OverlayProjector() {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => {
    for (const [id, el] of elements) {
      const anchor = objects.get(id);
      let shown = true;
      if (anchor?.obj.current) {
        anchor.obj.current.getWorldPosition(v.current);
        v.current.y += anchor.y;
        shown = isShown(anchor.obj.current);
      } else {
        const p = points.get(id);
        if (!p) {
          el.style.display = 'none';
          continue;
        }
        v.current.copy(p);
      }
      v.current.project(camera);
      if (!shown || v.current.z > 1) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = '';
      const x = ((v.current.x + 1) / 2) * size.width;
      const y = ((1 - v.current.y) / 2) * size.height;
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    }
  });
  return null;
}

/** Rendered outside the <Canvas>, on top of it. */
export function OverlayLayer() {
  useLang();
  const players = useGameStore((s) => s.game?.players);
  const localSeats = useGameStore((s) => s.localSeats);
  const floaters = useFx((s) => s.floaters);

  for (const f of floaters) {
    const id = `fl:${f.id}`;
    if (!points.has(id)) points.set(id, new THREE.Vector3(...tileToWorld(f.pos, 1.5)));
  }
  useEffect(() => {
    const live = new Set(floaters.map((f) => `fl:${f.id}`));
    for (const id of points.keys()) if (id.startsWith('fl:') && !live.has(id)) points.delete(id);
  }, [floaters]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      {players?.map((p) => {
        const mine = localSeats.includes(p.idx);
        return (
          <div key={p.id} ref={bindEl(`label:${p.id}`)} className="absolute left-0 top-0" style={{ display: 'none' }}>
            <div
              className={`whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold shadow ${mine ? 'bg-sky-500/85 text-white' : 'bg-black/65 text-slate-200'}`}
              style={mine ? undefined : { boxShadow: `inset 0 0 0 1px ${CLASSES[p.classId].color}66` }}
            >
              {mine ? '★ ' : ''}
              {p.name} · {tr('Nv', 'Lv')}{p.level}
            </div>
          </div>
        );
      })}
      {floaters.map((f) => (
        <div key={f.id} ref={bindEl(`fl:${f.id}`)} className="absolute left-0 top-0" style={{ display: 'none' }}>
          <div className={`floater ${f.big ? 'floater-big' : ''}`} style={{ color: f.color }}>
            {f.text}
          </div>
        </div>
      ))}
    </div>
  );
}
