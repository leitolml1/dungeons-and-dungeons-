import {
  abilityOptions,
  adjacentChests,
  attackTargets,
  enemyTiles,
  occupantAt,
  reachableTiles,
  samePos,
} from '../../core/combatEngine';
import { idx } from '../../core/dungeonGen';
import type { GameState, Vec2 } from '../../core/types';
import { useGameStore } from '../../store/useGameStore';

/** True when this client may act right now (its seat + no animation running). */
export function canAct(): boolean {
  const s = useGameStore.getState();
  return !!s.game && s.game.phase === 'playing' && s.localSeats.includes(s.game.current) && performance.now() >= s.animUntil - 150;
}

/** Single entry point for clicks on tiles, monsters and chests. */
export function handleBoardClick(pos: Vec2) {
  const s = useGameStore.getState();
  const g = s.game;
  if (!g || !canAct()) return;
  const me = g.current;
  const occ = occupantAt(g, pos.x, pos.y);

  if (s.uiAction === 'ability') {
    const opts = abilityOptions(g, me);
    if (occ?.kind === 'enemy' && opts.enemies.some((e) => e.id === occ.enemy.id)) {
      s.dispatch({ type: 'ability', target: occ.enemy.id });
    } else if (opts.tiles.some((t) => samePos(t, pos))) {
      s.dispatch({ type: 'ability', to: pos });
    } else {
      s.set({ uiAction: 'move' });
    }
    return;
  }

  if (occ?.kind === 'enemy') {
    if (attackTargets(g, me).some((e) => e.id === occ.enemy.id)) s.dispatch({ type: 'attack', target: occ.enemy.id });
    return;
  }
  if (occ?.kind === 'chest') {
    if (adjacentChests(g, g.players[me].pos).some((c) => c.id === occ.chest.id)) s.dispatch({ type: 'open', chest: occ.chest.id });
    return;
  }
  if (reachableTiles(g, me).has(idx(pos.x, pos.y))) s.dispatch({ type: 'move', to: pos });
}

export interface Highlights {
  move: Vec2[];
  attack: Vec2[];
  ability: Vec2[];
  loot: Vec2[];
}

const EMPTY: Highlights = { move: [], attack: [], ability: [], loot: [] };

export function computeHighlights(g: GameState | null, active: boolean, abilityMode: boolean): Highlights {
  if (!g || !active || g.phase !== 'playing') return EMPTY;
  const me = g.current;
  const p = g.players[me];
  if (p.dead) return EMPTY;
  if (abilityMode) {
    const o = abilityOptions(g, me);
    return {
      ...EMPTY,
      ability: [...o.tiles, ...o.enemies.flatMap(enemyTiles)],
    };
  }
  if (p.ap < 1) return EMPTY;
  return {
    move: [...reachableTiles(g, me).values()].map((r) => r.pos),
    attack: attackTargets(g, me).flatMap(enemyTiles),
    ability: [],
    loot: adjacentChests(g, p.pos).map((c) => c.pos),
  };
}
