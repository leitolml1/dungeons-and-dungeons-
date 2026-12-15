import { useEffect, useState } from 'react';
import { SCORE } from '../../core/classes';
import { tr } from '../../core/i18n';
import type { GameState } from '../../core/types';
import { usePlayPrefs } from '../../store/playPrefs';
import { useGameStore } from '../../store/useGameStore';
import { STEPS, currentStep, setTutorialSeen, tutorialSeen, type CoachFacts, type StepId } from '../../store/tutorial';
import { useLang } from './useLang';

const lichBounty = (floors: number) => SCORE.boss + SCORE.bossPerFloor * (floors - 1);

const factsOf = (g: GameState, dangerOn: boolean): CoachFacts => ({
  dangerOn,
  floor: g.floor,
  floors: g.floors,
  lichDown: g.bossKilledBy !== null,
});

const cards = (floors: number): Record<StepId, { title: string; body: string }> => ({
  goal: {
    title: tr('El objetivo', 'The goal'),
    body: tr(
      'Gana quien termine con más puntos, y se lleva todo el pozo. Mata monstruos, abre cofres y baja por las escaleras hasta el Rey Liche.',
      'Whoever finishes with the most points takes the whole pot. Slay monsters, open chests and take the stairs down to the Lich King.',
    ),
  },
  move: {
    title: tr('Muévete', 'Move'),
    body: tr('Toca una casilla celeste. La niebla se despeja a medida que exploras.', 'Click a cyan tile. The fog lifts as you explore.'),
  },
  turn: {
    title: tr('Tu turno', 'Your turn'),
    body: tr(
      'Tienes 2 puntos de acción: moverte, atacar o abrir gastan uno. Para pasar antes, pulsa E.',
      'You have 2 action points: moving, attacking or opening costs one. To pass early, press E.',
    ),
  },
  fight: {
    title: tr('Pelea y saquea', 'Fight and loot'),
    body: tr('Rojo: atacar. Amarillo: abrir un cofre. Q: la habilidad de tu héroe. 1, 2 y 3: tus pociones.', 'Red: attack. Yellow: open a chest. Q: your hero’s ability. 1, 2 and 3: your potions.'),
  },
  danger: {
    title: tr('Cuidado con los monstruos', 'Mind the monsters'),
    body: tr(
      'Cuando todos jugaron su turno, los monstruos se mueven y atacan. Pulsa D (o ⚠) para ver en rojo dónde pueden golpearte.',
      'Once everyone has played, the monsters move and strike. Press D (or ⚠) to see in red where they can hit you.',
    ),
  },
  stairs: {
    title: tr('Baja de piso', 'Go deeper'),
    body: tr(
      'Cada piso tiene un guardián. Cuando cae aparece una escalera con un haz de luz: písala para bajar. Más abajo, más puntos.',
      'Every floor has a guardian. When it falls, stairs with a beam of light appear: step on them to go down. The deeper, the more points.',
    ),
  },
  lich: {
    title: tr('El Rey Liche', 'The Lich King'),
    body: tr(
      `Espera en el último piso. Quien lo mate suma +${lichBounty(floors)} puntos y termina la partida: ¡que el golpe final sea tuyo!`,
      `He waits on the last floor. Whoever kills him scores +${lichBounty(floors)} points and ends the match: make the final blow yours!`,
    ),
  },
});

export function Tutorial() {
  useLang();
  const game = useGameStore((s) => s.game);
  const log = useGameStore((s) => s.log);
  const seat = useGameStore((s) => s.localSeats[0] ?? 0);
  const busy = useGameStore((s) => s.transition !== null || s.result !== null);
  const { danger } = usePlayPrefs();
  const [read, setRead] = useState<ReadonlySet<StepId>>(new Set());
  const [seen, setSeen] = useState(tutorialSeen);
  const step = seen || !game || game.phase !== 'playing' ? null : currentStep(log, seat, read, factsOf(game, danger));
  // Every card answered: do not coach this browser again.
  const finished = !seen && !!game && game.phase === 'playing' && step === null;

  useEffect(() => {
    if (finished) setTutorialSeen(true);
  }, [finished]);

  const remember = (value: boolean) => {
    setTutorialSeen(value);
    setSeen(value);
    setRead(new Set());
  };

  if (!game || busy) return null;
  if (!step)
    return (
      <button className="btn-ghost fixed bottom-3 right-28 z-20 !rounded-full !px-3 !py-1 text-xs" onClick={() => remember(false)}>
        ? {tr('Ayuda', 'Help')}
      </button>
    );
  const card = cards(game.floors)[step];
  return (
    <aside className="panel panel-ornate pop-in fixed left-3 top-1/2 z-20 w-72 -translate-y-1/2 p-4" aria-live="polite">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-base font-bold text-gold-100">{card.title}</h3>
        <span className="text-[10px] text-slate-500">
          {STEPS.indexOf(step) + 1}/{STEPS.length}
        </span>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-300">{card.body}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <button className="text-[11px] text-slate-500 hover:text-gold-200" onClick={() => remember(true)}>
          {tr('Saltar tutorial', 'Skip tutorial')}
        </button>
        <button className="btn-primary !px-3 !py-1.5 text-xs" onClick={() => setRead(new Set([...read, step]))}>
          {tr('Entendido', 'Got it')}
        </button>
      </div>
    </aside>
  );
}
