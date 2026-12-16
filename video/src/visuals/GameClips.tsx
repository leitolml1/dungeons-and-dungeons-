// Gameplay recorded from the real board (npm run video:clips), cut one after another.
import { Video } from '@remotion/media';
import { AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { ClipLengths } from '../assets.ts';
import { Missing } from '../parts/Overlays.tsx';
import { FPS } from '../theme.ts';
import { clipSegments } from '../timeline.ts';

export function GameClips({ clips, lengths }: { clips: readonly string[]; lengths: ClipLengths }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const missing = clips.filter((id) => !lengths[id]);
  const { rate, segments } = clipSegments(clips, lengths, durationInFrames, FPS);
  if (missing.length) return <Missing what={`clip ${missing.join(', ')}`} how="Start the dev server (npm run dev), then run npm run video:clips" />;
  // A slow push-in keeps still moments alive.
  const scale = interpolate(frame, [0, durationInFrames], [1.0, 1.05]);
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})` }}>
      {segments.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={s.frames}>
          <Video src={staticFile(`clips/${s.id}.mp4`)} muted playbackRate={rate} objectFit="cover" style={{ width: '100%', height: '100%' }} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
