import { useSyncExternalStore } from 'react';
import { getSound, setSound, subscribeSound, toggleMute } from '../../audio/settings';
import { tr } from '../../core/i18n';
import { useLang } from './useLang';

const useSound = () => useSyncExternalStore(subscribeSound, getSound, getSound);

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
      {muted ? (
        <path d="m16 9 5 6m0-6-5 6" />
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 5.5a9 9 0 0 1 0 13" />
        </>
      )}
    </svg>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-[11px] text-slate-300">
      <span className="w-14 shrink-0">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="h-1 w-24 cursor-pointer accent-amber-400"
        aria-label={label}
      />
    </label>
  );
}

/** Mute toggle (also the M key) with music / effects sliders on hover. */
export function SoundControls() {
  useLang();
  const s = useSound();
  const label = s.muted ? tr('Activar sonido (M)', 'Unmute (M)') : tr('Silenciar (M)', 'Mute (M)');
  return (
    <div className="group relative">
      <button
        onClick={toggleMute}
        aria-pressed={s.muted}
        aria-label={label}
        title={label}
        className={`grid h-8 w-8 place-items-center rounded-full border border-gold-700/40 bg-obsidian-900/80 transition hover:text-gold-100 ${
          s.muted ? 'text-rose-300' : 'text-gold-300'
        }`}
      >
        <SpeakerIcon muted={s.muted} />
      </button>
      <div className="invisible absolute right-0 top-full z-50 pt-1.5 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
        <div className="flex flex-col gap-2 rounded-lg border border-gold-700/40 bg-obsidian-900/95 px-3 py-2.5 shadow-xl">
          <Slider label={tr('Música', 'Music')} value={s.music} onChange={(music) => setSound({ music, muted: false })} />
          <Slider label={tr('Efectos', 'Effects')} value={s.sfx} onChange={(sfx) => setSound({ sfx, muted: false })} />
        </div>
      </div>
    </div>
  );
}
