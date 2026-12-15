/**
 * The "How to play" guide of the menu: a few slides, each with a short clip of
 * the real game (public/guide, recorded by scripts/record-guide-clips.ts).
 * It opens by itself on the first visit and is remembered once closed.
 */
import { create } from 'zustand';

export interface GuideSlide {
  id: 'turn' | 'monsters' | 'stairs' | 'lich' | 'pot';
  /** Looping gameplay clip in public/guide (`<clip>.webm` + `<clip>.jpg` poster). */
  clip?: string;
  /** Drawn in the page instead of a clip. */
  picture?: 'pot';
}

export const GUIDE_SLIDES: readonly GuideSlide[] = [
  { id: 'turn', clip: 'turn' },
  { id: 'monsters', clip: 'monsters' },
  { id: 'stairs', clip: 'stairs' },
  { id: 'lich', clip: 'lich' },
  { id: 'pot', picture: 'pot' },
];

const SEEN_KEY = 'stellar-dungeon:guide';

export function guideSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === 'seen';
  } catch {
    return false; // no storage (private mode): offer it again
  }
}

function rememberSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, 'seen');
  } catch {
    /* nothing to remember it in */
  }
}

/** First visit, and not someone following an invite link to a room. */
export const shouldOpenGuide = (search: string): boolean => !guideSeen() && !new URLSearchParams(search).has('room');

export const useGuide = create<{ open: boolean; slide: number }>(() => ({ open: false, slide: 0 }));

export const openGuide = (): void => useGuide.setState({ open: true, slide: 0 });

export function closeGuide(): void {
  rememberSeen();
  useGuide.setState({ open: false });
}

export function stepGuide(delta: number): void {
  const { slide } = useGuide.getState();
  useGuide.setState({ slide: Math.max(0, Math.min(GUIDE_SLIDES.length - 1, slide + delta)) });
}
