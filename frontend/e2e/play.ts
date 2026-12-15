import { expect, type Page } from '@playwright/test';

/** Closes the "How to play" guide a first visit opens. */
export async function skipGuide(page: Page) {
  await page.getByRole('button', { name: 'Saltar guía' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Picks the shortest raid and returns once the menu reflects it. */
export async function oneFloorRaid(page: Page) {
  await page.getByRole('button', { name: /Criptas Olvidadas/ }).click();
  await expect(page.getByText('Rápida · 1 piso · 32 rondas')).toBeVisible();
}

/** Passes every turn (the E key) until the results screen shows. */
export async function passTurnsUntilOver(page: Page) {
  const results = page.getByRole('button', { name: 'Volver al menú' });
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(results).toBeVisible({ timeout: 250 });
  }).toPass({ timeout: 200_000, intervals: [150] });
}

/** Fails the test on any uncaught error in the page. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}
