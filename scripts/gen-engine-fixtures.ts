/**
 * Regenerates the fixtures that lock the Rust engine to the TypeScript one.
 * Run it after any intended change to the floor generator, the rules or the bot:
 *
 *   npm run engine:fixtures
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hashFixture, matchFixture, sampleFixture, statsFixture } from '../frontend/src/core/parity';

const dir = fileURLToPath(new URL('../contracts/dungeon-engine/tests/fixtures/', import.meta.url));
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}floor-hashes.txt`, hashFixture(Number(process.env.SEEDS) || undefined));
writeFileSync(`${dir}floors-sample.txt`, sampleFixture());
writeFileSync(`${dir}monster-stats.txt`, statsFixture());
writeFileSync(`${dir}matches.txt`, matchFixture());
