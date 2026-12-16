// One scene: its picture, title, captions and voice.
import { Audio } from '@remotion/media';
import { AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import type { Assets } from './assets.ts';
import { Captions } from './parts/Captions.tsx';
import { Grade, TitleBlock } from './parts/Overlays.tsx';
import type { Lang, SceneSpec } from './script.ts';
import { color, FPS } from './theme.ts';
import { beatTimes, type TimedScene } from './timeline.ts';
import { BuiltList } from './visuals/BuiltList.tsx';
import { GameClips } from './visuals/GameClips.tsx';
import { Logo } from './visuals/Logo.tsx';
import { Outro } from './visuals/Outro.tsx';
import { PotFlow } from './visuals/PotFlow.tsx';
import { RefereeFlow } from './visuals/RefereeFlow.tsx';
import { Shot } from './visuals/Shot.tsx';

interface Props {
  spec: SceneSpec;
  timed: TimedScene;
  lang: Lang;
  assets: Assets;
}

function Picture({ spec, timed, lang, assets }: Props) {
  const v = spec.visual;
  const speech = (timed.durationInFrames - timed.voiceFrom) / FPS;
  const beats = (spec.beats?.[lang] ? beatTimes(timed.words, spec.beats[lang], speech) : []).map((s) => timed.voiceFrom + Math.round(s * FPS));
  switch (v.kind) {
    case 'clips':
      return <GameClips clips={v.clips} lengths={assets.clips} />;
    case 'shot':
      return <Shot lang={lang} shot={v.shot} focus={v.focus} available={assets.shots} />;
    case 'pot':
      return <PotFlow lang={lang} beats={beats} />;
    case 'referee':
      return <RefereeFlow lang={lang} beats={beats} />;
    case 'built':
      return <BuiltList lang={lang} beats={beats} />;
    case 'outro':
      return <Outro lang={lang} lengths={assets.clips} />;
  }
}

/** The opening title over the first shot, gone before the second sentence. */
function OpeningTitle({ lang }: { lang: Lang }) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 18, 96, 118], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const scale = interpolate(frame, [0, 118], [0.96, 1.02]);
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity, transform: `scale(${scale})`, background: `rgba(9,10,17,${0.45 * opacity})` }}>
      <Logo lang={lang} />
    </AbsoluteFill>
  );
}

export function Scene(props: Props) {
  const { spec, timed, lang } = props;
  const drawn = spec.visual.kind !== 'clips';
  return (
    <AbsoluteFill style={{ background: color.obsidian900 }}>
      <Picture {...props} />
      {drawn ? null : <Grade />}
      {spec.id === 'hook' ? <OpeningTitle lang={lang} /> : null}
      {spec.title ? <TitleBlock kicker={spec.kicker?.[lang]} title={spec.title[lang]} /> : null}
      <Captions words={timed.words} voiceFrom={timed.voiceFrom} />
      {timed.audio ? (
        <Sequence from={timed.voiceFrom} layout="none">
          <Audio src={staticFile(timed.audio)} />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
}
