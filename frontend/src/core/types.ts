/** Shared, UI-free types of the deterministic engine. */

/** Room-grid dungeon: ROOM_GRID x ROOM_GRID cells of ROOM_INNER² floor + 1-tile walls. */
export const ROOM_GRID = 7;
export const ROOM_INNER = 3;
export const ROOM_PITCH = ROOM_INNER + 1;
export const BOARD_SIZE = ROOM_GRID * ROOM_PITCH + 1; // 29
export const BOARD_CENTER = (BOARD_SIZE - 1) / 2; // 14
export const AP_PER_TURN = 2;
/** Deepest dungeon a match creator can pick. */
export const MAX_FLOORS = 5;
/** Consumable slots on a hero's belt. */
export const BELT_SIZE = 3;

/** Round budget of a raid: a one-floor raid lasts 32 rounds, every extra floor adds 30. */
export const roundsFor = (floors: number) => 32 + 30 * (Math.max(1, Math.min(MAX_FLOORS, floors)) - 1);
/** Kept for callers that only play one floor. */
export const MAX_ROUNDS = roundsFor(1);

export interface Vec2 {
  x: number;
  y: number;
}

export type TileType = 'floor' | 'wall' | 'trap';
export type ClassId = 0 | 1 | 2 | 3;

/** Visual + content theme of a floor (the last floor is always the Lich's throne). */
export type ThemeId = 'crypt' | 'moss' | 'forge' | 'frost' | 'throne';

export type MinionKind = 'skeleton' | 'goblin' | 'slime' | 'imp' | 'wraith' | 'spiderling';
export type GuardianKind = 'knight' | 'spider' | 'golem' | 'wyrm' | 'lich';
export type EnemyKind = MinionKind | GuardianKind;
/** normal = wandering monster · champion = mini-boss · guardian = floor boss · summon = spawned mid-fight. */
export type EnemyRole = 'normal' | 'champion' | 'guardian' | 'summon';
export type RoomKind = 'start' | 'boss' | 'monster' | 'treasure' | 'elite';

export type ConsumableKind = 'potion' | 'fury' | 'stone' | 'bomb' | 'haste';
export type RelicKind = 'boots' | 'fang' | 'clover' | 'thorns' | 'crown' | 'phoenix' | 'heart' | 'hourglass';
export type GearKind = 'weapon1' | 'weapon2' | 'weapon3' | 'armor1' | 'armor2' | 'armor3';
export type ItemKind = ConsumableKind | RelicKind | GearKind | 'gem';

export interface PlayerSetup {
  id: string; // wallet address or peer id
  name: string;
  classId: ClassId;
  isBot?: boolean;
}

export interface PlayerState {
  idx: number;
  id: string;
  name: string;
  classId: ClassId;
  isBot: boolean;
  pos: Vec2;
  spawn: Vec2;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  mov: number;
  level: number;
  xp: number;
  score: number;
  kills: number;
  chests: number;
  deaths: number;
  bossKill: boolean;
  ap: number;
  cooldown: number;
  dead: boolean;
  /** Warrior: +DEF until the start of their next turn. */
  defBonus: number;
  /** Bard: Chord of Fortune doubles XP & points during the next turn. */
  fortunePending: boolean;
  fortuneActive: boolean;
  /** Equipped weapon / armour tier (0 = starting gear). */
  weapon: number;
  armor: number;
  /** Passive relics (Isaac-style power-ups), one of each. */
  relics: RelicKind[];
  /** Consumables, used with the `use` action. */
  belt: ConsumableKind[];
  /** Own turns left with the Fury (+ATK) / Stone (+DEF) elixir; active while > 0. */
  fury: number;
  stone: number;
  /** Frozen heroes start their next turn with one AP less. */
  frozen: number;
  /** Items picked up (stats). */
  found: number;
  /** Guardians and champions defeated (stats). */
  elites: number;
}

export interface EnemyState {
  id: string;
  kind: EnemyKind;
  role: EnemyRole;
  pos: Vec2; // top-left tile for multi-tile guardians
  /** Footprint in tiles (guardians = 3x3). */
  size: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  mov: number;
  /** Attack reach (1 = melee). */
  range: number;
  /** How far (in steps) it notices heroes. */
  aggro: number;
  stunned: number;
  alive: boolean;
}

export interface ChestState {
  id: string;
  pos: Vec2;
  item: ItemKind;
  opened: boolean;
}

/** An item lying on the floor (relic pedestals, monster drops): walk over it to take it. */
export interface LootState {
  id: string;
  pos: Vec2;
  item: ItemKind;
  taken: boolean;
  /** Shown on a stone pedestal (treasure-room relics). */
  pedestal?: boolean;
}

export interface Room {
  id: number;
  kind: RoomKind;
  /** Room-grid cells covered (1 for normal rooms, 2 for long halls, 4 for big halls and the boss arena). */
  cells: Vec2[];
  /** Doors to cross from the start room (0 = start). */
  depth: number;
}

