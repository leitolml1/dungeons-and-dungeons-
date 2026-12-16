// The game's palette and fonts (frontend/src/index.css), so the video looks like the game.
import { loadFont as loadCinzel } from '@remotion/google-fonts/Cinzel';
import { loadFont as loadDeco } from '@remotion/google-fonts/CinzelDecorative';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import type { CSSProperties } from 'react';

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
/** Frames two scenes overlap in a cross-fade. */
export const TRANSITION = 12;

export const color = {
  gold50: '#fff8e6',
  gold100: '#fbecc4',
  gold200: '#f6dc9a',
  gold300: '#f0cd7c',
  gold400: '#e2b154',
  gold500: '#c8923a',
  gold700: '#7a5520',
  obsidian700: '#1a1d2b',
  obsidian800: '#11131d',
  obsidian900: '#090a11',
  arcane300: '#8ef0ff',
  arcane400: '#5ee0f5',
  blood: '#e0524a',
  ink: '#f4efe4',
};

export const font = {
  display: loadCinzel('normal', { weights: ['700', '900'], subsets: ['latin', 'latin-ext'] }).fontFamily,
  deco: loadDeco('normal', { weights: ['900'], subsets: ['latin'] }).fontFamily,
  sans: loadInter('normal', { weights: ['500', '700'], subsets: ['latin', 'latin-ext'] }).fontFamily,
};

/** A dark glass panel, as in the game's menus. */
export const panel: CSSProperties = {
  background: 'linear-gradient(180deg, rgba(26,29,43,0.92), rgba(9,10,17,0.94))',
  border: `2px solid ${color.gold700}`,
  borderRadius: 22,
  boxShadow: '0 30px 80px -30px rgba(0,0,0,0.9), inset 0 1px 0 rgba(255,255,255,0.06)',
};
