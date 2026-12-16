#!/usr/bin/env node
/**
 * Runs build.py in a headless Blender: `npm run models -- chest lich --preview`.
 * Blender is found through $BLENDER, then the usual install folders, then PATH.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const roots = ['C:/Program Files/Blender Foundation', 'D:/Program Files/Blender Foundation'];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    // newest version first: "Blender 5.2", "Blender 4.5"…
    const versions = readdirSync(root).filter((d) => d.startsWith('Blender')).sort().reverse();
    for (const v of versions) {
      const exe = join(root, v, 'blender.exe');
      if (existsSync(exe)) return exe;
    }
  }
  if (existsSync('/Applications/Blender.app/Contents/MacOS/Blender')) return '/Applications/Blender.app/Contents/MacOS/Blender';
  return 'blender';
}

const blender = findBlender();
const args = ['--background', '--factory-startup', '--python', resolve(HERE, 'build.py'), '--', ...process.argv.slice(2)];
const run = spawnSync(blender, args, { encoding: 'utf8' });
if (run.error) {
  console.error(`Could not start Blender (${blender}): ${run.error.message}. Set BLENDER to its path.`);
  process.exit(1);
}
const report = `${run.stdout}\n${run.stderr}`.split('\n').filter((l) => /SD_BUILD|Error|Traceback/.test(l));
for (const line of report) console.warn(line.replace('SD_BUILD ', ''));
process.exit(run.status ?? 1);
