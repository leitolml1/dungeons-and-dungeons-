/** Constants and scratch objects shared by the board renderers. */
import * as THREE from 'three';
import { BOARD_SIZE } from '../../core/types';

/** Deterministic 0..1 noise per tile for subtle visual variety. */
export const noise = (x: number, y: number, k = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

export const N = BOARD_SIZE * BOARD_SIZE;
export const WALL_H = 0.85;
export const FOG_MS = 700;
export const DIR4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
export const noRaycast = () => null;

export const dummy = new THREE.Object3D();
export const tmpColor = new THREE.Color();
export const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
