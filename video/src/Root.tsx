// The compositions: the video and its cover, in English and in Spanish.
import { Composition, Still, type CalculateMetadataFunction } from 'remotion';
import { loadAssets, type DemoProps } from './assets.ts';
import { Cover } from './Cover.tsx';
import { Demo } from './Demo.tsx';
import { LANGS } from './script.ts';
import { FPS, HEIGHT, WIDTH } from './theme.ts';

const withAssets: CalculateMetadataFunction<DemoProps> = async ({ props }) => {
  const assets = await loadAssets(props.lang);
  return { durationInFrames: assets.plan.durationInFrames, props: { ...props, assets } };
};

export function Root() {
  return (
    <>
      {LANGS.map((lang) => (
        <Composition
          key={`demo-${lang}`}
          id={`Demo-${lang}`}
          component={Demo}
          fps={FPS}
          width={WIDTH}
          height={HEIGHT}
          durationInFrames={FPS * 60}
          defaultProps={{ lang, assets: null }}
          calculateMetadata={withAssets}
        />
      ))}
      {LANGS.map((lang) => (
        <Still key={`cover-${lang}`} id={`Cover-${lang}`} component={Cover} width={WIDTH} height={HEIGHT} defaultProps={{ lang, assets: null }} calculateMetadata={withAssets} />
      ))}
    </>
  );
}
