/**
 * Fog of war (presentation only — the engine is fully deterministic and every
 * client knows the whole floor; the fog is a UI layer like a roguelike map).
 *
 * A tile is visible when its room has been explored by any player — the
 * guardian's lair included: it has to be found. Doorways are visible when
 * they touch a visible room.
 */
import { idx, inBounds } from '../../core/dungeonGen';
import { BOARD_SIZE, type GameState } from '../../core/types';

export function roomVisible(g: GameState, room: number): boolean {
  return !!g.explored[room];
}

/** Per-tile visibility mask (1 = visible floor/door, 0 = hidden or wall). */
export function visibilityMask(g: GameState): Uint8Array {
  const N = BOARD_SIZE * BOARD_SIZE;
  const out = new Uint8Array(N);
  const { tiles, roomOf } = g.map;
  for (let i = 0; i < N; i++) if (tiles[i] !== 'wall' && roomOf[i] >= 0 && roomVisible(g, roomOf[i])) out[i] = 1;
  for (const d of g.map.doors) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = d.x + dx;
      const y = d.y + dy;
      if (inBounds(x, y) && out[idx(x, y)] && g.map.roomOf[idx(x, y)] >= 0) out[idx(d.x, d.y)] = 1;
    }
  }
  return out;
}

export const tileVisible = (g: GameState, x: number, y: number, mask = visibilityMask(g)) => !!mask[idx(x, y)];
