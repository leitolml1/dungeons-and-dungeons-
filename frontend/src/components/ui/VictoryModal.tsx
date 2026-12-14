import { useEffect, useState } from 'react';
import { playSfx, type SfxName } from '../../audio/sfx';
import { CLASSES } from '../../core/classes';
import { accountUrl, fromUnits, shortAddr, sym, txUrl } from '../../stellar/config';
import { tr } from '../../core/i18n';
import { useGameStore } from '../../store/useGameStore';
import { ClassCrest, CrownIcon, Embers, Sigil } from './art';
import { useLang } from './useLang';

/** Plays `name` once each time `key` takes a new non-null value. */
function useStinger(key: string | null, name: SfxName) {
  useEffect(() => {
    if (key) playSfx(name);
  }, [key, name]);
}

/** Animates a number from 0 to `target`. */
function useCountUp(target: number, ms = 1400) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setV(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

const steps = () => [tr('Resultados firmados', 'Results signed'), tr('Rivales confirman', 'Rivals confirm'), tr('Pago automático', 'Automatic payout')];
const STEP_OF = { submitting: 0, waiting: 1, claiming: 2, done: 3, disputed: 1, refunded: -1, error: -1, offline: -1 } as const;

const MESSAGE_TONE: Partial<Record<keyof typeof STEP_OF, string>> = { error: 'text-rose-300', disputed: 'text-amber-300' };

function Settlement() {
  const result = useGameStore((s) => s.result);
  if (!result) return null;
  if (result.phase === 'offline')
    return <div className="text-center text-xs text-slate-400">{tr('🎯 Partida de práctica — sin apuesta ni transacciones', '🎯 Practice match — no stake, no transactions')}</div>;
  const at = STEP_OF[result.phase];
  const STEPS = steps();
  return (
    <div>
      <div className="flex items-center">
        {STEPS.map((label, i) => {
          const done = at > i;
          const active = at === i;
          return (
            <div key={label} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <span
                  className={`grid h-7 w-7 rotate-45 place-items-center rounded-md border-2 text-xs font-black transition ${
                    done ? 'border-emerald-300 bg-emerald-500/30 text-emerald-100' : active ? 'pulse-ring border-gold-300 bg-gold-500/25 text-gold-100' : 'border-slate-700 bg-obsidian-900 text-slate-600'
                  }`}
                >
                  <span className="-rotate-45">{done ? '✔' : i + 1}</span>
                </span>
                <span className={`text-[10px] whitespace-nowrap ${done ? 'text-emerald-300' : active ? 'text-gold-200' : 'text-slate-600'}`}>
                  {label}
                </span>
              </div>
              {i < STEPS.length - 1 && <div className={`mx-2 mb-4 h-0.5 flex-1 rounded ${at > i ? 'bg-emerald-400/70' : 'bg-slate-700'}`} />}
            </div>
          );
        })}
      </div>
      {(result.message || result.phase === 'error') && (
        <div className={`mt-2 text-center text-xs ${MESSAGE_TONE[result.phase] ?? 'text-slate-400'}`}>{result.message ?? tr('Error on-chain', 'On-chain error')}</div>
      )}
    </div>
  );
}

export function VictoryModal() {
  useLang();
  const { result, game, wallet, localSeats, txs, tokenKey, verifyReplay, claimPrize, retrySettlement, backToMenu, mode } = useGameStore();
  const top = result?.standings[0];
  const score = useCountUp(top?.finalScore ?? 0);
  const prize = useCountUp(result?.prize !== undefined ? Number(fromUnits(result.prize)) : 0, 1800);
  const myIdx = localSeats[0] ?? 0;
  // No payout on-chain: the local ranking must not read as a win.
  const voided = result?.phase === 'disputed' || result?.phase === 'refunded';
  const iWon = !voided && top?.idx === myIdx;
  // Fanfare / lament when the results open, coins when the pot lands in this wallet.
  useStinger(result && top && !voided ? `${result.hashHex}:${iWon}` : null, iWon ? 'victory' : 'defeat');
  useStinger(result?.phase === 'done' && result.claimed && iWon ? result.hashHex : null, 'payout');
  if (!result || !game || !top) return null;
  const pending = result.phase === 'submitting' || result.phase === 'waiting' || result.phase === 'claiming';
  // The contract pays the winner automatically; the claim button is only a fallback.
  const canClaim = result.phase === 'done' && !result.claimed && result.winner === wallet?.address;
  const autoPaid = result.phase === 'done' && result.claimed && result.prize !== undefined;
  const winColor = CLASSES[top.classId].color;
  const others = result.standings.slice(1);

  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-[3px]">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {iWon && <div className="rays" />}
        <div className="absolute left-1/2 top-[30%] h-[60vmin] w-[60vmin] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl" style={{ background: iWon ? '#f0b54a33' : '#7f1d1d33' }} />
        {iWon && <Embers count={34} seed={11} />}
      </div>

      <div className="panel panel-ornate pop-in relative w-[min(680px,96vw)] p-6 sm:p-8">
        <div className="relative text-center">
          <div className="relative mx-auto -mt-2 grid h-32 w-32 place-items-center">
            <Sigil className={`absolute inset-0 ${iWon ? 'text-gold-300/60' : 'text-rose-400/40'}`} runes={30} />
            <div className="levitate relative">
              {iWon ? <CrownIcon size={78} /> : <ClassCrest id={top.classId} size={60} glow />}
            </div>
          </div>
          <div className="mt-1 text-[11px] font-bold tracking-[0.5em] uppercase" style={{ color: iWon ? '#f0cd7c' : '#fda4af' }}>
            {voided ? tr('Sin ganador', 'No winner') : iWon ? tr('Victoria', 'Victory') : tr('Derrota', 'Defeat')}
          </div>
          <h2 className={`font-deco text-[clamp(2rem,5vw,3rem)] leading-tight font-black ${iWon ? 'text-gold drop-shadow-[0_0_24px_rgba(240,205,124,0.5)]' : 'text-slate-200'}`}>
            {voided
              ? result.phase === 'disputed'
                ? tr('Resultado en disputa', 'Result disputed')
                : tr('Entradas devueltas', 'Entries refunded')
              : iWon
                ? mode === 'practice'
                  ? tr('¡Mazmorra conquistada!', 'Dungeon conquered!')
                  : tr('¡El pozo es tuyo!', 'The pot is yours!')
                : tr(`Gana ${top.name}`, `${top.name} wins`)}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {game.bossKilledBy !== null
              ? tr(
                  `${game.players[game.bossKilledBy].name} derrotó al Rey Liche en la ronda ${game.round}.`,
                  `${game.players[game.bossKilledBy].name} defeated the Lich King in round ${game.round}.`,
                )
              : tr(
                  `Se agotaron las ${game.maxRounds} rondas en el piso ${game.floor + 1} de ${game.floors}.`,
                  `All ${game.maxRounds} rounds ran out on floor ${game.floor + 1} of ${game.floors}.`,
                )}
          </p>
          {result.prize !== undefined && (
            <div
              className={`mt-4 inline-flex items-baseline gap-2 rounded-2xl border px-6 py-2 ${
                iWon ? 'border-gold-300/60 bg-gold-500/10 shadow-[0_0_40px_-10px_#f0cd7c]' : 'border-slate-600 bg-obsidian-800/80'
              }`}
            >
              <span className="text-[10px] font-bold tracking-[0.25em] text-slate-400 uppercase">{iWon ? tr('Ganaste', 'You won') : tr('Pozo', 'Pot')}</span>
              <span className={`font-display text-4xl font-black tabular-nums ${iWon ? 'text-gold' : 'text-slate-200'}`}>{prize.toFixed(2)}</span>
              <span className="font-display text-lg text-gold-200">{sym(tokenKey)}</span>
            </div>
          )}
          {result.refereed && (
            <div className="fade-up mt-2 text-xs text-amber-300">
              {tr('⚖ Los resultados no coincidían: el árbitro re-jugó la partida en el contrato y pagó al ganador real.', '⚖ The results differed: the referee replayed the match on-chain and paid the real winner.')}
            </div>
          )}
          {autoPaid && (
            <div className="fade-up mt-2 text-xs text-emerald-300">
              {iWon
                ? tr('💸 Ya está en tu wallet: el contrato te pagó automáticamente.', '💸 It is already in your wallet: the contract paid you automatically.')
                : tr(`💸 Pagado automáticamente a ${top.name}.`, `💸 Paid automatically to ${top.name}.`)}
            </div>
          )}
        </div>

        {/* champion card + the rest */}
        <div className="mt-6 space-y-2">
          <div
            className="fade-up flex items-center gap-4 rounded-2xl border px-4 py-3"
            style={{ borderColor: `${winColor}99`, background: `linear-gradient(100deg, ${winColor}30, transparent 60%), #0a0b12`, boxShadow: `0 0 30px -12px ${winColor}` }}
          >
            <span className="grid h-8 w-8 place-items-center rounded-full text-sm font-black text-gold-900" style={{ background: 'linear-gradient(180deg,#fff3c4,#d9a54b)' }}>
              1
            </span>
            <ClassCrest id={top.classId} size={40} glow />
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-lg font-extrabold" style={{ color: winColor }}>
                {top.name} {top.idx === myIdx && <span className="text-xs text-sky-300">{tr('(tú)', '(you)')}</span>}
              </div>
              <div className="text-[10px] tracking-[0.18em] text-slate-500 uppercase">{CLASSES[top.classId].name}</div>
            </div>
            <div className="text-right">
              <div className="font-display text-3xl font-black text-gold tabular-nums">{Math.round(score)}</div>
              {top.bonus > 0 && <div className="text-[10px] text-pink-300">incl. +{top.bonus} {tr('bardo', 'bard')}</div>}
            </div>
          </div>
          {others.map((st, i) => (
            <div key={st.id} className="fade-up flex items-center gap-3 rounded-xl bg-obsidian-900/70 px-4 py-2" style={{ animationDelay: `${(i + 1) * 120}ms` }}>
              <span className="w-8 text-center font-display text-slate-500">{i + 2}</span>
              <ClassCrest id={st.classId} size={24} />
              <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: CLASSES[st.classId].color }}>
                {st.name} {st.idx === myIdx && <span className="text-xs text-sky-300">{tr('(tú)', '(you)')}</span>}
              </span>
              {st.bonus > 0 && <span className="text-[10px] text-pink-300">+{st.bonus} {tr('bardo', 'bard')}</span>}
              <span className="font-display text-xl text-gold-200 tabular-nums">{st.finalScore}</span>
            </div>
          ))}
        </div>

        <div className="mt-5 space-y-3 rounded-xl border border-gold-700/25 bg-obsidian-900/70 p-4 text-xs">
          <Settlement />
          {result.winner && (
            <div className="flex justify-between border-t border-gold-700/20 pt-2">
              <span className="text-slate-400">{tr('Ganador on-chain', 'On-chain winner')}</span>
              <a className="font-mono text-sky-300 hover:underline" href={accountUrl(result.winner)} target="_blank" rel="noreferrer">
                {shortAddr(result.winner)}
              </a>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t border-gold-700/20 pt-2">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] text-slate-500">actions_hash · {tr('SHA-256 del replay', 'replay SHA-256')}</div>
              <div className="truncate font-mono text-[10px] text-slate-300" title={result.hashHex}>
                {result.hashHex}
              </div>
            </div>
            <button className="btn-ghost !py-1 text-xs" onClick={verifyReplay}>
              {tr('🔁 Verificar replay', '🔁 Verify replay')}
            </button>
          </div>
          {result.verified === true && <div className="text-emerald-300">{tr('✔ Replay determinista idéntico: la partida es auditable.', '✔ Identical deterministic replay: the match is auditable.')}</div>}
          {result.verified === false && <div className="text-rose-300">{tr('✖ ¡El replay no coincide!', '✖ The replay does not match!')}</div>}
          {txs.length > 0 && (
            <details>
              <summary className="cursor-pointer text-slate-400">{tr('Transacciones', 'Transactions')} ({txs.length})</summary>
              <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">
                {txs.map((t) => (
                  <li key={t.hash} className="flex justify-between gap-2">
                    <span className="truncate text-slate-300">{t.label}</span>
                    <a className="font-mono text-sky-400 hover:underline" href={txUrl(t.hash)} target="_blank" rel="noreferrer">
                      {t.hash.slice(0, 10)}…
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <div className="mt-5 flex gap-2">
          {result.phase === 'error' && (
            <button className="btn-cta flex-1" onClick={retrySettlement}>
              {tr('↻ Reintentar liquidación', '↻ Retry settlement')}
            </button>
          )}
          {result.phase === 'disputed' && (
            <button className="btn-ghost flex-1" onClick={retrySettlement}>
              {tr('↻ Devolver las entradas', '↻ Refund the entries')}
            </button>
          )}
          {canClaim && (
            <button className="btn-cta cta-glow flex-1" onClick={claimPrize}>
              {tr('💰 Cobrar premio', '💰 Claim prize')}
            </button>
          )}
          <button className={`${!canClaim && result.phase !== 'error' ? 'btn-cta' : 'btn-primary'} flex-1`} disabled={pending} onClick={backToMenu}>
            {pending ? tr('Liquidando…', 'Settling…') : tr('Volver al menú', 'Back to menu')}
          </button>
        </div>
      </div>
    </div>
  );
}
