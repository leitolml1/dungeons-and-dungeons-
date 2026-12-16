// Layers drawn over every scene: the colour grade, the scene title and placeholders.
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { color, font } from '../theme.ts';

/** Darkens the edges, and the top and bottom bands where titles and captions sit. */
export function Grade() {
  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        background:
          'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%), linear-gradient(180deg, rgba(9,10,17,0.72) 0%, rgba(9,10,17,0) 22%, rgba(9,10,17,0) 70%, rgba(9,10,17,0.78) 100%)',
      }}
    />
  );
}

/** The kicker and title in the top-left corner, sliding in and fading out with the scene. */
export function TitleBlock({ kicker, title }: { kicker?: string; title: string }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const enter = interpolate(frame, [6, 22], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const leave = interpolate(frame, [durationInFrames - 16, durationInFrames - 4], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: 96, top: 72, opacity: enter * leave, transform: `translateX(${(1 - enter) * -40}px)` }}>
      {kicker ? (
        <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 26, letterSpacing: '0.28em', textTransform: 'uppercase', color: color.gold400 }}>{kicker}</div>
      ) : null}
      <div
        style={{
          fontFamily: font.display,
          fontWeight: 900,
          fontSize: 68,
          lineHeight: 1.05,
          marginTop: 6,
          color: color.gold100,
          textShadow: '0 4px 24px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.9)',
        }}
      >
        {title}
      </div>
      <div style={{ marginTop: 14, height: 3, width: 140 * enter, background: `linear-gradient(90deg, ${color.gold400}, transparent)` }} />
    </div>
  );
}

/** Stands in for footage that has not been recorded yet. */
export function Missing({ what, how }: { what: string; how: string }) {
  return (
    <AbsoluteFill style={{ background: color.obsidian800, alignItems: 'center', justifyContent: 'center', fontFamily: font.sans, color: color.ink }}>
      <div style={{ border: `3px dashed ${color.gold700}`, borderRadius: 24, padding: '40px 64px', textAlign: 'center', maxWidth: 1200 }}>
        <div style={{ fontSize: 44, fontWeight: 700, color: color.gold300 }}>Missing: {what}</div>
        <div style={{ fontSize: 30, marginTop: 16, opacity: 0.8 }}>{how}</div>
      </div>
    </AbsoluteFill>
  );
}
