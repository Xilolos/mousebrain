import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const URL = 'http://127.0.0.1:5173';
const OUT_DIR = path.resolve('artifacts/qa');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function waitForModels(page) {
  await page.waitForFunction(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    if (!h) return false;
    const s = h.getState();
    return s.loadedMouse && s.loadedCat;
  }, { timeout: 25000 });
}

function resolveChromePath() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const linuxChrome = '/usr/bin/google-chrome';
  if (fs.existsSync(linuxChrome)) {
    return linuxChrome;
  }
  return undefined;
}

async function run() {
  const executablePath = resolveChromePath();
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await waitForModels(page);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.advanceSim(0.6));
  await page.waitForTimeout(200);

  const initial = await page.evaluate(() => ({
    state: window.__THREE_GAME_TEST_HOOKS__.getState(),
    stats: window.__THREE_GAME_TEST_HOOKS__.getRendererStats(),
  }));
  console.log('INITIAL:', JSON.stringify(initial));

  // 1. Title screen (clear fg/bg depth separation + missions strip!)
  await page.screenshot({ path: path.join(OUT_DIR, '01_title_desktop.png') });

  // 2. Inspect 3D Mouse close-up WITH Chef Toque hat!
  await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    h.grantCheese(40);
    h.equipHat('chef_toque');
    h.inspectModel();
    h.setInspectAnim('Idle');
    h.setInspectYaw(0.28);
    h.advanceSim(0.4);
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, '02_inspect_mouse_closeup.png') });

  // 3. Active running chase (manageable cat-mouse-obstacle spacing + depth veil!)
  await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    h.startRun();
    h.spawnTestObstacle('pickle_jars', 9.5);
    h.advanceSim(0.35);
  });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(OUT_DIR, '03_playing_running.png') });

  // 4. Glued MEGA FAAHHH! piercing beam + bloom + shockwave!
  await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    h.startRun();
    h.spawnTestObstacle('pickle_jars', 7.0);
    h.spawnTestObstacle('cereal_box', 12.2);
    h.advanceSim(0.05);
    h.fireMegaLaser();
    h.advanceSim(0.08);
  });
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(OUT_DIR, '04_mega_laser_firing.png') });

  // 5. Midnight Fridge Raid zone (pink brain light illuminating counter!)
  await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    h.startRun();
    h.setZone(3);
    h.spawnTestObstacle('cheese_cloche', 8.5);
    h.advanceSim(0.45);
  });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(OUT_DIR, '05_zone_midnight.png') });

  // 6. Wardrobe Shop modal with live MouseBrain preview!
  await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    h.grantCheese(100);
    h.equipHat('cheese_crown');
    h.openShop();
    h.advanceSim(0.6);
  });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(OUT_DIR, '06_shop_modal.png') });

  // 7. Game Over + verified Restart
  await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    h.startRun();
    h.advanceSim(0.5);
    h.triggerGameOver();
    h.advanceSim(0.15);
  });
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(OUT_DIR, '07_gameover.png') });

  await page.click('#btn-retry');
  await page.waitForTimeout(200);
  const afterRestart = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.getState());
  console.log('AFTER_RESTART:', JSON.stringify({ mode: afterRestart.mode, score: afterRestart.score, cheese: afterRestart.cheese, morphs: afterRestart.mouseMorphs, pp: afterRestart.postProcessingActive }));

  // Close desktop context so SwiftShader frees CPU/WebGL resources before mobile pass
  await context.close();

  // 8. Mobile viewport (390x844) active gameplay check
  const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const mPage = await mobileCtx.newPage();
  mPage.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`mobile console.error: ${msg.text()}`);
  });
  mPage.on('pageerror', (err) => errors.push(`mobile pageerror: ${err.message}`));
  await mPage.goto(URL, { waitUntil: 'domcontentloaded' });
  await waitForModels(mPage);
  await mPage.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    h.startRun();
    h.spawnTestObstacle('pickle_jars', 7.5);
    h.advanceSim(0.3);
  });
  await mPage.waitForTimeout(120);
  await mPage.screenshot({ path: path.join(OUT_DIR, '08_mobile_playing.png') });

  await browser.close();

  console.log('TOTAL_ERRORS:', errors.length);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  if (!initial.state.loadedMouse || !initial.state.loadedCat) {
    throw new Error('Models failed to load!');
  }
  if (afterRestart.mode !== 'PLAYING') {
    throw new Error(`Restart failed, mode=${afterRestart.mode}`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
