/** Derived hero numbers: equipment, relics and elixirs folded into one value. */
import { ABILITY_COOLDOWN, SCORE } from './classes';
import type { PlayerState, RelicKind } from './types';

export const hasRelic = (p: PlayerState, r: RelicKind) => p.relics.includes(r);
/** Attack including the Fury elixir. */
export const effAtk = (p: PlayerState) => Math.round((p.atk * (100 + (p.fury > 0 ? Math.round(SCORE.furyAtk * 100) : 0))) / 100);
/** Defence including the warrior's whirl bonus and the Stone elixir. */
export const effDef = (p: PlayerState) => p.def + p.defBonus + (p.stone > 0 ? SCORE.stoneDef : 0);
export const critChance = (p: PlayerState) => (hasRelic(p, 'clover') ? SCORE.cloverCrit : SCORE.critChance);
export const abilityCooldown = (p: PlayerState) => ABILITY_COOLDOWN + 1 - (hasRelic(p, 'hourglass') ? 1 : 0);
export const potionHeal = (p: PlayerState) => Math.max(30, Math.round(p.maxHp * SCORE.potionHeal));
export const bombDamage = (floor: number) => 26 + 6 * floor;
