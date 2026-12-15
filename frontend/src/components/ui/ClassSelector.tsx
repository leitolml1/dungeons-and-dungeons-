import { CLASSES, CLASS_LIST } from '../../core/classes';
import type { ClassId } from '../../core/types';
import { useGameStore } from '../../store/useGameStore';
import { tr } from '../../core/i18n';
import { CLASS_ROLE, ClassCrest } from './art';

/** Kept for places that still want a one-character class marker (combat log, titles). */
export const CLASS_ICON: Record<ClassId, string> = { 0: '⚔️', 1: '🔮', 2: '🗡️', 3: '🎻' };

/** The strongest hero fills each bar. */
const highest = (stat: 'hp' | 'atk' | 'def') => Math.max(...CLASS_LIST.map((c) => c[stat]));
const MAX = { hp: highest('hp'), atk: highest('atk'), def: highest('def') };

function Pips({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const lit = Math.max(1, Math.round((value / max) * 5));
  return (
    <div className="flex items-center gap-1.5 text-[9px] font-semibold tracking-wider text-slate-500">
      <span className="w-6">{label}</span>
      <div className="flex gap-[3px]">
        {Array.from({ length: 5 }, (_, i) => (
          <span
            key={i}
            className="h-1.5 w-3 -skew-x-12 rounded-[1px]"
            style={i < lit ? { background: color, boxShadow: `0 0 6px ${color}99` } : { background: '#1d2030' }}
          />
        ))}
      </div>
    </div>
  );
}

export function ClassSelector() {
  const classId = useGameStore((s) => s.classId);
  const set = useGameStore((s) => s.set);
  const sel = CLASSES[classId];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {CLASS_LIST.map((c) => {
          const on = c.id === classId;
          return (
            <button
              key={c.id}
              onClick={() => set({ classId: c.id })}
              className={`group relative flex flex-col items-center overflow-hidden rounded-xl border px-2 pb-3 pt-4 text-center transition duration-200 ${
                on ? 'border-transparent' : 'border-gold-700/30 bg-obsidian-900/60 hover:-translate-y-0.5 hover:border-gold-400/50'
              }`}
              style={
                on
                  ? {
                      background: `radial-gradient(ellipse at 50% 0%, ${c.color}40, transparent 70%), linear-gradient(180deg, #1a1d2b, #0a0b12)`,
                      boxShadow: `0 0 0 1.5px ${c.color}, 0 12px 34px -12px ${c.color}, inset 0 1px 0 rgba(255,255,255,.08)`,
                    }
                  : undefined
              }
            >
              {on && <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${c.color}, transparent)` }} />}
              <div className={on ? 'levitate' : 'transition group-hover:scale-105'}>
                <ClassCrest id={c.id} size={on ? 58 : 50} glow={on} />
              </div>
              <div className="mt-2 font-display text-[15px] font-extrabold tracking-wide" style={{ color: on ? c.color : '#e7e2d6' }}>
                {c.name}
              </div>
              <div className="mb-2 text-[9.5px] uppercase tracking-[0.14em] text-slate-500">{CLASS_ROLE[c.id]()}</div>
              <div className="space-y-1">
                <Pips label="HP" value={c.hp} max={MAX.hp} color="#4ade80" />
                <Pips label="ATK" value={c.atk} max={MAX.atk} color="#fb7185" />
                <Pips label="DEF" value={c.def} max={MAX.def} color="#7dd3fc" />
              </div>
            </button>
          );
        })}
      </div>

      <div
        key={sel.id}
        className="pop-in flex gap-3 rounded-xl border p-3"
        style={{ borderColor: `${sel.color}55`, background: `linear-gradient(100deg, ${sel.color}1c, transparent 55%), #0a0b12cc` }}
      >
        <div className="hidden shrink-0 sm:block">
          <ClassCrest id={sel.id} size={44} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="font-display text-sm font-bold text-gold-200">✦ {sel.ability.name}</span>
            <span className="text-[10px] tracking-wider text-slate-500 uppercase">
              HP {sel.hp} · ATK {sel.atk} · DEF {sel.def} · {tr('Mov', 'Move')} {sel.mov} · {tr('Rango', 'Range')} {sel.range}
            </span>
          </div>
          <p className="mt-0.5 text-[12px] leading-snug text-slate-300">{sel.ability.description}</p>
          <p className="mt-1 text-[11px] italic" style={{ color: sel.color }}>
            {tr('Pasiva', 'Passive')}: {sel.passive}
          </p>
        </div>
      </div>
    </div>
  );
}
