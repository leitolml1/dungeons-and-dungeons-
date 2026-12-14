/**
 * Black-out + title card while the party goes downstairs (and a title card
 * when the raid starts). Timings match the store: the screen is fully black
 * when the scene swaps to the new floor.
 */
import { ENEMIES, THEMES } from '../../core/classes';
import { useGameStore } from '../../store/useGameStore';
import { tr } from '../../core/i18n';
import { Sigil } from './art';
import { useLang } from './useLang';

export function FloorTransition() {
  useLang();
  const ft = useGameStore((s) => s.transition);
  if (!ft) return null;
  const theme = THEMES[ft.theme];
  const intro = ft.floor === 0;
  const last = ft.floor >= ft.floors - 1;
  return (
    <div
      key={`${ft.floor}-${ft.at}`}
      className={`pointer-events-none fixed inset-0 z-30 grid place-items-center overflow-hidden ${intro ? 'floor-intro' : 'floor-descend'}`}
      style={{ background: `radial-gradient(ellipse at center, ${theme.color}2e 0%, transparent 60%), #020306` }}
    >
      <Sigil className="absolute h-[96vmin] w-[96vmin] opacity-[0.08] spin-mid" runes={36} spin={false} />
      <div className="absolute h-[78vmin] w-[78vmin]" style={{ color: theme.color }}>
        <Sigil className="h-full w-full opacity-30" runes={36} />
      </div>
      <div className="floor-title relative text-center">
        <div className="text-[11px] font-semibold tracking-[0.5em] text-slate-400 uppercase">{intro ? tr('Comienza la incursión', 'The raid begins') : tr(`${ft.by} abre el camino`, `${ft.by} leads the way`)}</div>
        <div className="mt-2 font-deco text-6xl font-black text-gold drop-shadow-[0_0_30px_rgba(0,0,0,0.9)]">
          {tr('Piso', 'Floor')} {ft.floor + 1}
          <span className="font-display text-3xl text-slate-500"> / {ft.floors}</span>
        </div>
        <div className="rune-divider mx-auto mt-2 max-w-sm font-display text-2xl font-bold" style={{ color: theme.color, textShadow: `0 0 18px ${theme.color}88` }}>
          {theme.name}
        </div>
        <div className="mt-3 text-xs tracking-[0.2em] text-slate-300 uppercase">
          {last ? tr('👑 El Rey Liche aguarda en su trono', '👑 The Lich King awaits on his throne') : `${tr('Guardián', 'Guardian')} · ${ENEMIES[theme.guardian].name}`}
        </div>
      </div>
    </div>
  );
}
