// Drawn: what was built during Full Orbit, matching the README's "During" list.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { Lang } from '../script.ts';
import { color, font, panel } from '../theme.ts';
import { rise } from './motion.ts';

interface Item {
  icon: string;
  title: string;
  note: string;
}

const ITEMS: Record<Lang, Item[]> = {
  en: [
    { icon: '⚙️', title: 'Engine ported to Rust', note: 'Same rules as the browser, checked action by action, for the on-chain referee' },
    { icon: '✍️', title: 'Vault v3 + referee', note: 'Signed scoreboards, sealed moves, disputes replayed on-chain' },
    { icon: '🚪', title: 'Open rooms', note: 'Invite links, refunds for abandoned rooms, a hall of fame, read from the contract' },
    { icon: '⚔️', title: 'Game feel', note: 'Damage, path and danger previews · heavy hits · a guide and coach · balance from bot matches' },
  ],
  es: [
    { icon: '⚙️', title: 'Motor portado a Rust', note: 'Las mismas reglas que el navegador, comprobadas acción por acción, para el árbitro on-chain' },
    { icon: '✍️', title: 'Vault v3 + árbitro', note: 'Marcadores firmados, movimientos sellados, disputas repetidas on-chain' },
    { icon: '🚪', title: 'Salas abiertas', note: 'Links de invitación, reembolsos de salas abandonadas, salón de la fama, leídos del contrato' },
    { icon: '⚔️', title: 'Sensación de juego', note: 'Vista previa de daño, camino y peligro · golpes con peso · guía y coach · balance con partidas de bots' },
  ],
};

const FOOTER: Record<Lang, string> = {
  en: 'Built on a pre-hackathon baseline (commit 8c229b5): git log 8c229b5.. lists every change since',
  es: 'Sobre una base previa a la hackatón (commit 8c229b5): git log 8c229b5.. lista cada cambio desde entonces',
};

/** `beats`: frames for each of the four groups in the voice-over. */
export function BuiltList({ lang, beats }: { lang: Lang; beats: readonly number[] }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 50%, ${color.obsidian700}, ${color.obsidian900} 70%)` }}>
      {ITEMS[lang].map((item, k) => {
        const show = rise(frame, beats[k] ?? 20 + k * 70);
        return (
          <div
            key={item.title}
            style={{
              ...panel,
              position: 'absolute',
              left: 190 + (k % 2) * 790,
              top: 280 + Math.floor(k / 2) * 250,
              width: 750,
              height: 214,
              boxSizing: 'border-box',
              padding: '30px 34px',
              display: 'flex',
              gap: 26,
              opacity: show,
              transform: `translateY(${(1 - show) * 30}px)`,
            }}
          >
            <div style={{ fontSize: 64, lineHeight: 1 }}>{item.icon}</div>
            <div>
              <div style={{ fontFamily: font.display, fontWeight: 900, fontSize: 36, color: color.gold100 }}>{item.title}</div>
              <div style={{ fontFamily: font.sans, fontSize: 25, lineHeight: 1.35, color: color.ink, opacity: 0.82, marginTop: 10 }}>{item.note}</div>
            </div>
          </div>
        );
      })}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 818, textAlign: 'center', fontFamily: font.sans, fontSize: 24, color: color.gold200, opacity: 0.75 * rise(frame, 30) }}>
        {FOOTER[lang]}
      </div>
    </AbsoluteFill>
  );
}
