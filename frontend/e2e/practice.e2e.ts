/** No wallet and no network: the whole game loop, from the menu to the replay check. */
import { expect, test } from '@playwright/test';
import { oneFloorRaid, passTurnsUntilOver, watchErrors } from './play';

test('a first-time player is coached, finishes a raid and verifies its replay', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Práctica/ }).click();
  await oneFloorRaid(page);
  await page.getByRole('button', { name: /Descender a la mazmorra/ }).click();

  const coach = page.getByRole('complementary');
  await expect(coach).toContainText('El objetivo');
  await coach.getByRole('button', { name: 'Entendido' }).click();
  await expect(coach).toContainText('Movete');
  await coach.getByRole('button', { name: 'Entendido' }).click();
  await expect(coach).toContainText('Tu turno');
  // Passing the turn is what that card asks for.
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(coach).toContainText('Peleá y saqueá', { timeout: 500 });
  }).toPass();

  await passTurnsUntilOver(page);
  await page.getByRole('button', { name: /Verificar replay/ }).click();
  await expect(page.getByText('Replay determinista idéntico')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a skipped tutorial stays skipped', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Práctica/ }).click();
  await page.getByRole('button', { name: /Descender a la mazmorra/ }).click();
  await page.getByRole('button', { name: 'Saltar tutorial' }).click();
  await expect(page.getByRole('complementary')).toHaveCount(0);

  await page.reload();
  await page.getByRole('button', { name: /Práctica/ }).click();
  await page.getByRole('button', { name: /Descender a la mazmorra/ }).click();

  await expect(page.getByRole('button', { name: /Ayuda/ })).toBeVisible();
  await expect(page.getByRole('complementary')).toHaveCount(0);
});
