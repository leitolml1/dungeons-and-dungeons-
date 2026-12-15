/**
 * Game data: hero classes, monsters, floor themes, items and the score table.
 * Pure data + tiny helpers, shared by the engine, the bot and the UI.
 */
import type {
  ClassId,
  ConsumableKind,
  EnemyKind,
  EnemyRole,
  GearKind,
  GuardianKind,
  ItemKind,
  MinionKind,
  RelicKind,
  ThemeId,
} from './types';
import { addTranslations, localize, tr, txt } from './i18n';

export interface ClassDef {
  id: ClassId;
  key: 'warrior' | 'mage' | 'rogue' | 'bard';
  name: string;
  hp: number;
  atk: number;
  def: number;
  mov: number;
  /** Basic attack range (steps over walkable tiles). */
  range: number;
  color: string;
  ability: { name: string; description: string; range: number };
  passive: string;
}

export const ABILITY_COOLDOWN = 3;
export const ABILITY_AP_COST = 2;

export const CLASSES: Record<ClassId, ClassDef> = {
  0: {
    id: 0,
    key: 'warrior',
    name: 'Espadachín',
    hp: 120,
    atk: 20,
    def: 8,
    mov: 3,
    range: 1,
    color: '#f59e0b',
    ability: {
      name: 'Tajo Giratorio',
      description: 'Daña a todos los enemigos adyacentes (1.2x ATK) y +5 DEF hasta tu próximo turno.',
      range: 1,
    },
    passive: '+20% puntos por derrotar jefes.',
  },
  1: {
    id: 1,
    key: 'mage',
    name: 'Mago',
    hp: 75,
    atk: 24,
    def: 3,
    mov: 2,
    range: 2,
    color: '#a78bfa',
    ability: {
      name: 'Nova Arcana',
      description: 'Ataque a distancia (rango 3) que ignora la defensa enemiga.',
      range: 3,
    },
    passive: '+15% puntos por enemigos eliminados.',
  },
  2: {
    id: 2,
    key: 'rogue',
    name: 'Pícaro',
    hp: 90,
    atk: 18,
    def: 5,
    mov: 3,
    range: 1,
    color: '#34d399',
    ability: {
      name: 'Paso Sombrío',
      description: 'Teletransporte hasta 3 casillas ignorando obstáculos; abre gratis los cofres adyacentes.',
      range: 3,
    },
    passive: '+15% puntos por cofres, reliquias y botín.',
  },
  3: {
    id: 3,
    key: 'bard',
    name: 'Bardo',
    hp: 95,
    atk: 19,
    def: 6,
    mov: 3,
    range: 1,
    color: '#f472b6',
    ability: {
      name: 'Acorde de Fortuna',
      description: 'Aturde a los enemigos adyacentes 1 turno y duplica XP y puntos en tu próximo turno.',
      range: 1,
    },
    passive: '+15% bonus total si termina la partida sin morir.',
  },
};

export const CLASS_LIST = [CLASSES[0], CLASSES[1], CLASSES[2], CLASSES[3]];

