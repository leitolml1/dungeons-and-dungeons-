import { setLang } from '../../core/i18n';
import { useLang } from './useLang';

/** Español / English switch. */
export function LangSwitch() {
  const lang = useLang();
  return (
    <div className="flex rounded-full border border-gold-700/40 bg-obsidian-900/80 p-0.5" role="group" aria-label="Idioma / Language">
      {(['es', 'en'] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          title={l === 'es' ? 'Español' : 'English'}
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase transition ${
            lang === l ? 'bg-gradient-to-b from-gold-200 to-gold-500 text-gold-900' : 'text-slate-400 hover:text-gold-100'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
