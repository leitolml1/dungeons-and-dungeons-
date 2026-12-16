// Burned-in subtitles, timed word by word from the voice (judges often watch muted).
import { useMemo } from 'react';
import { useCurrentFrame } from 'remotion';
import { color, font, FPS } from '../theme.ts';
import { captionLines, type Word } from '../timeline.ts';

/** Seconds a line stays up after its last word, unless the next one comes first. */
const HOLD = 0.45;

export function Captions({ words, voiceFrom }: { words: readonly Word[]; voiceFrom: number }) {
  const frame = useCurrentFrame();
  const lines = useMemo(() => captionLines(words), [words]);
  const t = (frame - voiceFrom) / FPS;
  const index = lines.findIndex((line, i) => t >= line.start - 0.08 && t < Math.min(line.end + HOLD, lines[i + 1]?.start ?? Infinity));
  const line = lines[index];
  if (!line) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 64, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div
        style={{
          maxWidth: 1500,
          padding: '14px 30px',
          borderRadius: 16,
          background: 'rgba(9,10,17,0.74)',
          border: '1px solid rgba(200,146,58,0.35)',
          fontFamily: font.sans,
          fontWeight: 700,
          fontSize: 42,
          lineHeight: 1.25,
          textAlign: 'center',
          color: 'rgba(244,239,228,0.62)',
        }}
      >
        {line.words.map((w, i) => (
          <span key={i} style={{ color: t >= w.start - 0.04 ? color.ink : undefined }}>
            {i ? ' ' : ''}
            {w.text}
          </span>
        ))}
      </div>
    </div>
  );
}
