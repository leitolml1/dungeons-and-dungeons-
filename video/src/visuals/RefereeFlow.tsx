// Drawn: a disputed match on Testnet, settled by the referee's on-chain replay.
// The scores and the transaction are the README's real example (npm run bot -- … liar).
import type { ReactNode } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { Lang } from '../script.ts';
import { color, font, panel } from '../theme.ts';
import { rise } from './motion.ts';

const TEXT: Record<Lang, { cards: { title: string; note: string }[]; disputed: string; moves: string[]; paid: string }> = {
  en: {
    cards: [
      { title: 'Scores disagree', note: 'Both players signed, but not the same scoreboard' },
      { title: 'Sealed moves', note: 'Each move is signed by its player' },
      { title: 'DungeonReferee', note: 'Replays seed + log with the same rules, Rust on Soroban' },
      { title: 'Real winner paid', note: 'Testnet tx 14d83e10…' },
    ],
    disputed: 'Disputed',
    moves: ['move', 'attack', 'stairs'],
    paid: '10 tUSDC',
  },
  es: {
    cards: [
      { title: 'No coinciden', note: 'Los dos firmaron, pero no el mismo marcador' },
      { title: 'Movimientos sellados', note: 'Cada movimiento lo firma su jugador' },
      { title: 'DungeonReferee', note: 'Repite semilla + registro con las mismas reglas, Rust en Soroban' },
      { title: 'Paga al ganador real', note: 'Tx de Testnet 14d83e10…' },
    ],
    disputed: 'En disputa',
    moves: ['mover', 'atacar', 'escalera'],
    paid: '10 tUSDC',
  },
};

const CARD_W = 380;
const GAP = 60;
const LEFT = (1920 - 4 * CARD_W - 3 * GAP) / 2;

function Card({ index, show, title, note, children }: { index: number; show: number; title: string; note: string; children: ReactNode }) {
  return (
    <div
      style={{
        ...panel,
        position: 'absolute',
        left: LEFT + index * (CARD_W + GAP),
        top: 290,
        width: CARD_W,
        height: 470,
        boxSizing: 'border-box',
        padding: 30,
        textAlign: 'center',
        opacity: show,
        transform: `translateY(${(1 - show) * 40}px) scale(${0.94 + 0.06 * show})`,
      }}
    >
      <div style={{ height: 210, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</div>
      <div style={{ fontFamily: font.display, fontWeight: 900, fontSize: 34, color: color.gold100, marginTop: 14 }}>{title}</div>
      <div style={{ fontFamily: font.sans, fontSize: 25, lineHeight: 1.35, color: color.ink, opacity: 0.82, marginTop: 12 }}>{note}</div>
    </div>
  );
}

const mono = { fontFamily: 'Consolas, monospace', fontSize: 34, fontWeight: 700 } as const;

/** `beats`: frames for "lies", "sealed", "replays" and "pays" in the voice-over. */
export function RefereeFlow({ lang, beats }: { lang: Lang; beats: readonly number[] }) {
  const frame = useCurrentFrame();
  const t = TEXT[lang];
  const shows = [0, 1, 2, 3].map((k) => rise(frame, beats[k] ?? 20 + k * 60));

  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 55%, ${color.obsidian700}, ${color.obsidian900} 70%)`, color: color.ink }}>
      {[0, 1, 2].map((k) => (
        <div
          key={k}
          style={{ position: 'absolute', left: LEFT + (k + 1) * (CARD_W + GAP) - GAP + 8, top: 500, fontSize: 44, color: color.gold400, opacity: shows[k + 1] }}
        >
          →
        </div>
      ))}
      <Card index={0} show={shows[0]} {...t.cards[0]}>
        <div style={{ ...mono, lineHeight: 1.6 }}>
          <div style={{ color: '#7fe0a0' }}>[10460, 4201] ✓</div>
          <div style={{ color: color.blood }}>[10460, 11460] ✗</div>
          <div style={{ marginTop: 10, fontSize: 24, fontFamily: font.display, color: color.blood, border: `2px solid ${color.blood}`, borderRadius: 999, padding: '4px 16px', display: 'inline-block' }}>
            {t.disputed}
          </div>
        </div>
      </Card>
      <Card index={1} show={shows[1]} {...t.cards[1]}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {t.moves.map((m) => (
            <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 14, fontFamily: font.sans, fontSize: 28 }}>
              <span style={{ border: `1px solid ${color.gold700}`, borderRadius: 10, padding: '6px 16px', minWidth: 150 }}>{m}</span>
              <span style={{ fontSize: 34 }}>🔏</span>
            </div>
          ))}
        </div>
      </Card>
      <Card index={2} show={shows[2]} {...t.cards[2]}>
        <div style={{ fontSize: 120, transform: `rotate(${shows[2] * 360}deg)` }}>🔁</div>
      </Card>
      <Card index={3} show={shows[3]} {...t.cards[3]}>
        <div>
          <div style={{ fontSize: 110 }}>👑</div>
          <div style={{ fontFamily: font.display, fontWeight: 900, fontSize: 44, color: color.gold300 }}>{t.paid}</div>
        </div>
      </Card>
    </AbsoluteFill>
  );
}
