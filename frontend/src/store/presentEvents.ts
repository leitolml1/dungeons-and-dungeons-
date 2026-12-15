/**
 * Presentation of engine events: turns the list of `GameEvent`s produced by one
 * action into timed animations, floating numbers, sound effects and combat-log
 * lines. Pure presentation — it never touches the deterministic game state;
 * store updates go through the `PresentHooks` the store passes in.
 */
import { playSfx, ABILITY_SFX, type SfxName } from '../audio/sfx';
import { CLASSES, ENEMIES, ITEMS, THEMES, enemyName, itemName, type ItemCategory } from '../core/classes';
import { tr } from '../core/i18n';
import type { GameEvent, GameState, PickupOutcome, ThemeId } from '../core/types';
import { animNow, timeWarp } from './animClock';
import { anim, shake, STEP_MS, useFlash, useFx } from './fxStore';
import { timeScale } from './playPrefs';

/** Black-out + title card shown while the party goes downstairs. */
export interface FloorTransition {
  floor: number;
  floors: number;
  theme: ThemeId;
  by: string;
  at: number;
}

/** Store side effects the presenter needs (kept narrow so it stays testable). */
export interface PresentHooks {
  say: (text: string, color?: string) => void;
  showTransition: (t: FloorTransition) => void;
  /** Drops the lagging scene snapshot: the 3D view jumps to the new floor. */
  clearView: () => void;
  /** Ends the title card of `floor` (if it is still the one showing). */
  endTransition: (floor: number) => void;
  /** Is this seat played on this machine? (for the "your turn" chime) */
  isLocal: (seat: number) => boolean;
}

const PICKUP_SFX: Record<PickupOutcome, SfxName> = {
  stored: 'pickup',
  equipped: 'pickup',
  relic: 'relic',
  treasure: 'treasure',
  salvaged: 'salvage',
};

const nameOf = (s: GameState, id: string) => {
  const p = s.players.find((pl) => pl.id === id);
  if (p) return p.name;
  const e = s.enemies.find((en) => en.id === id);
  return e ? enemyName(e.kind, e.role) : id === 'trap' ? tr('Trampa', 'Trap') : id;
};

/** How long the screen stays black while the party goes downstairs. */
const FADE_OUT = 0.6;
export const TITLE_CARD = 1.1;

const BUFF_TEXT = {
  fury: { get text() { return tr('¡FURIA!', 'FURY!'); }, color: '#fb923c' },
  stone: { get text() { return tr('¡PIEL DE PIEDRA!', 'STONESKIN!'); }, color: '#cbd5e1' },
  haste: { text: '+2 AP', color: '#facc15' },
  frozen: { get text() { return tr('¡Congelado! −1 AP', 'Frozen! −1 AP'); }, color: '#67e8f9' },
};

const SKILL_FX = {
  sweep: { fx: 'whirl', color: '#93c5fd' },
  summon: { fx: 'chord', color: '#86efac' },
  eruption: { fx: 'slam', color: '#f97316' },
  frost: { fx: 'slam', color: '#67e8f9' },
  slam: { fx: 'slam', color: '#a855f7' },
} as const;

/** How hard a blow lands: ms the board freezes (hit-stop) and the camera kick, 0..1. */
interface Impact {
  stop: number;
  kick: number;
}

export const IMPACT = {
  crit: { stop: 60, kick: 0.45 },
  champion: { stop: 80, kick: 0.55 },
  guardian: { stop: 120, kick: 0.85 },
  bossSkill: { stop: 0, kick: 0.7 },
  bomb: { stop: 0, kick: 0.6 },
  heroDown: { stop: 90, kick: 0.8 },
} satisfies Record<string, Impact>;

/** The Lich King's fall: animations at `rate` for `ms`, and `hold` s more before the finale. */
export const FINALE = { rate: 0.25, ms: 1400, hold: 1.2 };

/** Camera kick when one of our heroes is struck: the bigger the bite of its HP, the harder. */
export const heroKick = (amount: number, maxHp: number) => Math.min(0.9, 0.25 + (1.5 * amount) / maxHp);

function land(i: Impact) {
  if (i.stop) timeWarp(0, i.stop);
  shake.kick(i.kick);
}

/** Why an item was turned into points instead of kept (combat log). */
const SALVAGE_REASON: Record<ItemCategory, () => string> = {
  consumable: () => tr('cinturón lleno', 'belt full'),
  relic: () => tr('ya tenía esa reliquia', 'already had that relic'),
  weapon: () => tr('ya tenía algo igual o mejor', 'already had equal or better'),
  armor: () => tr('ya tenía algo igual o mejor', 'already had equal or better'),
  treasure: () => tr('tesoro', 'treasure'),
};

