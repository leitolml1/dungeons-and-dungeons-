/**
 * Small card next to the mouse while it rests on the board: the damage a blow
 * will deal before clicking, and a warning when the hovered destination is in
 * reach of the monsters or the walk crosses a trap.
 */
import type { ReactNode } from 'react';
import { CLASSES, enemyName, SCORE } from '../../core/classes';
import { abilityOptions, attackTargets, occupantAt, reachableTiles, samePos } from '../../core/combatEngine';
import { idx } from '../../core/dungeonGen';
import { blowForecast, type BlowForecast } from '../../core/forecast';
import { tr } from '../../core/i18n';
import type { EnemyState, GameState, Vec2 } from '../../core/types';
import { useHover } from '../../store/fxStore';
import { useGameStore } from '../../store/useGameStore';
import { dangerFor, useBoardReady } from '../3d/interaction';
import { useLang } from './useLang';

/** Mage class id: its ability (Nova) is a targeted blow that ignores defence. */
const MAGE = 1;
const NOVA_MULT = 1;

interface Line {
  text: string;
  color: string;
  strong?: boolean;
}

function blowLines(f: BlowForecast, icon: string): Line[] {
  const lines: Line[] = [{ text: tr(`${icon} Daño ${f.min}–${f.max} · crítico ${f.critMax}`, `${icon} Damage ${f.min}–${f.max} · crit ${f.critMax}`), color: '#fde68a' }];
  if (f.kill === 'sure') lines.push({ text: tr('☠ Lo derrotas', '☠ It goes down'), color: '#4ade80', strong: true });
  else if (f.kill === 'maybe') lines.push({ text: tr('🎲 Puede caer con un buen golpe', '🎲 A lucky blow can finish it'), color: '#facc15' });
  return lines;
}

function enemyCard(g: GameState, e: EnemyState, ready: boolean, abilityMode: boolean): { title: string; lines: Line[] } {
  const title = `${enemyName(e.kind, e.role)} · ${e.hp}/${e.maxHp} HP`;
  if (!ready) return { title, lines: [] };
  const me = g.current;
  if (abilityMode) {
    const nova = g.players[me].classId === MAGE && abilityOptions(g, me).enemies.some((x) => x.id === e.id);
    return { title, lines: nova ? blowLines(blowForecast(g, me, e, true, NOVA_MULT), `✦ ${CLASSES[MAGE].ability.name}:`) : [] };
  }
  if (attackTargets(g, me).some((x) => x.id === e.id)) return { title, lines: blowLines(blowForecast(g, me, e), '⚔') };
  return { title, lines: [{ text: tr('Fuera de alcance', 'Out of reach'), color: '#94a3b8' }] };
}

/** Warnings for standing on `to` at the end of the turn (and for the traps on the way there). */
function destinationLines(g: GameState, to: Vec2, traps: number): Line[] {
  const me = g.current;
  const lines: Line[] = [];
  if (traps > 0) {
    lines.push({
      text: tr(`⚠ Pisas ${traps} trampa${traps > 1 ? 's' : ''}: −${traps * SCORE.trapDamage} HP`, `⚠ You step on ${traps} trap${traps > 1 ? 's' : ''}: −${traps * SCORE.trapDamage} HP`),
      color: '#fda4af',
    });
  }
  const d = dangerFor(g, me);
  const k = idx(to.x, to.y);
  const hits = d.hits[k];
  if (!hits) return lines;
  lines.push({
    text: tr(
      `⚠ Te alcanza${hits > 1 ? 'n' : ''} ${hits} monstruo${hits > 1 ? 's' : ''} · hasta −${d.dmg[k]} HP`,
      `⚠ ${hits} monster${hits > 1 ? 's' : ''} can reach you · up to −${d.dmg[k]} HP`,
    ),
    color: '#fda4af',
  });
  if (d.dmg[k] + traps * SCORE.trapDamage >= g.players[me].hp) {
    lines.push({ text: tr('☠ ¡Aquí pueden derrotarte!', '☠ You could fall here!'), color: '#f43f5e', strong: true });
  }
  return lines;
}

function cardFor(g: GameState, tile: Vec2, ready: boolean, abilityMode: boolean): { title?: string; lines: Line[] } | null {
  const occ = occupantAt(g, tile.x, tile.y);
  if (occ?.kind === 'enemy') return enemyCard(g, occ.enemy, ready, abilityMode);
  if (!ready) return null;
  if (abilityMode) {
    // The Rogue's Shadow Step: same warning for the landing tile.
    const landing = abilityOptions(g, g.current).tiles.some((t) => samePos(t, tile));
    return landing ? { lines: destinationLines(g, tile, 0) } : null;
  }
  const reach = reachableTiles(g, g.current).get(idx(tile.x, tile.y));
  return reach ? { lines: destinationLines(g, reach.pos, reach.traps) } : null;
}

function Card({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const flipX = x > window.innerWidth - 280;
  const flipY = y > window.innerHeight - 160;
  return (
    <div
      className="pointer-events-none fixed left-0 top-0 z-[15] max-w-64 rounded-lg border border-gold-700/50 bg-obsidian-900/95 px-2.5 py-1.5 text-[11.5px] leading-snug shadow-2xl shadow-black"
      style={{ transform: `translate(${x}px, ${y}px) translate(${flipX ? 'calc(-100% - 14px)' : '16px'}, ${flipY ? 'calc(-100% - 12px)' : '18px'})` }}
    >
      {children}
    </div>
  );
}

export function BoardTooltip() {
  useLang();
  const { tile, x, y } = useHover();
  const g = useGameStore((s) => s.game);
  const view = useGameStore((s) => s.view);
  const uiAction = useGameStore((s) => s.uiAction);
  const ready = useBoardReady();
  if (!g || view || !tile || g.phase !== 'playing') return null;
  const card = cardFor(g, tile, ready, uiAction === 'ability');
  if (!card || (!card.title && !card.lines.length)) return null;
  return (
    <Card x={x} y={y}>
      {card.title && <div className="font-display text-[12.5px] font-bold text-gold-100">{card.title}</div>}
      {card.lines.map((l) => (
        <div key={l.text} className={l.strong ? 'font-bold' : ''} style={{ color: l.color }}>
          {l.text}
        </div>
      ))}
    </Card>
  );
}
