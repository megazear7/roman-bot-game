// Headless smoke test (Galaxy S24-like landscape viewport, touch only).
// Usage: npm i --no-save playwright && npx playwright install chromium && node scripts/smoke-test.mjs
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 8123;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', 'docs'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };

try {
  await sleep(800);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForSelector('#tap-start', { state: 'visible', timeout: 15000 });
  await page.screenshot({ path: 'test-results/start.png' });

  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const game = (fn, arg) => page.evaluate(fn, arg);
  const joy = await game(() => ({ x: romanBot.input.joy.cx, y: romanBot.input.joy.cy }));
  // Count saturated-red pixels in each of the 3 HUD heart slots (same layout maths as render.js).
  const heartPixels = () => game(() => {
    const { dpr, scale, ox, oy } = romanBot.view;
    const hs = Math.max(32, Math.min(44, 30 * scale));
    const x0 = ox + Math.max(8, 15 * scale), y0 = oy + Math.max(8, 12 * scale);
    const ctx = document.getElementById('game').getContext('2d');
    return [0, 1, 2].map((i) => {
      const d = ctx.getImageData(Math.round((x0 + i * (hs + 5) - 4) * dpr), Math.round((y0 - 4) * dpr),
        Math.round((hs + 8) * dpr), Math.round((hs + 8) * dpr)).data;
      let n = 0;
      for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200 && d[k] > 150 && d[k + 1] < 90 && d[k + 2] < 90) n++;
      return n;
    });
  });
  const bgVisible = (i) => game((i) => {
    const v = document.getElementById(`bg${i}`);
    return v && v.style.visibility !== 'hidden';
  }, i);

  await page.touchscreen.tap(450, 200);
  await sleep(300);
  check('start screen -> playing', (await game(() => romanBot.game.state)) === 'playing');
  check('starts on screen 1', (await game(() => romanBot.game.screenIndex)) === 0);
  check('screen 1 background visible, screen 2 hidden', (await bgVisible(0)) && !(await bgVisible(1)));
  // Remove enemies so the movement checks are deterministic.
  await game(() => { romanBot.game.enemies.forEach((e) => { e.alive = false; }); romanBot.game.spawnTimer = 1e9; });

  const x0 = await game(() => romanBot.game.player.x);
  await touch('touchStart', [{ x: joy.x, y: joy.y, id: 1 }]);
  await touch('touchMove', [{ x: joy.x + 40, y: joy.y, id: 1 }]);
  await sleep(500);
  const x1 = await game(() => romanBot.game.player.x);
  check('joystick drag moves right', x1 > x0 + 60, `${x0.toFixed(0)} -> ${x1.toFixed(0)}`);

  // Second finger taps far from the joystick while the first finger still holds it.
  await touch('touchStart', [{ x: joy.x + 40, y: joy.y, id: 1 }, { x: 800, y: 150, id: 2 }]);
  await sleep(60);
  const atk = await game(() => romanBot.game.player.attackT);
  await touch('touchMove', [{ x: joy.x + 40, y: joy.y, id: 1 }]);
  check('multi-touch tap attacks while moving', atk < 0.3, `attackT=${atk.toFixed(2)}`);
  await sleep(150);
  await page.screenshot({ path: 'test-results/attack.png' });

  await touch('touchMove', [{ x: joy.x, y: joy.y - 40, id: 1 }]);
  await sleep(120);
  const jumpY = await game(() => romanBot.game.player.y);
  check('upward pull jumps', jumpY < 400, `y=${jumpY.toFixed(0)}`);
  await touch('touchEnd', []);
  await sleep(700);

  // Walk off the left ledge into the gap.
  await touch('touchStart', [{ x: joy.x, y: joy.y, id: 1 }]);
  await touch('touchMove', [{ x: joy.x + 44, y: joy.y, id: 1 }]);
  await page.waitForFunction(() => romanBot.game.player.y > 430, null, { timeout: 4000 });
  await touch('touchEnd', []);
  await page.screenshot({ path: 'test-results/falling.png' });
  await page.waitForFunction(() => romanBot.game.lives === 2, null, { timeout: 3000 });
  const p = await game(() => ({ x: romanBot.game.player.x, y: romanBot.game.player.y, inv: romanBot.game.player.invuln }));
  check('gap fall costs a heart and respawns', Math.abs(p.x - 90) < 5 && p.y === 420 && p.inv > 1, JSON.stringify(p));

  // The rightmost heart plays heart-lose once (frames only move forward), then its slot is empty.
  const full = (await heartPixels())[0];
  const frames = [];
  let px;
  for (let t = 0; t < 30; t++) {
    frames.push(await game(() => Math.floor(romanBot.game.heartFx[2] * 25)));
    if (t === 2) px = await heartPixels();
    if (t === 2) await page.screenshot({ path: 'test-results/heart-lose.png', clip: { x: 0, y: 0, width: 240, height: 70 } });
    await sleep(50);
  }
  await page.waitForFunction(() => romanBot.game.heartFx[2] > 1.45, null, { timeout: 4000 });
  await sleep(100);
  const after = await heartPixels();
  const monotonic = frames.every((f, i) => i === 0 || f >= frames[i - 1]);
  check('heart-lose plays once in slot 3 from frame 0', frames[0] <= 3 && monotonic && px[2] > 0 && px[0] > 0 && px[1] > 0,
    `frames ${frames[0]}..${frames.at(-1)}, red px during=${px}`);
  check('lost heart removed, 2 hearts remain', full > 200 && after[0] > full * 0.8 && after[1] > full * 0.8 && after[2] === 0,
    `red px after=${after}`);
  await page.screenshot({ path: 'test-results/heart-gone.png', clip: { x: 0, y: 0, width: 240, height: 70 } });

  // Collect a star.
  const before = await game(() => ({ n: romanBot.game.starCount, score: romanBot.game.score }));
  await game(() => {
    const s = romanBot.game.stars.find((st) => st.alive);
    Object.assign(romanBot.game.player, { x: s.x, y: s.y + 50, vy: 0 });
  });
  await sleep(100);
  const st = await game(() => ({ n: romanBot.game.starCount, score: romanBot.game.score }));
  check('star pickup', st.n === before.n + 1 && st.score === before.score + 25, `${JSON.stringify(before)} -> ${JSON.stringify(st)}`);

  // --- Slide transition: walk to screen 1's highest step, hold right at the edge.
  await game(() => {
    Object.assign(romanBot.game.player, { x: 900, y: 245, vy: 0, onGround: true });
    romanBot.game.edgeT = 0;
  });
  await touch('touchStart', [{ x: joy.x, y: joy.y, id: 1 }]);
  await touch('touchMove', [{ x: joy.x + 44, y: joy.y, id: 1 }]);
  // The hold timer should build up while at the edge, then the slide starts.
  await page.waitForFunction(() => romanBot.game.screenIndex === 1, null, { timeout: 4000 });
  check('holding right at the edge transitions to screen 2', true);
  // Mid-slide: input locked, player invulnerable.
  const mid = await game(() => ({ slide: !!romanBot.game.slide, inv: romanBot.game.player.invuln }));
  check('slide locks input / player invulnerable', mid.slide && mid.inv > 0.5, JSON.stringify(mid));
  await page.screenshot({ path: 'test-results/slide-mid.png' });
  await page.waitForFunction(() => !romanBot.game.slide, null, { timeout: 3000 });
  await touch('touchEnd', []);
  await sleep(200);
  const s2 = await game(() => ({
    idx: romanBot.game.screenIndex,
    x: romanBot.game.player.x, y: romanBot.game.player.y,
    stars: romanBot.game.stars.length,
    bg0: document.getElementById('bg0').style.visibility !== 'hidden',
    bg1: document.getElementById('bg1').style.visibility !== 'hidden',
  }));
  check('after slide: on screen 2, player on left ledge', s2.idx === 1 && Math.abs(s2.x - 70) < 25 && s2.y === 243, JSON.stringify(s2));
  check('after slide: screen 2 background visible, screen 1 hidden', s2.bg1 && !s2.bg0);
  const screen2StarCount = await game(() => romanBot.screens[1].stars.length);
  check('screen 2 has its own star set', s2.stars === screen2StarCount, `stars=${s2.stars}/${screen2StarCount}`);

  // Screen 2's gap: falling in costs a heart and respawns on screen 2's left ledge.
  const livesBefore = await game(() => romanBot.game.lives);
  await game(() => { Object.assign(romanBot.game.player, { x: 417, y: 100, vy: 0 }); });
  await page.waitForFunction((lb) => romanBot.game.lives === lb - 1, livesBefore, { timeout: 4000 });
  const p2 = await game(() => ({ x: romanBot.game.player.x, y: romanBot.game.player.y, inv: romanBot.game.player.invuln }));
  check('screen 2 gap fall costs a heart, respawns on left ledge',
    Math.abs(p2.x - 90) < 5 && p2.y === 243 && p2.inv > 1, JSON.stringify(p2));

  // Screen 2's left edge is a wall (no going back to screen 1).
  await game(() => { Object.assign(romanBot.game.player, { x: 10, y: 243, vx: -270, vy: 0 }); });
  await sleep(400);
  const leftBlock = await game(() => romanBot.game.player.x);
  check('screen 2 left edge blocks', leftBlock >= 29, `x=${leftBlock.toFixed(0)}`);

  // Screen 2's right edge does not transition (no screen 3 yet).
  await game(() => { Object.assign(romanBot.game.player, { x: 994, y: 243, vx: 0, vy: 0, onGround: true }); romanBot.game.edgeT = 0; });
  await touch('touchStart', [{ x: joy.x, y: joy.y, id: 1 }]);
  await touch('touchMove', [{ x: joy.x + 44, y: joy.y, id: 1 }]);
  await sleep(1200);
  await touch('touchEnd', []);
  const noSlide = await game(() => ({ idx: romanBot.game.screenIndex, slide: !!romanBot.game.slide }));
  check('screen 2 right edge does not transition', noSlide.idx === 1 && !noSlide.slide, JSON.stringify(noSlide));

  // Game over and restart.
  await game(() => { romanBot.game.lives = 1; romanBot.game.player.x = 417; romanBot.game.player.y = 100; });
  await page.waitForSelector('#gameover', { state: 'visible', timeout: 4000 });
  await page.screenshot({ path: 'test-results/gameover.png' });
  const lastFx = await game(() => romanBot.game.heartFx[0]);
  check('final heart animation started before game over', lastFx > 0.5 && lastFx < 1.36, `heartFx[0]=${lastFx.toFixed(2)}s`);
  await sleep(800);
  await page.touchscreen.tap(450, 200);
  await sleep(200);
  check('restart', (await game(() => romanBot.game.lives + romanBot.game.state)) === '3playing');
  const restart = await game(() => ({ idx: romanBot.game.screenIndex, x: romanBot.game.player.x, y: romanBot.game.player.y }));
  check('restart returns to screen 1', restart.idx === 0 && Math.abs(restart.x - 90) < 5 && restart.y === 420, JSON.stringify(restart));
  const restored = await heartPixels();
  check('restart restores three full hearts', restored.every((n) => n > full * 0.8), `red px=${restored}`);

  await page.setViewportSize({ width: 412, height: 915 });
  await sleep(200);
  check('portrait shows rotate overlay', await page.isVisible('#rotate'));
  check('no console errors', errors.length === 0, errors.join(' | '));
  await browser.close();
} finally {
  server.kill();
}
process.exit(results.every(Boolean) ? 0 : 1);