/**
 * Turns engine events into timed animations, floaters and log lines. Returns
 * how long they take in ms. Beats shrink with the chosen game speed; the
 * floor title card keeps its length (its fade is timed in CSS).
 */
export function presentEvents(prev: GameState, next: GameState, events: GameEvent[], hooks: PresentHooks): number {
  const { say } = hooks;
  const fx = useFx.getState();
  // Walks are stamped on the animation clock, which a hit-stop can hold back.
  const now = animNow();
  const k = timeScale();
  const stepMs = STEP_MS * k;
  let t = 0;
  /** Gap before the next beat, in seconds at normal speed. */
  const wait = (s: number) => {
    t += s * k;
  };
  const at = (fn: () => void) => {
    const delay = t * 1000;
    if (delay <= 0) fn();
    else setTimeout(fn, delay);
  };
  const pColor = (idx: number) => CLASSES[next.players[idx].classId].color;

  for (const e of events) {
    switch (e.kind) {
      case 'move':
        anim.queueMove(e.who, e.path, now + t * 1000, false, stepMs);
        for (let i = 0; i < e.path.length; i++) playSfx('step', t + (i * stepMs) / 1000 + 0.04);
        t += (e.path.length * stepMs) / 1000;
        break;
      case 'teleport':
        anim.queueMove(e.who, [e.to], now + t * 1000, true);
        at(() => fx.addFx({ kind: 'shadow', pos: e.from, to: e.to }));
        wait(0.3);
        break;
      case 'attack': {
        const dir = { x: e.to.x - e.from.x, y: e.to.y - e.from.y };
        const ranged = Math.abs(dir.x) + Math.abs(dir.y) > 1.6;
        at(() => {
          anim.lunges.set(e.attacker, { dir, at: animNow() });
          playSfx(ranged ? 'bolt' : 'swing');
          if (ranged) fx.addFx({ kind: 'bolt', pos: e.from, to: e.to, color: '#a78bfa' });
        });
        wait(0.22);
        break;
      }
      case 'damage': {
        const hero = next.players.find((pl) => pl.id === e.target);
        const ours = !!hero && hooks.isLocal(hero.idx);
        at(() => {
          anim.hits.set(e.target, animNow());
          playSfx(e.crit ? 'crit' : 'hit');
          fx.addFloater({
            pos: e.pos,
            text: `-${e.amount}${e.crit ? '!' : ''}`,
            color: e.crit ? '#fde047' : '#f87171',
            big: e.crit,
          });
          if (e.crit) land(IMPACT.crit);
          if (ours && hero) shake.kick(heroKick(e.amount, hero.maxHp));
        });
        wait(0.12);
        break;
      }
      case 'heal':
        at(() => {
          fx.addFloater({ pos: e.pos, text: `+${e.amount} HP`, color: '#4ade80' });
          playSfx('heal');
        });
        break;
      case 'points':
        at(() =>
          fx.addFloater({
            pos: { x: e.pos.x, y: e.pos.y - 0.35 },
            text: `${e.amount > 0 ? '+' : ''}${e.amount} pts`,
            color: e.amount > 0 ? '#fbbf24' : '#f43f5e',
          }),
        );
        break;
      case 'kill': {
        const victim = prev.enemies.find((en) => en.id === e.target);
        const lichFalls = victim?.kind === 'lich' && victim.role === 'guardian';
        at(() => {
          anim.deaths.set(e.target, animNow());
          fx.addFx({ kind: 'death', pos: e.pos });
          playSfx('kill');
          say(tr(`☠ ${nameOf(next, e.by)} derrotó a ${nameOf(prev, e.target)}`, `☠ ${nameOf(next, e.by)} slew ${nameOf(prev, e.target)}`), '#fca5a5');
          if (lichFalls) {
            timeWarp(FINALE.rate, FINALE.ms);
            shake.kick(1);
            useFlash.getState().fire('#fde68a', 0.55);
          } else if (victim?.role === 'guardian') {
            land(IMPACT.guardian);
            useFlash.getState().fire('#f8fafc', 0.18);
          } else if (victim?.role === 'champion') {
            land(IMPACT.champion);
          }
        });
        wait(0.15);
        // Let the slow motion play out before the finale.
        if (lichFalls) t += FINALE.hold;
        break;
      }
      case 'chest':
        at(() => {
          fx.addFx({ kind: 'chest', pos: e.pos });
          playSfx('chest');
        });
        wait(0.2);
        break;
      case 'pickup': {
        const hero = next.players[e.player];
        const def = ITEMS[e.item];
        const name = itemName(e.item, hero.classId);
        const line =
          e.outcome === 'equipped'
            ? tr(`${def.icon} ${hero.name} equipa ${name} (${def.description})`, `${def.icon} ${hero.name} equips ${name} (${def.description})`)
            : e.outcome === 'relic'
              ? tr(`${def.icon} ${hero.name} obtiene la reliquia ${name}: ${def.description}`, `${def.icon} ${hero.name} gets the relic ${name}: ${def.description}`)
              : e.outcome === 'stored'
                ? tr(`${def.icon} ${hero.name} guarda ${name} en el cinturón`, `${def.icon} ${hero.name} stows ${name} on the belt`)
                : e.outcome === 'treasure'
                  ? tr(`${def.icon} ${hero.name} encuentra una ${name}`, `${def.icon} ${hero.name} finds a ${name}`)
                  : tr(`♻ ${hero.name} funde ${name} en puntos (${SALVAGE_REASON[def.category]()})`, `♻ ${hero.name} melts ${name} into points (${SALVAGE_REASON[def.category]()})`);
        at(() => {
          fx.addFx({ kind: 'pickup', pos: e.pos, color: def.color });
          fx.addFloater({ pos: { x: e.pos.x, y: e.pos.y - 0.5 }, text: `${def.icon} ${name}`, color: def.color });
          playSfx(PICKUP_SFX[e.outcome]);
          say(line, e.outcome === 'relic' ? '#fde68a' : e.outcome === 'equipped' ? '#bae6fd' : '#fcd34d');
        });
        wait(0.12);
        break;
      }
      case 'useItem': {
        const hero = next.players[e.player];
        const def = ITEMS[e.item];
        at(() => {
          if (e.item === 'bomb') {
            fx.addFx({ kind: 'slam', pos: e.pos, color: '#c084fc' });
            land(IMPACT.bomb);
          } else fx.addFx({ kind: 'pickup', pos: e.pos, color: def.color });
          playSfx(e.item === 'bomb' ? 'bomb' : 'potion');
          say(tr(`${def.icon} ${hero.name} usa ${def.name}`, `${def.icon} ${hero.name} uses ${def.name}`), def.color);
        });
        wait(0.25);
        break;
      }
      case 'buff':
        at(() => {
          fx.addFloater({ pos: { x: e.pos.x, y: e.pos.y - 0.6 }, ...BUFF_TEXT[e.buff], big: e.buff !== 'frozen' });
          playSfx(e.buff);
        });
        break;
      case 'drop': {
        const def = ITEMS[e.item];
        at(() => {
          fx.addFx({ kind: 'pickup', pos: e.pos, color: def.color });
          if (def.category === 'weapon' || def.category === 'armor' || def.category === 'relic')
            say(tr(`✨ ${nameOf(prev, e.from)} dejó caer ${def.icon} ${def.name}`, `✨ ${nameOf(prev, e.from)} dropped ${def.icon} ${def.name}`), '#fde68a');
        });
        break;
      }
      case 'revive':
        at(() => {
          fx.addFx({ kind: 'levelup', pos: e.pos, color: '#fb7185' });
          playSfx('revive');
          fx.addFloater({ pos: { x: e.pos.x, y: e.pos.y - 0.7 }, text: tr('¡RENACE!', 'REBORN!'), color: '#fb7185', big: true });
          say(tr(`🦅 ${next.players[e.player].name} renace gracias a la Pluma de Fénix`, `🦅 ${next.players[e.player].name} rises again thanks to the Phoenix Feather`), '#fda4af');
        });
        wait(0.3);
        break;
      case 'bossSkill': {
        const boss = prev.enemies.find((en) => en.id === e.enemy) ?? next.enemies.find((en) => en.id === e.enemy);
        const skill = boss ? ENEMIES[boss.kind].skill?.name : undefined;
        const look = SKILL_FX[e.skill];
        at(() => {
          fx.addFx({ kind: look.fx, pos: e.pos, color: look.color, radius: e.radius });
          playSfx('bossSkill');
          land(IMPACT.bossSkill);
          if (boss) say(tr(`🌀 ¡${enemyName(boss.kind, boss.role)} usa ${skill ?? 'su habilidad'}!`, `🌀 ${enemyName(boss.kind, boss.role)} uses ${skill ?? 'its ability'}!`), look.color);
        });
        wait(0.4);
        break;
      }
      case 'summon':
        at(() => {
          fx.addFx({ kind: 'death', pos: e.pos, color: '#86efac' });
          playSfx('summon');
        });
        break;
      case 'stairs':
        at(() => {
          fx.addFx({ kind: 'levelup', pos: e.pos, color: '#fde68a' });
          playSfx('stairs');
          say(tr(`🪜 ¡La escalera al piso ${next.floor + 2} está abierta! Quien baje primero gana un bonus`, `🪜 The stairs to floor ${next.floor + 2} are open! First one down earns a bonus`), '#fde68a');
        });
        wait(0.3);
        break;
      case 'descend': {
        const hero = next.players[e.player];
        const ft: FloorTransition = { floor: e.floor, floors: next.floors, theme: e.theme, by: hero.name, at: 0 };
        at(() => {
          playSfx('descend');
          say(tr(`⬇ ${hero.name} baja al piso ${e.floor + 1}: ${THEMES[e.theme].name}`, `⬇ ${hero.name} goes down to floor ${e.floor + 1}: ${THEMES[e.theme].name}`), THEMES[e.theme].color);
          hooks.showTransition({ ...ft, at: performance.now() });
        });
        t += FADE_OUT;
        // Swap the scene to the new floor while the screen is black.
        const swapAt = now + t * 1000;
        for (const pl of next.players) anim.queueMove(pl.id, [pl.pos], swapAt, true);
        at(() => {
          anim.lunges.clear();
          anim.hits.clear();
          hooks.clearView();
        });
        t += TITLE_CARD;
        at(() => hooks.endTransition(ft.floor));
        break;
      }
      case 'levelUp':
        at(() => {
          fx.addFx({ kind: 'levelup', pos: e.pos, color: pColor(e.player) });
          playSfx('levelUp');
          fx.addFloater({ pos: { x: e.pos.x, y: e.pos.y - 0.7 }, text: tr(`¡NIVEL ${e.level}!`, `LEVEL ${e.level}!`), color: '#38bdf8', big: true });
          say(tr(`⬆ ${next.players[e.player].name} sube a nivel ${e.level}`, `⬆ ${next.players[e.player].name} reaches level ${e.level}`), '#7dd3fc');
        });
        break;
      case 'roomDiscovered': {
        const kind = next.map.rooms[e.room]?.kind;
        const text = kind === 'treasure' ? tr('♛ ¡Sala del tesoro descubierta!', '♛ Treasure room discovered!') : kind === 'start' ? null : tr(`🚪 ${next.players[e.player].name} entra en una sala nueva`, `🚪 ${next.players[e.player].name} enters a new room`);
        if (text)
          at(() => {
            playSfx('door');
            say(text, kind === 'treasure' ? '#fde68a' : '#94a3b8');
          });
        break;
      }
      case 'trap':
        at(() => {
          fx.addFx({ kind: 'trap', pos: e.pos });
          playSfx('trap');
          say(tr(`⚠ ${next.players[e.player].name} pisó una trampa`, `⚠ ${next.players[e.player].name} stepped on a trap`), '#fda4af');
        });
        break;
      case 'death':
        at(() => {
          anim.deaths.set(next.players[e.player].id, animNow());
          if (hooks.isLocal(e.player)) {
            land(IMPACT.heroDown);
            useFlash.getState().fire('#7f1d1d', 0.4);
          }
          playSfx('playerDeath');
          say(tr(`💀 ${next.players[e.player].name} cayó en combate (-200 pts)`, `💀 ${next.players[e.player].name} fell in battle (-200 pts)`), '#f87171');
        });
        wait(0.3);
        break;
      case 'respawn': {
        const id = next.players[e.player].id;
        at(() => {
          anim.deaths.delete(id);
          playSfx('respawn');
        });
        anim.queueMove(id, [e.pos], now + t * 1000, true);
        at(() => say(tr(`✨ ${next.players[e.player].name} reaparece`, `✨ ${next.players[e.player].name} respawns`), '#a5b4fc'));
        break;
      }
      case 'ability': {
        const kind = (['whirl', 'nova', 'shadow', 'chord'] as const)[next.players[e.player].classId];
        at(() => {
          if (kind !== 'shadow') fx.addFx({ kind, pos: e.pos, to: e.target, color: pColor(e.player) });
          playSfx(ABILITY_SFX[next.players[e.player].classId]);
          say(tr(`✦ ${next.players[e.player].name} usa ${e.name}`, `✦ ${next.players[e.player].name} uses ${e.name}`), pColor(e.player));
        });
        wait(0.35);
        break;
      }
      case 'stun':
        at(() => {
          fx.addFloater({ pos: e.pos, text: tr('Aturdido', 'Stunned'), color: '#c4b5fd' });
          playSfx('stun');
        });
        break;
      case 'enemyPhase':
        wait(0.2);
        break;
      case 'turn':
        at(() => {
          if (hooks.isLocal(e.player)) playSfx('myTurn');
          say(tr(`— Ronda ${e.round}: turno de ${next.players[e.player].name}`, `— Round ${e.round}: ${next.players[e.player].name}'s turn`), '#64748b');
        });
        break;
      case 'gameOver':
        at(() => {
          playSfx(e.reason === 'boss' ? 'bossDown' : 'outOfRounds');
          say(e.reason === 'boss' ? tr('👑 ¡El Rey Liche ha caído!', '👑 The Lich King has fallen!') : tr('⌛ Se acabaron las rondas', '⌛ Out of rounds'), '#fde68a');
        });
        break;
    }
  }
  return t * 1000;
}