// ---------------------------------------------------------------------------
// Monsters
// ---------------------------------------------------------------------------

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  /** Name of its mini-boss version. */
  champion?: string;
  hp: number;
  atk: number;
  def: number;
  mov: number;
  aggro: number;
  range: number;
  /** Floor bosses: their signature move. */
  skill?: { name: string; description: string };
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  skeleton: { kind: 'skeleton', name: 'Esqueleto', champion: 'Campeón Esqueleto', hp: 40, atk: 12, def: 3, mov: 1, aggro: 4, range: 1 },
  goblin: { kind: 'goblin', name: 'Goblin', champion: 'Caudillo Goblin', hp: 30, atk: 10, def: 2, mov: 2, aggro: 5, range: 1 },
  slime: { kind: 'slime', name: 'Limo', champion: 'Limo Real', hp: 46, atk: 9, def: 1, mov: 1, aggro: 3, range: 1 },
  imp: { kind: 'imp', name: 'Diablillo', champion: 'Archidiablillo', hp: 26, atk: 10, def: 2, mov: 2, aggro: 5, range: 3 },
  wraith: { kind: 'wraith', name: 'Espectro', champion: 'Espectro Mayor', hp: 30, atk: 13, def: 2, mov: 3, aggro: 6, range: 1 },
  spiderling: { kind: 'spiderling', name: 'Arañita', hp: 16, atk: 8, def: 1, mov: 3, aggro: 7, range: 1 },
  knight: {
    kind: 'knight',
    name: 'Caballero Osario',
    hp: 230,
    atk: 18,
    def: 10,
    mov: 0,
    aggro: 1,
    range: 1,
    skill: { name: 'Barrido Sepulcral', description: 'Cada 2 rondas golpea a todos los héroes pegados a él.' },
  },
  spider: {
    kind: 'spider',
    name: 'Reina Araña',
    hp: 210,
    atk: 17,
    def: 7,
    mov: 0,
    aggro: 1,
    range: 1,
    skill: { name: 'Nidada', description: 'Cada 3 rondas hace nacer 2 arañitas a su alrededor.' },
  },
  golem: {
    kind: 'golem',
    name: 'Gólem de Magma',
    hp: 260,
    atk: 20,
    def: 12,
    mov: 0,
    aggro: 1,
    range: 1,
    skill: { name: 'Erupción', description: 'Cada 3 rondas quema a todos los héroes a 2 casillas.' },
  },
  wyrm: {
    kind: 'wyrm',
    name: 'Wyrm de Escarcha',
    hp: 240,
    atk: 19,
    def: 9,
    mov: 0,
    aggro: 1,
    range: 1,
    skill: { name: 'Aliento Gélido', description: 'Cada 3 rondas congela a los héroes a 3 casillas (−1 AP).' },
  },
  lich: {
    kind: 'lich',
    name: 'Rey Liche',
    hp: 320,
    atk: 22,
    def: 10,
    mov: 0,
    aggro: 1,
    range: 1,
    skill: { name: 'Golpe Necrótico', description: 'Cada 3 rondas golpea a 2 casillas; herido, alza esqueletos.' },
  },
};

export const isGuardianKind = (k: EnemyKind): k is GuardianKind =>
  k === 'knight' || k === 'spider' || k === 'golem' || k === 'wyrm' || k === 'lich';

/** Display name of a monster, taking its role into account. */
export function enemyName(kind: EnemyKind, role: EnemyRole): string {
  const d = ENEMIES[kind];
  return role === 'champion' && d.champion ? d.champion : d.name;
}

/**
 * Stats of a monster spawned on `floor` (0-based) of a `floors`-deep raid.
 * Scales are whole numbers divided once at the end: decimal factors would round
 * differently in the integer-only engine the contract runs.
 */
export function enemyStats(kind: EnemyKind, role: EnemyRole, floor: number, floors: number) {
  const d = ENEMIES[kind];
  const { mov, range } = d;
  if (role === 'guardian') {
    // The Lich scales with the whole descent, the other guardians with their floor.
    const f = kind === 'lich' ? floors - 1 : floor;
    const hp = Math.round((d.hp * (10 + 3 * f)) / 10);
    const atk = Math.round((d.atk * (10 + 2 * f)) / 10);
    return { hp, atk, def: d.def + f, mov, range, aggro: d.aggro };
  }
  const champion = role === 'champion';
  const hp = Math.round((d.hp * (champion ? 260 : 100) * (100 + 35 * floor)) / 10_000);
  const atk = Math.round((d.atk * (champion ? 135 : 100) * (100 + 25 * floor)) / 10_000);
  const def = d.def + floor + (champion ? 3 : 0);
  const aggro = d.aggro + (champion ? 1 : 0) + (floor >= 2 ? 1 : 0);
  return { hp, atk, def, mov, range, aggro };
}

// ---------------------------------------------------------------------------
// Floor themes
// ---------------------------------------------------------------------------

export interface ThemeDef {
  id: ThemeId;
  name: string;
  guardian: GuardianKind;
  /** Wandering monsters of this floor, in spawn priority order. */
  roster: MinionKind[];
  /** Which monster gets a champion (mini-boss) version here. */
  champion: MinionKind;
  /** Accent colour for the UI. */
  color: string;
}

