/**
 * Global game store (Zustand): wallet, lobby, on-chain match lifecycle, the
 * deterministic game state and the local/bot/P2P action pipeline.
 */
import { create } from 'zustand';
import { chooseBotAction } from '../core/botAI';
import { CLASSES } from '../core/classes';
import {
  IllegalActionError,
  applyAction,
  createGame,
  finalStandings,
  hashActions,
  replay,
  toHex,
} from '../core/combatEngine';
import type {
  Action,
  ClassId,
  FinalStanding,
  GameState,
  LoggedAction,
  PlayerSetup,
} from '../core/types';
import { subscribeLang, tr } from '../core/i18n';
import { AVAILABLE_TOKENS, STAKE_OPTIONS, STELLAR, fromUnits, shortAddr, sym, toUnits, type TokenKey } from '../stellar/config';
import { errorText, friendlyError, isModalClosed } from '../stellar/errors';
import type { P2PMessage, P2PRoom } from '../stellar/p2pSync';
import { closeMatch, scoreboard } from './settlement';
import { createMatchSeals, type MatchSeals } from './seals';
import type { SessionKey } from '../stellar/session';
import { MatchStatus } from '../stellar/vaultTypes';
import type { WalletSigner } from '../stellar/wallet';
import { anim } from './fxStore';
import { timeScale } from './playPrefs';
import { presentEvents, TITLE_CARD, type FloorTransition, type PresentHooks } from './presentEvents';
import { rivalryFeed } from './rivalryFeed';

export type { FloorTransition } from './presentEvents';

export type Screen = 'menu' | 'lobby' | 'game';
export type Mode = 'practice' | 'bot' | 'p2p';
export type UiAction = 'move' | 'ability';

export interface TxRecord {
  label: string;
  hash: string;
}

export interface LogLine {
  id: number;
  text: string;
  color: string;
}

export interface LobbyPlayer {
  address: string;
  name: string;
  classId: ClassId;
  onchain: boolean;
}

export interface ResultState {
  standings: FinalStanding[];
  hashHex: string;
  phase: 'offline' | 'submitting' | 'waiting' | 'claiming' | 'done' | 'disputed' | 'refunded' | 'error';
  message?: string;
  winner?: string;
  prize?: bigint;
  verified?: boolean | null;
  claimed?: boolean;
  /** The result was disputed and the on-chain referee replayed the match. */
  refereed?: boolean;
}

/** What a player sees before paying to join someone else's match. */
export interface JoinPreview {
  matchId: bigint;
  creator: string;
  token: string;
  tokenKey: TokenKey;
  fee: bigint;
  players: number;
  maxPlayers: number;
  floors: number;
}


interface GameStore {
  screen: Screen;
  mode: Mode;
  wallet: WalletSigner | null;
  balance: bigint | null;
  tokenKey: TokenKey;
  entryFee: string;
  botCount: number;
  maxPlayers: number;
  /** Raid depth picked in the lobby (1-5 floors). */
  floors: number;
  classId: ClassId;
  playerName: string;
  busy: string | null;
  error: string | null;
  txs: TxRecord[];

  matchId: bigint | null;
  seed: string | null;
  setups: PlayerSetup[];
  localSeats: number[];
  botSeats: number[];
  botSigners: WalletSigner[];
  game: GameState | null;
  /** What the 3D scene shows while it lags behind `game` (the old floor during a descent). */
  view: GameState | null;
  transition: FloorTransition | null;
  log: LoggedAction[];
  uiAction: UiAction;
  animUntil: number;
  combatLog: LogLine[];
  result: ResultState | null;
  lobby: LobbyPlayer[];
  room: P2PRoom | null;
  joinCode: string;
  joinPreview: JoinPreview | null;

  set: (patch: Partial<GameStore>) => void;
  connectWallet: (kind: 'kit' | 'burner') => Promise<void>;
  disconnect: () => Promise<void>;
  refreshBalance: () => Promise<void>;
  faucet: () => Promise<void>;
  startPractice: () => void;
  startBotMatch: () => Promise<void>;
  hostP2P: () => Promise<void>;
  previewMatch: (code: string) => Promise<void>;
  joinP2P: () => Promise<void>;
  startP2PMatch: () => Promise<void>;
  dispatch: (action: Action, fromNetwork?: boolean) => void;
  verifyReplay: () => Promise<void>;
  claimPrize: () => Promise<void>;
  /** The creator takes back the deposits of a room that never started. */
  cancelRoom: (matchId: bigint) => Promise<void>;
  retrySettlement: () => Promise<void>;
  backToMenu: () => void;
}

let logId = 1;

