// Small animation helpers shared by the drawn scenes.
import { interpolate, spring } from 'remotion';
import { FPS } from '../theme.ts';

/** 0 → 1 with a soft spring, starting at frame `at`. */
export const rise = (frame: number, at: number, durationInFrames = 18) =>
  spring({ frame: frame - at, fps: FPS, durationInFrames, config: { damping: 200 } });

/** 0 → 1 linearly between two frames, clamped. */
export const ramp = (frame: number, from: number, to: number) => interpolate(frame, [from, to], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
