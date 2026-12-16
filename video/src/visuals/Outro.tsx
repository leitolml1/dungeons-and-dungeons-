// The closing card: name, live link, repository and the Testnet contracts.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { ClipLengths } from '../assets.ts';
import type { Lang } from '../script.ts';
import { color, font } from '../theme.ts';
import { GameClips } from './GameClips.tsx';
import { Logo } from './Logo.tsx';
import { rise } from './motion.ts';

const TEXT: Record<Lang, { play: string; tags: string }> = {
  en: { play: 'Play now on Testnet', tags: 'Soroban · USDC / USDT0 · 2–4 players · no game server' },
  es: { play: 'Juega ya en Testnet', tags: 'Soroban · USDC / USDT0 · 2–4 jugadores · sin servidor de juego' },
};

export function Outro({ lang, lengths }: { lang: Lang; lengths: ClipLengths }) {
  const frame = useCurrentFrame();
  const t = TEXT[lang];
  return (
    <AbsoluteFill style={{ background: color.obsidian900 }}>
      {lengths.intro ? (
        <AbsoluteFill style={{ filter: 'blur(8px) brightness(0.35)' }}>
          <GameClips clips={['intro']} lengths={lengths} />
        </AbsoluteFill>
      ) : null}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 34 }}>
        <div style={{ opacity: rise(frame, 4, 24), transform: `scale(${0.94 + 0.06 * rise(frame, 4, 24)})` }}>
          <Logo lang={lang} size={0.9} />
        </div>
        <div style={{ textAlign: 'center', opacity: rise(frame, 24) }}>
          <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 30, letterSpacing: '0.2em', textTransform: 'uppercase', color: color.gold300 }}>{t.play}</div>
          <div style={{ fontFamily: font.sans, fontWeight: 700, fontSize: 64, color: color.arcane300, marginTop: 8 }}>stellar-dungeon.vercel.app</div>
        </div>
        <div style={{ textAlign: 'center', fontFamily: font.sans, fontSize: 28, color: color.ink, opacity: 0.85 * rise(frame, 40), lineHeight: 1.6 }}>
          <div>github.com/leitolml1/dungeons-and-dungeons-</div>
          <div style={{ color: color.gold200 }}>{t.tags}</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
