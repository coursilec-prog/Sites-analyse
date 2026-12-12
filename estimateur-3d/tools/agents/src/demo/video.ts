/**
 * Films a journey of about 30 seconds on a demonstration served locally, then turns the recording
 * into an MP4 and a GIF with ffmpeg. No sound, no avatar, no voice: the page alone, as a visitor
 * would see it. The contact details typed in the form are fictitious, and the form of a
 * demonstration sends nothing.
 *
 * The journey does not know the trade: on each step it moves what can be seen moving (the 3D view,
 * a slider, a second option and back to the first), then goes on; at the result it shows the price,
 * then fills in the form and sends it, which a demonstration only acknowledges.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright';

export const VIDEO_SIZE = { width: 1280, height: 720 } as const;
export const VIDEO_SECONDS = 30;
/** Base port of the local server of the video, before `E3D_PORT_OFFSET`. */
export const VIDEO_PORT = 5358;
export const FFMPEG = '/usr/bin/ffmpeg';

/** Software WebGL, so that the 3D view really renders in the headless browser. */
const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** Obviously fictitious visitor, on a reserved domain. */
const VISITOR = { firstName: 'Camille', email: 'camille.exemple@courriel.example' } as const;

export class VideoError extends Error {
  override name = 'VideoError';
}

export interface Recording {
  /** Raw recording of the browser (WebM). */
  webm: string;
  /** Seconds of the recording before the page was ready (cut from the outputs). */
  startSeconds: number;
  /** Seconds of the journey, from the ready page to the last frame. */
  journeySeconds: number;
  /** Requests that tried to leave the page (cut, and an error). */
  external: string[];
  /** Console errors and uncaught exceptions of the page. */
  errors: string[];
}

const wait = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms);

async function settled(page: Page): Promise<void> {
  await page.waitForSelector('.scene[data-status="ready"], .scene[data-status="fallback"]', { timeout: 45_000 });
}

/** A slow drag across the 3D view: the visitor turns around the project. */
async function turnScene(page: Page): Promise<void> {
  const canvas = page.locator('.scene canvas').first();
  const box = (await canvas.count()) > 0 ? await canvas.boundingBox() : null;
  if (!box) return;
  const y = box.y + box.height * 0.55;
  const from = box.x + box.width * 0.62;
  await page.mouse.move(from, y);
  await page.mouse.down();
  for (let step = 1; step <= 24; step += 1) {
    await page.mouse.move(from - step * 9, y - step * 0.6);
    await wait(page, 40);
  }
  await page.mouse.up();
}

/** What a step still needs (postcode, an option per group), then something visible that moves. */
async function playStep(page: Page, lively: boolean): Promise<void> {
  for (const input of await page.locator('.step .input--postcode').all()) {
    if ((await input.inputValue()) === '') await input.pressSequentially('69003', { delay: 90 });
  }
  const groups = page.locator('.step fieldset.field');
  // A colour shows best in the view; otherwise the first choice of the step.
  const colours = await groups.evaluateAll((nodes) => nodes.findIndex((node) => node.querySelector('.card__swatch') !== null));
  let shown = false;
  for (let index = 0; index < (await groups.count()); index += 1) {
    const group = groups.nth(index);
    const cards = group.locator('label.card:has(input[type="radio"])');
    const count = await cards.count();
    if (count === 0) continue;
    const checked = await group.locator('input[type="radio"]:checked').count();
    if (lively && !shown && count > 1 && (colours < 0 || colours === index)) {
      // Another option, then back: the view follows the answers.
      let current = 0;
      for (let card = 0; card < count; card += 1) {
        if (await cards.nth(card).locator('input').isChecked()) {
          current = card;
          break;
        }
      }
      await cards.nth(current === 0 ? 1 : 0).click();
      await wait(page, 900);
      await cards.nth(current).click();
      await wait(page, 700);
      shown = true;
    } else if (checked === 0) {
      await cards.first().click();
      await wait(page, 250);
    }
  }
  const sliders = page.locator('.step input[type="range"]');
  for (let index = 0; index < Math.min(lively ? 2 : 0, await sliders.count()); index += 1) {
    const slider = sliders.nth(index);
    await slider.focus();
    for (let press = 0; press < 4; press += 1) {
      await slider.press('ArrowRight');
      await wait(page, 140);
    }
    await wait(page, 400);
  }
}

