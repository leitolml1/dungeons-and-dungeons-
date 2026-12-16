/**
 * The video's script: one entry per scene, in order. Edit the narration here,
 * then run `npm run video:voice` again (only the scenes whose text changed are
 * sent to ElevenLabs). Every claim must stay true to the README: judges check.
 *
 * Plain data on purpose: the voice script (Node) imports it too.
 */
export type Lang = 'en' | 'es';
export const LANGS: readonly Lang[] = ['en', 'es'];

export type Bilingual = Readonly<Record<Lang, string>>;

export type Visual =
  /** Gameplay clips from public/clips, cut one after another (see `npm run video:clips`). */
  | { kind: 'clips'; clips: readonly string[] }
  /** A screenshot of the real UI from public/shots/<lang>, slowly pushed in towards `focus`. */
  | { kind: 'shot'; shot: string; focus: { x: number; y: number; zoom: number } }
  /** Drawn in Remotion: the pot going to the vault and then to the winner. */
  | { kind: 'pot' }
  /** Drawn in Remotion: sealed moves, a dispute, the referee's replay. */
  | { kind: 'referee' }
  /** Drawn in Remotion: what was built during the hackathon. */
  | { kind: 'built' }
  | { kind: 'outro' };

export interface SceneSpec {
  id: string;
  visual: Visual;
  kicker?: Bilingual;
  title?: Bilingual;
  /** The voice-over. */
  say: Bilingual;
  /** What the captions show, when it should read differently from what the voice says. */
  show?: Bilingual;
  /**
   * Words that light up the next step of a drawn scene when the voice says
   * them (matched by prefix, accents and case ignored), one list per language.
   */
  beats?: Readonly<Record<Lang, readonly string[]>>;
  /** Seconds of picture before the voice starts and after it ends. */
  pad?: { lead?: number; tail?: number };
}

