import { tr } from '../../core/i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { armorName, CLASSES, enemyName, ENEMIES, ITEMS, SCORE, THEMES, TIER_COLOR, tierName, weaponName, xpForLevel } from '../../core/classes';
import { abilityOptions, effAtk, effDef } from '../../core/combatEngine';
import { AP_PER_TURN, BELT_SIZE, type GameState, type PlayerState } from '../../core/types';
import { contractUrl, fromUnits, STELLAR, sym, toUnits, txUrl } from '../../stellar/config';
import { ROUND_CALLS } from '../../store/rivalry';
import { useGameStore, useMyTurn } from '../../store/useGameStore';
import { LangSwitch } from './LangSwitch';
import { PlayToggles } from './PlayToggles';
import { RivalryAlert } from './RivalryAlert';
import { SoundControls } from './SoundControls';
import { useLang } from './useLang';
import { canAct } from '../3d/interaction';
import { ClassCrest, CoinStack } from './art';
import { Minimap } from './Minimap';

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

/** Glossy bar; when the value drops, a pale trail shows the chunk that was lost. */
function Bar({ value, max, fill, height = 12, label, ticks = 0 }: { value: number; max: number; fill: string; height?: number; label?: ReactNode; ticks?: number }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  const [trail, setTrail] = useState(pct);
  // Gains move the trail at once (state adjusted during render, no extra pass);
  // losses leave it behind for a moment so the lost chunk shows.
  if (pct > trail) setTrail(pct);
  useEffect(() => {
    if (pct >= trail) return;
    const t = setTimeout(() => setTrail(pct), 30);
    return () => clearTimeout(t);
  }, [pct, trail]);
  return (
    <div className="bar" style={{ height }}>
      <div className="bar-trail" style={{ width: `${Math.max(trail, pct)}%` }} />
      <div className="bar-fill" style={{ width: `${pct}%`, background: fill }} />
      {ticks > 0 &&
        Array.from({ length: ticks - 1 }, (_, i) => (
          <span key={i} className="absolute inset-y-0 w-px bg-black/40" style={{ left: `${((i + 1) * 100) / ticks}%` }} />
        ))}
      {label && <div className="absolute inset-0 grid place-items-center text-[9.5px] font-bold tracking-wide text-white [text-shadow:0_1px_2px_#000]">{label}</div>}
    </div>
  );
}

function Tip({ title, children, color }: { title: ReactNode; children?: ReactNode; color?: string }) {
  return (
    <div className="tip">
      <div className="font-display text-[12px] font-bold" style={{ color: color ?? '#f6dc9a' }}>
        {title}
      </div>
      {children && <div className="mt-0.5">{children}</div>}
    </div>
  );
}