export interface DungeonMap {
  /** 0-based floor index and the run's floor count. */
  floor: number;
  floors: number;
  theme: ThemeId;
  width: number;
  height: number;
  tiles: TileType[]; // row-major, index = y * width + x
  /** Room id per tile (-1 for walls and doorways). */
  roomOf: number[];
  rooms: Room[];
  /** Doorway tiles (floor tiles that pierce a wall). */
  doors: Vec2[];
  /** Decorative rock pillars (they are 'wall' tiles). */
  rocks: Vec2[];
  spawns: Vec2[];
  /** Where the stairs down open once the guardian falls (centre of the arena). */
  stairsAt: Vec2;
  enemies: EnemyState[];
  chests: ChestState[];
  loot: LootState[];
}

export type GamePhase = 'playing' | 'over';

export interface GameState {
  seed: string;
  rng: number;
  /** Floors in this raid (1..MAX_FLOORS) and the floor being played (0-based). */
  floors: number;
  floor: number;
  map: DungeonMap;
  players: PlayerState[];
  enemies: EnemyState[];
  chests: ChestState[];
  loot: LootState[];
  /** Open stairs down (after the floor guardian dies), null otherwise. */
  stairs: Vec2 | null;
  round: number;
  maxRounds: number;
  current: number;
  phase: GamePhase;
  /** Who slew the final boss (ends the match). */
  bossKilledBy: number | null;
  /** Rooms some player has already entered (fog of war, minimap). */
  explored: boolean[];
  /** Monotonic counter of applied actions (part of the replay hash). */
  actionCount: number;
  /** Counter for entities spawned mid-match (drops, summons): keeps ids deterministic. */
  uid: number;
}

export type Action =
  | { type: 'move'; to: Vec2 }
  | { type: 'attack'; target: string }
  | { type: 'open'; chest: string }
  | { type: 'ability'; target?: string; to?: Vec2 }
  | { type: 'use'; slot: number }
  | { type: 'end' };

export interface LoggedAction {
  /** player index that issued the action */
  p: number;
  a: Action;
}

export type PickupOutcome = 'stored' | 'equipped' | 'relic' | 'salvaged' | 'treasure';
export type BossSkill = 'sweep' | 'summon' | 'eruption' | 'frost' | 'slam';
export type BuffKind = 'fury' | 'stone' | 'haste' | 'frozen';

export type GameEvent =
  | { kind: 'move'; who: string; path: Vec2[] }
  | { kind: 'teleport'; who: string; from: Vec2; to: Vec2 }
  | { kind: 'damage'; target: string; amount: number; crit: boolean; source: string; pos: Vec2 }
  | { kind: 'heal'; target: string; amount: number; pos: Vec2 }
  | { kind: 'points'; player: number; amount: number; reason: string; pos: Vec2 }
  | { kind: 'kill'; target: string; by: string; pos: Vec2 }
  | { kind: 'chest'; chest: string; player: number; item: ItemKind; pos: Vec2 }
  | { kind: 'pickup'; player: number; item: ItemKind; outcome: PickupOutcome; pos: Vec2 }
  | { kind: 'useItem'; player: number; item: ConsumableKind; pos: Vec2 }
  | { kind: 'buff'; player: number; buff: BuffKind; pos: Vec2 }
  | { kind: 'drop'; item: ItemKind; pos: Vec2; from: string }
  | { kind: 'levelUp'; player: number; level: number; pos: Vec2 }
  | { kind: 'trap'; player: number; pos: Vec2; amount: number }
  | { kind: 'roomDiscovered'; player: number; room: number }
  | { kind: 'death'; player: number; pos: Vec2 }
  | { kind: 'revive'; player: number; pos: Vec2 }
  | { kind: 'respawn'; player: number; pos: Vec2 }
  | { kind: 'ability'; player: number; name: string; pos: Vec2; target?: Vec2 }
  | { kind: 'stun'; target: string; pos: Vec2 }
  | { kind: 'attack'; attacker: string; target: string; from: Vec2; to: Vec2 }
  | { kind: 'turn'; player: number; round: number }
  | { kind: 'enemyPhase'; round: number }
  | { kind: 'bossSkill'; enemy: string; skill: BossSkill; pos: Vec2; radius: number }
  | { kind: 'summon'; enemy: string; pos: Vec2 }
  | { kind: 'stairs'; pos: Vec2 }
  | { kind: 'descend'; player: number; floor: number; theme: ThemeId }
  | { kind: 'gameOver'; reason: 'boss' | 'rounds' };

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
  /** When the action took the party downstairs: the state just before the floor changed (for presentation). */
  before?: GameState;
}

export interface FinalStanding {
  idx: number;
  id: string;
  name: string;
  classId: ClassId;
  rawScore: number;
  bonus: number;
  finalScore: number;
}
