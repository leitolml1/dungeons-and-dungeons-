// The game's name, as on its menu.
import type { Lang } from '../script.ts';
import { color, font } from '../theme.ts';

const TAGLINE: Record<Lang, string> = { en: 'Winner Takes All', es: 'El ganador se lo lleva todo' };

export function Logo({ lang, size = 1 }: { lang: Lang; size?: number }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div
        style={{
          fontFamily: font.deco,
          fontWeight: 900,
          fontSize: 132 * size,
          lineHeight: 1,
          letterSpacing: '0.02em',
          wordSpacing: '0.18em',
          backgroundImage: `linear-gradient(180deg, ${color.gold50} 0%, ${color.gold300} 45%, ${color.gold500} 100%)`,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
          filter: 'drop-shadow(0 6px 30px rgba(0,0,0,0.9)) drop-shadow(0 0 40px rgba(200,146,58,0.35))',
        }}
      >
        Stellar Dungeon
      </div>
      <div
        style={{
          marginTop: 18 * size,
          fontFamily: font.display,
          fontWeight: 700,
          fontSize: 40 * size,
          letterSpacing: '0.42em',
          textTransform: 'uppercase',
          color: color.gold200,
          textShadow: '0 4px 20px rgba(0,0,0,0.9)',
        }}
      >
        {TAGLINE[lang]}
      </div>
    </div>
  );
}