export const SCENES: readonly SceneSpec[] = [
  {
    id: 'hook',
    visual: { kind: 'clips', clips: ['intro'] },
    say: {
      en: 'Two to four heroes. One dungeon. One pot of stablecoins, locked in a smart contract on Stellar. Only one of you walks out with it.',
      es: 'De dos a cuatro héroes. Una mazmorra. Un pozo en stablecoins, guardado en un contrato inteligente de Stellar. Solo uno de ustedes sale con él.',
    },
    pad: { lead: 1.4, tail: 0.9 },
  },
  {
    id: 'turn',
    visual: { kind: 'clips', clips: ['turn'] },
    kicker: { en: '1 · Your turn', es: '1 · Tu turno' },
    title: { en: 'Move, fight, loot', es: 'Muévete, pelea, saquea' },
    say: {
      en: 'Stellar Dungeon is a turn-based 3D dungeon crawler that runs in the browser. On your turn you move, fight and loot, and before you click, the board shows the damage your blow will deal and the path you will take.',
      es: 'Stellar Dungeon es un dungeon crawler 3D por turnos que corre en el navegador. En tu turno te mueves, peleas y saqueas, y antes de hacer clic, el tablero te muestra el daño de tu golpe y el camino que vas a seguir.',
    },
  },
  {
    id: 'monsters',
    visual: { kind: 'clips', clips: ['monsters'] },
    kicker: { en: '2 · Their turn', es: '2 · Su turno' },
    title: { en: 'See the danger first', es: 'Mira el peligro antes' },
    say: {
      en: 'Then the dungeon strikes back. Press D and every tile the monsters can hit lights up, so you can step out of reach before they move.',
      es: 'Después contraataca la mazmorra. Pulsa D y se marca cada casilla que los monstruos pueden golpear, para que salgas de su alcance antes de que se muevan.',
    },
  },
  {
    id: 'stairs',
    visual: { kind: 'clips', clips: ['stairs'] },
    kicker: { en: '3 · Go deeper', es: '3 · Más abajo' },
    title: { en: 'Up to five floors', es: 'Hasta cinco pisos' },
    say: {
      en: 'Every match is a descent of up to five floors, built from a seed the contract fixes on-chain. Slay a floor’s guardian to open the stairs, and go deeper for more points.',
      es: 'Cada partida es un descenso de hasta cinco pisos, creados a partir de una semilla que el contrato fija on-chain. Vence al guardián del piso para abrir la escalera y baja por más puntos.',
    },
  },
  {
    id: 'lich',
    visual: { kind: 'clips', clips: ['lich'] },
    kicker: { en: '4 · The last floor', es: '4 · El último piso' },
    title: { en: 'The Lich King', es: 'El Rey Liche' },
    say: {
      en: 'On the last floor waits the Lich King. Whoever lands the final blow takes the biggest bounty in the game.',
      es: 'En el último piso espera el Rey Liche. Quien da el golpe final se lleva la mayor recompensa del juego.',
    },
  },
  {
    id: 'pot',
    visual: { kind: 'pot' },
    kicker: { en: 'Stellar · Soroban', es: 'Stellar · Soroban' },
    title: { en: 'Winner takes all', es: 'El ganador se lo lleva todo' },
    say: {
      en: 'Now the stakes. Every player pays the same entry, in USDC or USDT0, into the DungeonVault contract. Nobody holds the money: not us, and not the host. Today it runs on Testnet with test tokens.',
      es: 'Ahora, la apuesta. Cada jugador paga la misma entrada, en USDC o USDT0, al contrato DungeonVault. Nadie guarda el dinero: ni nosotros, ni quien crea la sala. Hoy corre en Testnet, con tokens de prueba.',
    },
    beats: { en: ['entry', 'dungeonvault', 'nobody'], es: ['entrada', 'dungeonvault', 'nadie'] },
  },
  {
    id: 'payout',
    visual: { kind: 'shot', shot: 'results', focus: { x: 0.5, y: 0.5, zoom: 1.4 } },
    kicker: { en: 'Payout', es: 'El pago' },
    title: { en: 'One signed scoreboard', es: 'Un marcador firmado' },
    say: {
      en: 'When the match ends, every player signs the whole scoreboard and a hash of the full action log. If all the signatures agree, the vault pays the entire pot to the winner, in the same call.',
      es: 'Al terminar, cada jugador firma el marcador completo y un hash de todo el registro de acciones. Si todas las firmas coinciden, el vault le paga el pozo entero al ganador, en la misma llamada.',
    },
  },
  {
    id: 'referee',
    visual: { kind: 'referee' },
    kicker: { en: 'Disputes', es: 'Disputas' },
    title: { en: 'The referee replays it on-chain', es: 'El árbitro la repite on-chain' },
    say: {
      en: 'And if someone lies about the score? Every move travels sealed with its player’s signature. The referee contract replays the whole match on-chain, with the same rules compiled from Rust, and pays whoever really won. No game server needed.',
      es: '¿Y si alguien miente con el puntaje? Cada movimiento viaja sellado con la firma de su jugador. El contrato árbitro repite la partida entera on-chain, con las mismas reglas compiladas desde Rust, y le paga a quien ganó de verdad. Sin servidor de juego.',
    },
    beats: { en: ['lies', 'sealed', 'replays', 'pays'], es: ['miente', 'sellado', 'repite', 'paga'] },
  },
  {
    id: 'modes',
    visual: { kind: 'shot', shot: 'menu', focus: { x: 0.64, y: 0.24, zoom: 1.14 } },
    kicker: { en: 'Play', es: 'Jugar' },
    title: { en: 'Practice · vs AI · Multiplayer', es: 'Práctica · vs IA · Multijugador' },
    say: {
      en: 'Play offline in practice mode, stake against an AI bot, or open a room and share an invite link: players connect peer to peer, straight from the browser. A quick Testnet wallet gets you in without installing anything.',
      es: 'Juega sin conexión en modo práctica, apuesta contra un bot, o abre una sala y comparte un link de invitación: los jugadores se conectan entre ellos, directo desde el navegador. Una wallet rápida de Testnet te deja entrar sin instalar nada.',
    },
  },
  {
    id: 'built',
    visual: { kind: 'built' },
    kicker: { en: 'Stellar Hacks: Full Orbit', es: 'Stellar Hacks: Full Orbit' },
    title: { en: 'Built during the hackathon', es: 'Hecho durante la hackatón' },
    say: {
      en: 'During Full Orbit we ported the engine to Rust for the on-chain referee, shipped signed scoreboards and disputes, open rooms and a hall of fame, and a lot of game feel: previews, heavy hits, and a guide to learn in a minute.',
      es: 'Durante Full Orbit portamos el motor a Rust para el árbitro on-chain, sumamos marcadores firmados y disputas, salas abiertas y un salón de la fama, y mucha sensación de juego: vistas previas, golpes con peso y una guía para aprender en un minuto.',
    },
    beats: { en: ['rust', 'signed', 'open', 'game'], es: ['rust', 'marcadores', 'salas', 'mucha'] },
  },
  {
    id: 'outro',
    visual: { kind: 'outro' },
    say: {
      en: 'Stellar Dungeon. Winner takes all. Play it now on Testnet, at stellar-dungeon dot vercel dot app.',
      es: 'Stellar Dungeon. El ganador se lo lleva todo. Juégalo ya en Testnet, en stellar-dungeon punto vercel punto app.',
    },
    show: {
      en: 'Stellar Dungeon. Winner takes all. Play it now on Testnet, at stellar-dungeon.vercel.app',
      es: 'Stellar Dungeon. El ganador se lo lleva todo. Juégalo ya en Testnet, en stellar-dungeon.vercel.app',
    },
    pad: { lead: 0.6, tail: 3 },
  },
];
