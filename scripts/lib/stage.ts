/**
 * Shared by the clip recorders: opens the game from the dev server in headless
 * Edge with the GPU on (software WebGL stutters), with the first-visit guide,
 * the coach and the sound already out of the way.
 */
import { chromium, type Browser, type Page } from '@playwright/test';

export const BASE = process.env.CLIP_URL ?? 'http://localhost:5173';
/** The dev-only module that stages each moment (frontend/src/dev/clipDirector.ts). */
export const DIRECTOR = '/src/dev/clipDirector.ts';
/** Below this the clips stutter: the browser is drawing in software. */
export const MIN_FPS = 24;

export async function ensureDevServer(): Promise<void> {
  try {
    await fetch(BASE);
  } catch {
    throw new Error(`Start the dev server first (npm run dev): nothing answers at ${BASE}`);
  }
}

export async function openStage(width: number, height: number, scale = 1): Promise<{ browser: Browser; page: Page }> {
  const browser = await chromium.launch({
    channel: process.env.CI ? undefined : 'msedge',
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.addInitScript(() => {
    localStorage.setItem('stellar-dungeon:tutorial', 'seen');
    localStorage.setItem('stellar-dungeon:guide', 'seen');
    localStorage.setItem('stellar-dungeon:sound', JSON.stringify({ muted: true, music: 0, sfx: 0 }));
  });
  await page.goto(BASE);
  return { browser, page };
}

/** Stages a moment on the board and checks the browser draws it smoothly. */
export async function stageMoment(page: Page, id: string, cut: 'guide' | 'video'): Promise<number> {
  await page.evaluate(async ([url, clip, c]) => (await import(/* @vite-ignore */ url)).prepare(clip, c), [DIRECTOR, id, cut] as const);
  const fps: number = await page.evaluate(async (url) => (await import(/* @vite-ignore */ url)).measureFps(), DIRECTOR);
  if (fps < MIN_FPS) throw new Error(`Only ${fps.toFixed(0)} fps: the clip would stutter`);
  return fps;
}

/** Plays the staged moment and returns the recording (WebM). */
export async function recordMoment(page: Page, bitrate?: number): Promise<Buffer> {
  const b64: string = await page.evaluate(async ([url, bps]) => (await import(/* @vite-ignore */ url)).perform(bps), [DIRECTOR, bitrate] as const);
  return Buffer.from(b64, 'base64');
}
