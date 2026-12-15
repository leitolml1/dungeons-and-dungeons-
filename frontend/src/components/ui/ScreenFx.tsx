import { useEffect, useState, type CSSProperties } from 'react';
import { playSfx } from '../../audio/sfx';
import { CRITICAL_HP, lowHealthLevel, useFlash } from '../../store/fxStore';
import { useGameStore } from '../../store/useGameStore';

/** Gap between heartbeats, calm and racing. */
const BEAT_MS = 1100;
const RACING_MS = 760;

/**
 * Red screen edges and a heartbeat while our hero is low on health. Each beat
 * restarts the pulse, so the picture and the sound stay in step.
 */
function LowHealth() {
  const game = useGameStore((s) => s.game);
  const seat = useGameStore((s) => s.localSeats[0] ?? 0);
  const hero = game?.players[seat];
  const level = game?.phase === 'playing' && hero && !hero.dead ? lowHealthLevel(hero.hp, hero.maxHp) : 0;
  const low = level > 0;
  const racing = low && !!hero && hero.hp / hero.maxHp <= CRITICAL_HP;
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    if (!low) return;
    const thump = () => {
      playSfx('heartbeat');
      setBeat((b) => b + 1);
    };
    thump();
    const timer = setInterval(thump, racing ? RACING_MS : BEAT_MS);
    return () => clearInterval(timer);
  }, [low, racing]);

  if (!low) return null;
  return <div key={beat} className="low-hp pointer-events-none fixed inset-0 z-[5]" style={{ '--hp-level': level } as CSSProperties} />;
}

/** A short burst of colour over the whole screen (a guardian falls, the Lich dies). */
function ScreenFlash() {
  const flash = useFlash((s) => s.flash);
  if (!flash) return null;
  return (
    <div
      key={flash.id}
      className="screen-flash pointer-events-none fixed inset-0 z-[6]"
      style={{ background: flash.color, '--flash': flash.strength } as CSSProperties}
    />
  );
}

export function ScreenFx() {
  return (
    <>
      <LowHealth />
      <ScreenFlash />
    </>
  );
}
