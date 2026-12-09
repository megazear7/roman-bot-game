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
  const game = (fn) => page.evaluate(fn);
  const joy = await game(() => ({ x: romanBot.input.joy.cx, y: romanBot.input.joy.cy }));

  await page.touchscreen.tap(450, 200);
  await sleep(300);
  check('start screen -> playing', (await game(() => romanBot.game.state)) === 'playing');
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

  // Collect a star.
  const before = await game(() => ({ n: romanBot.game.starCount, score: romanBot.game.score }));
  await game(() => {
    const s = romanBot.game.stars.find((st) => st.alive);
    Object.assign(romanBot.game.player, { x: s.x, y: s.y + 50, vy: 0 });
  });
  await sleep(100);
  const st = await game(() => ({ n: romanBot.game.starCount, score: romanBot.game.score }));
  check('star pickup', st.n === before.n + 1 && st.score === before.score + 25, `${JSON.stringify(before)} -> ${JSON.stringify(st)}`);

  // Game over and restart.
  await game(() => { romanBot.game.lives = 1; romanBot.game.player.x = 520; romanBot.game.player.y = 440; });
  await page.waitForSelector('#gameover', { state: 'visible', timeout: 4000 });
  await page.screenshot({ path: 'test-results/gameover.png' });
  await sleep(800);
  await page.touchscreen.tap(450, 200);
  await sleep(200);
  check('restart', (await game(() => romanBot.game.lives + romanBot.game.state)) === '3playing');

  await page.setViewportSize({ width: 412, height: 915 });
  await sleep(200);
  check('portrait shows rotate overlay', await page.isVisible('#rotate'));
  check('no console errors', errors.length === 0, errors.join(' | '));
  await browser.close();
} finally {
  server.kill();
}
process.exit(results.every(Boolean) ? 0 : 1);
