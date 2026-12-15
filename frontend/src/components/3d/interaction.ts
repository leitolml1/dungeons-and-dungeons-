import {
  abilityOptions,
  adjacentChests,
  attackTargets,
  enemyTiles,
  occupantAt,
  reachableTiles,
  samePos,
} from '../../core/combatEngine';
import { useEffect, useState } from 'react';
import { idx } from '../../core/dungeonGen';
import { dangerMap, type DangerMap } from '../../core/forecast';
import type { EnemyState, GameState, Vec2 } from '../../core/types';
import { useGameStore, useMyTurn } from '../../store/useGameStore';
import { visibilityMask } from './visibility';

/** Input opens this long before the last animation ends. */
const INPUT_LEAD_MS = 150;

/** True when this client may act right now (its seat + no animation running). */
export function canAct(): boolean {
  const s = useGameStore.getState();
  return !!s.game && s.game.phase === 'playing' && s.localSeats.includes(s.game.current) && performance.now() >= s.animUntil - INPUT_LEAD_MS;
}

/** Same as `canAct`, as a hook: re-renders when the running animation ends. */
export function useBoardReady(): boolean {
  const view = useGameStore((s) => s.view);
  const animUntil = useGameStore((s) => s.animUntil);
  const myTurn = useMyTurn();
  const [, force] = useState(0);
  useEffect(() => {
    const wait = animUntil - INPUT_LEAD_MS - performance.now();
    if (wait <= 0) return;
    const tm = setTimeout(() => force((n) => n + 1), wait + 20);
    return () => clearTimeout(tm);
  }, [animUntil]);
  return myTurn !== null && !view && performance.now() >= animUntil - INPUT_LEAD_MS;
}

/** The hero the previews are about: the one acting here, else our first seat. */
export function previewSeat(g: GameState): number {
  const { localSeats } = useGameStore.getState();
  return localSeats.includes(g.current) ? g.current : (localSeats[0] ?? g.current);
}

const dangerCache = new WeakMap<GameState, { seat: number; map: DangerMap }>();

/** Danger tiles for `seat`, counting only monsters on tiles the party has seen (memoised per state). */
export function dangerFor(g: GameState, seat: number): DangerMap {
  const hit = dangerCache.get(g);
  if (hit && hit.seat === seat) return hit.map;
  const mask = visibilityMask(g);
  const seen = (e: EnemyState) => {
    for (let dy = 0; dy < e.size; dy++) for (let dx = 0; dx < e.size; dx++) if (mask[idx(e.pos.x + dx, e.pos.y + dy)]) return true;
    return false;
  };
  const map = dangerMap(g, seat, seen);
  dangerCache.set(g, { seat, map });
  return map;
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
