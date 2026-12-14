/**
 * Look of each floor theme: board colours, lights, fog and the props that
 * are scattered over its rooms.
 */
import * as THREE from 'three';
import type { ThemeId } from '../../core/types';

type HDR = [number, number, number];

export interface ScenePalette {
  /** Clear colour + distance fog. */
  bg: string;
  rockDeep: string;
  wallA: string;
  wallB: string;
  capLit: string;
  floorA: string;
  floorB: string;
  start: string;
  treasure: string;
  elite: string;
  boss: string;
  door: string;
  doorBoss: string;
  fog: string;
  plinth: string;
  plinthBase: string;
  boulder: [string, string, string];
  ambient: string;
  hemiSky: string;
  hemiGround: string;
  sun: string;
  /** Arena runes, guardian doors. */
  accent: HDR;
  /** Arena brazier flames + the one point light of the floor. */
  flame: HDR;
  light: string;
  /** Floating dust / embers. */
  dust: string;
  /** Props scattered over monster rooms. */
  scatter: 'bones' | 'mushrooms' | 'embers' | 'crystals' | 'candles';
}

export const PALETTES: Record<ThemeId, ScenePalette> = {
  crypt: {
    bg: '#0b0e17',
    rockDeep: '#0d1019',
    wallA: '#3c4161',
    wallB: '#343955',
    capLit: '#4b5175',
    floorA: '#2c3150',
    floorB: '#252a45',
    start: '#263a63',
    treasure: '#4a3a1f',
    elite: '#43233a',
    boss: '#1d2a4a',
    door: '#5a3d26',
    doorBoss: '#1e2b55',
    fog: '#090b12',
    plinth: '#151a2c',
    plinthBase: '#0f1322',
    boulder: ['#4b5073', '#565c82', '#3f4463'],
    ambient: '#8b9ad0',
    hemiSky: '#8090c8',
    hemiGround: '#141022',
    sun: '#c7d2fe',
    accent: [0.6, 1.5, 4],
    flame: [0.8, 1.7, 4],
    light: '#7aa2ff',
    dust: '#fcd9a8',
    scatter: 'bones',
  },
  moss: {
    bg: '#08110d',
    rockDeep: '#0a120e',
    wallA: '#34503f',
    wallB: '#2d4638',
    capLit: '#446a52',
    floorA: '#263d31',
    floorB: '#20352a',
    start: '#24445a',
    treasure: '#4a3f1f',
    elite: '#4a2a2a',
    boss: '#1c3a26',
    door: '#5a4526',
    doorBoss: '#1f4a2c',
    fog: '#060c09',
    plinth: '#122019',
    plinthBase: '#0b1510',
    boulder: ['#46604e', '#52705b', '#3b5243'],
    ambient: '#8fc4a2',
    hemiSky: '#86c49a',
    hemiGround: '#0c1a10',
    sun: '#d1fae5',
    accent: [0.5, 3, 1],
    flame: [0.6, 3.2, 1.2],
    light: '#6dffa0',
    dust: '#bbf7d0',
    scatter: 'mushrooms',
  },
  forge: {
    bg: '#120a08',
    rockDeep: '#130b09',
    wallA: '#4d3029',
    wallB: '#442a24',
    capLit: '#5e3b31',
    floorA: '#3a2622',
    floorB: '#33211d',
    start: '#2e3550',
    treasure: '#54401c',
    elite: '#542320',
    boss: '#3d1a12',
    door: '#5c3a22',
    doorBoss: '#5c1f10',
    fog: '#0d0706',
    plinth: '#20120e',
    plinthBase: '#170c09',
    boulder: ['#5a3f36', '#664a40', '#4a332c'],
    ambient: '#d0a08b',
    hemiSky: '#c8907a',
    hemiGround: '#1a0c08',
    sun: '#fed7aa',
    accent: [4, 1.3, 0.2],
    flame: [4, 1.4, 0.25],
    light: '#ff7a3d',
    dust: '#ffb38a',
    scatter: 'embers',
  },
  frost: {
    bg: '#071019',
    rockDeep: '#09121b',
    wallA: '#3d5673',
    wallB: '#354c66',
    capLit: '#5d7d9c',
    floorA: '#2c4058',
    floorB: '#26394f',
    start: '#2a3f6b',
    treasure: '#4a4224',
    elite: '#3b2f55',
    boss: '#1b3a55',
    door: '#4f4a52',
    doorBoss: '#1d4766',
    fog: '#060d14',
    plinth: '#13202d',
    plinthBase: '#0d1721',
    boulder: ['#6b88a6', '#7e9bb8', '#58738f'],
    ambient: '#9fc0e0',
    hemiSky: '#a5c8ee',
    hemiGround: '#0a1420',
    sun: '#e0f2fe',
    accent: [1.2, 3.2, 4],
    flame: [1.3, 3.4, 4],
    light: '#7dd3fc',
    dust: '#e0f2fe',
    scatter: 'crystals',
  },
  throne: {
    bg: '#0c0a17',
    rockDeep: '#0e0c19',
    wallA: '#3e3561',
    wallB: '#362f56',
    capLit: '#4f4578',
    floorA: '#2e2950',
    floorB: '#282447',
    start: '#263a63',
    treasure: '#4a3a1f',
    elite: '#4a2340',
    boss: '#2d1d40',
    door: '#5a3d26',
    doorBoss: '#3b1d4f',
    fog: '#09080f',
    plinth: '#17142c',
    plinthBase: '#100e22',
    boulder: ['#4f4a73', '#5b5682', '#433f63'],
    ambient: '#9b8bd0',
    hemiSky: '#8a80c8',
    hemiGround: '#140f22',
    sun: '#ddd6fe',
    accent: [1.6, 0.5, 2.6],
    flame: [2.2, 0.7, 4],
    light: '#b77cff',
    dust: '#e9d5ff',
    scatter: 'candles',
  },
};

/** THREE.Color cache so palettes are parsed once. */
const cache = new Map<string, THREE.Color>();
export function col(hex: string): THREE.Color {
  let c = cache.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    cache.set(hex, c);
  }
  return c;
}
