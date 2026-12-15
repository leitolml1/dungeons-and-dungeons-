/**
 * Plays rivalry call-outs one at a time, once the animations of the action
 * that caused them are over: a banner, a sound and a line in the chronicle.
 */
import { create } from 'zustand';
import { playSfx } from '../audio/sfx';
import type { GameState } from '../core/types';
import { FRESH_RIVALRY, rivalryAlerts, type RivalryAlert, type RivalryMemory } from './rivalry';

/** How long each call-out stays up (its fade is timed in CSS). */
export const ALERT_MS = 3200;

type Say = (text: string, color: string) => void;

export interface ShownAlert extends RivalryAlert {
  id: number;
}

export const useRivalry = create<{ alert: ShownAlert | null }>(() => ({ alert: null }));

let memory: RivalryMemory = FRESH_RIVALRY;
let queue: { alert: RivalryAlert; say: Say }[] = [];
let showing = false;
let nextId = 1;
/** Bumped by reset(), so timers left by an old match do nothing. */
let match = 0;

function showNext(gen: number) {
  if (gen !== match) return;
  const item = queue.shift();
  if (!item) {
    showing = false;
    useRivalry.setState({ alert: null });
    return;
  }
  showing = true;
  useRivalry.setState({ alert: { ...item.alert, id: nextId++ } });
  playSfx(item.alert.sound);
  item.say(item.alert.text, item.alert.color);
  setTimeout(() => showNext(gen), ALERT_MS);
}

export const rivalryFeed = {
  /** After an action is presented: queues what it changed, to show in `delayMs`. */
  track(prev: GameState, next: GameState, isLocal: (seat: number) => boolean, delayMs: number, say: Say) {
    const out = rivalryAlerts(prev, next, memory, isLocal);
    memory = out.memory;
    if (!out.alerts.length) return;
    const gen = match;
    setTimeout(() => {
      if (gen !== match) return;
      queue.push(...out.alerts.map((alert) => ({ alert, say })));
      if (!showing) showNext(gen);
    }, delayMs);
  },
  /** A new match (or leaving one): forget the leader and drop pending call-outs. */
  reset() {
    match++;
    memory = FRESH_RIVALRY;
    queue = [];
    showing = false;
    useRivalry.setState({ alert: null });
  },
};
