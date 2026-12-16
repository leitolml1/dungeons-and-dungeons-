// Settings for `remotion studio` and `remotion render` (see video/README.md).
import { Config } from '@remotion/cli/config';

Config.setEntryPoint('src/index.ts');
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setCodec('h264');
// Visually lossless for a 1080p upload; DoraHacks and YouTube re-encode anyway.
Config.setCrf(18);
Config.setOverwriteOutput(true);
