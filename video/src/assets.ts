/**
 * What the recording scripts have produced so far, read once per render:
 * clips (npm run video:clips), screenshots (npm run video:shots), the voice
 * (npm run video:voice) and an optional public/music.mp3. Anything missing
 * shows as a placeholder, so the video can be previewed at every stage.
 */
import { staticFile } from 'remotion';
import { SCENES, type Lang } from './script.ts';
import { FPS, TRANSITION } from './theme.ts';
import { planTimeline, type Plan, type VoiceManifest } from './timeline.ts';

/** Seconds of footage per clip id. */
export type ClipLengths = Record<string, number>;

export interface Assets {
  plan: Plan;
  clips: ClipLengths;
  shots: string[];
  music: boolean;
  /** True when every scene has its recorded voice. */
  voiced: boolean;
}

export interface DemoProps extends Record<string, unknown> {
  lang: Lang;
  assets: Assets | null;
}

async function readJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(staticFile(path));
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    return (await fetch(staticFile(path), { method: 'HEAD' })).ok;
  } catch {
    return false;
  }
}

export async function loadAssets(lang: Lang): Promise<Assets> {
  const [voice, clips, shots, music] = await Promise.all([
    readJson<VoiceManifest>(`voice/${lang}/manifest.json`),
    readJson<ClipLengths>('clips/manifest.json'),
    readJson<Partial<Record<Lang, string[]>>>('shots/manifest.json'),
    exists('music.mp3'),
  ]);
  const plan = planTimeline(
    SCENES.map((s) => ({ id: s.id, text: s.say[lang], show: s.show?.[lang], pad: s.pad })),
    voice,
    { fps: FPS, transition: TRANSITION },
  );
  return {
    plan,
    clips: clips ?? {},
    shots: shots?.[lang] ?? [],
    music,
    voiced: plan.scenes.every((s) => s.audio !== null),
  };
}