export const THEMES: Record<ThemeId, ThemeDef> = {
  crypt: { id: 'crypt', name: 'Criptas Olvidadas', guardian: 'knight', roster: ['skeleton', 'goblin', 'skeleton'], champion: 'skeleton', color: '#93c5fd' },
  moss: { id: 'moss', name: 'Catacumbas Musgosas', guardian: 'spider', roster: ['slime', 'goblin', 'skeleton'], champion: 'slime', color: '#86efac' },
  forge: { id: 'forge', name: 'Forja Infernal', guardian: 'golem', roster: ['imp', 'goblin', 'slime'], champion: 'goblin', color: '#fdba74' },
  frost: { id: 'frost', name: 'Abismo Helado', guardian: 'wyrm', roster: ['wraith', 'skeleton', 'imp'], champion: 'wraith', color: '#a5f3fc' },
  throne: { id: 'throne', name: 'Trono del Liche', guardian: 'lich', roster: ['skeleton', 'goblin', 'wraith'], champion: 'skeleton', color: '#d8b4fe' },
};

const DESCENT: ThemeId[] = ['crypt', 'moss', 'forge', 'frost'];

/** The last floor is always the Lich's throne; the ones above follow the descent order. */
export const floorTheme = (floor: number, floors: number): ThemeId => (floor >= floors - 1 ? 'throne' : DESCENT[floor % DESCENT.length]);

/** Champions (mini-bosses) guard the guardian's antechamber from the second floor on. */
export const hasChampions = (floor: number) => floor >= 1;

/** Gear tier found in chests on a floor (champions and guardians drop one tier higher). */
export const gearTier = (floor: number) => Math.min(3, 1 + Math.floor(floor / 2));

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export type ItemCategory = 'consumable' | 'relic' | 'weapon' | 'armor' | 'treasure';

export interface ItemDef {
  name: string;
  description: string;
  icon: string;
  category: ItemCategory;
  color: string;
  tier?: number;
}

export const CONSUMABLES: ConsumableKind[] = ['potion', 'fury', 'stone', 'bomb', 'haste'];
export const RELICS: RelicKind[] = ['boots', 'fang', 'clover', 'thorns', 'crown', 'phoenix', 'heart', 'hourglass'];

export const WEAPON_ATK = [0, 4, 8, 13] as const;
export const ARMOR_DEF = [0, 2, 4, 7] as const;
export const ARMOR_HP = [0, 10, 20, 35] as const;
export const TIER_COLOR = ['#94a3b8', '#e2e8f0', '#38bdf8', '#fbbf24'] as const;
export const TIER_NAME = ['', 'Acero', 'Rúnico', 'Estelar'] as const;

const WEAPON_NAMES: Record<ClassId, [string, string, string]> = {
  0: ['Espada de Acero', 'Espada Rúnica', 'Hoja Estelar'],
  1: ['Báculo de Cristal', 'Báculo Rúnico', 'Cetro Estelar'],
  2: ['Dagas de Acero', 'Dagas Rúnicas', 'Colmillos Estelares'],
  3: ['Estoque de Plata', 'Estoque Rúnico', 'Estoque Estelar'],
};
const ARMOR_NAMES = ['Cota de Cuero', 'Cota de Malla', 'Armadura Estelar'];

