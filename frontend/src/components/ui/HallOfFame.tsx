/** Who has won what, rebuilt from the vault's storage: no database to trust. */
import { tr } from '../../core/i18n';
import { champions, finished, secondsSince } from '../../store/records';
import { STELLAR, accountUrl, contractUrl, fromUnits, shortAddr, tokenLabel } from '../../stellar/config';
import { useChainHistory } from './useChainHistory';

const REFRESH_MS = 60_000;
/** Lets the menu paint first. */
const DELAY_MS = 2600;

const ago = (seconds: number) => {
  if (seconds < 90) return tr('recién', 'just now');
  const [n, unit] = seconds < 3600 ? [seconds / 60, 'min'] : seconds < 86_400 ? [seconds / 3600, 'h'] : [seconds / 86_400, 'd'];
  return tr(`hace ${Math.round(n)} ${unit}`, `${Math.round(n)} ${unit} ago`);
};

function Address({ value }: { value: string }) {
  return (
    <a className="font-mono text-sky-300 hover:underline" href={accountUrl(value)} target="_blank" rel="noreferrer">
      {shortAddr(value)}
    </a>
  );
}

export function HallOfFame() {
  const { history, failed } = useChainHistory(REFRESH_MS, DELAY_MS);
  const ranking = history ? champions(history.matches).filter((c) => c.wins > 0).slice(0, 5) : [];
  const results = history ? finished(history.matches, 6) : [];

  return (
    <section className="panel panel-ornate mt-6 p-4 sm:p-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="step-title">🏆 {tr('Salón de la fama', 'Hall of fame')}</h3>
        <a className="text-[11px] text-slate-500 hover:text-gold-200" href={contractUrl(STELLAR.vault)} target="_blank" rel="noreferrer">
          {tr('leído directo del contrato', 'read straight from the contract')} ↗
        </a>
      </div>

      {!results.length && (
        <p className="text-xs text-slate-500">
          {history
            ? tr('Todavía no hay partidas terminadas. La primera corona está libre.', 'No finished matches yet. The first crown is up for grabs.')
            : failed
              ? tr('No se pudo leer la blockchain; reintentando…', 'Could not read the chain; retrying…')
              : tr('Leyendo la blockchain…', 'Reading the chain…')}
        </p>
      )}

      {results.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="label">{tr('Campeones', 'Champions')}</div>
            <ol className="space-y-1">
              {ranking.map((c, i) => (
                <li key={c.address} className="flex items-center gap-2 rounded-lg bg-obsidian-900/70 px-2.5 py-1.5 text-xs">
                  <span className={`w-5 text-center font-display font-bold ${i === 0 ? 'text-gold' : 'text-slate-500'}`}>{i + 1}</span>
                  <Address value={c.address} />
                  <span className="flex-1 text-right text-slate-500">
                    {c.wins}/{c.played} {tr('ganadas', 'won')}
                  </span>
                  <b className="w-20 text-right font-display text-gold-200 tabular-nums">{fromUnits(c.winnings)} USD</b>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <div className="label">{tr('Últimas partidas', 'Latest matches')}</div>
            <ul className="space-y-1">
              {results.map((r) => (
                <li key={r.id.toString()} className="flex items-center gap-2 rounded-lg bg-obsidian-900/70 px-2.5 py-1.5 text-xs">
                  <b className="font-display text-slate-400">#{r.id.toString()}</b>
                  {r.winner && <Address value={r.winner} />}
                  <span className="flex-1 truncate text-right text-slate-500">
                    {r.players} {tr('héroes', 'heroes')} · {r.floors} {r.floors === 1 ? tr('piso', 'floor') : tr('pisos', 'floors')} · {ago(secondsSince(r.startedLedger, history!.latestLedger))}
                  </span>
                  <b className="text-right font-display text-gold-300 tabular-nums">
                    {fromUnits(r.prize)} {tokenLabel(r.token)}
                  </b>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
