import { lazy, Suspense, useEffect } from 'react';
import { useGameAudio } from './audio/useGameAudio';
import { FloorTransition } from './components/ui/FloorTransition';
import { HowToPlay } from './components/ui/HowToPlay';
import { HUD } from './components/ui/HUD';
import { Tutorial } from './components/ui/Tutorial';
import { BusyOverlay, LobbyModal } from './components/ui/LobbyModal';
import { VictoryModal } from './components/ui/VictoryModal';
import { tr } from './core/i18n';
import { openGuide, shouldOpenGuide } from './store/guide';
import { useGameStore } from './store/useGameStore';

const loadScene = () => import('./components/3d/GameScene');
/** Stellar SDK + PeerJS: kept out of the first download, warmed up once the menu is idle. */
const loadChain = () => import('./stellar/chain');
const GameScene = lazy(loadScene);
/** Dev-only model gallery (`/?gallery`): never part of a production build. */
const ModelGallery = import.meta.env.DEV && new URLSearchParams(window.location.search).has('gallery') ? lazy(() => import('./dev/ModelGallery')) : null;

function SceneLoading() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[#020306]">
      <p className="animate-pulse font-display text-sm tracking-[0.3em] text-slate-400 uppercase">{tr('Cargando mazmorra…', 'Loading dungeon…')}</p>
    </div>
  );
}

export default function App() {
  const screen = useGameStore((s) => s.screen);
  useGameAudio();
  // An invite link (`?room=7`) opens straight on that room's stake and seats.
  useEffect(() => {
    const room = new URLSearchParams(window.location.search).get('room');
    if (!room || !/^\d+$/.test(room)) return;
    const { set, previewMatch } = useGameStore.getState();
    set({ mode: 'p2p' });
    void previewMatch(room);
  }, []);
  // A first visit opens the "How to play" guide (never over an invite link).
  useEffect(() => {
    if (shouldOpenGuide(window.location.search)) openGuide();
  }, []);
  // Fetch the 3D and blockchain chunks while the player is still picking a hero,
  // so the match (and the first wallet click) open at once.
  useEffect(() => {
    const scene = window.setTimeout(() => void loadScene(), 1200);
    const chain = window.setTimeout(() => void loadChain(), 2500);
    return () => {
      window.clearTimeout(scene);
      window.clearTimeout(chain);
    };
  }, []);
  if (ModelGallery) {
    return (
      <Suspense fallback={<SceneLoading />}>
        <ModelGallery />
      </Suspense>
    );
  }
  return (
    <>
      {screen === 'game' && (
        <Suspense fallback={<SceneLoading />}>
          <GameScene />
        </Suspense>
      )}
      {screen === 'game' && <HUD />}
      {screen === 'game' && <Tutorial />}
      {screen === 'game' && <FloorTransition />}
      <LobbyModal />
      <VictoryModal />
      <BusyOverlay />
      <HowToPlay />
    </>
  );
}
