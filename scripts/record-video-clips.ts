/**
 * Records the gameplay takes of the submission video into video/public/clips:
 * 1080p, from the real board, converted to H.264 MP4 (exact frames for
 * Remotion), with a JPEG poster and their lengths in clips/manifest.json.
 *
 * Needs the dev server running (`npm run dev`) and the video project
 * installed (`npm install --prefix video`), then:
 *   npm run video:clips [-- intro turn monsters stairs lich]
 * The scenes are staged by frontend/src/dev/clipDirector.ts.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureDevServer, openStage, recordMoment, stageMoment } from './lib/stage';

const VIDEO = fileURLToPath(new URL('../video/', import.meta.url));
const OUT = join(VIDEO, 'public', 'clips');
const MANIFEST = join(OUT, 'manifest.json');
const REMOTION = join(VIDEO, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
const ALL = ['intro', 'turn', 'monsters', 'stairs', 'lich'];
/** Recorded generously: the MP4 conversion is what sets the final size. */
const BITRATE = 24_000_000;

const mb = (file: string) => (statSync(file).size / 1024 / 1024).toFixed(1);

/** Runs Remotion's bundled ffmpeg/ffprobe, so nothing else needs installing. */
function remotion(tool: 'ffmpeg' | 'ffprobe', args: string[]): string {
  const run = spawnSync(process.execPath, [REMOTION, tool, ...args], { cwd: VIDEO, encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`${tool} failed: ${(run.stderr || run.stdout).slice(-600)}`);
  return run.stdout;
}

function toMp4(webm: string, mp4: string): number {
  remotion('ffmpeg', ['-y', '-v', 'error', '-i', webm, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart', mp4]);
  const seconds = Number(remotion('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).trim());
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error(`Could not read the length of ${mp4}`);
  return seconds;
}

function readManifest(): Record<string, number> {
  if (!existsSync(MANIFEST)) return {};
  try {
    return JSON.parse(readFileSync(MANIFEST, 'utf8')) as Record<string, number>;
  } catch {
    return {};
  }
}

async function main() {
  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((a) => !ALL.includes(a));
  if (unknown.length) throw new Error(`Unknown clip ${unknown.join(', ')}: pick from ${ALL.join(', ')}`);
  if (!existsSync(REMOTION)) throw new Error('Install the video project first: npm install --prefix video');
  const clips = wanted.length ? wanted : ALL;
  await ensureDevServer();
  mkdirSync(OUT, { recursive: true });
  const raw = mkdtempSync(join(tmpdir(), 'sd-clips-'));
  try {
    await recordAll(clips, raw);
  } finally {
    rmSync(raw, { recursive: true, force: true });
  }
}

async function recordAll(clips: string[], raw: string) {
  const lengths = readManifest();
  const { browser, page } = await openStage(1920, 1080);
  try {
    for (const id of clips) {
      process.stdout.write(`${id}: staging… `);
      const fps = await stageMoment(page, id, 'video');
      await page.locator('canvas').screenshot({ path: join(OUT, `${id}.jpg`), type: 'jpeg', quality: 88 });
      process.stdout.write(`${fps.toFixed(0)} fps, recording… `);
      const webm = join(raw, `${id}.webm`);
      writeFileSync(webm, await recordMoment(page, BITRATE));
      process.stdout.write('converting… ');
      const mp4 = join(OUT, `${id}.mp4`);
      lengths[id] = Number(toMp4(webm, mp4).toFixed(3));
      writeFileSync(MANIFEST, `${JSON.stringify(lengths, null, 1)}\n`);
      process.stdout.write(`${lengths[id].toFixed(1)} s, ${mb(mp4)} MB\n`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((e: unknown) => {
  console.error('\n✖', e instanceof Error ? e.message : e);
  process.exit(1);
});
