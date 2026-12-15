import { BoardTooltip } from '../ui/BoardTooltip';
import { ScreenFx } from '../ui/ScreenFx';
import { DungeonScene } from './DungeonScene';
import { OverlayLayer } from './overlay';

/**
 * Everything that needs three.js. App loads this as its own chunk, so the lobby
 * opens without downloading the 3D engine first.
 */
export default function GameScene() {
  return (
    <>
      <div className="fixed inset-0">
        <DungeonScene />
      </div>
      <OverlayLayer />
      <ScreenFx />
      <BoardTooltip />
    </>
  );
}
