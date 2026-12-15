import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import type { Vec2 } from '../../core/types';
import { animNow, animRate } from '../../store/animClock';
import { anim, tileToWorld, type MoveStep } from '../../store/fxStore';

const LUNGE_MS = 260;
const HIT_MS = 260;
const DEATH_MS = 520;

export interface MotionFrame {
  /** 0..1 hop phase while walking (0 when idle). */
  hop: number;
  /** remaining hit flash 0..1 */
  hit: number;
  /** 1 alive → 0 dead */
  life: number;
  walking: boolean;
  /** 0..1 attack swing phase (0 when not attacking). */
  lunge: number;
  /** seconds since mount, for idle loops */
  time: number;
}

/**
 * Drives an entity group along the animation queue (walk / teleport), plus
 * lunge, hit-shake and death shrink. Falls back to easing toward the
 * authoritative tile when no animation is queued.
 */
export function useEntityMotion(id: string, target: Vec2, offset: Vec2 = { x: 0, y: 0 }) {
  const group = useRef<THREE.Group>(null);
  const pos = useRef(new THREE.Vector3(...tileToWorld({ x: target.x + offset.x, y: target.y + offset.y })));
  const stepFrom = useRef(new WeakMap<MoveStep, THREE.Vector3>());
  const facing = useRef(0);
  const frame = useRef<MotionFrame>({ hop: 0, hit: 0, life: 1, walking: false, lunge: 0, time: 0 });
  const tmp = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    // Animation time: it stops in a hit-stop and crawls in slow motion.
    const now = animNow();
    const f = frame.current;
    f.hop = 0;
    f.walking = false;
    f.lunge = 0;
    f.time += delta * animRate();
    const toWorld = (p: Vec2) => tmp.current.set(...tileToWorld({ x: p.x + offset.x, y: p.y + offset.y }));

    const q = anim.moves.get(id);
    if (q && q.length) {
      const step = q[0];
      if (now >= step.startAt) {
        if (step.teleport) {
          pos.current.copy(toWorld(step.path[step.path.length - 1]));
          q.shift();
        } else {
          if (!stepFrom.current.has(step)) stepFrom.current.set(step, pos.current.clone());
          const elapsed = (now - step.startAt) / step.stepMs;
          const i = Math.floor(elapsed);
          if (i >= step.path.length) {
            pos.current.copy(toWorld(step.path[step.path.length - 1]));
            q.shift();
          } else {
            const from = i === 0 ? stepFrom.current.get(step)!.clone() : toWorld(step.path[i - 1]).clone();
            const to = toWorld(step.path[i]).clone();
            const t = elapsed - i;
            pos.current.lerpVectors(from, to, t);
            f.hop = Math.sin(t * Math.PI);
            f.walking = true;
            const dx = to.x - from.x;
            const dz = to.z - from.z;
            if (dx || dz) facing.current = Math.atan2(dx, dz);
          }
        }
      }
      if (!q.length) anim.moves.delete(id);
    } else {
      const before = pos.current.clone();
      pos.current.lerp(toWorld(target), 0.25);
      if (before.distanceToSquared(pos.current) > 1e-5) f.walking = true;
    }

    g.position.copy(pos.current);
    g.position.y += f.hop * 0.18;

    const lunge = anim.lunges.get(id);
    if (lunge) {
      const t = (now - lunge.at) / LUNGE_MS;
      if (t >= 1) anim.lunges.delete(id);
      else if (t >= 0) {
        const len = Math.hypot(lunge.dir.x, lunge.dir.y) || 1;
        const k = Math.sin(t * Math.PI) * 0.32;
        f.lunge = t;
        g.position.x += (lunge.dir.x / len) * k;
        g.position.z += (lunge.dir.y / len) * k;
        facing.current = Math.atan2(lunge.dir.x, lunge.dir.y);
      }
    }

    const hitAt = anim.hits.get(id);
    f.hit = hitAt ? Math.max(0, 1 - (now - hitAt) / HIT_MS) : 0;
    if (f.hit > 0) g.position.x += Math.sin(now * 0.09) * 0.05 * f.hit;

    const deathAt = anim.deaths.get(id);
    f.life = deathAt ? Math.max(0, 1 - (now - deathAt) / DEATH_MS) : 1;
    g.scale.setScalar(0.001 + f.life);
    g.visible = f.life > 0.01;

    // smooth turn
    const cur = g.rotation.y;
    let d = facing.current - cur;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    g.rotation.y = cur + d * 0.25;
  });

  return { group, frame };
}