export const ITEMS: Record<ItemKind, ItemDef> = {
  potion: { name: 'Poción de Vida', description: 'Cura el 40% de tu vida máxima.', icon: '🧪', category: 'consumable', color: '#f43f5e' },
  fury: { name: 'Elixir de Furia', description: '+40% ATK este turno y los 2 siguientes.', icon: '🔥', category: 'consumable', color: '#fb923c' },
  stone: { name: 'Elixir de Piedra', description: '+8 DEF este turno y los 2 siguientes.', icon: '🛡️', category: 'consumable', color: '#94a3b8' },
  bomb: { name: 'Bomba Arcana', description: 'Daña a todos los enemigos a 2 casillas (ignora DEF).', icon: '💣', category: 'consumable', color: '#a78bfa' },
  haste: { name: 'Poción de Prisa', description: '+2 AP ahora mismo.', icon: '⚡', category: 'consumable', color: '#facc15' },
  boots: { name: 'Botas Aladas', description: '+1 de movimiento.', icon: '👢', category: 'relic', color: '#7dd3fc' },
  fang: { name: 'Colmillo Vampírico', description: 'Te curas el 20% del daño que haces.', icon: '🦷', category: 'relic', color: '#f87171' },
  clover: { name: 'Trébol de la Suerte', description: 'Probabilidad de crítico: 12% → 25%.', icon: '🍀', category: 'relic', color: '#4ade80' },
  thorns: { name: 'Coraza de Espinas', description: 'Devuelves el 30% del daño cuerpo a cuerpo.', icon: '🌵', category: 'relic', color: '#a3e635' },
  crown: { name: 'Corona del Avaro', description: '+15% a todos tus puntos.', icon: '💰', category: 'relic', color: '#fde047' },
  phoenix: { name: 'Pluma de Fénix', description: 'Si caes, renaces al instante con 50% de vida (una vez).', icon: '🦅', category: 'relic', color: '#fb7185' },
  heart: { name: 'Corazón de Titán', description: '+25 de vida máxima.', icon: '❤️', category: 'relic', color: '#ef4444' },
  hourglass: { name: 'Reloj de Arena', description: 'Tu habilidad se recarga un turno antes.', icon: '⏳', category: 'relic', color: '#fcd34d' },
  weapon1: { name: 'Arma de Acero', description: `+${WEAPON_ATK[1]} ATK`, icon: '🗡️', category: 'weapon', color: TIER_COLOR[1], tier: 1 },
  weapon2: { name: 'Arma Rúnica', description: `+${WEAPON_ATK[2]} ATK`, icon: '🗡️', category: 'weapon', color: TIER_COLOR[2], tier: 2 },
  weapon3: { name: 'Arma Estelar', description: `+${WEAPON_ATK[3]} ATK`, icon: '🗡️', category: 'weapon', color: TIER_COLOR[3], tier: 3 },
  armor1: { name: ARMOR_NAMES[0], description: `+${ARMOR_DEF[1]} DEF · +${ARMOR_HP[1]} vida`, icon: '🥋', category: 'armor', color: TIER_COLOR[1], tier: 1 },
  armor2: { name: ARMOR_NAMES[1], description: `+${ARMOR_DEF[2]} DEF · +${ARMOR_HP[2]} vida`, icon: '🥋', category: 'armor', color: TIER_COLOR[2], tier: 2 },
  armor3: { name: ARMOR_NAMES[2], description: `+${ARMOR_DEF[3]} DEF · +${ARMOR_HP[3]} vida`, icon: '🥋', category: 'armor', color: TIER_COLOR[3], tier: 3 },
  gem: { name: 'Gema Estelar', description: 'Tesoro: puntos (más en pisos profundos).', icon: '💎', category: 'treasure', color: '#67e8f9' },
};

export const weaponName = (classId: ClassId, tier: number) => (tier > 0 ? txt(WEAPON_NAMES[classId][tier - 1]) : tr('Arma inicial', 'Starter weapon'));
export const armorName = (tier: number) => (tier > 0 ? txt(ARMOR_NAMES[tier - 1]) : tr('Ropa de viaje', 'Travel clothes'));
export const tierName = (tier: number) => txt(TIER_NAME[tier] ?? '');

/** Item name as seen by a given hero (weapons are class-specific). */
export function itemName(item: ItemKind, classId?: ClassId): string {
  const d = ITEMS[item];
  if (d.category === 'weapon' && classId !== undefined) return weaponName(classId, d.tier!);
  return d.name;
}

export const gearOf = (slot: 'weapon' | 'armor', tier: number) => `${slot}${Math.max(1, Math.min(3, tier))}` as GearKind;

// ---------------------------------------------------------------------------
// Scoring & progression
// ---------------------------------------------------------------------------

/** Scoring table (see SPEC §3). Most rewards scale with `depthMult(floor)`. */
export const SCORE = {
  levelUp: 150,
  enemyKill: 100,
  enemyXp: 50,
  championKill: 260,
  championXp: 150,
  guardianKill: 350,
  guardianXp: 300,
  summonKill: 40,
  summonXp: 20,
  boss: 500,
  bossPerFloor: 120,
  chest: 120,
  gem: 100,
  salvage: 40,
  descend: 200,
  death: -200,
  levelHp: 12,
  levelAtk: 3,
  levelDef: 1,
  maxLevel: 10,
  trapDamage: 12,
  /** Share of max HP healed when the party reaches a new floor. */
  descendHeal: 0.25,
  critChance: 0.12,
  cloverCrit: 0.25,
  furyAtk: 0.4,
  stoneDef: 8,
  potionHeal: 0.4,
  dropChance: 0.22,
} as const;

