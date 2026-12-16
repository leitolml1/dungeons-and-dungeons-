// The whole video: the scenes of script.ts, cross-faded, with optional music under the voice.
import { Audio } from '@remotion/media';
import { fade } from '@remotion/transitions/fade';
import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { Fragment } from 'react';
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { DemoProps } from './assets.ts';
import { Scene } from './Scene.tsx';
import { SCENES } from './script.ts';
import { color, font, TRANSITION } from './theme.ts';

/** Music sits well under the voice: it is there for mood, not to be noticed. */
const MUSIC_VOLUME = 0.12;

function Music() {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const volume = MUSIC_VOLUME * interpolate(frame, [0, 45, durationInFrames - 75, durationInFrames - 1], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <Audio src={staticFile('music.mp3')} volume={volume} loop />;
}

export function Demo({ lang, assets }: DemoProps) {
  if (!assets) {
    return <AbsoluteFill style={{ background: color.obsidian900, color: color.ink, fontFamily: font.sans, fontSize: 40, alignItems: 'center', justifyContent: 'center' }}>Loading…</AbsoluteFill>;
  }
  return (
    <AbsoluteFill style={{ background: color.obsidian900 }}>
      <TransitionSeries>
        {assets.plan.scenes.map((timed, i) => {
          const spec = SCENES.find((s) => s.id === timed.id);
          if (!spec) return null;
          return (
            <Fragment key={timed.id}>
              {i > 0 ? <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION })} /> : null}
              <TransitionSeries.Sequence durationInFrames={timed.durationInFrames}>
                <Scene spec={spec} timed={timed} lang={lang} assets={assets} />
              </TransitionSeries.Sequence>
            </Fragment>
          );
        })}
      </TransitionSeries>
      {assets.music ? <Music /> : null}
      {assets.voiced ? null : (
        <div style={{ position: 'absolute', right: 24, bottom: 20, fontFamily: font.sans, fontSize: 20, color: color.gold300, opacity: 0.8 }}>
          draft · no voice yet (npm run video:voice)
        </div>
      )}
    </AbsoluteFill>
  );
}
