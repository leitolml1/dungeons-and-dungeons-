/**
 * The judge's path, on Testnet: quick wallet, one signature, a raid against the
 * bot and an automatic payout. Spends test tokens and needs the network, so it
 * only runs when asked: `E2E_CHAIN=1 npm run test:e2e`.
 */
import { expect, test } from '@playwright/test';
import { oneFloorRaid, passTurnsUntilOver, skipGuide, watchErrors } from './play';

test('stakes against the bot and gets the pot settled on-chain', async ({ page }) => {
  test.skip(!process.env.E2E_CHAIN, 'set E2E_CHAIN=1 to play a real Testnet match');
  test.setTimeout(480_000);
  const errors = watchErrors(page);
  await page.goto('/');
  await skipGuide(page);
  await page.getByRole('button', { name: /vs IA/ }).click();
  await page.getByRole('button', { name: /Wallet rápida/ }).click();
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible();
  await oneFloorRaid(page);
  await page.getByRole('button', { name: /Apostar 1 tUSDC y descender/ }).click();

  // Faucet, room and both deposits happen before the board appears.
  await expect(page.getByRole('button', { name: /Terminar turno/ })).toBeVisible({ timeout: 180_000 });
  await passTurnsUntilOver(page);

  await expect(page.getByText(/pagó automáticamente|Pagado automáticamente/)).toBeVisible({ timeout: 180_000 });
  await expect(page.getByText('Ganador on-chain')).toBeVisible();
  expect(errors).toEqual([]);
});
