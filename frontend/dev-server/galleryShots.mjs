// Dev server only: the model gallery (`/?gallery`) posts a full-size PNG of
// its canvas here, saved as art/previews/game-<name>.png for review.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../art/previews');
const MAX_SHOT_BYTES = 30 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function galleryShots() {
  return {
    name: 'gallery-shots',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__gallery-shot', (req, res) => {
        const name = new URL(req.url ?? '', 'http://localhost').searchParams.get('name') ?? '';
        // only the gallery page itself, not any site open in the same browser
        const sameOrigin = !req.headers.origin || req.headers.origin === `http://${req.headers.host}`;
        if (req.method !== 'POST' || !sameOrigin || !/^[a-z0-9-]{1,60}$/.test(name)) {
          res.statusCode = 400;
          res.end('bad request');
          return;
        }
        const chunks = [];
        let size = 0;
        req.on('data', (c) => {
          size += c.length;
          if (size <= MAX_SHOT_BYTES) chunks.push(c);
        });
        req.on('end', () => {
          const body = Buffer.concat(chunks).toString();
          const png = Buffer.from(body.replace(/^data:image\/png;base64,/, ''), 'base64');
          if (size > MAX_SHOT_BYTES || !png.subarray(0, 8).equals(PNG_SIGNATURE)) {
            res.statusCode = 400;
            res.end('expected a PNG data URL');
            return;
          }
          try {
            mkdirSync(SHOT_DIR, { recursive: true });
            writeFileSync(resolve(SHOT_DIR, `game-${name}.png`), png);
            res.end('saved');
          } catch (err) {
            res.statusCode = 500;
            res.end(`could not save: ${err.message}`);
          }
        });
      });
    },
  };
}
