// A still for the DoraHacks cover and the video thumbnail: the opening shot with the name.
import { AbsoluteFill, Img, staticFile } from 'remotion';
import type { DemoProps } from './assets.ts';
import { color, font } from './theme.ts';
import { Logo } from './visuals/Logo.tsx';

const LINE = {
  en: 'Turn-based 3D dungeon crawler · 2–4 players · one USDC pot on Stellar',
  es: 'Dungeon crawler 3D por turnos · 2–4 jugadores · un pozo en USDC en Stellar',
};

export function Cover({ lang, assets }: DemoProps) {
  const poster = assets?.clips.intro ? staticFile('clips/intro.jpg') : null;
  return (
    <AbsoluteFill style={{ background: color.obsidian900 }}>
      {poster ? <Img src={poster} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.6)' }} /> : null}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, rgba(9,10,17,0.2) 30%, rgba(9,10,17,0.85) 100%)' }} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 40 }}>
        <Logo lang={lang} size={1.1} />
        <div style={{ fontFamily: font.sans, fontWeight: 700, fontSize: 34, color: color.gold100, textShadow: '0 3px 14px rgba(0,0,0,0.9)' }}>{LINE[lang]}</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
