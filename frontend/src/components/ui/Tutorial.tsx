import { useEffect, useState } from 'react';
import { tr } from '../../core/i18n';
import { useGameStore } from '../../store/useGameStore';
import { STEPS, currentStep, setTutorialSeen, tutorialSeen, type StepId } from '../../store/tutorial';
import { useLang } from './useLang';

const cards = (): Record<StepId, { title: string; body: string }> => ({
  goal: {
    title: tr('El objetivo', 'The goal'),
    body: tr(
      'Gana quien termine con más puntos, y se lleva todo el pozo. Matá monstruos, abrí cofres y bajá por las escaleras hasta el Rey Liche.',
      'Whoever finishes with the most points takes the whole pot. Slay monsters, open chests and take the stairs down to the Lich King.',
    ),
  },
  move: {
    title: tr('Movete', 'Move'),
    body: tr('Tocá una casilla celeste. La niebla se despeja a medida que explorás.', 'Click a cyan tile. The fog lifts as you explore.'),
  },
  turn: {
    title: tr('Tu turno', 'Your turn'),
    body: tr(
      'Tenés 2 puntos de acción: moverte, atacar o abrir gastan uno. Para pasar antes, apretá E.',
      'You have 2 action points: moving, attacking or opening costs one. To pass early, press E.',
    ),
  },
  fight: {
    title: tr('Peleá y saqueá', 'Fight and loot'),
    body: tr('Rojo: atacar. Amarillo: abrir un cofre. Q: la habilidad de tu héroe. 1, 2 y 3: tus pociones.', 'Red: attack. Yellow: open a chest. Q: your hero’s ability. 1, 2 and 3: your potions.'),
  },
});

export function Tutorial() {
  useLang();
  const game = useGameStore((s) => s.game);
  const log = useGameStore((s) => s.log);
  const seat = useGameStore((s) => s.localSeats[0] ?? 0);
  const busy = useGameStore((s) => s.transition !== null || s.result !== null);
  const [read, setRead] = useState<ReadonlySet<StepId>>(new Set());
  const [seen, setSeen] = useState(tutorialSeen);
  const step = seen || !game || game.phase !== 'playing' ? null : currentStep(log, seat, read);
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
  const card = cards()[step];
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
