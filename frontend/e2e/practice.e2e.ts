/** No wallet and no network: the whole game loop, from the menu to the replay check. */
import { expect, test } from '@playwright/test';
import { oneFloorRaid, passTurnsUntilOver, skipGuide, watchErrors } from './play';

test('a first visit opens the guide, which plays its clips and is not shown again', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  const guide = page.getByRole('dialog');
  await expect(guide).toContainText('Tu turno');
  await expect(guide.locator('video')).toHaveJSProperty('paused', false);

  for (const title of ['Los monstruos', 'Más abajo, más puntos', 'El Rey Liche', 'El pozo, en Stellar']) {
    await guide.getByRole('button', { name: /Siguiente/ }).click();
    await expect(guide.getByRole('heading')).toHaveText(title);
  }
  await guide.getByRole('button', { name: '¡A jugar!' }).click();
  await expect(guide).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('button', { name: /Cómo se juega/ })).toBeVisible();
  await expect(guide).toHaveCount(0);
  // It is still one click away, and speaks English too.
  await page.getByRole('button', { name: 'en', exact: true }).click();
  await page.getByRole('button', { name: /How to play/ }).click();
  await expect(guide).toContainText('Your turn');
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a first-time player is coached, finishes a raid and verifies its replay', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await skipGuide(page);
  await page.getByRole('button', { name: /Práctica/ }).click();
  await oneFloorRaid(page);
  await page.getByRole('button', { name: /Descender a la mazmorra/ }).click();

  const coach = page.getByRole('complementary');
  await expect(coach).toContainText('El objetivo');
  await coach.getByRole('button', { name: 'Entendido' }).click();
  await expect(coach).toContainText('Muévete');
  await coach.getByRole('button', { name: 'Entendido' }).click();
  await expect(coach).toContainText('Tu turno');
  // Passing the turn is what that card asks for.
  await expect(async () => {
    await page.keyboard.press('e');
    await expect(coach).toContainText('Pelea y saquea', { timeout: 500 });
  }).toPass();
  await coach.getByRole('button', { name: 'Entendido' }).click();
  // Turning the danger frames on is what the monsters card asks for.
  await expect(coach).toContainText('Cuidado con los monstruos');
  await page.keyboard.press('d');
  await expect(coach).toContainText('El Rey Liche');

  await passTurnsUntilOver(page);
  await page.getByRole('button', { name: /Verificar replay/ }).click();
  await expect(page.getByText('Replay determinista idéntico')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a skipped tutorial stays skipped', async ({ page }) => {
  await page.goto('/');
  await skipGuide(page);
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
