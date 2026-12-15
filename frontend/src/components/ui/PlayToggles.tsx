import { useEffect, type ReactNode } from 'react';
import { tr } from '../../core/i18n';
import { toggleDanger, toggleSpeed, usePlayPrefs } from '../../store/playPrefs';
import { useLang } from './useLang';

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

function Toggle({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={`grid h-8 min-w-8 place-items-center rounded-full border px-2 font-display text-[12px] font-bold transition ${
        on ? 'border-gold-300/80 bg-gold-500/25 text-gold-50 shadow-[0_0_12px_rgba(251,191,36,0.35)]' : 'border-gold-700/40 bg-obsidian-900/80 text-slate-400 hover:text-gold-100'
      }`}
    >
      {children}
    </button>
  );
}

/** Game speed (×2 shortens every animation and the bots' pause) and the danger overlay (also the D key). */
export function PlayToggles() {
  useLang();
  const { speed, danger } = usePlayPrefs();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'd' || e.key === 'D') toggleDanger();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="flex items-center gap-2">
      <Toggle
        on={danger}
        onClick={toggleDanger}
        label={danger ? tr('Ocultar zonas de peligro (D)', 'Hide danger zones (D)') : tr('Ver dónde pueden pegarte los monstruos (D)', 'Show where the monsters can hit you (D)')}
      >
        <span className={danger ? 'text-rose-300' : ''}>⚠</span>
      </Toggle>
      <Toggle
        on={speed === 2}
        onClick={toggleSpeed}
        label={speed === 2 ? tr('Velocidad normal', 'Normal speed') : tr('Animaciones al doble de velocidad', 'Animations at double speed')}
      >
        ×2
      </Toggle>
    </div>
  );
}