/** Goes through the steps, then the result and the form; resolves when the last frame is on screen. */
async function journey(page: Page, budgetMs: number): Promise<void> {
  const started = Date.now();
  await wait(page, 1800);
  await turnScene(page);
  await wait(page, 500);
  for (let guard = 0; guard < 14; guard += 1) {
    if ((await page.getAttribute('.app', 'data-view')) !== 'config') break;
    const step = await page.getAttribute('.app', 'data-step');
    // Past two thirds of the budget, the remaining steps are only answered.
    const lively = Date.now() - started < budgetMs * 0.55;
    await playStep(page, lively);
    await wait(page, lively ? 700 : 300);
    await page.locator('.step__nav button[type="submit"]').click();
    await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-step') !== previous, step, { timeout: 10_000 });
    await wait(page, 500);
  }
  if ((await page.getAttribute('.app', 'data-view')) !== 'result') throw new VideoError('résultat non atteint pendant le parcours');
  await wait(page, 2600);
  const cta = page.locator('.price__cta');
  if ((await cta.count()) > 0) await cta.first().click();
  else await page.locator('#e3d-contact-title').scrollIntoViewIfNeeded();
  await wait(page, 1200);
  await page.locator('#e3d-contact-firstName').pressSequentially(VISITOR.firstName, { delay: 70 });
  await page.locator('#e3d-contact-email').pressSequentially(VISITOR.email, { delay: 35 });
  const consent = page.locator('#e3d-consent-recontact');
  if ((await consent.count()) > 0) await consent.check();
  await wait(page, 400);
  await page.locator('[data-testid="lead-submit"]').click();
  const done = page.locator('[data-testid="demo-form-done"]');
  await done.waitFor({ timeout: 5_000 });
  await done.scrollIntoViewIfNeeded();
  await wait(page, 3000);
}

/**
 * Records the journey on `url` (a demonstration served on 127.0.0.1). Every request outside the page
 * is cut and reported; `now` fixes the date seen by the page (the job's clock).
 */
export async function recordJourney(url: string, workDir: string, now: Date): Promise<Recording> {
  const { chromium } = await import('playwright');
  mkdirSync(workDir, { recursive: true });
  const origin = new URL(url).origin;
  const external: string[] = [];
  const errors: string[] = [];
  const browser = await chromium.launch({ args: WEBGL_ARGS });
  try {
    const context = await browser.newContext({
      viewport: VIDEO_SIZE,
      deviceScaleFactor: 1,
      locale: 'fr-FR',
      recordVideo: { dir: workDir, size: VIDEO_SIZE },
    });
    const recordingStarted = Date.now();
    await context.route('**/*', async (route) => {
      const target = new URL(route.request().url());
      if (target.origin === origin || target.protocol === 'data:' || target.protocol === 'blob:') return route.continue();
      external.push(target.href);
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.clock.setFixedTime(now);
    let startSeconds = 0;
    let journeySeconds = 0;
    try {
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForSelector('.app', { timeout: 20_000 });
      await settled(page);
      const ready = Date.now();
      startSeconds = (ready - recordingStarted) / 1000;
      await journey(page, VIDEO_SECONDS * 1000);
      journeySeconds = (Date.now() - ready) / 1000;
    } finally {
      await context.close();
    }
    const webm = await page.video()?.path();
    if (!webm || !existsSync(webm)) throw new VideoError("l'enregistrement du navigateur est introuvable");
    return { webm, startSeconds, journeySeconds, external, errors };
  } finally {
    await browser.close();
  }
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'], env: { PATH: process.env.PATH ?? '/usr/bin:/bin' } });
    let log = '';
    child.stderr.on('data', (chunk: Buffer) => {
      log = (log + chunk.toString('utf8')).slice(-2000);
    });
    child.on('error', (error) => fail(new VideoError(`${command} : ${error.message}`)));
    child.on('close', (code) => (code === 0 ? done() : fail(new VideoError(`${command} en échec (code ${code}) : ${log.trim().split('\n').slice(-3).join(' | ')}`))));
  });
}

export interface VideoFiles {
  mp4: string;
  gif: string;
}

/**
 * MP4 (H.264, 1280 × 720, 25 i/s, no audio track, metadata removed) and GIF (640 px, 6 i/s, one
 * 64-colour palette, about 1.6 MB for 30 s: light enough to preview the journey) of the journey, from
 * the ready page, at most `VIDEO_SECONDS` seconds.
 */
export async function encodeVideo(recording: Recording, outDir: string, name = 'parcours'): Promise<VideoFiles> {
  if (!existsSync(FFMPEG)) throw new VideoError(`ffmpeg introuvable (${FFMPEG})`);
  mkdirSync(outDir, { recursive: true });
  const mp4 = join(outDir, `${name}.mp4`);
  const gif = join(outDir, `${name}.gif`);
  const start = recording.startSeconds.toFixed(2);
  const length = String(Math.min(VIDEO_SECONDS + 2, Math.max(1, recording.journeySeconds)).toFixed(2));
  const common = ['-hide_banner', '-loglevel', 'error', '-y', '-ss', start, '-t', length, '-i', recording.webm, '-an', '-sn', '-dn', '-map_metadata', '-1'];
  await run(FFMPEG, [
    ...common,
    '-vf', `fps=25,scale=${VIDEO_SIZE.width}:${VIDEO_SIZE.height}:flags=lanczos`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    mp4,
  ]);
  await run(FFMPEG, [
    ...common,
    '-filter_complex', 'fps=6,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    '-loop', '0',
    gif,
  ]);
  for (const file of [mp4, gif]) if (!existsSync(file) || statSync(file).size === 0) throw new VideoError(`fichier vide : ${file}`);
  return { mp4, gif };
}

export function removeQuietly(path: string): void {
  rmSync(path, { recursive: true, force: true });
}
