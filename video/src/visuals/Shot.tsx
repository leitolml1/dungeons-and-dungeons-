// A screenshot of the real interface (npm run video:shots) in a floating frame,
// slowly pushed in, leaving room for the scene title above and the captions below.
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Lang } from '../script.ts';
import { Missing } from '../parts/Overlays.tsx';
import { color } from '../theme.ts';
import { rise } from './motion.ts';

interface Props {
  lang: Lang;
  shot: string;
  focus: { x: number; y: number; zoom: number };
  available: readonly string[];
}

const FRAME = { left: 330, top: 212, width: 1260, height: 709 };

export function Shot({ lang, shot, focus, available }: Props) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  if (!available.includes(shot)) {
    return <Missing what={`screenshot "${shot}" (${lang})`} how="Start the dev server (npm run dev), then run npm run video:shots" />;
  }
  const src = staticFile(`shots/${lang}/${shot}.png`);
  const scale = interpolate(frame, [0, durationInFrames], [1, focus.zoom]);
  const enter = rise(frame, 0, 20);
  return (
    <AbsoluteFill style={{ background: color.obsidian900 }}>
      <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(28px) brightness(0.35)', transform: 'scale(1.1)' }} />
      <div
        style={{
          position: 'absolute',
          ...FRAME,
          overflow: 'hidden',
          borderRadius: 18,
          border: `2px solid ${color.gold700}`,
          boxShadow: '0 40px 120px -20px rgba(0,0,0,0.95), 0 0 60px -10px rgba(200,146,58,0.35)',
          opacity: enter,
          transform: `translateY(${(1 - enter) * 30}px)`,
        }}
      >
        <Img src={src} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})`, transformOrigin: `${focus.x * 100}% ${focus.y * 100}%` }} />
      </div>
    </AbsoluteFill>
  );
}
