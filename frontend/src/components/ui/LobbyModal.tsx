import { useEffect, useState, type ReactNode } from 'react';
import { CLASSES, ENEMIES, THEMES, floorTheme } from '../../core/classes';
import { MAX_FLOORS, roundsFor } from '../../core/types';
import {
  AVAILABLE_TOKENS,
  STAKE_OPTIONS,
  STELLAR,
  TOKEN_LABEL,
  accountUrl,
  contractUrl,
  fromUnits,
  networkReady,
  setNetwork,
  shortAddr,
  sym,
  toUnits,
  txUrl,
  type NetworkId,
  type TokenKey,
} from '../../stellar/config';
import { tr } from '../../core/i18n';
import type { PlayerEntry } from '../../stellar/vaultTypes';
import { HallOfFame } from './HallOfFame';
import { OpenRooms } from './OpenRooms';
import { openGuide } from '../../store/guide';
import { useGameStore, type Mode } from '../../store/useGameStore';
import { ClassCrest, CoinStack, MenuBackdrop, ModeIcon, Sigil } from './art';
import { ClassSelector } from './ClassSelector';
import { LangSwitch } from './LangSwitch';
import { SoundControls } from './SoundControls';
import { useLang } from './useLang';

function Step({ n, title, aside, children }: { n: number; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="step-title">
          <span className="step-num">
            <span className="-rotate-45 text-[11px] text-gold-100">{n}</span>
          </span>
          {title}
        </h3>
        {aside && <span className="text-[10px] text-slate-500">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Wallet & network
// ---------------------------------------------------------------------------

function WalletBox() {
  const { wallet, balance, tokenKey, connectWallet, disconnect, faucet, busy } = useGameStore();
  if (!wallet) {
    return (
      <div className="space-y-2 rounded-xl border border-arcane-400/25 bg-sky-950/20 p-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <button className="btn-primary" disabled={!!busy} onClick={() => connectWallet('kit')}>
            {tr('🔐 Conectar wallet', '🔐 Connect wallet')}
          </button>
          {STELLAR.testFunds && (
            <button className="btn-ghost font-semibold" disabled={!!busy} onClick={() => connectWallet('burner')}>
              {tr('⚡ Wallet rápida (Testnet)', '⚡ Quick wallet (Testnet)')}
            </button>
          )}
        </div>
        <p className="text-[11px] leading-snug text-slate-500">
          {STELLAR.testFunds
            ? tr(
                'Wallet: Varial/Freighter, xBull o Albedo. La wallet rápida crea una cuenta Testnet en tu navegador y la fondea sola: cero popups, ideal para jueces.',
                'Wallet: Varial/Freighter, xBull or Albedo. The quick wallet creates a Testnet account in your browser and funds it by itself: zero popups, ideal for judges.',
              )
            : tr(
                'Mainnet usa dinero real: conecta una wallet con XLM para comisiones y USDC para la apuesta (Varial/Freighter, MetaMask, xBull…).',
                'Mainnet uses real money: connect a wallet with XLM for fees and USDC for the stake (Varial/Freighter, MetaMask, xBull…).',
              )}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-950/20 p-3">
      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
      <div className="min-w-0 flex-1">
        <div className="text-[10px] tracking-wider text-slate-500 uppercase">{wallet.label}</div>
        <a className="font-mono text-sm text-sky-300 hover:underline" href={accountUrl(wallet.address)} target="_blank" rel="noreferrer">
          {shortAddr(wallet.address)}
        </a>
      </div>
      <div className="text-right">
        <div className="text-[10px] tracking-wider text-slate-500 uppercase">{tr('Saldo', 'Balance')}</div>
        <div className="font-display text-lg font-bold text-emerald-300 tabular-nums">
          {balance === null ? '…' : fromUnits(balance)} <span className="text-xs text-slate-400">{sym(tokenKey)}</span>
        </div>
      </div>
      <div className="flex gap-1.5">
        {STELLAR.testFunds && (
          <button className="btn-ghost !px-2.5 !py-1.5 text-xs" disabled={!!busy} onClick={faucet} title={tr(`Pide 100 ${sym(tokenKey)} de prueba al faucet`, `Get 100 test ${sym(tokenKey)} from the faucet`)}>
            🚰 +100
          </button>
        )}
        <button className="btn-ghost !px-2.5 !py-1.5 text-xs" onClick={disconnect}>
          {tr('Salir', 'Log out')}
        </button>
      </div>
    </div>
  );
}

const modes = (): { id: Mode; label: string; sub: string; testnetOnly?: boolean }[] => [
  { id: 'bot', label: tr('vs IA', 'vs AI'), sub: tr('apuesta on-chain', 'on-chain stake'), testnetOnly: true },
  { id: 'p2p', label: tr('Multijugador', 'Multiplayer'), sub: tr('P2P · 2-4 héroes', 'P2P · 2-4 heroes') },
  { id: 'practice', label: tr('Práctica', 'Practice'), sub: tr('offline · sin wallet', 'offline · no wallet') },
];

const NETS: { id: NetworkId; label: string }[] = [
  { id: 'testnet', label: 'Testnet' },
  { id: 'mainnet', label: 'Mainnet' },
];

/** Testnet / Mainnet switch (reloads the app on the chosen network). */
function NetworkSwitch() {
  const choose = (id: NetworkId) => {
    if (id === STELLAR.id || !networkReady(id)) return;
    if (id === 'mainnet' && !confirm(tr('Mainnet usa USDC REAL: lo que apuestes se puede perder. ¿Cambiar a Mainnet?', 'Mainnet uses REAL USDC: what you stake can be lost. Switch to Mainnet?'))) return;
    setNetwork(id);
  };
  return (
    <div className="flex items-center gap-2">
      <div className="flex rounded-full border border-gold-700/40 bg-obsidian-900/80 p-0.5">
        {NETS.map((n) => {
          const ready = networkReady(n.id);
          const on = STELLAR.id === n.id;
          return (
            <button
              key={n.id}
              onClick={() => choose(n.id)}
              disabled={!ready}
              title={
                ready
                  ? n.id === 'mainnet'
                    ? tr('USDC real', 'Real USDC')
                    : tr('Dinero de prueba', 'Test money')
                  : tr('Próximamente: durante la hackatón se juega en Testnet, con dinero de prueba', 'Coming soon: during the hackathon the game runs on Testnet, with test money')
              }
              className={`rounded-full px-3 py-1 text-[11px] font-bold tracking-wider uppercase transition ${
                on
                  ? n.id === 'mainnet'
                    ? 'bg-emerald-400/90 text-emerald-950'
                    : 'bg-gradient-to-b from-gold-200 to-gold-500 text-gold-900'
                  : ready
                    ? 'text-slate-400 hover:text-gold-100'
                    : 'cursor-not-allowed text-slate-600'
              }`}
            >
              {n.id === 'testnet' ? '🧪 ' : '💵 '}
              {n.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pot + descent
// ---------------------------------------------------------------------------

function PotShowcase() {
  const { mode, entryFee, tokenKey, botCount, maxPlayers } = useGameStore();
  const practice = mode === 'practice';
  const seats = mode === 'bot' ? botCount + 1 : maxPlayers;
  return (
    <div className="panel panel-ornate flex items-center gap-4 overflow-hidden px-5 py-4">
      <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-gold-400/15 blur-3xl" />
      <div className={practice ? 'opacity-40 grayscale' : 'levitate'}>
        <CoinStack size={60} />
      </div>
      <div className="relative min-w-0">
        <div className="label !mb-0">{practice ? tr('Sin apuesta', 'No stake') : mode === 'bot' ? tr('Pozo del ganador', 'Winner’s pot') : tr('Pozo con la sala llena', 'Pot with a full room')}</div>
        {practice ? (
          <div className="font-display text-2xl font-bold text-slate-300">{tr('Modo práctica', 'Practice mode')}</div>
        ) : (
          <div className="font-display text-4xl leading-none font-black text-gold tabular-nums">
            {fromUnits(toUnits(entryFee) * BigInt(seats))} <span className="text-lg">{sym(tokenKey)}</span>
          </div>
        )}
        <div className="mt-1 text-[11px] text-slate-400">
          {practice
            ? tr('Juega contra bots sin blockchain. Ideal para aprender.', 'Play against bots without a blockchain. Great for learning.')
            : tr(
                `${seats} héroes × ${entryFee} ${sym(tokenKey)} · el 100% para quien haga más puntos, pagado al instante`,
                `${seats} heroes × ${entryFee} ${sym(tokenKey)} · 100% to the top scorer, paid instantly`,
              )}
        </div>
      </div>
    </div>
  );
}

const floorHint = (n: number) => (tr('Rápida|Corta|Clásica|Larga|Épica', 'Quick|Short|Classic|Long|Epic').split('|')[n - 1] ?? '');
const floorsWord = (n: number) => (n === 1 ? tr('piso', 'floor') : tr('pisos', 'floors'));

/** Raid depth as a cross-section of the dungeon: click a stratum to dig that deep. */
function DescentPicker() {
  const mode = useGameStore((s) => s.mode);
  const floors = useGameStore((s) => s.floors);
  const set = useGameStore((s) => s.set);
  return (
    <div className="panel p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="step-title !text-[12px]">{mode === 'p2p' ? tr('Profundidad de tu sala', 'Your room’s depth') : tr('Profundidad', 'Depth')}</h3>
        <span className="text-[11px] text-slate-400">
          <b className="text-gold-200">{floorHint(floors)}</b> · {floors} {floorsWord(floors)} · {roundsFor(floors)} {tr('rondas', 'rounds')}
        </span>
      </div>
      <div className="relative space-y-1.5">
        {Array.from({ length: MAX_FLOORS }, (_, i) => {
          const active = i < floors;
          const theme = THEMES[floorTheme(i, active ? floors : MAX_FLOORS)];
          const last = active && i === floors - 1;
          const guardian = ENEMIES[theme.guardian].name;
          return (
            <button
              key={i}
              onClick={() => set({ floors: i + 1 })}
              className={`group relative flex w-full items-center gap-3 overflow-hidden rounded-lg border py-2 pr-3 text-left transition ${
                active ? 'hover:brightness-125' : 'border-dashed border-slate-700/70 opacity-55 hover:opacity-90'
              }`}
              style={{
                marginLeft: `${i * 10}px`,
                width: `calc(100% - ${i * 10}px)`,
                paddingLeft: 12,
                ...(active
                  ? {
                      borderColor: last ? '#d8b4fe' : `${theme.color}55`,
                      background: `linear-gradient(90deg, ${theme.color}${last ? '38' : '24'}, ${theme.color}08 70%), #0a0b12`,
                      boxShadow: last ? `0 0 22px -6px ${theme.color}, inset 0 0 0 1px ${theme.color}55` : undefined,
                    }
                  : {}),
              }}
            >
              <span
                className="grid h-7 w-7 shrink-0 rotate-45 place-items-center rounded-md border text-[12px] font-bold"
                style={active ? { borderColor: theme.color, background: `${theme.color}26`, color: theme.color } : { borderColor: '#334155', color: '#64748b' }}
              >
                <span className="-rotate-45">{i + 1}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-[13px] font-bold" style={{ color: active ? theme.color : '#64748b' }}>
                  {active ? theme.name : tr('Más profundo…', 'Deeper…')}
                </span>
                <span className="block truncate text-[10.5px] text-slate-400">
                  {active
                    ? last
                      ? tr('👑 Rey Liche en su trono', '👑 The Lich King on his throne')
                      : `${tr('Guardián', 'Guardian')}: ${guardian}`
                    : tr(`Clic para bajar ${i + 1} pisos`, `Click to dig ${i + 1} floors deep`)}
                </span>
              </span>
              {last && <span className="shrink-0 text-[10px] font-bold tracking-widest text-purple-200 uppercase">{tr('Final', 'Final')}</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] leading-snug text-slate-500">
        {tr('Cada piso es un laberinto aleatorio cubierto de ', 'Every floor is a random maze covered in ')}
        <b className="text-slate-300">{tr('niebla', 'fog')}</b>. {tr('El ', 'The ')}
        <b className="text-slate-300">{tr('jefe guardián', 'guardian boss')}</b>
        {tr(
          ' se esconde en la sala más profunda: encontralo y matalo para abrir la escalera. Desde el piso 2 hay ',
          ' hides in the deepest room: find it and kill it to open the stairs. From floor 2 on there are ',
        )}
        <b className="text-gold-300">{tr('campeones', 'champions')}</b>
        {tr(' y el botín mejora con la profundidad.', ' and the loot gets better the deeper you go.')}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stake
// ---------------------------------------------------------------------------

function StakeConfig() {
  const { mode, tokenKey, entryFee, botCount, maxPlayers, set, refreshBalance, playerName } = useGameStore();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="label">{tr('Tu nombre', 'Your name')}</span>
        <input className="input" maxLength={16} value={playerName} onChange={(e) => set({ playerName: e.target.value })} />
      </label>
      {mode !== 'p2p' ? (
        <div>
          <span className="label">{tr('Rivales IA', 'AI rivals')}</span>
          <div className="flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <button key={n} className={`chip flex-1 !py-2 font-semibold ${botCount === n ? 'chip-on' : ''}`} onClick={() => set({ botCount: n })}>
                {n} bot{n > 1 ? 's' : ''}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div>
          <span className="label">{tr('Héroes en tu sala', 'Heroes in your room')}</span>
          <div className="flex gap-1.5">
            {[2, 3, 4].map((n) => (
              <button key={n} className={`chip flex-1 !py-2 font-semibold ${maxPlayers === n ? 'chip-on' : ''}`} onClick={() => set({ maxPlayers: n })}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      {mode !== 'practice' && (
        <>
          <div>
            <span className="label">{mode === 'p2p' ? tr('Apuesta de tu sala', 'Your room’s stake') : tr('Tu apuesta', 'Your stake')}</span>
            <div className="flex gap-1.5">
              {STAKE_OPTIONS.map((v) => (
                <button
                  key={v}
                  onClick={() => set({ entryFee: v })}
                  className={`chip flex flex-1 items-center justify-center gap-1.5 !py-2 ${entryFee === v ? 'chip-on' : ''}`}
                >
                  <span
                    className="grid h-5 w-5 place-items-center rounded-full text-[9px] font-black text-gold-900"
                    style={{ background: 'radial-gradient(circle at 35% 30%, #fff3c4, #e2b154 55%, #8a5a1c)' }}
                  >
                    $
                  </span>
                  <b className="text-sm">{v}</b>
                  <span className="text-[10px] text-slate-400">USD</span>
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="label">{tr('Moneda', 'Currency')}</span>
            <select
              className="input"
              value={tokenKey}
              onChange={(e) => {
                set({ tokenKey: e.target.value as TokenKey });
                setTimeout(refreshBalance);
              }}
            >
              {AVAILABLE_TOKENS.map((k) => (
                <option key={k} value={k}>
                  {TOKEN_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// P2P
// ---------------------------------------------------------------------------

/** Create a room with your stake, or look up a code and see the creator's stake before paying. */
function P2PActions({ needsWallet }: { needsWallet: boolean }) {
  const s = useGameStore();
  const [code, setCode] = useState('');
  const pv = s.joinPreview;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-col rounded-xl border border-gold-700/30 bg-obsidian-900/60 p-3">
        <div className="label">{tr('Crear sala', 'Create room')}</div>
        <p className="mb-2 flex-1 text-[11px] text-slate-400">
          {tr(
            `Tú fijas la apuesta (${s.entryFee} ${sym(s.tokenKey)}) y la profundidad, y compartes el código. Una sola firma; arranca sola cuando se llena.`,
            `You set the stake (${s.entryFee} ${sym(s.tokenKey)}) and the depth, and share the code. One signature; it starts by itself when full.`,
          )}
        </p>
        <button className="btn-cta cta-glow w-full !text-sm" disabled={needsWallet || !!s.busy} onClick={s.hostP2P}>
          🏰 {tr('Crear · apostar', 'Create · stake')} {s.entryFee} {sym(s.tokenKey)}
        </button>
      </div>
      <div className="rounded-xl border border-gold-700/30 bg-obsidian-900/60 p-3">
        <div className="label">{tr('Unirse con código', 'Join with a code')}</div>
        <div className="flex gap-2">
          <input
            className="input flex-1 font-display text-lg tracking-widest"
            placeholder="# 7"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (pv) s.set({ joinPreview: null });
            }}
            onKeyDown={(e) => e.key === 'Enter' && code && s.previewMatch(code)}
          />
          <button className="btn-primary" disabled={!code || !!s.busy} onClick={() => s.previewMatch(code)}>
            {tr('Buscar', 'Find')}
          </button>
        </div>
        {pv && (
          <div className="pop-in mt-2 space-y-1.5 rounded-lg border border-gold-500/40 bg-gold-500/5 p-2.5 text-xs">
            {(
              [
                [tr('Sala', 'Room'), <b key="room" className="font-display text-gold-200">#{pv.matchId.toString()}</b>],
                [tr('Creada por', 'Created by'), <span key="creator" className="font-mono text-slate-200">{shortAddr(pv.creator)}</span>],
                [tr('Apuesta', 'Stake'), <b key="stake" className="text-gold-300">{`${fromUnits(pv.fee)} ${sym(pv.tokenKey)}`}</b>],
                [tr('Profundidad', 'Depth'), `${pv.floors} ${floorsWord(pv.floors)} · ${roundsFor(pv.floors)} ${tr('rondas', 'rounds')}`],
                [
                  tr('Héroes', 'Heroes'),
                  `${pv.players}/${pv.maxPlayers} · ${tr('pozo lleno', 'full pot')} ${fromUnits(pv.fee * BigInt(pv.maxPlayers))} ${sym(pv.tokenKey)}`,
                ],
              ] as [string, ReactNode][]
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2">
                <span className="text-slate-500">{k}</span>
                <span className="text-right">{v}</span>
              </div>
            ))}
            <button className="btn-cta mt-1 w-full !text-sm" disabled={needsWallet || !!s.busy} onClick={s.joinP2P}>
              {tr(`Pagar ${fromUnits(pv.fee)} ${sym(pv.tokenKey)} y unirse`, `Pay ${fromUnits(pv.fee)} ${sym(pv.tokenKey)} and join`)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function BusyOverlay() {
  useLang();
  const { busy, txs } = useGameStore();
  if (!busy) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm">
      <div className="panel panel-ornate pop-in w-[min(440px,92vw)] p-6 text-center">
        <div className="relative mx-auto mb-4 h-24 w-24">
          <Sigil className="absolute inset-0 text-gold-300" runes={24} />
          <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-gold-300" style={{ animationDuration: '1.4s' }} />
        </div>
        <div className="font-display text-lg font-bold text-gold-100">{busy}</div>
        <p className="mt-1 text-xs text-slate-400">Stellar {STELLAR.label} · {tr('~5 s por transacción', '~5 s per transaction')}</p>
        {txs.length > 0 && (
          <ul className="mt-4 space-y-1 text-left text-[11px]">
            {txs.slice(-5).map((t) => (
              <li key={t.hash} className="fade-up flex justify-between gap-2 rounded-md bg-obsidian-900/70 px-2 py-1">
                <span className="text-emerald-300">✔ {t.label}</span>
                <a className="font-mono text-sky-400 hover:underline" href={txUrl(t.hash)} target="_blank" rel="noreferrer">
                  {t.hash.slice(0, 8)}…
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main menu
// ---------------------------------------------------------------------------

function CallToAction({ needsWallet }: { needsWallet: boolean }) {
  const s = useGameStore();
  const pot = `${fromUnits(toUnits(s.entryFee) * BigInt(s.botCount + 1))} ${sym(s.tokenKey)}`;
  if (s.mode === 'p2p') return <P2PActions needsWallet={needsWallet} />;
  return (
    <div className="space-y-1.5">
      {s.mode === 'bot' ? (
        <button className="btn-cta cta-glow w-full !py-4" disabled={needsWallet || !!s.busy} onClick={s.startBotMatch}>
          <span className="block text-lg">⚔ {tr(`Apostar ${s.entryFee} ${sym(s.tokenKey)} y descender`, `Stake ${s.entryFee} ${sym(s.tokenKey)} and descend`)}</span>
          <span className="block text-[11px] font-bold tracking-[0.2em] opacity-75">{tr(`pozo ${pot} · una firma · pago automático`, `pot ${pot} · one signature · auto payout`)}</span>
        </button>
      ) : (
        <button className="btn-cta cta-glow w-full !py-4" onClick={s.startPractice}>
          <span className="block text-lg">⚔ {tr('Descender a la mazmorra', 'Descend into the dungeon')}</span>
          <span className="block text-[11px] font-bold tracking-[0.2em] opacity-75">{tr('práctica · sin blockchain', 'practice · no blockchain')}</span>
        </button>
      )}
    </div>
  );
}

function MainMenu() {
  useLang();
  const s = useGameStore();
  const needsWallet = s.mode !== 'practice' && !s.wallet;
  const hero = CLASSES[s.classId];

  return (
    <div className="fixed inset-0 overflow-y-auto">
      <MenuBackdrop />
      <div className="relative mx-auto max-w-7xl px-4 pb-10 pt-5 lg:px-8">
        <header className="fade-up flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-gold-500/30 bg-gold-500/10 px-3 py-1 text-[10px] font-bold tracking-[0.25em] text-gold-300 uppercase">
            <span className="h-1.5 w-1.5 rotate-45 bg-gold-300" /> Stellar Hacks · Full Orbit 2026
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={openGuide}
              className="rounded-full border border-gold-500/50 bg-gold-500/10 px-3 py-1 text-[11px] font-bold tracking-wider text-gold-100 uppercase transition hover:border-gold-300 hover:bg-gold-500/20"
            >
              {tr('¿Cómo se juega?', '? How to play')}
            </button>
            <SoundControls />
            <LangSwitch />
            <NetworkSwitch />
          </div>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8">
          {/* left: identity, pot, depth */}
          <section className="space-y-5">
            <div className="fade-up relative pt-2">
              <div className="logo-sub text-[clamp(1rem,2.2vw,1.5rem)]">STELLAR</div>
              <h1 className="logo-main -mt-1 whitespace-nowrap text-[clamp(2.5rem,5vw,4.9rem)]">DUNGEON</h1>
              <div className="rune-divider mt-2 max-w-md font-display text-[11px] font-bold tracking-[0.45em] uppercase">Winner takes all</div>
              <p className="mt-4 max-w-md text-[14px] leading-relaxed text-slate-300">
                {tr('Cada semilla del ledger de Stellar talla una mazmorra nueva. Hasta 4 héroes bajan ', 'Every Stellar ledger seed carves a new dungeon. Up to 4 heroes descend ')}
                <b className="text-gold-200">{tr('5 pisos', '5 floors')}</b>
                {tr(' de jefes, campeones, pociones y reliquias hasta el trono del ', ' of bosses, champions, potions and relics to the throne of the ')}
                <b className="text-purple-300">{tr('Rey Liche', 'Lich King')}</b>.{' '}
                <b className="text-gold-300">{tr('El 100% del pozo en USDC', '100% of the USDC pot')}</b>
                {tr(' para quien termine con más puntos: una sola firma al entrar y pago automático al final.', ' goes to the top scorer: one signature to enter, automatic payout at the end.')}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-semibold tracking-wider uppercase">
                {[tr('Semilla on-chain', 'On-chain seed'), tr('Replay verificable', 'Verifiable replay'), tr('Sin servidor', 'Serverless'), 'Soroban escrow'].map((t) => (
                  <span key={t} className="rounded-full border border-arcane-400/25 bg-sky-950/30 px-2 py-0.5 text-arcane-300/90">
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <div className="fade-up" style={{ animationDelay: '120ms' }}>
              <PotShowcase />
            </div>
            <div className="fade-up" style={{ animationDelay: '220ms' }}>
              <DescentPicker />
            </div>
          </section>

          {/* right: the setup flow */}
          <section className="fade-up panel panel-ornate flex flex-col gap-5 p-4 sm:p-6" style={{ animationDelay: '160ms' }}>
            <Step n={1} title={tr('Modo de juego', 'Game mode')}>
              <div className="grid grid-cols-3 gap-2">
                {modes().map((m) => {
                  const off = !!m.testnetOnly && !STELLAR.testFunds;
                  const on = s.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      disabled={off}
                      onClick={() => s.set({ mode: m.id, error: null })}
                      className={`mode-tab flex flex-col items-center gap-1 !py-3 ${on ? 'mode-tab-on' : ''} ${off ? 'cursor-not-allowed opacity-40' : ''}`}
                    >
                      <span className={on ? 'drop-shadow-[0_0_8px_rgba(240,205,124,0.8)]' : 'opacity-70'}>
                        <ModeIcon mode={m.id} />
                      </span>
                      <span className={`font-display text-sm font-bold ${on ? 'text-gold-100' : 'text-slate-300'}`}>{m.label}</span>
                      <span className="text-[10px] text-slate-500">{off ? tr('solo en Testnet', 'Testnet only') : m.sub}</span>
                    </button>
                  );
                })}
              </div>
              {s.mode !== 'practice' && <WalletBox />}
            </Step>

            <Step n={2} title={tr('Elige tu héroe', 'Choose your hero')} aside={tr('2 AP por turno · habilidad 2 AP', '2 AP per turn · ability 2 AP')}>
              <ClassSelector />
            </Step>

            <Step
              n={3}
              title={s.mode === 'practice' ? tr('Prepara la partida', 'Set up the match') : tr('Apuesta', 'Stake')}
              aside={s.mode === 'bot' ? tr('la fija quien crea la partida', 'set by whoever creates the match') : undefined}
            >
              <StakeConfig />
            </Step>

            {s.mode === 'p2p' && <OpenRooms />}

            <div className="sticky bottom-3 z-10 -mx-1 mt-auto rounded-2xl bg-obsidian-900/85 p-1 backdrop-blur-md">
              {/* Inside the sticky bar, or it would hide behind it. */}
              {s.error && <div className="mb-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">⚠ {s.error}</div>}
              <div className="mb-2 flex items-center justify-center gap-2 text-[11px] text-slate-400">
                <ClassCrest id={s.classId} size={16} />
                <span>
                  <b style={{ color: hero.color }}>{s.playerName || tr('Héroe', 'Hero')}</b> · {hero.name} · {s.floors} {floorsWord(s.floors)}
                </span>
              </div>
              <CallToAction needsWallet={needsWallet} />
              {needsWallet && (
                <p className="mt-1.5 text-center text-xs text-slate-400">
                  {STELLAR.testFunds
                    ? tr('Conecta una wallet (o usa la wallet rápida) para apostar en Testnet.', 'Connect a wallet (or use the quick wallet) to stake on Testnet.')
                    : tr('Conecta tu wallet para apostar USDC real en Mainnet.', 'Connect your wallet to stake real USDC on Mainnet.')}
                </p>
              )}
            </div>
          </section>
        </div>

        <HallOfFame />

        <footer className="mt-8 text-center text-[11px] text-slate-500">
          {tr('Contrato', 'Contract')} DungeonVault{' '}
          <a className="font-mono text-sky-400/80 hover:underline" href={contractUrl(STELLAR.vault)} target="_blank" rel="noreferrer">
            {shortAddr(STELLAR.vault)}
          </a>{' '}
          · Stellar {STELLAR.label}
        </footer>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// P2P lobby
// ---------------------------------------------------------------------------

function P2PLobby() {
  useLang();
  const { matchId, lobby, room, wallet, startP2PMatch, cancelRoom, backToMenu, busy, error, tokenKey, entryFee, floors, maxPlayers } = useGameStore();
  const [chain, setChain] = useState<PlayerEntry[]>([]);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  useEffect(() => {
    if (matchId === null) return;
    let alive = true;
    const poll = async () => {
      try {
        const { vault } = await import('../../stellar/chain');
        const p = await vault.getPlayers(matchId);
        if (alive) setChain(p);
      } catch {
        /* ignore */
      }
    };
    poll();
    const t = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [matchId]);

  const isHost = !!room?.isHost;
  const rows = chain.map((p) => ({ ...p, name: lobby.find((l) => l.address === p.address)?.name ?? shortAddr(p.address) }));
  const empty = isHost ? Math.max(0, maxPlayers - rows.length) : 0;
  const copy = (what: 'code' | 'link') => {
    const code = matchId?.toString() ?? '';
    const text = what === 'code' ? code : `${location.origin}${location.pathname}?room=${code}`;
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    });
  };
  return (
    <div className="fixed inset-0 grid place-items-center overflow-y-auto p-4">
      <MenuBackdrop />
      <div className="panel panel-ornate pop-in relative w-[min(600px,95vw)] space-y-5 p-6">
        <div className="text-center">
          <div className="label">{tr('Código de sala', 'Room code')}</div>
          <button onClick={() => copy('code')} className="group relative inline-block" title={tr('Copiar código', 'Copy code')}>
            <div className="font-deco text-7xl leading-none font-black text-gold">#{matchId?.toString()}</div>
            <div className="mt-1 text-[10px] text-slate-500 group-hover:text-gold-200">{copied === 'code' ? tr('✔ copiado', '✔ copied') : tr('clic para copiar', 'click to copy')}</div>
          </button>
          <div className="mt-2">
            <button className="btn-ghost !py-1 text-xs" onClick={() => copy('link')}>
              {copied === 'link' ? tr('✔ link copiado', '✔ link copied') : tr('🔗 Copiar link de invitación', '🔗 Copy invite link')}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-2 text-[11px]">
            <span className="rounded-full border border-gold-500/40 bg-gold-500/10 px-2.5 py-0.5 text-gold-200">
              {entryFee} {sym(tokenKey)} {tr('por héroe', 'per hero')}
            </span>
            <span className="rounded-full border border-gold-500/40 bg-gold-500/10 px-2.5 py-0.5 text-gold-200">
              {tr('pozo', 'pot')} {fromUnits(toUnits(entryFee) * BigInt(Math.max(1, chain.length)))} {sym(tokenKey)}
            </span>
            <span className="rounded-full border border-purple-400/40 bg-purple-500/10 px-2.5 py-0.5 text-purple-200">
              {floors} {floorsWord(floors)} · {roundsFor(floors)} {tr('rondas', 'rounds')}
            </span>
          </div>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {rows.map((p) => {
            const c = CLASSES[p.class_id as 0];
            return (
              <li
                key={p.address}
                className="pop-in flex items-center gap-3 rounded-xl border px-3 py-2.5"
                style={{ borderColor: `${c.color}66`, background: `linear-gradient(90deg, ${c.color}22, transparent), #0a0b12` }}
              >
                <ClassCrest id={p.class_id as 0} size={34} />
                <span className="min-w-0 flex-1">
                  <b className="block truncate font-display" style={{ color: c.color }}>
                    {p.name}
                    {p.address === wallet?.address && <span className="ml-1.5 text-[10px] text-sky-300">{tr('(tú)', '(you)')}</span>}
                  </b>
                  <span className="text-[10px] text-emerald-300">{tr('✔ depósito on-chain', '✔ on-chain deposit')}</span>
                </span>
              </li>
            );
          })}
          {Array.from({ length: empty }, (_, i) => (
            <li key={`e${i}`} className="flex items-center gap-3 rounded-xl border border-dashed border-slate-700 px-3 py-2.5 text-sm text-slate-500">
              <span className="grid h-9 w-8 animate-pulse place-items-center rounded-md border border-slate-700 text-slate-600">?</span>
              {tr('Esperando héroe…', 'Waiting for a hero…')}
            </li>
          ))}
          {rows.length === 0 && <li className="col-span-full text-center text-sm text-slate-400">{tr('Leyendo jugadores on-chain…', 'Reading players on-chain…')}</li>}
        </ul>
        <p className="text-center text-[11px] text-slate-500">
          P2P: {room ? tr(`${room.peerCount} par(es) conectados`, `${room.peerCount} peer(s) connected`) : '—'} ·{' '}
          {tr('arranca sola cuando se llena la sala', 'starts by itself when the room fills up')}
        </p>
        {error && <div className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-200">⚠ {error}</div>}
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={backToMenu}>
            {tr('Salir', 'Leave')}
          </button>
          {isHost ? (
            <button className="btn-cta cta-glow flex-1" disabled={rows.length < 2 || !!busy} onClick={startP2PMatch}>
              ▶ {tr(`Iniciar ya (${rows.length} héroes)`, `Start now (${rows.length} heroes)`)}
            </button>
          ) : (
            <div className="flex-1 self-center text-center text-sm text-slate-300">{tr('Esperando a que se llene la sala o el anfitrión inicie…', 'Waiting for the room to fill or the host to start…')}</div>
          )}
        </div>
        {isHost && matchId !== null && (
          <button className="w-full text-center text-[11px] text-slate-500 hover:text-rose-200" disabled={!!busy} onClick={() => cancelRoom(matchId)}>
            {tr('Cancelar la sala y recuperar las entradas', 'Cancel the room and refund the entries')}
          </button>
        )}
      </div>
    </div>
  );
}

export function LobbyModal() {
  useLang();
  const screen = useGameStore((s) => s.screen);
  if (screen === 'menu') return <MainMenu />;
  if (screen === 'lobby') return <P2PLobby />;
  return null;
}
