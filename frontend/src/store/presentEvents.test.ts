import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../core/combatEngine';
import { setLang } from '../core/i18n';
import type { GameEvent, PlayerSetup } from '../core/types';
import { animRate } from './animClock';
import { anim, lowHealthLevel, shake, useFlash, useFx } from './fxStore';
import { setPrefs } from './playPrefs';
import { FINALE, heroKick, presentEvents, type PresentHooks } from './presentEvents';

const played: { name: string; delay: number }[] = [];
vi.mock('../audio/sfx', () => ({
  ABILITY_SFX: ['abilityWarrior', 'abilityMage', 'abilityRogue', 'abilityBard'],
  playSfx: (name: string, delay = 0) => played.push({ name, delay }),
}));

const setups: PlayerSetup[] = [
  { id: 'you', name: 'Hero', classId: 0 },
  { id: 'bot', name: 'Bot', classId: 1, isBot: true },
];
const game = createGame('424242', setups, 2);
const enemy = game.enemies[0];
const at = { x: 3, y: 3 };

function hooks(local = [0]) {
  const said: string[] = [];
  const h: PresentHooks & { said: string[] } = {
    said,
    say: (text) => said.push(text),
    showTransition: vi.fn<PresentHooks['showTransition']>(),
    clearView: vi.fn<PresentHooks['clearView']>(),
    endTransition: vi.fn<PresentHooks['endTransition']>(),
    isLocal: (seat) => local.includes(seat),
  };
  return h;
}

const names = () => played.map((p) => p.name);

