import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import type { PerspectiveCamera } from 'three';
import { shake } from '../../store/fxStore';
import { getPrefs } from '../../store/playPrefs';

/** Screen pixels the view moves at full strength. */
const SHAKE_PX = 14;

/**
 * Shakes the picture by sliding the camera's view window, not the camera: the
 * orbit controls and the follow rig never see it, so nothing drifts. Off when
 * the player turns screen motion off (the default if the system asks for it).
 */
export function CameraShake() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);

  useEffect(() => () => camera.clearViewOffset(), [camera]);

  useFrame(() => {
    const now = performance.now();
    const level = getPrefs().motion ? shake.level(now) : 0;
    if (level < 0.002) {
      if (camera.view?.enabled) camera.clearViewOffset();
      return;
    }
    const t = now / 1000;
    const px = SHAKE_PX * level;
    const dx = (Math.sin(t * 71) + 0.5 * Math.sin(t * 113)) * (px / 1.5);
    const dy = (Math.cos(t * 83) + 0.5 * Math.sin(t * 59)) * (px / 1.5);
    camera.setViewOffset(size.width, size.height, dx, dy, size.width, size.height);
  });
  return null;
}
