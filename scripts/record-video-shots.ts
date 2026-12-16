/**
 * Screenshots of the real interface for the submission video, in Spanish and
 * English, into video/public/shots/<lang>/: the staking menu, the HUD in a
 * match and the results screen after the contract paid the winner.
 *
 * It plays a REAL staked match on Testnet (like `E2E_CHAIN=1 npm run test:e2e`):
 * a throw-away quick wallet, test tokens from the faucet, and the bot AI playing
 * our seat too. It needs the network and the dev server (`npm run dev`), then:
 *   npm run video:shots
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { ensureDevServer, openStage } from './lib/stage';

const OUT = fileURLToPath(new URL('../video/public/shots/', import.meta.url));
const LANGS = ['es', 'en'] as const;
/** Sharper than the 1080p frame, so the slow push-in stays crisp. */
const SCALE = 1.5;
const SECOND = 1000;

const shots: string[] = [];
const say = (line: string) => process.stdout.write(`${line}\n`);

/** Takes the same screen in both languages (the selectors below are Spanish). */
async function shoot(page: Page, name: string) {
  for (const lang of LANGS) {
    await page.evaluate(async (l) => (await import(/* @vite-ignore */ '/src/core/i18n.ts')).setLang(l), lang);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, lang, `${name}.png`) });
  }
  await page.evaluate(async () => (await import(/* @vite-ignore */ '/src/core/i18n.ts')).setLang('es'));
  shots.push(name);
  say(`  ✓ ${name}`);
}

/** Lets the bot AI play our seat too, at double speed, until the match ends. */
async function autopilot(page: Page) {
  await page.evaluate(async () => {
    const { chooseBotAction } = await import(/* @vite-ignore */ '/src/core/botAI.ts');
    const { setPrefs } = await import(/* @vite-ignore */ '/src/store/playPrefs.ts');
    const { useGameStore } = await import(/* @vite-ignore */ '/src/store/useGameStore.ts');
    setPrefs({ speed: 2 });
    const timer = setInterval(() => {
      const s = useGameStore.getState();
      const g = s.game;
      if (!g || g.phase !== 'playing') return clearInterval(timer);
      if (s.busy || s.transition || performance.now() < s.animUntil || !s.localSeats.includes(g.current)) return;
      s.dispatch(chooseBotAction(g));
    }, 250);
  });
}

async function main() {
  await ensureDevServer();
  for (const lang of LANGS) mkdirSync(join(OUT, lang), { recursive: true });
  const { browser, page } = await openStage(1920, 1080, SCALE);
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  try {
    say('Quick wallet on Testnet…');
    await page.getByRole('button', { name: /vs IA/ }).click();
    await page.getByRole('button', { name: /Wallet rápida/ }).click();
    await page.getByRole('button', { name: 'Salir' }).waitFor({ timeout: 90 * SECOND });
    await page.getByRole('button', { name: /Criptas Olvidadas/ }).click();
    await page.getByText('Rápida · 1 piso · 32 rondas').waitFor();
    await shoot(page, 'menu');

    say('Staking 1 tUSDC against the bot (faucet, room, deposits, start)…');
    await page.getByRole('button', { name: /Apostar 1 tUSDC y descender/ }).click();
    await page.getByRole('button', { name: /Terminar turno/ }).waitFor({ timeout: 240 * SECOND });
    await autopilot(page);
    await page.waitForTimeout(12 * SECOND);
    await shoot(page, 'hud');

    say('Playing it out; the contract pays at the end…');
    await page.getByText('Ganador on-chain').waitFor({ timeout: 480 * SECOND });
    await page.waitForTimeout(2 * SECOND);
    await shoot(page, 'results');
    // Only a complete run replaces the list: a failed one keeps the previous shots usable.
    writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify({ es: shots, en: shots }, null, 1)}\n`);
  } finally {
    await browser.close();
  }
}

main().catch((e: unknown) => {
  console.error('\n✖', e instanceof Error ? e.message : e);
  process.exit(1);
});