describe('presentEvents', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    played.length = 0;
    anim.reset();
    useFx.setState({ effects: [], floaters: [] });
    setLang('es');
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('times a walk tile by tile, with one footstep per tile', () => {
    const path = [
      { x: 1, y: 1 },
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ];
    const ms = presentEvents(game, game, [{ kind: 'move', who: 'you', path }], hooks());
    expect(ms).toBeCloseTo(3 * 160);
    expect(anim.moves.get('you')).toHaveLength(1);
    expect(played.map((p) => p.name)).toEqual(['step', 'step', 'step']);
    expect(played[2].delay).toBeGreaterThan(played[0].delay);
  });

  it('halves every beat at double speed, but not the floor title card', () => {
    const path = [
      { x: 1, y: 1 },
      { x: 1, y: 2 },
    ];
    setPrefs({ speed: 2 });
    try {
      expect(presentEvents(game, game, [{ kind: 'move', who: 'you', path }], hooks())).toBeCloseTo(2 * 80);
      expect(anim.moves.get('you')?.[0].stepMs).toBe(80);
      const blow: GameEvent[] = [{ kind: 'attack', attacker: 'you', target: enemy.id, from: at, to: { x: 4, y: 3 } }];
      expect(presentEvents(game, game, blow, hooks())).toBeCloseTo(110);
      const down = presentEvents(game, game, [{ kind: 'descend', player: 0, floor: 1, theme: 'moss' }], hooks());
      expect(down).toBeGreaterThan(1600);
    } finally {
      setPrefs({ speed: 1 });
    }
  });

  it('lines up attack → hit → kill and narrates the kill', () => {
    const h = hooks();
    const events: GameEvent[] = [
      { kind: 'attack', attacker: 'you', target: enemy.id, from: at, to: { x: 4, y: 3 } },
      { kind: 'damage', target: enemy.id, amount: 30, crit: true, source: 'you', pos: at },
      { kind: 'kill', target: enemy.id, by: 'you', pos: at },
    ];
    const ms = presentEvents(game, game, events, h);
    // Floaters fade out after 1.5 s: look while the blow is still on screen.
    vi.advanceTimersByTime(ms + 10);
    expect(names()).toEqual(['swing', 'crit', 'kill']);
    expect(h.said.some((l) => l.startsWith('☠ Hero derrotó a'))).toBe(true);
    expect(useFx.getState().floaters.some((f) => f.text === '-30!')).toBe(true);
  });

  it('uses a magic bolt sound for ranged attacks', () => {
    presentEvents(game, game, [{ kind: 'attack', attacker: 'bot', target: enemy.id, from: at, to: { x: 6, y: 3 } }], hooks());
    expect(names()).toEqual(['bolt']);
  });

  it('chimes "your turn" only for seats played on this machine', () => {
    presentEvents(game, game, [{ kind: 'turn', player: 1, round: 2 }], hooks([0]));
    expect(names()).toEqual([]);
    presentEvents(game, game, [{ kind: 'turn', player: 0, round: 2 }], hooks([0]));
    expect(names()).toEqual(['myTurn']);
  });

  it('drives the floor transition through the store hooks', () => {
    const h = hooks();
    const ms = presentEvents(game, game, [{ kind: 'descend', player: 0, floor: 1, theme: 'moss' }], h);
    expect(ms).toBeGreaterThan(1000);
    expect(h.showTransition).toHaveBeenCalledWith(expect.objectContaining({ floor: 1, theme: 'moss', by: 'Hero' }));
    vi.runAllTimers();
    expect(h.clearView).toHaveBeenCalledOnce();
    expect(h.endTransition).toHaveBeenCalledWith(1);
    expect(names()).toContain('descend');
  });

  it('maps pickups, buffs, abilities and the finale to their sounds', () => {
    const events: GameEvent[] = [
      { kind: 'pickup', player: 0, item: 'potion', outcome: 'stored', pos: at },
      { kind: 'pickup', player: 0, item: 'potion', outcome: 'salvaged', pos: at },
      { kind: 'buff', player: 0, buff: 'frozen', pos: at },
      { kind: 'ability', player: 1, name: 'Nova', pos: at },
      { kind: 'gameOver', reason: 'boss' },
    ];
    presentEvents(game, game, events, hooks());
    vi.runAllTimers();
    expect(names()).toEqual(['pickup', 'salvage', 'frozen', 'abilityMage', 'bossDown']);
  });

  it('freezes the board for a moment and shakes the camera on a critical hit', () => {
    presentEvents(game, game, [{ kind: 'damage', target: enemy.id, amount: 30, crit: false, source: 'you', pos: at }], hooks());
    expect(animRate()).toBe(1);
    expect(shake.level()).toBe(0);
    presentEvents(game, game, [{ kind: 'damage', target: enemy.id, amount: 30, crit: true, source: 'you', pos: at }], hooks());
    expect(animRate()).toBe(0);
    expect(shake.level()).toBeGreaterThan(0.4);
  });

  it('shakes harder the bigger the bite out of one of our heroes, and not for rivals', () => {
    expect(heroKick(60, 120)).toBeGreaterThan(heroKick(10, 120));
    expect(heroKick(500, 120)).toBeLessThanOrEqual(0.9);
    const hit = (target: string) => presentEvents(game, game, [{ kind: 'damage', target, amount: 40, crit: false, source: enemy.id, pos: at }], hooks([0]));
    hit('bot');
    expect(shake.level()).toBe(0);
    hit('you');
    expect(shake.level()).toBeCloseTo(heroKick(40, game.players[0].maxHp), 1);
  });

  it('plays the fall of the Lich King in slow motion and holds the finale for it', () => {
    const raid = createGame('424242', setups, 1);
    const lich = raid.enemies.find((e) => e.kind === 'lich' && e.role === 'guardian');
    expect(lich).toBeDefined();
    const end = (target: string): GameEvent[] => [
      { kind: 'kill', target, by: 'you', pos: at },
      { kind: 'gameOver', reason: 'boss' },
    ];
    const plain = presentEvents(raid, raid, end(raid.enemies.find((e) => e.role === 'normal')?.id ?? ''), hooks());
    expect(animRate()).toBe(1);
    const finale = presentEvents(raid, raid, end(lich?.id ?? ''), hooks());
    expect(animRate()).toBe(FINALE.rate);
    expect(finale - plain).toBeCloseTo(FINALE.hold * 1000);
    expect(useFlash.getState().flash?.color).toBe('#fde68a');
  });

  it('narrates in the active language', () => {
    setLang('en');
    const h = hooks();
    presentEvents(game, game, [{ kind: 'gameOver', reason: 'rounds' }], h);
    expect(h.said).toEqual(['⌛ Out of rounds']);
    expect(names()).toEqual(['outOfRounds']);
  });
});

describe('low health warning', () => {
  it('starts under 30 % of max HP and grows as HP runs out', () => {
    expect(lowHealthLevel(31, 100)).toBe(0);
    expect(lowHealthLevel(30, 100)).toBeCloseTo(0.4);
    expect(lowHealthLevel(10, 100)).toBeGreaterThan(lowHealthLevel(20, 100));
    expect(lowHealthLevel(1, 100)).toBeLessThanOrEqual(1);
    expect(lowHealthLevel(0, 100)).toBe(0);
  });
});