/** Points multiplier for deeper floors. */
export const depthMult = (floor: number) => 1 + 0.25 * floor;

/** Total XP needed to reach `level` (level 1 = 0 XP; each level costs 50 more than the last). */
export const xpForLevel = (level: number) => (level <= 1 ? 0 : 100 * (level - 1) + 25 * (level - 1) * (level - 2));

/** Class passives expressed as multipliers on specific point sources. */
export function passiveMultiplier(classId: ClassId, source: 'kill' | 'chest' | 'boss' | 'other'): number {
  if (classId === 0 && source === 'boss') return 1.2;
  if (classId === 1 && source === 'kill') return 1.15;
  if (classId === 2 && source === 'chest') return 1.15;
  return 1;
}

export const BARD_SURVIVAL_BONUS = 0.15;

// ---------------------------------------------------------------------------
// English
// ---------------------------------------------------------------------------

addTranslations({
  // classes
  Espadachín: 'Swordsman',
  Mago: 'Mage',
  Pícaro: 'Rogue',
  Bardo: 'Bard',
  '+20% puntos por derrotar jefes.': '+20% points for defeating bosses.',
  '+15% puntos por enemigos eliminados.': '+15% points for slain enemies.',
  '+15% puntos por cofres, reliquias y botín.': '+15% points from chests, relics and loot.',
  '+15% bonus total si termina la partida sin morir.': '+15% total bonus if you finish without dying.',
  'Tajo Giratorio': 'Whirling Slash',
  'Daña a todos los enemigos adyacentes (1.2x ATK) y +5 DEF hasta tu próximo turno.': 'Hits every adjacent enemy (1.2x ATK) and +5 DEF until your next turn.',
  'Nova Arcana': 'Arcane Nova',
  'Ataque a distancia (rango 3) que ignora la defensa enemiga.': 'Ranged attack (range 3) that ignores enemy defense.',
  'Paso Sombrío': 'Shadow Step',
  'Teletransporte hasta 3 casillas ignorando obstáculos; abre gratis los cofres adyacentes.': 'Teleport up to 3 tiles through obstacles; opens adjacent chests for free.',
  'Acorde de Fortuna': 'Chord of Fortune',
  'Aturde a los enemigos adyacentes 1 turno y duplica XP y puntos en tu próximo turno.': 'Stuns adjacent enemies for 1 turn and doubles XP and points on your next turn.',
  // monsters
  Esqueleto: 'Skeleton',
  'Campeón Esqueleto': 'Skeleton Champion',
  Goblin: 'Goblin',
  'Caudillo Goblin': 'Goblin Warlord',
  Limo: 'Slime',
  'Limo Real': 'Royal Slime',
  Diablillo: 'Imp',
  Archidiablillo: 'Arch-Imp',
  Espectro: 'Wraith',
  'Espectro Mayor': 'Greater Wraith',
  Arañita: 'Spiderling',
  'Caballero Osario': 'Ossuary Knight',
  'Barrido Sepulcral': 'Sepulchral Sweep',
  'Cada 2 rondas golpea a todos los héroes pegados a él.': 'Every 2 rounds it strikes every hero standing next to it.',
  'Reina Araña': 'Spider Queen',
  Nidada: 'Brood',
  'Cada 3 rondas hace nacer 2 arañitas a su alrededor.': 'Every 3 rounds 2 spiderlings hatch around her.',
  'Gólem de Magma': 'Magma Golem',
  Erupción: 'Eruption',
  'Cada 3 rondas quema a todos los héroes a 2 casillas.': 'Every 3 rounds it burns every hero within 2 tiles.',
  'Wyrm de Escarcha': 'Frost Wyrm',
  'Aliento Gélido': 'Frozen Breath',
  'Cada 3 rondas congela a los héroes a 3 casillas (−1 AP).': 'Every 3 rounds it freezes heroes within 3 tiles (−1 AP).',
  'Rey Liche': 'Lich King',
  'Golpe Necrótico': 'Necrotic Strike',
  'Cada 3 rondas golpea a 2 casillas; herido, alza esqueletos.': 'Every 3 rounds it strikes within 2 tiles; when wounded, it raises skeletons.',
  // floors
  'Criptas Olvidadas': 'Forgotten Crypts',
  'Catacumbas Musgosas': 'Mossy Catacombs',
  'Forja Infernal': 'Infernal Forge',
  'Abismo Helado': 'Frozen Abyss',
  'Trono del Liche': "Lich's Throne",
  // items
  'Poción de Vida': 'Health Potion',
  'Cura el 40% de tu vida máxima.': 'Heals 40% of your max HP.',
  'Elixir de Furia': 'Fury Elixir',
  '+40% ATK este turno y los 2 siguientes.': '+40% ATK this turn and the next 2.',
  'Elixir de Piedra': 'Stone Elixir',
  '+8 DEF este turno y los 2 siguientes.': '+8 DEF this turn and the next 2.',
  'Bomba Arcana': 'Arcane Bomb',
  'Daña a todos los enemigos a 2 casillas (ignora DEF).': 'Damages every enemy within 2 tiles (ignores DEF).',
  'Poción de Prisa': 'Haste Potion',
  '+2 AP ahora mismo.': '+2 AP right now.',
  'Botas Aladas': 'Winged Boots',
  '+1 de movimiento.': '+1 movement.',
  'Colmillo Vampírico': 'Vampire Fang',
  'Te curas el 20% del daño que haces.': 'Heal 20% of the damage you deal.',
  'Trébol de la Suerte': 'Lucky Clover',
  'Probabilidad de crítico: 12% → 25%.': 'Critical chance: 12% → 25%.',
  'Coraza de Espinas': 'Thorn Mail',
  'Devuelves el 30% del daño cuerpo a cuerpo.': 'Reflect 30% of melee damage.',
  'Corona del Avaro': "Miser's Crown",
  '+15% a todos tus puntos.': '+15% to all your points.',
  'Pluma de Fénix': 'Phoenix Feather',
  'Si caes, renaces al instante con 50% de vida (una vez).': 'If you fall, you rise at once with 50% HP (once).',
  'Corazón de Titán': "Titan's Heart",
  '+25 de vida máxima.': '+25 max HP.',
  'Reloj de Arena': 'Hourglass',
  'Tu habilidad se recarga un turno antes.': 'Your ability recharges one turn sooner.',
  'Arma de Acero': 'Steel Weapon',
  'Arma Rúnica': 'Runic Weapon',
  'Arma Estelar': 'Stellar Weapon',
  'Gema Estelar': 'Stellar Gem',
  'Tesoro: puntos (más en pisos profundos).': 'Treasure: points (more on deeper floors).',
  'Cota de Cuero': 'Leather Jerkin',
  'Cota de Malla': 'Chainmail',
  'Armadura Estelar': 'Stellar Armor',
  'Espada de Acero': 'Steel Sword',
  'Espada Rúnica': 'Runic Sword',
  'Hoja Estelar': 'Stellar Blade',
  'Báculo de Cristal': 'Crystal Staff',
  'Báculo Rúnico': 'Runic Staff',
  'Cetro Estelar': 'Stellar Scepter',
  'Dagas de Acero': 'Steel Daggers',
  'Dagas Rúnicas': 'Runic Daggers',
  'Colmillos Estelares': 'Stellar Fangs',
  'Estoque de Plata': 'Silver Rapier',
  'Estoque Rúnico': 'Runic Rapier',
  'Estoque Estelar': 'Stellar Rapier',
  Acero: 'Steel',
  Rúnico: 'Runic',
  Estelar: 'Stellar',
});

for (const c of CLASS_LIST) {
  localize(c, ['name', 'passive']);
  localize(c.ability, ['name', 'description']);
}
for (const e of Object.values(ENEMIES)) {
  localize(e, ['name', 'champion']);
  if (e.skill) localize(e.skill, ['name', 'description']);
}
for (const t of Object.values(THEMES)) localize(t, ['name']);
for (const it of Object.values(ITEMS)) {
  // armour descriptions are built from numbers ("+2 DEF · +10 vida")
  if (it.category === 'armor') {
    const es = it.description;
    Object.defineProperty(it, 'description', { get: () => tr(es, es.replace(/ vida$/, ' HP')), enumerable: true });
    localize(it, ['name']);
  } else {
    localize(it, ['name', 'description']);
  }
}
