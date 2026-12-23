#!/usr/bin/env node
import { chromium } from 'playwright';
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ARTIFACTS = path.join(ROOT, 'artifacts');
const RAW_VIDEO_DIR = path.join(ROOT, '.tmp-video');
fs.mkdirSync(ARTIFACTS, { recursive: true });
fs.rmSync(RAW_VIDEO_DIR, { recursive: true, force: true });
fs.mkdirSync(RAW_VIDEO_DIR, { recursive: true });

const PORT = 4179;
const APP_URL = `http://127.0.0.1:${PORT}/deep-time-address-machine/`;

// Start vite preview
const server = spawn('./node_modules/.bin/vite', [ 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
});

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Preview server did not start in time');
}

const errors = [];

try {
  await waitForServer(APP_URL);
  console.log('Preview server ready at', APP_URL);

  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  // 1. Offline Desktop Verification & Keyframe Screenshots
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    // Block all external network requests to prove 100% offline preset operation
    await context.route('**/*', (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.startsWith('http://127.0.0.1') || reqUrl.startsWith('http://localhost') || reqUrl.startsWith('data:')) {
        route.continue();
      } else {
        route.abort();
      }
    });

    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`[desktop console.error] ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`[desktop pageerror] ${err.message}`));

    await page.goto(APP_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__DEEP_TIME__?.ready === true, { timeout: 15000 });

    // Verify all 5 presets offline
    const presetIds = ['niles', 'tokyo', 'reykjavik', 'cairo', 'sydney'];
    for (const pid of presetIds) {
      await page.evaluate((id) => {
        window.__DEEP_TIME__.selectPreset(id);
        window.__DEEP_TIME__.setMa(250);
      }, pid);
      await page.waitForTimeout(120);
      const t = await page.evaluate(() => ({
        id: window.__DEEP_TIME__.activePlaceId,
        place: window.__DEEP_TIME__.activePlace,
        lat: window.__DEEP_TIME__.paleolat,
        lon: window.__DEEP_TIME__.paleolon,
        isLand: window.__DEEP_TIME__.isLand,
        status: window.__DEEP_TIME__.keyframeStatus,
      }));
      console.log('Offline preset check @ 250 Ma:', JSON.stringify(t));
      if (t.id !== pid) throw new Error(`Expected preset ${pid}, got ${t.id}`);
    }

    // Switch back to Niles, MI and capture keyframe screenshots
    await page.evaluate(() => {
      window.__DEEP_TIME__.selectPreset('niles');
      window.__DEEP_TIME__.setCameraLock(true);
      window.__DEEP_TIME__.setBoundariesVisible(true);
    });

    const shots = [
      { ma: 540, file: '01-cambrian-540ma.png' },
      { ma: 250, file: '02-pangaea-250ma.png' },
      { ma: 0, file: '03-present-0ma.png' },
    ];
    for (const s of shots) {
      await page.evaluate((ma) => window.__DEEP_TIME__.setMa(ma), s.ma);
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(ARTIFACTS, s.file) });
      console.log('Saved screenshot:', s.file);
    }

    await context.close();
  }

  // 2. Mobile Portrait Verification (390x844)
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`[mobile console.error] ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`[mobile pageerror] ${err.message}`));

    await page.goto(APP_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__DEEP_TIME__?.ready === true, { timeout: 15000 });
    await page.evaluate(() => {
      window.__DEEP_TIME__.selectPreset('niles');
      window.__DEEP_TIME__.setCameraLock(true);
      window.__DEEP_TIME__.setMa(250);
    });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(ARTIFACTS, '04-mobile-portrait.png') });
    console.log('Saved screenshot: 04-mobile-portrait.png');
    await context.close();
  }

  // 3. Record 45-second MP4 riding Niles, Michigan from 540 Ma to Today
  {
    console.log('Recording 45-second time-lapse riding Niles, Michigan (540 Ma -> 0 Ma)...');
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: RAW_VIDEO_DIR, size: { width: 1280, height: 720 } },
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`[video console.error] ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`[video pageerror] ${err.message}`));

    await page.goto(APP_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__DEEP_TIME__?.ready === true, { timeout: 15000 });

    // Pre-warm all 23 keyframe textures/boundaries before the 540 -> 0 ride starts cleanly
    await page.evaluate(() => {
      window.__DEEP_TIME__.selectPreset('niles');
      window.__DEEP_TIME__.setCameraLock(true);
      window.__DEEP_TIME__.setBoundariesVisible(true);
      window.__DEEP_TIME__.setMa(540);
    });

    // Hold 2.0s at 540 Ma (Cambrian)
    await page.waitForTimeout(2000);

    // Smoothly sweep from 540 Ma to 0 Ma over 41.0 seconds wall-clock time
    const sweepDurationMs = 41000;
    const t0 = Date.now();
    while (true) {
      const elapsed = Date.now() - t0;
      const frac = Math.min(1, elapsed / sweepDurationMs);
      const ma = 540 * (1 - frac);
      await page.evaluate((val) => window.__DEEP_TIME__.setMa(val), ma);
      if (frac >= 1) break;
      await page.waitForTimeout(45);
    }

    // Hold 2.0s at 0 Ma (Today)
    await page.waitForTimeout(2000);

    const videoPath = await page.video().path();
    await context.close();

    const outMp4 = path.join(ARTIFACTS, 'deep-time-niles-540ma.mp4');
    console.log('Transcoding', videoPath, '->', outMp4);
    execSync(
      `ffmpeg -y -i "${videoPath}" -c:v libx264 -pix_fmt yuv420p -movflags +faststart -crf 20 "${outMp4}"`,
      { stdio: 'inherit' }
    );
    const probe = execSync(
      `ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name,duration -of default=noprint_wrappers=1 "${outMp4}"`,
      { encoding: 'utf8' }
    );
    console.log('=== FFPROBE ===\n' + probe);
  }

  await browser.close();
  fs.rmSync(RAW_VIDEO_DIR, { recursive: true, force: true });

  if (errors.length > 0) {
    console.error('CONSOLE / PAGE ERRORS FOUND:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log('ALL PLAYWRIGHT VERIFICATIONS PASSED WITH 0 CONSOLE ERRORS!');
} finally {
  server.kill('SIGTERM');
}