function Keycap({ k }: { k: string }) {
  return (
    <span className="absolute -right-1 -top-1 z-10 grid h-4 min-w-4 place-items-center rounded border border-gold-600/70 bg-obsidian-900 px-0.5 font-mono text-[9px] font-bold text-gold-200 shadow">
      {k}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Hero frame (top-left)
// ---------------------------------------------------------------------------

function Buffs({ p }: { p: PlayerState }) {
  const chips: { text: string; color: string; title: string }[] = [];
  if (p.fury > 0) chips.push({ text: `🔥 Furia ${p.fury}`, color: '#fb923c', title: `+${Math.round(SCORE.furyAtk * 100)}% ATK` });
  if (p.stone > 0) chips.push({ text: `🛡️ ${tr('Piedra', 'Stone')} ${p.stone}`, color: '#cbd5e1', title: `+${SCORE.stoneDef} DEF` });
  if (p.defBonus > 0) chips.push({ text: `🌀 +${p.defBonus} DEF`, color: '#fca5a5', title: tr('Torbellino', 'Whirlwind') });
  if (p.frozen > 0) chips.push({ text: tr('❄ Congelado', '❄ Frozen'), color: '#7dd3fc', title: tr('Empiezas el próximo turno con 1 AP menos', 'You start next turn with 1 less AP') });
  if (p.fortunePending) chips.push({ text: tr('♪ Fortuna x2 (próximo turno)', '♪ Fortune x2 (next turn)'), color: '#f9a8d4', title: tr('XP y puntos x2', 'XP and points x2') });
  if (p.fortuneActive) chips.push({ text: tr('♪ ¡Fortuna activa!', '♪ Fortune active!'), color: '#f9a8d4', title: tr('XP y puntos x2', 'XP and points x2') });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {chips.map((c) => (
        <span key={c.text} title={c.title} className="pop-in rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: c.color, background: `${c.color}1f`, boxShadow: `inset 0 0 0 1px ${c.color}55` }}>
          {c.text}
        </span>
      ))}
    </div>
  );
}

function GearSlot({ label, name, tier, icon }: { label: string; name: string; tier: number; icon: string }) {
  const color = TIER_COLOR[tier];
  return (
    <div className="socket flex items-center gap-2 px-2 py-1.5" title={tier ? `${label} · ${tierName(tier)}` : label}>
      <span
        className="grid h-7 w-7 shrink-0 rotate-45 place-items-center rounded-md border text-sm"
        style={{ borderColor: color, background: `${color}1c`, boxShadow: tier >= 2 ? `0 0 10px ${color}88` : undefined }}
      >
        <span className="-rotate-45">{icon}</span>
      </span>
      <span className="min-w-0">
        <span className="block text-[8.5px] tracking-[0.18em] text-slate-500 uppercase">{label}</span>
        <span className="block truncate text-[11px] font-semibold" style={{ color }}>
          {name}
        </span>
      </span>
    </div>
  );
}

function HeroFrame({ p }: { p: PlayerState }) {
  const c = CLASSES[p.classId];
  const maxed = p.level >= SCORE.maxLevel;
  const lo = xpForLevel(p.level);
  const hi = xpForLevel(p.level + 1);
  const low = p.hp / p.maxHp < 0.3;
  return (
    <div className="panel panel-ornate w-72 space-y-2.5 p-3.5">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 rounded-t-[14px] opacity-60" style={{ background: `radial-gradient(ellipse at 15% 0%, ${c.color}40, transparent 70%)` }} />
      <div className="relative flex items-center gap-3">
        <div className="relative">
          <ClassCrest id={p.classId} size={46} glow />
          <span className="absolute -bottom-1 -right-2 grid h-6 w-6 rotate-45 place-items-center rounded-md border border-gold-300 bg-gradient-to-b from-gold-500 to-gold-700 shadow-[0_0_10px_rgba(240,205,124,0.6)]">
            <span className="-rotate-45 text-[11px] font-black text-gold-50">{p.level}</span>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-[17px] leading-tight font-extrabold" style={{ color: c.color }}>
            {p.name}
          </div>
          <div className="text-[10px] tracking-[0.15em] text-slate-400 uppercase">
            {c.name} · {tr('Nivel', 'Level')} {p.level}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[9px] tracking-[0.2em] text-slate-500 uppercase">{tr('Puntos', 'Points')}</div>
          <span key={p.score} className="pop-in inline-block font-display text-2xl leading-none font-black text-gold tabular-nums">
            {p.score}
          </span>
        </div>
      </div>

      <div className={low && !p.dead ? 'animate-pulse' : ''}>
        <Bar
          value={p.hp}
          max={p.maxHp}
          height={16}
          ticks={Math.min(12, Math.round(p.maxHp / 20))}
          fill={low ? 'linear-gradient(90deg,#7f1d1d,#ef4444)' : 'linear-gradient(90deg,#14532d,#22c55e 60%,#86efac)'}
          label={p.dead ? tr('CAÍDO', 'FALLEN') : `${Math.max(0, p.hp)} / ${p.maxHp}`}
        />
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <Bar value={maxed ? 1 : p.xp - lo} max={maxed ? 1 : hi - lo} height={6} fill="linear-gradient(90deg,#1e3a8a,#38bdf8,#a5f3fc)" />
        </div>
        <span className="text-[9.5px] font-semibold text-sky-300/90 tabular-nums">{maxed ? tr('MÁX', 'MAX') : `XP ${p.xp - lo}/${hi - lo}`}</span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 text-center">
        {(
          [
            ['ATK', effAtk(p), p.fury > 0, '#fb7185'],
            ['DEF', effDef(p), p.stone > 0 || p.defBonus > 0, '#7dd3fc'],
            ['MOV', p.mov, false, '#a7f3d0'],
            [tr('BAJAS', 'KILLS'), p.kills, false, '#fcd34d'],
          ] as const
        ).map(([k, v, boosted, col]) => (
          <div key={k} className="socket py-1">
            <div className="text-[8px] tracking-[0.14em] text-slate-500">{k}</div>
            <div className="font-display text-[15px] leading-tight font-bold" style={{ color: boosted ? '#fbbf24' : col }}>
              {v}
            </div>
          </div>
        ))}
      </div>
      <Buffs p={p} />
      <div className="grid gap-1.5">
        <GearSlot label={tr('Arma', 'Weapon')} icon="🗡️" tier={p.weapon} name={weaponName(p.classId, p.weapon)} />
        <GearSlot label={tr('Armadura', 'Armor')} icon="🛡️" tier={p.armor} name={armorName(p.armor)} />
      </div>
      {p.relics.length > 0 && (
        <div>
          <div className="mb-1 text-[8.5px] tracking-[0.18em] text-slate-500 uppercase">{tr('Reliquias', 'Relics')}</div>
          <div className="flex flex-wrap gap-1.5">
            {p.relics.map((r) => (
              <span key={r} className="group relative">
                <span
                  className="pop-in grid h-8 w-8 place-items-center rounded-lg text-base"
                  style={{ background: `radial-gradient(circle, ${ITEMS[r].color}33, #0a0b12)`, boxShadow: `inset 0 0 0 1px ${ITEMS[r].color}88, 0 0 10px ${ITEMS[r].color}44` }}
                >
                  {ITEMS[r].icon}
                </span>
                <Tip title={ITEMS[r].name} color={ITEMS[r].color}>
                  {ITEMS[r].description}
                </Tip>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Action bar (bottom-center)
// ---------------------------------------------------------------------------

const legend = (): [string, string][] => [
  ['#38bdf8', tr('Mover', 'Move')],
  ['#f43f5e', tr('Atacar', 'Attack')],
  ['#fde047', tr('Cofre', 'Chest')],
  ['#fbbf24', tr('Objeto', 'Item')],
  ['#c084fc', tr('Escalera', 'Stairs')],
  ['#f59e0b', tr('Habilidad', 'Ability')],
];

function ActionBar({ p, game }: { p: PlayerState; game: GameState }) {
  const uiAction = useGameStore((s) => s.uiAction);
  const set = useGameStore((s) => s.set);
  const dispatch = useGameStore((s) => s.dispatch);
  const myTurn = useMyTurn();
  const c = CLASSES[p.classId];
  const isTurn = myTurn === p.idx;
  const opts = abilityOptions(game, p.idx);
  const needsTarget = p.classId === 1 || p.classId === 2;
  const abilityReady = isTurn && p.cooldown === 0 && p.ap >= 2 && !(needsTarget && opts.enemies.length + opts.tiles.length === 0);
  const canUse = isTurn && p.ap >= 1 && !p.dead;
  const current = game.players[game.current];

  const drinkSlot = (i: number) => {
    if (p.belt[i] && canUse && canAct()) dispatch({ type: 'use', slot: i });
  };
  const onAbility = () => {
    if (!abilityReady || !canAct()) return;
    if (needsTarget) set({ uiAction: uiAction === 'ability' ? 'move' : 'ability' });
    else dispatch({ type: 'ability' });
  };
  const endTurn = () => isTurn && canAct() && dispatch({ type: 'end' });

  // Keyboard: 1-3 belt, Q ability, E end turn, Esc cancel targeting.
  const handlers = useRef({ drinkSlot, onAbility, endTurn, set });
  handlers.current = { drinkSlot, onAbility, endTurn, set };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const h = handlers.current;
      if (e.key >= '1' && e.key <= String(BELT_SIZE)) h.drinkSlot(Number(e.key) - 1);
      else if (e.key === 'q' || e.key === 'Q') h.onAbility();
      else if (e.key === 'e' || e.key === 'E') h.endTurn();
      else if (e.key === 'Escape') h.set({ uiAction: 'move' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const hint =
    game.phase === 'over'
      ? tr('Fin de la incursión', 'End of the raid')
      : !isTurn
        ? tr(`Turno de ${current.name}…`, `${current.name}'s turn…`)
        : uiAction === 'ability'
          ? tr('✦ Elige un objetivo resaltado · Esc para cancelar', '✦ Pick a highlighted target · Esc to cancel')
          : p.ap === 0
            ? tr('Sin acciones: termina el turno (E)', 'No actions left: end your turn (E)')
            : tr('Muévete, ataca, abre cofres o usa objetos', 'Move, attack, open chests or use items');

  const cdMax = Math.max(1, p.cooldown, 3);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={`rounded-full border px-3 py-0.5 text-[11px] font-semibold backdrop-blur ${
          uiAction === 'ability' && isTurn ? 'border-gold-300/80 bg-gold-500/20 text-gold-100' : 'border-gold-700/30 bg-obsidian-900/80 text-slate-300'
        }`}
      >
        {hint}
      </div>
      <div className="panel panel-ornate flex items-center gap-3 px-3.5 py-2.5">
        {/* belt */}
        <div className="flex gap-1.5">
          {Array.from({ length: BELT_SIZE }, (_, i) => {
            const item = p.belt[i];
            const d = item ? ITEMS[item] : null;
            const live = !!d && canUse;
            return (
              <div key={i} className="group relative">
                <button
                  disabled={!live}
                  onClick={() => drinkSlot(i)}
                  className={`socket relative grid h-[52px] w-[52px] place-items-center text-2xl transition ${live ? 'hover:-translate-y-0.5 hover:border-gold-300' : ''} disabled:cursor-not-allowed ${
                    d && !live ? 'opacity-60' : ''
                  }`}
                  style={live ? { boxShadow: `0 0 14px ${d!.color}66, inset 0 0 0 1px ${d!.color}99, inset 0 2px 8px rgba(0,0,0,.6)` } : undefined}
                >
                  <Keycap k={String(i + 1)} />
                  {d ? <span className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">{d.icon}</span> : <span className="text-[10px] text-slate-700">{tr('vacío', 'empty')}</span>}
                </button>
                {d && (
                  <Tip title={d.name} color={d.color}>
                    {d.description}
                    <div className="mt-1 text-[10px] text-slate-500">{tr('Usar: 1 AP · tecla', 'Use: 1 AP · key')} {i + 1}</div>
                  </Tip>
                )}
              </div>
            );
          })}
        </div>

        <div className="h-12 w-px bg-gradient-to-b from-transparent via-gold-600/50 to-transparent" />

        {/* ability */}
        <div className="group relative">
          <button
            onClick={onAbility}
            disabled={!abilityReady}
            className={`relative grid h-[60px] w-[60px] place-items-center overflow-hidden rounded-xl border-2 transition ${
              uiAction === 'ability' && isTurn
                ? 'pulse-ring border-gold-200 bg-gold-500/25'
                : abilityReady
                  ? 'border-gold-400 bg-obsidian-800 hover:scale-105'
                  : 'border-slate-700 bg-obsidian-900'
            } disabled:cursor-not-allowed`}
            style={abilityReady ? { boxShadow: `0 0 18px ${c.color}88` } : undefined}
          >
            <Keycap k="Q" />
            <span className={abilityReady || uiAction === 'ability' ? '' : 'opacity-35 grayscale'}>
              <ClassCrest id={p.classId} size={36} />
            </span>
            {p.cooldown > 0 && (
              <span
                className="absolute inset-0 grid place-items-center font-display text-2xl font-black text-white [text-shadow:0_2px_4px_#000]"
                style={{ background: `conic-gradient(rgba(0,0,0,.72) ${(p.cooldown / cdMax) * 360}deg, rgba(0,0,0,.25) 0)` }}
              >
                {p.cooldown}
              </span>
            )}
          </button>
          <Tip title={`✦ ${c.ability.name}`} color={c.color}>
            {c.ability.description}
            <div className="mt-1 text-[10px] text-slate-500">{tr('2 AP · recarga 3 turnos · tecla Q', '2 AP · 3-turn cooldown · key Q')}</div>
          </Tip>
        </div>

        {/* AP */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex gap-1.5">
            {Array.from({ length: Math.max(AP_PER_TURN, isTurn ? p.ap : 0) }, (_, i) => {
              const lit = isTurn && i < p.ap;
              return (
                <span
                  key={i}
                  className={`h-4 w-4 rotate-45 rounded-[3px] border transition ${lit ? 'border-gold-100 bg-gradient-to-br from-gold-100 to-gold-500 shadow-[0_0_12px_#fbbf24]' : 'border-slate-700 bg-obsidian-900'}`}
                />
              );
            })}
          </div>
          <span className="text-[8.5px] tracking-[0.2em] text-slate-500 uppercase">{tr('Acción', 'Action')}</span>
        </div>

        <div className="h-12 w-px bg-gradient-to-b from-transparent via-gold-600/50 to-transparent" />

        <button
          className={`relative ${isTurn && p.ap === 0 ? 'btn-cta cta-glow' : 'btn-primary'} !px-4 !py-3 !text-[13px]`}
          disabled={!isTurn}
          onClick={endTurn}
        >
          <Keycap k="E" />
          {tr('Terminar turno', 'End turn')}
        </button>
      </div>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-0.5 rounded-full bg-obsidian-900/70 px-3 py-0.5 text-[9.5px] text-slate-400 backdrop-blur">
        {legend().map(([color, label]) => (
          <span key={label}>
            <i className="legend" style={{ background: color, boxShadow: `0 0 6px ${color}` }} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Top banner + boss bar
// ---------------------------------------------------------------------------

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col justify-center px-4 py-1">
      <div className="text-[8.5px] font-bold tracking-[0.24em] text-gold-400/70 uppercase">{label}</div>
      {children}
    </div>
  );
}

function TopBanner({ g, pool }: { g: GameState; pool: string | null }) {
  const myTurn = useMyTurn();
  const theme = THEMES[g.map.theme];
  const current = g.players[g.current];
  // The last rounds pulse red: the match ends on the round limit too.
  const finalRounds = g.phase === 'playing' && g.maxRounds - g.round < Math.max(...ROUND_CALLS);
  return (
    <div className="panel panel-ornate flex items-stretch divide-x divide-gold-700/25 py-1.5">
      <Cell label={tr('Piso', 'Floor')}>
        <div className="flex items-center gap-2">
          <span className="font-display text-xl leading-none font-black text-gold-50">
            {g.floor + 1}
            <span className="text-sm text-slate-500">/{g.floors}</span>
          </span>
          <div className="flex gap-1">
            {Array.from({ length: g.floors }, (_, i) => (
              <span
                key={i}
                className="h-2.5 w-2.5 rotate-45 rounded-[2px]"
                style={{
                  background: i < g.floor ? '#4b5563' : i === g.floor ? theme.color : '#151826',
                  boxShadow: i === g.floor ? `0 0 10px ${theme.color}` : 'inset 0 0 0 1px #334155',
                }}
              />
            ))}
          </div>
        </div>
        <div className="text-[10px] font-bold whitespace-nowrap" style={{ color: theme.color }}>
          {theme.name}
        </div>
      </Cell>
      <Cell label={tr('Ronda', 'Round')}>
        <span className={`font-display text-xl leading-none font-black ${finalRounds ? 'round-urgent text-orange-200' : 'text-gold-50'}`}>
          {Math.min(g.round, g.maxRounds)}
          <span className="text-sm text-slate-500">/{g.maxRounds}</span>
        </span>
        <div className="mt-1 h-1 w-16 overflow-hidden rounded-full bg-slate-800">
          <div className="h-full bg-gradient-to-r from-gold-600 to-gold-300" style={{ width: `${(Math.min(g.round, g.maxRounds) / g.maxRounds) * 100}%` }} />
        </div>
      </Cell>
      <div className="flex min-w-48 items-center justify-center gap-2 px-4">
        {g.phase === 'over' ? (
          <span className="font-display text-base font-bold text-gold-200">{tr('Fin de la incursión', 'End of the raid')}</span>
        ) : myTurn !== null ? (
          <span className="font-display text-xl font-black tracking-wider text-gold drop-shadow-[0_0_12px_rgba(240,205,124,0.6)]">{tr('¡Tu turno!', 'Your turn!')}</span>
        ) : (
          <>
            <ClassCrest id={current.classId} size={22} />
            <span className="text-sm text-slate-300">
              {tr('Turno de ', '')}
              <b style={{ color: CLASSES[current.classId].color }}>{current.name}</b>
              {tr('', '’s turn')}
              <span className="animate-pulse">…</span>
            </span>
          </>
        )}
      </div>
      {pool && (
        <Cell label={tr('Pozo', 'Pot')}>
          <div className="flex items-center gap-1.5">
            <CoinStack size={22} />
            <span className="font-display text-lg leading-none font-black whitespace-nowrap text-gold">{pool}</span>
          </div>
        </Cell>
      )}
    </div>
  );
}

/** Souls-style health bar of the floor guardian (or the open stairs). */
function BossBar({ g }: { g: GameState }) {
  const guardian = g.enemies.find((e) => e.role === 'guardian');
  const theme = THEMES[g.map.theme];
  const last = g.floor >= g.floors - 1;
  const champions = g.enemies.filter((e) => e.role === 'champion' && e.alive).length;
  if (g.stairs)
    return (
      <div className="pop-in pulse-ring rounded-xl border border-purple-300/70 bg-gradient-to-b from-purple-600/35 to-purple-950/60 px-5 py-2 text-center shadow-[0_0_30px_-6px_#a855f7]">
        <div className="font-display text-base font-black tracking-[0.2em] text-purple-100 uppercase">{tr('⬇ Escalera abierta', '⬇ Stairs open')}</div>
        <div className="text-[11px] text-purple-200/90">{tr(
            `Pisa el centro de la guarida para bajar al piso ${g.floor + 2} · el primero gana bonus`,
            `Step on the center of the lair to go down to floor ${g.floor + 2} · first one down earns a bonus`,
          )}</div>
      </div>
    );
  if (!guardian || !guardian.alive) return null;
  if (!g.explored[0])
    return (
      <div className="pop-in flex items-center gap-2.5 rounded-full border border-slate-600/50 bg-obsidian-900/75 px-4 py-1.5 text-[11px] text-slate-300 backdrop-blur [text-shadow:0_1px_2px_#000]">
        <span className="text-base">🌫️</span>
        <span>
          {last ? <b className="text-purple-200">{tr('El Rey Liche', 'The Lich King')}</b> : <b style={{ color: theme.color }}>{enemyName(guardian.kind, guardian.role)}</b>}
          {tr(' acecha en algún lugar de la niebla · explora para encontrar su guarida', ' lurks somewhere in the fog · explore to find its lair')}
        </span>
      </div>
    );
  const skill = ENEMIES[guardian.kind].skill;
  return (
    <div className="w-[min(540px,calc(100vw-43rem))]">
      <div className="flex items-end justify-between px-1">
        <span className="font-display text-[15px] font-black tracking-[0.14em] uppercase" style={{ color: theme.color, textShadow: `0 0 14px ${theme.color}88, 0 2px 2px #000` }}>
          {last ? '👑 ' : ''}
          {enemyName(guardian.kind, guardian.role)}
        </span>
        <span className="text-[11px] font-semibold text-slate-300 tabular-nums [text-shadow:0_1px_2px_#000]">
          {guardian.hp} / {guardian.maxHp}
        </span>
      </div>
      <div className="mt-0.5 rounded-full p-[2px]" style={{ background: `linear-gradient(90deg, ${theme.color}66, #f0cd7c88, ${theme.color}66)` }}>
        <Bar value={guardian.hp} max={guardian.maxHp} height={12} ticks={10} fill="linear-gradient(90deg, #3f0a0a, #991b1b 40%, #ef4444 85%, #fca5a5)" />
      </div>
      <div className="mt-1 flex justify-between gap-3 px-1 text-[10px] text-slate-400 [text-shadow:0_1px_2px_#000]">
        {skill && (
          <span className="truncate" title={skill.description}>
            ⚡ <b className="text-slate-200">{skill.name}</b> · {skill.description}
          </span>
        )}
        <span className="shrink-0 text-gold-300/90">{last ? tr('+500 pts y fin', '+500 pts and the end') : tr(`abre el piso ${g.floor + 2}`, `opens floor ${g.floor + 2}`)}</span>
      </div>
      {champions > 0 && <div className="mt-0.5 text-center text-[10px] text-gold-300/90 [text-shadow:0_1px_2px_#000]">★ {tr(`${champions} campeón(es) en las salas de élite`, `${champions} champion(s) in the elite rooms`)}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Scoreboard, log, chain
// ---------------------------------------------------------------------------

const MEDAL = ['linear-gradient(180deg,#fff3c4,#d9a54b)', 'linear-gradient(180deg,#f8fafc,#94a3b8)', 'linear-gradient(180deg,#fcd9b6,#b45309)'];

function Scoreboard({ g }: { g: GameState }) {
  const sorted = [...g.players].sort((a, b) => b.score - a.score);
  return (
    <div className="panel w-64 space-y-1.5 p-3">
      <div className="label !mb-1">{tr('Marcador', 'Scoreboard')}</div>
      {sorted.map((p, rank) => {
        const active = g.current === p.idx;
        const col = CLASSES[p.classId].color;
        return (
          <div
            key={p.id}
            className={`relative rounded-lg border px-2 py-1.5 transition ${active ? 'border-gold-300/70 bg-gold-500/10' : 'border-transparent bg-obsidian-900/60'}`}
            style={active ? { boxShadow: '0 0 16px -6px #f0cd7c' } : undefined}
          >
            {active && <span className="absolute -left-2 top-1/2 -translate-y-1/2 text-[10px] text-gold-300">▶</span>}
            <div className="flex items-center gap-2">
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-[9px] font-black text-obsidian-900" style={{ background: MEDAL[rank] ?? '#334155' }}>
                {rank + 1}
              </span>
              <ClassCrest id={p.classId} size={18} />
              <span className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${p.dead ? 'line-through opacity-50' : ''}`} style={{ color: col }}>
                {p.name}
              </span>
              <span className="text-[9px] text-slate-500">{tr('Nv', 'Lv')}{p.level}</span>
              <span className="font-display text-[15px] font-black text-gold tabular-nums">{p.score}</span>
            </div>
            <div className="mt-1 pl-6">
              <Bar value={p.hp} max={p.maxHp} height={4} fill={p.dead ? '#475569' : 'linear-gradient(90deg,#15803d,#4ade80)'} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CombatLog() {
  const lines = useGameStore((s) => s.combatLog);
  const ref = useRef<HTMLDivElement>(null);
  // Follow the newest line.
  useEffect(() => {
    if (lines.length) ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' });
  }, [lines]);
  return (
    <div className="panel w-72 p-0">
      <div className="label !mb-0 border-b border-gold-700/25 px-3 py-1.5">{tr('Crónica', 'Chronicle')}</div>
      <div ref={ref} className="h-32 overflow-y-auto px-3 py-1.5 text-[11px] leading-relaxed">
        {lines.map((l, i) => (
          <div key={l.id} className={i === lines.length - 1 ? 'fade-up' : ''} style={{ color: l.color }}>
            {l.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function TxPanel() {
  const txs = useGameStore((s) => s.txs);
  const matchId = useGameStore((s) => s.matchId);
  const mode = useGameStore((s) => s.mode);
  const [open, setOpen] = useState(false);
  if (mode === 'practice') return <div className="rounded-full border border-gold-700/30 bg-obsidian-900/80 px-3 py-1 text-[10px] text-slate-400">{tr('🎯 Práctica · sin transacciones', '🎯 Practice · no transactions')}</div>;
  return (
    <div className="panel p-2.5 text-[11px]">
      <button className="flex w-full items-center justify-between gap-3" onClick={() => setOpen(!open)}>
        <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" /> On-chain · {tr('sala', 'room')} #{matchId?.toString()}
        </span>
        <span className="text-slate-400">
          {txs.length} tx {open ? '▾' : '▸'}
        </span>
      </button>
      {open && (
        <ul className="mt-2 max-h-40 w-64 space-y-1 overflow-y-auto">
          {txs.map((t) => (
            <li key={t.hash} className="flex justify-between gap-2">
              <span className="truncate text-slate-300">{t.label}</span>
              <a className="font-mono text-sky-400 hover:underline" href={txUrl(t.hash)} target="_blank" rel="noreferrer">
                {t.hash.slice(0, 6)}…
              </a>
            </li>
          ))}
          <li>
            <a className="text-sky-400/80 hover:underline" href={contractUrl(STELLAR.vault)} target="_blank" rel="noreferrer">
              Ver contrato DungeonVault ↗
            </a>
          </li>
        </ul>
      )}
    </div>
  );
}

/** Big sweeping "your turn" call-out whenever it becomes your turn. */
function TurnBanner({ g }: { g: GameState }) {
  const myTurn = useMyTurn();
  const transition = useGameStore((s) => s.transition);
  const [shown, setShown] = useState<number | null>(null);
  const prev = useRef<number | null>(null);
  const turnKey = myTurn === null ? null : g.round * 10 + myTurn;
  useEffect(() => {
    if (turnKey !== null && prev.current !== turnKey && g.phase === 'playing' && !transition) {
      setShown(turnKey);
      const t = setTimeout(() => setShown(null), 1500);
      prev.current = turnKey;
      return () => clearTimeout(t);
    }
    if (turnKey === null) prev.current = null;
  }, [turnKey, g.phase, transition]);
  if (shown === null || myTurn === null) return null;
  const p = g.players[myTurn];
  const col = CLASSES[p.classId].color;
  return (
    <div key={shown} className="pointer-events-none fixed inset-x-0 top-[38%] z-20 flex justify-center">
      <div
        className="turn-band absolute inset-x-0 -top-6 h-28"
        style={{ background: `linear-gradient(90deg, transparent, rgba(5,6,10,.85) 25%, rgba(5,6,10,.85) 75%, transparent)`, borderTop: `1px solid ${col}55`, borderBottom: `1px solid ${col}55` }}
      />
      <div className="turn-text relative text-center">
        <div className="font-deco text-5xl font-black text-gold drop-shadow-[0_0_24px_rgba(240,205,124,0.55)]">{tr('Tu turno', 'Your turn')}</div>
        <div className="mt-1 text-[11px] font-bold tracking-[0.4em] uppercase" style={{ color: col }}>
          {p.name} · {tr('ronda', 'round')} {Math.min(g.round, g.maxRounds)}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function HUD() {
  useLang();
  const game = useGameStore((s) => s.game);
  const localSeats = useGameStore((s) => s.localSeats);
  const mode = useGameStore((s) => s.mode);
  const entryFee = useGameStore((s) => s.entryFee);
  const tokenKey = useGameStore((s) => s.tokenKey);
  const backToMenu = useGameStore((s) => s.backToMenu);
  if (!game) return null;
  const me = game.players[localSeats[0] ?? 0];
  const pool = mode === 'practice' ? null : `${fromUnits(toUnits(entryFee) * BigInt(game.players.length))} ${sym(tokenKey)}`;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      <div className="absolute left-1/2 top-3 flex -translate-x-1/2 flex-col items-center gap-2.5">
        <div className="pointer-events-auto">
          <TopBanner g={game} pool={pool} />
        </div>
        <BossBar g={game} />
        <RivalryAlert />
      </div>

      <div className="pointer-events-auto absolute left-3 top-3">{me && <HeroFrame p={me} />}</div>
      <div className="pointer-events-auto absolute right-3 top-3 flex flex-col items-end gap-2">
        <Scoreboard g={game} />
        <Minimap />
      </div>
      <div className="pointer-events-auto absolute bottom-3 left-3">
        <CombatLog />
      </div>
      <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 max-xl:left-[19.75rem] max-xl:translate-x-0">
        {me && <ActionBar p={me} game={game} />}
      </div>
      <div className="pointer-events-auto absolute bottom-3 right-3 flex flex-col items-end gap-2">
        <TxPanel />
        <div className="flex items-center gap-2">
          <PlayToggles />
          <SoundControls />
          <LangSwitch />
        </div>
        <button className="btn-ghost !rounded-full !px-3 !py-1 text-xs" onClick={() => confirm(tr('¿Abandonar la partida?', 'Leave the match?')) && backToMenu()}>
          ⟵ {tr('Menú', 'Menu')}
        </button>
      </div>
      <TurnBanner g={game} />
    </div>
  );
}
