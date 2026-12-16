/**
 * Records the gameplay clips of the "How to play" guide into
 * frontend/public/guide (one WebM loop + a JPEG poster per clip).
 *
 * Needs the dev server running (`npm run dev`), then:
 *   npm run clips [-- turn monsters stairs lich]
 * The scenes are staged by frontend/src/dev/clipDirector.ts.
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ensureDevServer, openStage, recordMoment, stageMoment } from './lib/stage';

const OUT = fileURLToPath(new URL('../frontend/public/guide/', import.meta.url));
const ALL = ['turn', 'monsters', 'stairs', 'lich'];

const kb = (file: string) => Math.round(statSync(file).size / 1024);

async function main() {
  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((a) => !ALL.includes(a));
  if (unknown.length) throw new Error(`Unknown clip ${unknown.join(', ')}: pick from ${ALL.join(', ')}`);
  const clips = wanted.length ? wanted : ALL;
  await ensureDevServer();
  mkdirSync(OUT, { recursive: true });

  const { browser, page } = await openStage(960, 540);
  try {
    for (const id of clips) {
      process.stdout.write(`${id}: staging… `);
      const fps = await stageMoment(page, id, 'guide');
      await page.locator('canvas').screenshot({ path: `${OUT}${id}.jpg`, type: 'jpeg', quality: 72 });
      process.stdout.write(`${fps.toFixed(0)} fps, recording… `);
      writeFileSync(`${OUT}${id}.webm`, await recordMoment(page));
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
