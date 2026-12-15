/**
 * Records the gameplay clips of the "How to play" guide into
 * frontend/public/guide (one WebM loop + a JPEG poster per clip).
 *
 * Needs the dev server running (`npm run dev`), then:
 *   npm run clips [-- turn monsters stairs lich]
 * The scenes are staged by frontend/src/dev/clipDirector.ts.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.CLIP_URL ?? 'http://localhost:5173';
const OUT = fileURLToPath(new URL('../frontend/public/guide/', import.meta.url));
const ALL = ['turn', 'monsters', 'stairs', 'lich'];
const DIRECTOR = '/src/dev/clipDirector.ts';
/** Below this the clips stutter: the browser is drawing in software. */
const MIN_FPS = 24;

const kb = (file: string) => Math.round(statSync(file).size / 1024);

async function main() {
  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((a) => !ALL.includes(a));
  if (unknown.length) throw new Error(`Unknown clip ${unknown.join(', ')}: pick from ${ALL.join(', ')}`);
  const clips = wanted.length ? wanted : ALL;
  try {
    await fetch(BASE);
  } catch {
    throw new Error(`Start the dev server first (npm run dev): nothing answers at ${BASE}`);
  }
  mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch({
    channel: process.env.CI ? undefined : 'msedge',
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
    await page.addInitScript(() => {
      localStorage.setItem('stellar-dungeon:tutorial', 'seen');
      localStorage.setItem('stellar-dungeon:guide', 'seen');
      localStorage.setItem('stellar-dungeon:sound', JSON.stringify({ muted: true, music: 0, sfx: 0 }));
    });
    await page.goto(BASE);
    for (const id of clips) {
      process.stdout.write(`${id}: staging… `);
      await page.evaluate(async ([url, clip]) => (await import(/* @vite-ignore */ url)).prepare(clip), [DIRECTOR, id] as const);
      const fps = await page.evaluate(async (url) => (await import(/* @vite-ignore */ url)).measureFps(), DIRECTOR);
      if (fps < MIN_FPS) throw new Error(`Only ${fps.toFixed(0)} fps: the clip would stutter`);
      await page.locator('canvas').screenshot({ path: `${OUT}${id}.jpg`, type: 'jpeg', quality: 72 });
      process.stdout.write(`${fps.toFixed(0)} fps, recording… `);
      const b64: string = await page.evaluate(async (url) => (await import(/* @vite-ignore */ url)).perform(), DIRECTOR);
      writeFileSync(`${OUT}${id}.webm`, Buffer.from(b64, 'base64'));
      process.stdout.write(`${kb(`${OUT}${id}.webm`)} KB video, ${kb(`${OUT}${id}.jpg`)} KB poster\n`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((e: unknown) => {
  console.error('\n✖', e instanceof Error ? e.message : e);
  process.exit(1);
});