/** Stellar SDK + PeerJS, fetched on the first on-chain action (see stellar/chain.ts). */
const loadChain = () => import('../stellar/chain');

/** `?wallet=2` lets a second tab use a different quick wallet (P2P testing on one machine). */
const burnerSlot = () => {
  const slot = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('wallet') : null;
  return slot ? `player-${slot}` : 'player';
};
let turnTimer: ReturnType<typeof setTimeout> | null = null;
const TURN_TIMEOUT_MS = 60_000;
/** A bot "thinks" this long between its moves (halved at ×2 speed). */
const BOT_PAUSE_MS = 420;

const randomSeed = () => {
  const b = new Uint32Array(2);
  crypto.getRandomValues(b);
  return ((BigInt(b[0]) << 32n) | BigInt(b[1])).toString();
};

const DEFAULT_NAMES = new Set(['Aventurero', 'Adventurer']);
const defaultName = () => tr('Aventurero', 'Adventurer');

export const useGameStore = create<GameStore>((set, get) => {
  const fail = (e: unknown, scope: 'vault' | 'token' = 'vault') => {
    if (isModalClosed(e)) return set({ busy: null }); // user just closed the wallet picker
    console.error('[stellar-dungeon]', errorText(e), e);
    set({ busy: null, error: friendlyError(e, scope) });
  };
  const addTx = (label: string, hash: string) => {
    if (hash) set((s) => ({ txs: [...s.txs, { label, hash }] }));
  };
  const say = (text: string, color = '#cbd5e1') =>
    set((s) => ({ combatLog: [...s.combatLog.slice(-60), { id: logId++, text, color }] }));

  const presentHooks: PresentHooks = {
    say,
    showTransition: (transition) => set({ transition }),
    clearView: () => set({ view: null }),
    endTransition: (floor) => set((st) => (st.transition && st.transition.floor === floor ? { transition: null } : {})),
    isLocal: (seat) => get().localSeats.includes(seat),
  };

  function scheduleNext() {
    const s = get();
    const g = s.game;
    if (!g || g.phase !== 'playing') return;
    const wait = Math.max(0, s.animUntil - performance.now());
    if (s.botSeats.includes(g.current)) {
      setTimeout(() => {
        const cur = get();
        if (cur.game !== g) return; // state moved on
        cur.dispatch(chooseBotAction(g));
      }, wait + BOT_PAUSE_MS * timeScale());
    }
    // P2P hub: skip players that went AFK.
    if (turnTimer) clearTimeout(turnTimer);
    if (s.mode === 'p2p' && s.room?.isHost) {
      const actionCount = g.actionCount;
      turnTimer = setTimeout(() => {
        const cur = get();
        if (cur.game && cur.game.phase === 'playing' && cur.game.actionCount === actionCount) {
          say(tr('⏱ Tiempo agotado: se pasa el turno', '⏱ Time is up: turn skipped'), '#94a3b8');
          cur.dispatch({ type: 'end' });
        }
      }, TURN_TIMEOUT_MS + wait);
    }
  }

  function beginGame(seed: string, setups: PlayerSetup[], localSeats: number[], botSeats: number[], floors: number) {
    anim.reset();
    rivalryFeed.reset();
    const game = createGame(seed, setups, floors);
    set({
      screen: 'game',
      seed,
      setups,
      localSeats,
      botSeats,
      game,
      view: null,
      transition: { floor: 0, floors: game.floors, theme: game.map.theme, by: '', at: performance.now() },
      log: [],
      result: null,
      busy: null,
      uiAction: 'move',
      animUntil: performance.now() + TITLE_CARD * 1000,
      combatLog: [
        {
          id: logId++,
          text: tr(
            `Semilla on-chain ${seed} — incursión de ${game.floors} ${game.floors === 1 ? 'piso' : 'pisos'}: ¡a por el Rey Liche!`,
            `On-chain seed ${seed} — a ${game.floors}-floor raid: go get the Lich King!`,
          ),
          color: '#93c5fd',
        },
      ],
    });
    setTimeout(() => set((st) => (st.transition?.floor === 0 && st.game === game ? { transition: null } : {})), TITLE_CARD * 1000 + 400);
    scheduleNext();
  }

  async function finishMatch() {
    const s = get();
    const g = s.game;
    if (!g) return;
    const standings = finalStandings(g);
    const hash = await hashActions(g.seed, s.log, g.floors);
    const hashHex = toHex(hash);
    if (s.mode === 'practice' || s.matchId === null) {
      set({ result: { standings, hashHex, phase: 'offline' } });
      return;
    }
    const matchId = s.matchId;
    set({ result: { standings, hashHex, phase: 'submitting', message: tr('Enviando los resultados (sin abrir tu wallet)…', 'Sending results (no wallet prompt)…') } });

    try {
      const { vault, resultMessage, signWith } = await loadChain();
      const relayer = await relaySigner();
      const seats = await vault.getPlayers(matchId);
      // Every player signs the same scoreboard; the vault pays only if they match.
      const scores = scoreboard(seats, standings);
      // Idempotent: seats that already posted (e.g. before a retry) are skipped.
      const posted = new Set(seats.filter((p) => p.has_submitted).map((p) => p.address));
      // Human seat(s) first — on-chain ties go to whoever submits first.
      for (const idx of s.localSeats) {
        const me = s.wallet!;
        if (posted.has(me.address)) continue;
        // Signed by the session key registered with the deposit: no wallet prompt.
        const r = session
          ? await vault.submitSigned(relayer, matchId, me.address, scores, hash, signWith(session, resultMessage(matchId, me.address, scores, hash)))
          : await vault.submitResult(me, matchId, scores, hash);
        addTx(`submit_result (${g.players[idx].name})`, r.hash);
      }
      for (const [k, idx] of s.botSeats.entries()) {
        const bot = s.botSigners[k];
        if (!bot || posted.has(bot.address)) continue;
        const r = await vault.submitResult(bot, matchId, scores, hash);
        addTx(`submit_result (${g.players[idx].name})`, r.hash);
      }
      set((st) => ({ result: st.result && { ...st.result, phase: 'waiting', message: tr('Esperando los resultados de todos…', 'Waiting for everyone’s results…') } }));

      const proof = matchSeals?.proof(s.log);
      const { kind, info, refereed } = await closeMatch({
        getMatch: () => vault.getMatch(matchId),
        forceFinish: async () => addTx('force_finish', (await vault.forceFinish(relayer, matchId)).hash),
        resolve: proof && (async () => addTx('resolve (árbitro)', (await vault.resolve(relayer, matchId, proof.log, proof.seals)).hash)),
      });
      if (kind === 'pending') throw new Error(tr('La partida no se cerró on-chain todavía', 'The match has not settled on-chain yet'));
      if (kind !== 'finished') {
        const message =
          kind === 'disputed'
            ? tr(
                'Los resultados firmados no coinciden y el árbitro todavía no puede probar la partida. Si nadie lo logra, al cerrar la ventana (30 min por piso) se devuelven las entradas.',
                'The signed results differ and the referee cannot prove the match yet. If nobody can, entries are refunded once the result window closes (30 min per floor).',
              )
            : tr('Las entradas volvieron a cada jugador.', 'Every entry went back to its player.');
        set((st) => ({ result: st.result && { ...st.result, phase: kind, message } }));
        get().refreshBalance();
        return;
      }
      const prize = info.entry_fee * BigInt(info.player_count);
      set((st) => ({ result: st.result && { ...st.result, winner: info.winner, prize, refereed } }));

      // The contract pays the winner in the same call as the last result; this is only a fallback.
      if (!info.prize_claimed) {
        set((st) => ({ result: st.result && { ...st.result, phase: 'claiming', message: tr('Transfiriendo el pozo al ganador…', 'Sending the pot to the winner…') } }));
        const r = await vault.claimPrize(relayer, matchId);
        addTx('claim_prize', r.hash);
      }
      set((st) => ({ result: st.result && { ...st.result, phase: 'done', claimed: true, message: undefined } }));
      get().refreshBalance();
    } catch (e) {
      set((st) => ({ result: st.result && { ...st.result, phase: 'error', message: friendlyError(e) } }));
    }
  }

  /**
   * Account that relays session-signed calls and pays their (tiny) network fee,
   * so the player's wallet is not asked again. Testnet: a local key funded by
   * Friendbot. Mainnet has no free accounts, so there the wallet relays.
   */
  async function relaySigner(): Promise<WalletSigner> {
    const s = get();
    if (s.mode === 'bot' && s.botSigners[0]) return s.botSigners[0];
    if (s.wallet?.kind === 'burner') return s.wallet;
    if (STELLAR.testFunds) {
      const { ensureFunded, keypairSigner, loadBurnerKeypair } = await loadChain();
      const r = keypairSigner(loadBurnerKeypair('relay'), 'Relayer');
      await ensureFunded(r.address);
      return r;
    }
    return s.wallet!;
  }

  /** Lobby: everyone polls the room, which starts by itself when the last seat is paid. */
  function watchLobby(matchId: bigint) {
    if (lobbyPoll) clearInterval(lobbyPoll);
    const tick = async () => {
      const s = get();
      if (s.screen !== 'lobby' || s.matchId !== matchId) {
        if (lobbyPoll) clearInterval(lobbyPoll);
        lobbyPoll = null;
        return;
      }
      // A failed poll (RPC hiccup) just waits for the next tick.
      const info = await loadChain()
        .then(({ vault }) => vault.getMatch(matchId))
        .catch(() => null);
      if (info?.status === MatchStatus.InProgress) startFromChain(matchId).catch(fail);
    };
    lobbyPoll = setInterval(tick, 3000);
    tick();
  }

  function onP2PMessage(msg: P2PMessage) {
    const s = get();
    switch (msg.t) {
      case 'hello': {
        if (!s.room?.isHost) return;
        const lobby = s.lobby.filter((p) => p.address !== msg.address);
        lobby.push({ address: msg.address, name: msg.name, classId: msg.classId, onchain: false });
        set({ lobby });
        s.room.send({ t: 'roster', players: lobby });
        break;
      }
      case 'roster':
        set({ lobby: msg.players.map((p) => ({ ...p, onchain: false })) });
        break;
      case 'start': {
        if (s.screen === 'game') return;
        startFromChain(BigInt(msg.matchId)).catch(fail);
        break;
      }
      case 'action':
        onRemoteAction(msg);
        break;
      case 'seal':
        matchSeals?.accept(msg.p, s.log, msg.sig, msg.len);
        break;
    }
  }

  /** A move from the network: believed only with its player's seal (an AFK skip excepted). */
  function onRemoteAction({ n, p, a, sig }: Extract<P2PMessage, { t: 'action' }>) {
    const s = get();
    if (!s.game || n !== s.log.length || p !== s.game.current) return;
    const log = [...s.log, { p, a }];
    const skip = a.type === 'end' && !sig;
    if (!skip && matchSeals && !matchSeals.accept(p, log, sig)) return say(tr('⚠ Jugada sin firma válida: se ignora', '⚠ Move without a valid signature: ignored'), '#fca5a5');
    s.dispatch(a, true);
    // Skipped by the host: seal it now, so the log stays provable.
    if (skip && matchSeals && session && s.localSeats.includes(p)) s.room?.send({ t: 'seal', p, ...matchSeals.sign(p, log, session) });
  }

  /** Reads players + seed from the contract and starts the local engine. */
  async function startFromChain(matchId: bigint) {
    if (starting || get().screen === 'game') return;
    starting = true;
    if (lobbyPoll) clearInterval(lobbyPoll);
    lobbyPoll = null;
    try {
      await readAndBegin(matchId);
    } finally {
      starting = false;
    }
  }

  async function readAndBegin(matchId: bigint) {
    const chain = await loadChain();
    const { vault } = chain;
    set({ busy: tr('Leyendo la semilla on-chain…', 'Reading the on-chain seed…') });
    const [info, players] = await Promise.all([vault.getMatch(matchId), vault.getPlayers(matchId)]);
    if (info.status !== MatchStatus.InProgress) throw new Error(tr('La partida aún no empezó', 'The match has not started yet'));
    const s = get();
    const setups: PlayerSetup[] = players.map((p) => {
      const known = s.lobby.find((l) => l.address === p.address);
      return {
        id: p.address,
        name: known?.name ?? shortAddr(p.address),
        classId: p.class_id as ClassId,
      };
    });
    const floors = info.floors ?? 1;
    matchSeals = createMatchSeals(chain, { seed: info.seed.toString(), floors, matchId, seats: players });
    const mine = setups.findIndex((p) => p.id === s.wallet?.address);
    beginGame(info.seed.toString(), setups, mine >= 0 ? [mine] : [], [], floors);
  }

  async function ensureStake(signer: WalletSigner, tokenId: string, fee: bigint, label: string) {
    const { token, ensureFunded, keypairSigner, loadBurnerKeypair } = await loadChain();
    await ensureFunded(signer.address);
    const bal = await token.balance(tokenId, signer.address).catch(() => 0n);
    if (bal >= fee) return;
    if (!STELLAR.testFunds) throw new Error(tr(`Saldo insuficiente: necesitas ${fromUnits(fee)} y tienes ${fromUnits(bal)}`, `Insufficient balance: you need ${fromUnits(fee)} and have ${fromUnits(bal)}`));
    set({ busy: tr(`${label}: pidiendo tokens al faucet…`, `${label}: getting tokens from the faucet…`) });
    if (signer.kind === 'burner') {
      const r = await token.faucet(signer, tokenId);
      addTx(`faucet (${label})`, r.hash);
      return;
    }
    // A browser wallet would have to sign the faucet call: a local helper key
    // takes the test tokens and sends them over instead, so no prompt appears.
    const helper = keypairSigner(loadBurnerKeypair('relay'), 'Relayer');
    await ensureFunded(helper.address);
    let hb = await token.balance(tokenId, helper.address).catch(() => 0n);
    const need = fee - bal;
    if (hb < need) {
      const f = await token.faucet(helper, tokenId);
      addTx('faucet (relayer)', f.hash);
      hb += f.value;
    }
    const give = hb >= need + toUnits(10) ? need + toUnits(10) : need;
    const t = await token.transfer(helper, tokenId, signer.address, give);
    addTx(`+${fromUnits(give, 0)} ${label}`, t.hash);
  }

  /** This browser's session key for the current match (registered with the deposit). */
  let session: SessionKey | null = null;
  /** P2P: everybody's signed moves, the referee's evidence. */
  let matchSeals: MatchSeals | null = null;
  let lobbyPoll: ReturnType<typeof setInterval> | null = null;
  let starting = false;

  return {
    screen: 'menu',
    mode: STELLAR.testFunds ? 'bot' : 'p2p',
    wallet: null,
    balance: null,
    tokenKey: AVAILABLE_TOKENS[0] ?? 'tUSDC',
    entryFee: '1',
    botCount: 1,
    maxPlayers: 2,
    floors: 3,
    classId: 0,
    playerName: defaultName(),
    busy: null,
    error: null,
    txs: [],
    matchId: null,
    seed: null,
    setups: [],
    localSeats: [],
    botSeats: [],
    botSigners: [],
    game: null,
    view: null,
    transition: null,
    log: [],
    uiAction: 'move',
    animUntil: 0,
    combatLog: [],
    result: null,
    lobby: [],
    room: null,
    joinCode: '',
    joinPreview: null,

    set: (patch) => set(patch),

    connectWallet: async (kind) => {
      if (kind === 'burner' && !STELLAR.testFunds) return set({ error: tr('La wallet rápida solo existe en Testnet', 'The quick wallet only exists on Testnet') });
      set({ error: null, busy: kind === 'kit' ? null : tr('Creando wallet rápida en Testnet…', 'Creating a quick Testnet wallet…') });
      try {
        const { connectBrowserWallet, ensureFunded, keypairSigner, loadBurnerKeypair } = await loadChain();
        const wallet = kind === 'kit' ? await connectBrowserWallet() : keypairSigner(loadBurnerKeypair(burnerSlot()), tr('Wallet rápida', 'Quick wallet'));
        if (kind === 'burner') await ensureFunded(wallet.address);
        set({ wallet, busy: null });
        get().refreshBalance();
      } catch (e) {
        fail(e);
      }
    },

    disconnect: async () => {
      const { disconnectBrowserWallet } = await loadChain();
      if (get().wallet?.kind === 'kit') await disconnectBrowserWallet();
      set({ wallet: null, balance: null });
    },

    refreshBalance: async () => {
      const { wallet, tokenKey } = get();
      if (!wallet) return;
      try {
        const { token } = await loadChain();
        set({ balance: await token.balance(STELLAR.tokens[tokenKey], wallet.address) });
      } catch {
        set({ balance: 0n });
      }
    },

    faucet: async () => {
      const { wallet, tokenKey } = get();
      if (!wallet || !STELLAR.testFunds) return;
      set({ busy: tr(`Pidiendo 100 ${sym(tokenKey)} al faucet…`, `Getting 100 ${sym(tokenKey)} from the faucet…`), error: null });
      try {
        const { token, ensureFunded } = await loadChain();
        await ensureFunded(wallet.address);
        const r = await token.faucet(wallet, STELLAR.tokens[tokenKey]);
        addTx(`faucet +${fromUnits(r.value, 0)} ${sym(tokenKey)}`, r.hash);
        set({ busy: null });
        get().refreshBalance();
      } catch (e) {
        fail(e, 'token');
      }
    },

    startPractice: () => {
      const s = get();
      const others = ([0, 1, 2, 3] as ClassId[]).filter((c) => c !== s.classId);
      const setups: PlayerSetup[] = [
        { id: 'you', name: s.playerName || tr('Tú', 'You'), classId: s.classId },
        ...others.slice(0, s.botCount).map((c, i) => ({ id: `bot${i}`, name: `Bot ${CLASSES[c].name}`, classId: c, isBot: true })),
      ];
      set({ mode: 'practice', matchId: null, txs: [] });
      beginGame(randomSeed(), setups, [0], setups.map((_, i) => i).filter((i) => i > 0), s.floors);
    },

    startBotMatch: async () => {
      const s = get();
      if (!s.wallet) return set({ error: tr('Conecta una wallet primero', 'Connect a wallet first') });
      if (!STELLAR.testFunds) return set({ error: tr('El modo vs Bot solo está en Testnet (los bots necesitarían dinero real)', 'Bot mode is Testnet only (bots would need real money)') });
      const tokenId = STELLAR.tokens[s.tokenKey];
      const fee = toUnits(s.entryFee);
      if (fee <= 0n) return set({ error: tr('La entrada debe ser mayor a 0', 'The entry fee must be above 0') });
      set({ mode: 'bot', error: null, txs: [], busy: tr('Preparando a los bots…', 'Getting the bots ready…') });
      try {
        const { vault, newSessionKey, keypairSigner, loadBurnerKeypair } = await loadChain();
        const botClasses = ([0, 1, 2, 3] as ClassId[]).filter((c) => c !== s.classId).slice(0, s.botCount);
        const bots = botClasses.map((_, i) => keypairSigner(loadBurnerKeypair(`bot${i}`), `Bot ${i + 1}`));
        for (const b of bots) await ensureStake(b, tokenId, fee, b.label);
        await ensureStake(s.wallet, tokenId, fee, tr('Tú', 'You'));

        // The player's ONLY signature: room + deposit + session key in one transaction.
        session = newSessionKey();
        set({ busy: tr(`Tu única firma · Crear la sala y depositar ${s.entryFee} ${sym(s.tokenKey)}`, `Your only signature · Open the room and deposit ${s.entryFee} ${sym(s.tokenKey)}`) });
        const created = await vault.openMatch(s.wallet, tokenId, fee, bots.length + 1, s.floors, s.classId, session.publicKey);
        addTx(`open_match #${created.value} ${tr('(sala + depósito)', '(room + deposit)')}`, created.hash);
        const matchId = created.value;
        set({ matchId, botSigners: bots });

        // The last bot's seat starts the raid on-chain.
        let seed = 0n;
        for (const [i, b] of bots.entries()) {
          set({ busy: tr(`${b.label} se une a la mazmorra…`, `${b.label} joins the dungeon…`) });
          const r = await vault.joinWithSession(b, matchId, botClasses[i], newSessionKey().publicKey);
          addTx(`join (${b.label})${r.value ? ` · seed=${r.value}` : ''}`, r.hash);
          if (r.value) seed = r.value;
        }
        if (!seed) seed = (await vault.getMatch(matchId)).seed;
        const started = { value: seed };

        const setups: PlayerSetup[] = [
          { id: s.wallet.address, name: s.playerName || tr('Tú', 'You'), classId: s.classId },
          ...bots.map((b, i) => ({ id: b.address, name: `Bot ${CLASSES[botClasses[i]].name}`, classId: botClasses[i], isBot: true })),
        ];
        beginGame(started.value.toString(), setups, [0], bots.map((_, i) => i + 1), s.floors);
        get().refreshBalance();
      } catch (e) {
        fail(e);
      }
    },

    hostP2P: async () => {
      const s = get();
      if (!s.wallet) return set({ error: tr('Conecta una wallet primero', 'Connect a wallet first') });
      const tokenId = STELLAR.tokens[s.tokenKey];
      const fee = toUnits(s.entryFee);
      set({ mode: 'p2p', error: null, txs: [], busy: tr('Preparando depósito…', 'Preparing the deposit…') });
      try {
        const { vault, newSessionKey, P2PRoom } = await loadChain();
        await ensureStake(s.wallet, tokenId, fee, tr('Tú', 'You'));
        session = newSessionKey();
        set({ busy: tr(`Tu única firma · Crear la sala y depositar ${s.entryFee} ${sym(s.tokenKey)}`, `Your only signature · Open the room and deposit ${s.entryFee} ${sym(s.tokenKey)}`) });
        const created = await vault.openMatch(s.wallet, tokenId, fee, s.maxPlayers, s.floors, s.classId, session.publicKey);
        addTx(`open_match #${created.value} ${tr('(sala + depósito)', '(room + deposit)')}`, created.hash);
        const matchId = created.value;
        set({ matchId, busy: tr('Abriendo canal P2P…', 'Opening the P2P channel…') });
        const room = await P2PRoom.host(matchId);
        room.onMessage(onP2PMessage);
        set({
          room,
          screen: 'lobby',
          busy: null,
          lobby: [{ address: s.wallet.address, name: s.playerName, classId: s.classId, onchain: true }],
        });
        watchLobby(matchId);
      } catch (e) {
        fail(e);
      }
    },

    previewMatch: async (code) => {
      const s = get();
      set({ error: null, joinPreview: null, busy: tr('Buscando la sala on-chain…', 'Looking up the room on-chain…') });
      try {
        const { vault } = await loadChain();
        const clean = code.trim().replace(/^#/, '');
        if (!/^\d+$/.test(clean)) throw new Error(tr('El código de sala es un número, por ejemplo 7', 'The room code is a number, e.g. 7'));
        const matchId = BigInt(clean);
        const info = await vault.getMatch(matchId);
        if (info.status !== MatchStatus.Waiting) throw new Error(tr('Esa sala ya empezó o terminó', 'That room already started or finished'));
        if (info.player_count >= info.max_players) throw new Error(tr('Esa sala está llena', 'That room is full'));
        const tokenKey = (Object.keys(STELLAR.tokens) as TokenKey[]).find((k) => STELLAR.tokens[k] === info.token) ?? s.tokenKey;
        set({
          busy: null,
          joinPreview: {
            matchId,
            creator: info.creator,
            token: info.token,
            tokenKey,
            fee: info.entry_fee,
            players: info.player_count,
            maxPlayers: info.max_players,
            floors: info.floors ?? 1,
          },
        });
      } catch (e) {
        fail(e);
      }
    },

    joinP2P: async () => {
      const s = get();
      const pv = s.joinPreview;
      if (!s.wallet) return set({ error: tr('Conecta una wallet primero', 'Connect a wallet first') });
      if (!pv) return;
      set({ mode: 'p2p', error: null, txs: [], busy: tr('Comprobando la sala…', 'Checking the room…') });
      try {
        const { vault, newSessionKey, P2PRoom, probeHost } = await loadChain();
        // Re-read: the stake shown to the player must be the one on-chain right now.
        const info = await vault.getMatch(pv.matchId);
        if (info.status !== MatchStatus.Waiting) throw new Error(tr('Esa sala ya empezó o terminó', 'That room already started or finished'));
        if (info.entry_fee !== pv.fee || info.token !== pv.token || (info.floors ?? 1) !== pv.floors)
          throw new Error(tr('La sala cambió; vuelve a buscarla', 'The room changed; look it up again'));
        // A deposit into an abandoned room would sit locked until the result window closes.
        set({ busy: tr('Comprobando que el anfitrión siga conectado…', 'Checking that the host is still there…') });
        if ((await probeHost(pv.matchId)) === 'offline')
          throw new Error(tr('El anfitrión ya no está conectado: no se descontó nada', 'The host is gone: nothing was charged'));
        const matchId = pv.matchId;
        set({ matchId, tokenKey: pv.tokenKey, entryFee: fromUnits(pv.fee), floors: pv.floors });
        await ensureStake(s.wallet, info.token, info.entry_fee, tr('Tú', 'You'));
        session = newSessionKey();
        set({ busy: tr(`Tu única firma · Depositar ${fromUnits(info.entry_fee)} ${sym(pv.tokenKey)}`, `Your only signature · Deposit ${fromUnits(info.entry_fee)} ${sym(pv.tokenKey)}`) });
        const joined = await vault.joinWithSession(s.wallet, matchId, s.classId, session.publicKey);
        addTx(tr('join (tú)', 'join (you)'), joined.hash);
        set({ busy: tr('Conectando con el anfitrión (WebRTC)…', 'Connecting to the host (WebRTC)…') });
        const room = await P2PRoom.join(matchId);
        room.onMessage(onP2PMessage);
        room.send({ t: 'hello', address: s.wallet.address, name: s.playerName, classId: s.classId });
        set({ room, screen: 'lobby', busy: null, joinPreview: null });
        watchLobby(matchId);
      } catch (e) {
        fail(e);
      }
    },

    startP2PMatch: async () => {
      const s = get();
      if (!s.wallet || s.matchId === null || !s.room) return;
      set({ busy: tr('Iniciando la partida on-chain…', 'Starting the match on-chain…'), error: null });
      try {
        const { vault, signWith, startMessage } = await loadChain();
        const me = s.wallet.address;
        const r = session
          ? await vault.startSigned(await relaySigner(), s.matchId, me, signWith(session, startMessage(s.matchId, me)))
          : await vault.startMatch(s.wallet, s.matchId);
        addTx(`start_match seed=${r.value}`, r.hash);
        s.room.send({ t: 'start', seed: r.value.toString(), matchId: s.matchId.toString() });
        await startFromChain(s.matchId);
      } catch (e) {
        fail(e);
      }
    },

    dispatch: (action, fromNetwork = false) => {
      const s = get();
      const g = s.game;
      if (!g || g.phase !== 'playing') return;
      const p = g.current;
      let res;
      try {
        res = applyAction(g, action);
      } catch (e) {
        if (e instanceof IllegalActionError) return;
        throw e;
      }
      const duration = presentEvents(g, res.state, res.events, presentHooks);
      rivalryFeed.track(g, res.state, presentHooks.isLocal, duration, say);
      set({
        game: res.state,
        ...(res.before ? { view: res.before } : {}),
        log: [...s.log, { p, a: action }],
        animUntil: performance.now() + duration,
        uiAction: 'move',
      });
      if (s.mode === 'p2p' && !fromNetwork) {
        // Our own move carries our seal; a host skipping someone else's turn cannot.
        const sealed = matchSeals && session && s.localSeats.includes(p) ? matchSeals.sign(p, [...s.log, { p, a: action }], session) : undefined;
        s.room?.send({ t: 'action', n: s.log.length, p, a: action, sig: sealed?.sig });
      }
      if (res.state.phase === 'over') {
        if (turnTimer) clearTimeout(turnTimer);
        setTimeout(() => finishMatch(), duration + 900);
      } else {
        scheduleNext();
      }
    },

    verifyReplay: async () => {
      const s = get();
      if (!s.game || !s.result) return;
      const again = replay(s.game.seed, s.setups, s.log, s.game.floors);
      const same =
        JSON.stringify(finalStandings(again)) === JSON.stringify(s.result.standings) &&
        toHex(await hashActions(s.game.seed, s.log, s.game.floors)) === s.result.hashHex;
      set({ result: { ...s.result, verified: same } });
    },

    claimPrize: async () => {
      const s = get();
      if (!s.wallet || s.matchId === null || !s.result) return;
      set({ result: { ...s.result, phase: 'claiming', message: tr('Cobrando el premio…', 'Collecting the prize…') } });
      try {
        const { vault } = await loadChain();
        const r = await vault.claimPrize(await relaySigner(), s.matchId);
        addTx('claim_prize', r.hash);
        set((st) => ({ result: st.result && { ...st.result, phase: 'done', claimed: true, message: undefined } }));
        get().refreshBalance();
      } catch (e) {
        set((st) => ({ result: st.result && { ...st.result, phase: 'error', message: friendlyError(e) } }));
      }
    },

    retrySettlement: () => finishMatch(),

    cancelRoom: async (matchId) => {
      const s = get();
      if (!s.wallet) return set({ error: tr('Conecta una wallet primero', 'Connect a wallet first') });
      set({ error: null, busy: tr('Cancelando la sala y devolviendo las entradas…', 'Cancelling the room and refunding the entries…') });
      try {
        const { vault } = await loadChain();
        const r = await vault.cancelMatch(s.wallet, matchId);
        addTx(`cancel_match #${matchId}`, r.hash);
        set({ busy: null });
        if (get().matchId === matchId) get().backToMenu();
        await get().refreshBalance();
      } catch (e) {
        fail(e);
      }
    },

    backToMenu: () => {
      if (turnTimer) clearTimeout(turnTimer);
      if (lobbyPoll) clearInterval(lobbyPoll);
      lobbyPoll = null;
      session = null;
      matchSeals = null;
      get().room?.close();
      anim.reset();
      rivalryFeed.reset();
      set({
        screen: 'menu',
        game: null,
        view: null,
        transition: null,
        log: [],
        result: null,
        room: null,
        lobby: [],
        matchId: null,
        busy: null,
        combatLog: [],
        joinPreview: null,
        // a joined match may have used another player's stake: back to the creator presets
        entryFee: (STAKE_OPTIONS as readonly string[]).includes(get().entryFee) ? get().entryFee : STAKE_OPTIONS[0],
      });
      get().refreshBalance();
    },
  };
});

/** The state the 3D scene draws (lags behind `game` while the party changes floors). */
export const useSceneState = () => useGameStore((s) => s.view ?? s.game);

/** Convenience selector: the player this client is controlling right now (or null). */
export function useMyTurn(): number | null {
  return useGameStore((s) => (s.game && s.game.phase === 'playing' && s.localSeats.includes(s.game.current) ? s.game.current : null));
}

// The untouched default hero name follows the language.
subscribeLang(() => {
  if (DEFAULT_NAMES.has(useGameStore.getState().playerName)) useGameStore.setState({ playerName: defaultName() });
});

// Dev-only handle for debugging from the browser console.
if (import.meta.env?.DEV && typeof window !== 'undefined') {
  (window as unknown as { __sd: typeof useGameStore }).__sd = useGameStore;
}
