// Drawn: every player's entry flies into the DungeonVault contract, then the whole pot goes to the winner.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { Lang } from '../script.ts';
import { color, font, panel } from '../theme.ts';
import { ramp, rise } from './motion.ts';

const PLAYERS = [
  { tint: '#e0524a', y: 330 },
  { tint: '#5ee0f5', y: 470 },
  { tint: '#6fd38a', y: 610 },
  { tint: '#b48cf0', y: 750 },
];
const ENTRY = 1;
const SEAT_X = 330;
const VAULT = { x: 960, y: 540 };
const WINNER = { x: 1610, y: 540 };

const TEXT: Record<Lang, { player: string; pot: string; paidOut: string; contract: string; only: string; winner: string; testnet: string }> = {
  en: {
    player: 'Player',
    pot: 'Pot',
    paidOut: 'Pot paid out ✓',
    contract: 'Soroban smart contract',
    only: 'Only the contract can pay it out',
    winner: 'Winner',
    testnet: 'Testnet · tUSDC / tUSDT0 test tokens',
  },
  es: {
    player: 'Jugador',
    pot: 'Pozo',
    paidOut: 'Pozo pagado ✓',
    contract: 'Contrato inteligente en Soroban',
    only: 'Solo el contrato puede pagarlo',
    winner: 'Ganador',
    testnet: 'Testnet · tokens de prueba tUSDC / tUSDT0',
  },
};

function Coin({ x, y, size = 46, opacity = 1 }: { x: number; y: number; size?: number; opacity?: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        borderRadius: '50%',
        opacity,
        background: `radial-gradient(circle at 35% 30%, ${color.gold50}, ${color.gold400} 45%, ${color.gold700})`,
        boxShadow: '0 0 18px rgba(240,205,124,0.7)',
      }}
    />
  );
}

/** `beats`: frames for "entry", "DungeonVault" and "nobody" in the voice-over. */
export function PotFlow({ lang, beats }: { lang: Lang; beats: readonly number[] }) {
  const frame = useCurrentFrame();
  const t = TEXT[lang];
  const [entry = 20, vault = 60, nobody = 100] = beats;
  const payout = nobody + 45;
  const arrivals = PLAYERS.map((_, i) => rise(frame, entry + i * 7, 22));
  const inPot = arrivals.filter((p) => p > 0.97).length * ENTRY;
  const glow = rise(frame, vault, 14) * (1 - 0.5 * ramp(frame, vault + 20, vault + 50));
  const paid = rise(frame, payout, 26);
  const crown = rise(frame, payout + 20, 16);

  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 55%, ${color.obsidian700}, ${color.obsidian900} 70%)`, fontFamily: font.sans, color: color.ink }}>
      {PLAYERS.map((p, i) => (
        <div key={i} style={{ position: 'absolute', left: SEAT_X - 150, top: p.y - 48, display: 'flex', alignItems: 'center', gap: 22, opacity: rise(frame, i * 4) }}>
          <div style={{ width: 96, height: 96, borderRadius: '50%', border: `4px solid ${p.tint}`, background: `radial-gradient(circle, ${p.tint}55, ${color.obsidian800})` }} />
          <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 30 }}>
            {t.player} {i + 1}
            <div style={{ fontFamily: font.sans, fontSize: 24, color: color.gold300, opacity: ramp(frame, entry + i * 7, entry + i * 7 + 8) }}>−{ENTRY} USDC</div>
          </div>
        </div>
      ))}

      {arrivals.map((a, i) => {
        if (a <= 0.01 || a > 0.97) return null;
        const x = SEAT_X + 160 + (VAULT.x - SEAT_X - 160) * a;
        const y = PLAYERS[i].y + (VAULT.y - PLAYERS[i].y) * a - Math.sin(Math.PI * a) * 70;
        return <Coin key={i} x={x} y={y} />;
      })}

      <div
        style={{
          ...panel,
          position: 'absolute',
          left: VAULT.x - 230,
          top: VAULT.y - 170,
          width: 460,
          height: 340,
          textAlign: 'center',
          paddingTop: 34,
          boxSizing: 'border-box',
          boxShadow: `${panel.boxShadow}, 0 0 ${90 * glow}px ${20 * glow}px rgba(94,224,245,${0.45 * glow})`,
          borderColor: glow > 0.3 ? color.arcane400 : color.gold700,
        }}
      >
        <div style={{ fontSize: 70 }}>🔒</div>
        <div style={{ fontFamily: font.display, fontWeight: 900, fontSize: 42, color: color.gold100, marginTop: 6 }}>DungeonVault</div>
        <div style={{ fontSize: 24, opacity: 0.75, marginTop: 4 }}>{t.contract}</div>
        <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 36, color: color.gold300, marginTop: 18 }}>
          {paid > 0.5 ? t.paidOut : `${t.pot}: ${inPot} USDC`}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: VAULT.x - 330,
          width: 660,
          top: VAULT.y + 196,
          textAlign: 'center',
          fontFamily: font.display,
          fontWeight: 700,
          fontSize: 30,
          color: color.arcane300,
          opacity: rise(frame, nobody, 14),
        }}
      >
        {t.only}
      </div>

      {paid > 0.01 && paid < 0.97 ? <Coin x={VAULT.x + 240 + (WINNER.x - VAULT.x - 300) * paid} y={VAULT.y - Math.sin(Math.PI * paid) * 90} size={74} /> : null}

      <div style={{ position: 'absolute', left: WINNER.x - 160, top: WINNER.y - 150, width: 320, textAlign: 'center', opacity: 0.35 + 0.65 * crown }}>
        <div style={{ fontSize: 110, transform: `scale(${0.8 + 0.35 * crown})` }}>👑</div>
        <div style={{ fontFamily: font.display, fontWeight: 900, fontSize: 40, color: color.gold100 }}>{t.winner}</div>
        <div style={{ fontFamily: font.display, fontWeight: 900, fontSize: 54, color: color.gold300, opacity: crown }}>+{PLAYERS.length * ENTRY} USDC</div>
      </div>

      <div style={{ position: 'absolute', right: 96, top: 92, fontSize: 24, color: color.gold200, border: `1px solid ${color.gold700}`, borderRadius: 999, padding: '8px 20px', background: 'rgba(9,10,17,0.7)' }}>
        {t.testnet}
      </div>
    </AbsoluteFill>
  );
}
