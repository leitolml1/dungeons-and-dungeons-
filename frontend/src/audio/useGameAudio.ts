import { useEffect } from 'react';
import { useGameStore } from '../store/useGameStore';
import { setMusic, type MusicTheme } from './music';
import { toggleMute } from './settings';
import { playSfx } from './sfx';

const isTyping = (el: EventTarget | null) => {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
};

/**
 * App-level audio wiring: the ambience follows the floor on screen, every
 * button clicks, and M toggles the sound. Mounted once, in <App>.
 */
export function useGameAudio(): void {
  const theme = useGameStore((s): MusicTheme => (s.screen === 'game' ? ((s.view ?? s.game)?.map.theme ?? 'menu') : 'menu'));

  useEffect(() => setMusic(theme), [theme]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest?.('button');
      if (btn && !btn.disabled) playSfx('click');
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target)) toggleMute();
    };
    window.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}
