// Headless smoke test (Galaxy S24-like landscape viewport, touch only).
// Usage: npm ci && npx playwright install chromium && npm test
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 8123;
// Serve docs/ with python's http.server. It serves .js/.mp4 correctly but knows
// nothing about .webmanifest, so run it through a tiny wrapper that adds the
// right MIME type for the manifest.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
await mkdir('test-results', { recursive: true });
const srvDir = await mkdtemp(join('test-results', 'romanbot-srv-'));
const srvFile = join(srvDir, 'server.py');
await writeFile(srvFile, `
import http.server, functools, io
# Instrument only this private test server. Never ship a live-slot teleport.
hooks = b"""
import { goToLevel, travelDoor, travelEdge } from './game.js';
// Small debug/test hook (used by the smoke test).
window.romanBot = {
  get game() { return game; }, view, input: input.state, screens: SCREENS, levels: LEVELS,
  location: () => ({ level: game.level.id, screen: game.screen.id, index: game.screenIndex }),
  teleport: (level, entry) => goToLevel(game, level, entry),
  travelEdge: side => travelEdge(game, side),
  travelDoor: id => travelDoor(game, id),
};

"""

class H(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.translate_path(self.path)
        if path.endswith('/js/main.js'):
            with open(path, 'rb') as f: data = f.read() + hooks
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            return io.BytesIO(data)
        return super().send_head()
    def translate_path(self, path):
        if path.startswith('/roman-bot-game/'): path = path[len('/roman-bot-game'):]
        return super().translate_path(path)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def guess_type(self, path):
        if path.endswith('.webmanifest'): return 'application/manifest+json'
        return super().guess_type(path)
http.server.ThreadingHTTPServer(('127.0.0.1', ${PORT}), functools.partial(H, directory='docs')).serve_forever()
`);
const server = spawn('python3', [srvFile], { stdio: 'ignore', cwd: process.cwd() });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };

try {
  await sleep(800);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor(...args) { super(...args); window.gameAudio = this; }
    };
  });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:${PORT}/`);
  const newGame = page.getByRole('button', { name: 'New Game', exact: true });
  await newGame.waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: 15000 });
  check('service worker active', await page.evaluate(async () => !!(await navigator.serviceWorker.ready).active));
  check('worker caches only core files, including the level data', await page.evaluate(async () => {
    const keys = (await caches.keys()).filter(key => key.startsWith('roman-bot-'));
    if (keys.length !== 1) return false;
    const cache = await caches.open(keys[0]);
    const { scope } = await navigator.serviceWorker.ready;
    const paths = (await cache.keys()).map(req => req.url.startsWith(scope) && req.url.slice(scope.length));
    return paths.includes('js/screens.js') && paths.every(path =>
      ['index.html', 'style.css', 'manifest.webmanifest'].includes(path) || /^js\/[^/]+\.js$/.test(path));
  }));
  await page.screenshot({ path: 'test-results/start.png' });
  const titleBackground = () => page.locator('#menu').evaluate(el => getComputedStyle(el).backgroundImage);
  check('title uses the animated Rome scene', (await titleBackground()).includes('/assets/title.gif'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const stillTitle = await titleBackground();
  check('reduced motion selects the still Rome scene', !stillTitle.includes('title.gif') && stillTitle.includes('/assets/bg.webp'));
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const game = (fn, arg) => page.evaluate(fn, arg);
  const joy = await game(() => ({ x: romanBot.input.joy.cx, y: romanBot.input.joy.cy }));
  // Count saturated-red pixels in each of the 3 HUD heart slots (same layout maths as render.js).
  const heartPixels = () => game(() => {
    const { dpr, safe } = romanBot.view;
    const hs = Math.max(32, Math.min(44, 30 * romanBot.view.scale));
    const x0 = safe.left + Math.max(8, 15 * romanBot.view.scale), y0 = safe.top + Math.max(8, 12 * romanBot.view.scale);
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
  // Sample the transparent world layer, away from the HUD and joystick.
  const painted = () => {
    const { game: g, view: { dpr, scale, ox, oy } } = romanBot;
    const ctx = document.getElementById('game').getContext('2d');
    const visible = (x, y, purple = false) => {
      const pixels = ctx.getImageData((ox + x * scale) * dpr - 10, (oy + y * scale) * dpr - 10, 20, 20).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const color = purple ? pixels[i + 2] > 170 && pixels[i + 1] < 100 : pixels[i] > 180;
        if (color && pixels[i + 3] > 200) count++;
      }
      return count > 50;
    };
    const coin = g.coins[3];
    if (!visible(g.player.x, g.player.y - 50)) return false;
    return !!g.slide || (visible(coin.x, coin.y) && g.enemies.some(e => e.alive && visible(e.x, e.y - 10, true)));
  };

  await newGame.tap();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('video.bg-video')).some(
    video => video.style.visibility === 'visible' && video.poster.endsWith('/assets/rome-3.webp') &&
      video.src.endsWith('/assets/rome-3.mp4')));
  check('opening uses the original Rome poster and video', true);
  await page.getByRole('button', { name: 'Skip Intro', exact: true }).tap();
  await page.waitForSelector('#menu-toggle', { state: 'visible' });
  check('start screen -> playing', (await game(() => romanBot.game.state)) === 'playing');
  check('starts on screen 1', (await game(() => romanBot.game.screenIndex)) === 0);
  // Skip reveals the controls immediately. The renderer swaps backgrounds on the next frame.
  await page.waitForFunction(() => document.getElementById('bg0').style.visibility === 'visible',
    null, { timeout: 2500 });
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

  // Collect a coin.
  const before = await game(() => ({ n: romanBot.game.coinCount, score: romanBot.game.score }));
  await game(() => {
    const coin = romanBot.game.coins.find(coin => coin.alive);
    Object.assign(romanBot.game.player, { x: coin.x, y: coin.y + 30, vx: 0, vy: 0 });
  });
  await sleep(100);
  const pickup = await game(() => ({ n: romanBot.game.coinCount, score: romanBot.game.score }));
  check('coin pickup', pickup.n === before.n + 1 && pickup.score === before.score + 25,
    `${JSON.stringify(before)} -> ${JSON.stringify(pickup)}`);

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
  // The slide auto-walks the player to x=70 on screen 2; a held finger keeps
  // walking them right while the test catches up, so release the joystick the
  // moment the slide ends to keep the landing position deterministic.
  const stopDrift = page.evaluate(() => new Promise((res) => {
    (function wait() {
      if (!romanBot.game.slide) { romanBot.input.joy.id = -1; romanBot.input.joy.dx = 0; romanBot.input.joy.dy = 0; return res(); }
      requestAnimationFrame(wait);
    })();
  }));
  // Mid-slide: input locked, player invulnerable.
  const mid = await game(() => ({ slide: !!romanBot.game.slide, inv: romanBot.game.player.invuln }));
  check('slide locks input / player invulnerable', mid.slide && mid.inv > 0.5, JSON.stringify(mid));
  await page.waitForFunction(() => romanBot.game.slide?.t >= 0.45, null, { timeout: 3000 });
  check('player painted mid-slide', await game(painted));
  await page.screenshot({ path: 'test-results/slide-mid.png' });
  await page.waitForFunction(() => !romanBot.game.slide, null, { timeout: 3000 });
  await stopDrift;
  await touch('touchEnd', []);
  await sleep(200);
  const s2 = await game(() => ({
    idx: romanBot.game.screenIndex,
    x: romanBot.game.player.x, y: romanBot.game.player.y,
    coins: romanBot.game.coins.length,
    bg0: document.getElementById('bg0').style.visibility !== 'hidden',
    bg1: document.getElementById('bg1').style.visibility !== 'hidden',
  }));
  check('after slide: on screen 2, player on left ledge', s2.idx === 1 && Math.abs(s2.x - 70) < 25 && s2.y === 243, JSON.stringify(s2));
  check('after slide: screen 2 background visible, screen 1 hidden', s2.bg1 && !s2.bg0);
  const screen2CoinCount = await game(() => romanBot.screens[1].coins.length);
  check('screen 2 has its own coin set', s2.coins === screen2CoinCount, `coins=${s2.coins}/${screen2CoinCount}`);
  // Allow for the normal invulnerability blink after landing.
  check('screen 2 player, coin and slime painted',
    await page.waitForFunction(painted, null, { timeout: 1000 }).then(() => true, () => false));
  check('audio running after slide', await game(() => window.gameAudio?.state === 'running'));

  // Screen 2's gap: falling in costs a heart and respawns on screen 2's left ledge.
  const livesBefore = await game(() => romanBot.game.lives);
  await game(() => { Object.assign(romanBot.game.player, { x: 417, y: 100, vy: 0 }); });
  await page.waitForFunction((lb) => romanBot.game.lives === lb - 1, livesBefore, { timeout: 4000 });
  const p2 = await game(() => ({ x: romanBot.game.player.x, y: romanBot.game.player.y, inv: romanBot.game.player.invuln }));
  check('screen 2 gap fall costs a heart, respawns on left ledge',
    Math.abs(p2.x - 90) < 5 && p2.y === 243 && p2.inv > 1, JSON.stringify(p2));

  await game(() => {
    romanBot.game.enemies.forEach(e => { e.alive = false; });
    romanBot.game.spawnTimer = 1e9;
    romanBot.game.player.invuln = 0;
  });
  // Hold to cross the new Rome join in both directions.
  await game(() => { Object.assign(romanBot.game.player, { x: 994, y: 243, vx: 0, vy: 0, onGround: true }); romanBot.game.edgeT = 0; });
  await touch('touchStart', [{ x: joy.x, y: joy.y, id: 1 }]);
  await touch('touchMove', [{ x: joy.x + 44, y: joy.y, id: 1 }]);
  await page.waitForFunction(() => romanBot.game.slide?.dir === 1);
  await touch('touchEnd', []);
  await page.waitForFunction(() => romanBot.game.slide?.progress >= .45);
  await page.screenshot({ path: 'test-results/rome-join.png' });
  await page.waitForFunction(() => !romanBot.game.slide);
  check('slide to Rome 3 continues step C', await game(() =>
    romanBot.location().screen === 'rome-3' && romanBot.game.player.y === 243) && await bgVisible(2));
  check('gameplay Rome keeps the ruined gate poster and video', await game(() => {
    const video = document.getElementById('bg2');
    return video.poster.endsWith('/assets/rome-3-ruined-gate.webp') &&
      video.src.endsWith('/assets/rome-3-ruined-gate.mp4');
  }));
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => romanBot.game.slide?.dir === -1);
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => !romanBot.game.slide);
  check('Rome 3 slides back to step C', await game(() =>
    romanBot.location().index === 1 && romanBot.game.player.x === 954 && romanBot.game.player.y === 243));
  await game(() => {
    romanBot.game.enemies.length = 0;
    romanBot.game.spawnTimer = 1e9;
  });

  // Keyboard hold at the left edge. Verify the incoming background is to
  // the left of the departing one and the player rides their shared seam.
  await game(() => Object.assign(romanBot.game.player, { x: 30, vx: 0 }));
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => romanBot.game.edgeT > .1, null, { timeout: 2000 });
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => !romanBot.game.edgeT);
  check('release cancels left hold', await game(() => !romanBot.game.slide && romanBot.location().index === 1));
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => romanBot.game.slide?.dir === -1, null, { timeout: 2500 });
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => romanBot.game.slide?.t >= .4, null, { timeout: 2000 });
  check('reverse strip is contiguous and moving right', await game(() => {
    const a = document.getElementById('bg0').getBoundingClientRect();
    const b = document.getElementById('bg1').getBoundingClientRect();
    return a.left < romanBot.view.ox && b.left > romanBot.view.ox && Math.abs(a.right - b.left) < 1 &&
      romanBot.game.player.dir === -1 && romanBot.game.player.invuln > 0;
  }));
  check('player painted during reverse slide', await game(painted));
  await page.screenshot({ path: 'test-results/slide-back.png' });
  await page.waitForFunction(() => !romanBot.game.slide, null, { timeout: 2500 });
  check('reverse landing on screen 1', await game(() => {
    const p = romanBot.game.player;
    return romanBot.location().screen === 'screen-1' && p.onGround && p.x === 954 && p.y === 245 && p.dir === -1;
  }) && await bgVisible(0) && !(await bgVisible(1)));
  await game(() => {
    const g = romanBot.game;
    g.enemies.forEach(e => { e.alive = false; });
    g.spawnTimer = 1e9;
    Object.assign(g.player, { x: 30, y: 420, invuln: 0 });
  });
  await page.keyboard.down('ArrowLeft');
  await sleep(900);
  await page.keyboard.up('ArrowLeft');
  check('Rome starts at a wall', await game(() =>
    romanBot.game.player.x === 30 && !romanBot.game.slide && !romanBot.game.fade && !romanBot.travelEdge('left')));
  check('teleport to Rome road entry', await game(() =>
    romanBot.teleport('rome', 'ostia-road') && romanBot.location().index === 1 && romanBot.game.player.dir === 1));

  // Use real touch events on the wide, scaled canvas. The road and ring
  // are on the left, so the ring has to pass the world-space hit test.
  const ring = await game(() => {
    const { game: g, view: v } = romanBot;
    const door = g.screen.doors[0];
    g.enemies.length = 0;
    g.spawnTimer = 1e9;
    g.player.x = door.x;
    return { x: v.ox + door.x * v.scale, y: v.oy + (door.y - door.h - 32) * v.scale, id: 3 };
  });
  await page.touchscreen.tap(800, 160);
  check('quick tap at a door still attacks', await page.waitForFunction(() =>
    romanBot.game.player.attackT < .3 && !romanBot.game.fade, null, { timeout: 1500 }).then(() => true, () => false));
  await sleep(450);
  const stick = { x: joy.x, y: joy.y, id: 1 };
  const rightFinger = { x: 800, y: 160, id: 2 };
  await touch('touchStart', [stick]);
  await touch('touchStart', [stick, rightFinger]);
  await page.waitForFunction(() => romanBot.game.doorProgress >= .39, null, { timeout: 2000 });
  check('right hold fills without attacking or stealing the stick', await game(() =>
    romanBot.input.joy.id !== -1 && !romanBot.input.showKeys && romanBot.game.player.attackT > .8));
  await touch('touchEnd', []);
  await page.waitForFunction(() => !romanBot.game.doorProgress, null, { timeout: 1000 });
  check('early release drains without travel or attack', await game(() =>
    !romanBot.game.fade && !romanBot.game.travelStack.length && romanBot.game.player.attackT > .75));
  await touch('touchStart', [ring]);
  await page.waitForFunction(() => romanBot.game.doorProgress > .35, null, { timeout: 2000 });
  await page.screenshot({ path: 'test-results/door-ring.png' });
  await page.waitForFunction(() => !!romanBot.game.fade, null, { timeout: 2500 });
  await touch('touchEnd', []);
  await page.waitForFunction(() => !romanBot.game.fade, null, { timeout: 5000 });
  check('touch ring enters Ostia facing west', await game(() => romanBot.location().screen === 'docks-3' &&
    romanBot.game.player.x === 944 && romanBot.game.player.dir === -1 && romanBot.game.travelStack.length === 1));
  check('Ostia arrival stands within reach of the Rome sign', await game(() => {
    const { screen, player } = romanBot.game;
    const sign = screen.doors.find(door => door.id === 'rome-road');
    return sign?.kind === 'sign' && player.y === sign.y && Math.abs(sign.x - player.x) < (sign.w + player.w) / 2;
  }));
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => romanBot.game.player.x >= romanBot.game.screen.flag.x);
  await page.keyboard.up('ArrowRight');
  check('walking up to the Ostia flag leaves the checkpoint unset', await game(() =>
    JSON.parse(localStorage.getItem('romanBot.saves.v1')).slots[0].progress.checkpoint === null));
  await page.keyboard.down('e');
  await page.waitForFunction(() => romanBot.game.toast.text === 'Checkpoint saved', null, { timeout: 2500 });
  await page.keyboard.up('e');
  const checkpoint = await game(() => JSON.parse(localStorage.getItem('romanBot.saves.v1')).slots[0].progress.checkpoint);
  check('holding at the Ostia flag saves the checkpoint', checkpoint?.level === 'docks' && checkpoint.screen === 'docks-3');
  check('Ostia east edge stops at the road gate', await game(() => !romanBot.travelEdge('right')));
  await game(() => {
    romanBot.game.enemies.length = 0;
    romanBot.game.spawnTimer = 1e9;
  });
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => romanBot.game.player.x <= 934, null, { timeout: 3000 });
  await page.keyboard.up('ArrowLeft');
  await page.waitForFunction(() => !romanBot.input.moveX && !romanBot.game.doorBlocked);
  await page.keyboard.down('e');
  await page.waitForFunction(() => !!romanBot.game.fade, null, { timeout: 2500 });
  await page.keyboard.up('e');
  await page.waitForFunction(() => !romanBot.game.fade);
  check('held Ostia gate returns to Rome road with history', await game(() =>
    romanBot.location().screen === 'screen-2' && romanBot.game.player.x === 260 && romanBot.game.travelStack.length === 2));

  // Game over and restart.
  await game(() => { romanBot.game.lives = 1; romanBot.game.player.x = 417; romanBot.game.player.y = 100; });
  await page.waitForSelector('#gameover', { state: 'visible', timeout: 4000 });
  check('game over displays the coin count', await game(() => {
    const count = document.getElementById('go-coins');
    return count?.previousSibling.textContent.endsWith('Coins ') &&
      count.textContent === String(romanBot.game.coinCount);
  }));
  const lastFx = await game(() => romanBot.game.heartFx[0]);
  check('final heart animation started before game over', lastFx > 0.5 && lastFx < 1.5, `heartFx[0]=${lastFx.toFixed(2)}s`);
  await page.screenshot({ path: 'test-results/gameover.png' });
  await sleep(800);
  await page.touchscreen.tap(450, 200);
  await sleep(200);
  check('restart', (await game(() => romanBot.game.lives + romanBot.game.state)) === '3playing');
  const restart = await game(() => ({ ...romanBot.location(), x: romanBot.game.player.x, y: romanBot.game.player.y }));
  check('restart returns to the Ostia flag without history', restart.level === 'docks' && restart.screen === 'docks-3' &&
    restart.x === checkpoint?.x && restart.y === checkpoint?.y &&
    await game(() => !romanBot.game.travelStack.length), JSON.stringify(restart));
  const restored = await heartPixels();
  check('restart restores three full hearts', restored.every((n) => n > full * 0.8), `red px=${restored}`);

  // Tap-to-start/restart triggers the fullscreen-on-tap PWA behaviour. Verify
  // it, then exit fullscreen before resizing so setViewportSize works.
  await sleep(300);
  check('tap requests fullscreen (non-installed)', await game(() => !!document.fullscreenElement || !!document.webkitFullscreenElement));
  await page.evaluate(() => {
    if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
    if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
  });
  await sleep(300);
  await page.setViewportSize({ width: 412, height: 915 });
  await sleep(200);
  check('portrait shows rotate overlay', await page.isVisible('#rotate'));

  // ---- PWA checks ----
  // Manifest is fetched, parses, and declares fullscreen + the 4 icons.
  const manifest = await (await fetch(`http://localhost:${PORT}/manifest.webmanifest`)).json();
  check('manifest display fullscreen', manifest.display === 'fullscreen', manifest.display);
  check('manifest has 4 icons', manifest.icons && manifest.icons.length === 4, manifest.icons && manifest.icons.length);
  // Each declared icon exists and has the declared pixel size.
  const iconOk = await game(async (icons) => {
    const out = [];
    for (const ic of icons) {
      try {
        const r = await fetch(ic.src);
        const blob = await r.blob();
        const bmp = await createImageBitmap(blob);
        out.push(`${bmp.width}x${bmp.height}`);
      } catch { out.push('missing'); }
    }
    return out;
  }, manifest.icons);
  const expectedSizes = ['192x192', '512x512', '192x192', '512x512'];
  check('icon files exist with declared sizes', iconOk.every((s, i) => s === expectedSizes[i]), iconOk.join(','));

  await sleep(300);
  await page.setViewportSize({ width: 2340, height: 1080 });
  await sleep(300);
  const cover = await game(() => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    return { w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
  });
  check('wide viewport: canvas covers full viewport', Math.abs(cover.w - cover.vw) < 2 && Math.abs(cover.h - cover.vh) < 2, JSON.stringify(cover));
  // The world scales to fit the height (no vertical cropping / bars vertically),
  // and side bars (if any) are covered by the blurred backdrop element.
  const wide = await game(() => {
    const v = romanBot.view;
    const bd = document.getElementById(`backdrop${romanBot.screens.indexOf(romanBot.game.screen)}`);
    return { scale: v.scale, vw: v.vw, vh: v.vh, ox: v.ox, backdrop: bd && bd.style.visibility };
  });
  check('wide viewport: world scales to height', Math.abs(wide.scale - wide.vh / 576) < 1e-6, JSON.stringify(wide));
  check('wide viewport: backdrop fills side bars', wide.backdrop === 'visible', wide.backdrop);
  // Game still runs at the wide size: tap-to-restart worked, player still moves.
  const wideJoy = await game(() => ({ x: romanBot.input.joy.cx, y: romanBot.input.joy.cy }));
  await touch('touchStart', [{ x: wideJoy.x, y: wideJoy.y, id: 1 }]);
  await touch('touchMove', [{ x: wideJoy.x + 40, y: wideJoy.y, id: 1 }]);
  await sleep(300);
  await touch('touchEnd', []);
  check('wide viewport: game still playing', (await game(() => romanBot.game.state)) === 'playing');

  // Use the actual map at the Pages prefix. Force poster fallback even
  // on H.264 hosts and hold two images to exercise both loading barriers.
  const fixture = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1024, height: 576 } });
  fixture.on('pageerror', e => errors.push(String(e)));
  // Observe actual label draws, including the sign with no target.
  await fixture.addInitScript(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText;
    window.drawnLabels = new Set();
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      window.drawnLabels.add(text);
      return fill.call(this, text, ...args);
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.doorSlides = new Set();
    CanvasRenderingContext2D.prototype.drawImage = function (img, ...args) {
      const slide = window.romanBot?.game.slide;
      if (slide && img.src?.includes('/door-') && slide.progress > .2 && slide.progress < .8) {
        // This fixture uses a 1024x576 viewport at DPR 1. The sprite
        // transform should track the matching background's offset.
        const outgoing = slide.out.screen.doors.some(d => !d.embedded && d.x - (d.painting ?? d).w / 2 === args[0]);
        const offset = slide.dir * 1024 * ((outgoing ? 0 : 1) - slide.progress);
        const ok = Math.abs(this.getTransform().e - offset) < .01;
        window.doorSlides.add(ok ? slide.dir : 'misaligned');
      }
      return draw.call(this, img, ...args);
    };
  });
  const requests = [];
  fixture.on('request', req => requests.push(req.url()));
  await fixture.route('**/*.mp4', route => route.fulfill({ contentType: 'video/mp4', body: '' }));
  let releaseFirst, releaseNext;
  const first = new Promise(resolve => { releaseFirst = resolve; });
  const next = new Promise(resolve => { releaseNext = resolve; });
  await fixture.route('**/fields-1.webp', async route => { await first; await route.continue(); });
  await fixture.route('**/fields-2.webp', async route => { await next; await route.continue(); });
  await fixture.goto(`http://localhost:${PORT}/roman-bot-game/`);
  const fixtureNewGame = fixture.getByRole('button', { name: 'New Game', exact: true });
  await fixtureNewGame.waitFor({ state: 'visible' });
  await fixture.locator('#menu-panel').evaluate(panel =>
    Promise.allSettled(panel.getAnimations().map(animation => animation.finished)));
  await fixtureNewGame.click();
  await fixture.getByRole('button', { name: 'Skip Intro', exact: true }).click();
  await fixture.waitForSelector('#menu-toggle', { state: 'visible' });
  await fixture.waitForFunction(() => {
    const video = document.getElementById('bg0'), poster = document.getElementById('backdrop0');
    return video.poster === poster.src && poster.naturalWidth > 0 && video.style.visibility === 'visible';
  }, null, { timeout: 5000 });
  check('poster loaded at Pages prefix', true);
  check('other levels deferred at launch', !requests.some(url => /assets\/(fields|docks|alps-cave|frost-bot|door-stairs-up)[-.]/.test(url)));
  check('all active doors have valid destinations', await fixture.evaluate(() =>
    romanBot.screens.every(sc => sc.doors.every(({ target }) =>
      target === null || !!romanBot.levels[target.level]?.entries[target.entry]))));

  // Exercise the HUD message in a fresh room with coins.
  await fixture.evaluate(() => {
    for (const coin of romanBot.game.coins) coin.alive = false;
  });
  await fixture.waitForFunction(() => romanBot.game.toast.text === 'Coins cleared!' && romanBot.game.toast.t < 1,
    null, { timeout: 2000 });

  const rendered = () => {
    const { game: g, screens } = romanBot;
    const i = screens.indexOf(g.screen);
    const media = document.getElementById('bg' + i);
    const still = document.getElementById('backdrop' + i);
    if (g.fade || g.slide || !g.isScreenReady(g.screen) || media.style.visibility !== 'visible' ||
        !still.naturalWidth || !(media.naturalWidth || media.poster === still.src)) return false;
    const ctx = document.getElementById('game').getContext('2d');
    const { x, y } = g.player;
    const data = ctx.getImageData(x - 15, y - 68, 30, 30).data;
    return data.some((v, j) => j % 4 === 0 && v > 180 && data[j + 3] > 200);
  };
  const arrive = async (level, entry) => {
    await fixture.waitForFunction(rendered, null, { timeout: 5000 });
    check(`painted ${level}.${entry}`, await fixture.evaluate(([id, key]) => {
      const { game: g, levels } = romanBot;
      const e = levels[id].entries[key];
      return g.level.id === id && g.screen.id === g.level.screens[e.screen] &&
        g.player.x === e.x && g.player.y === e.y && g.player.dir === (e.facing === 'left' ? -1 : 1);
    }, [level, entry]));
  };
  const overlapDoor = async id => {
    const door = await fixture.evaluate(id => {
      const g = romanBot.game;
      const door = g.screen.doors.find(door => door.id === id);
      g.enemies.length = 0;
      g.spawnTimer = 1e9;
      Object.assign(g.player, { x: door.x, y: door.y, vx: 0, vy: 0, onGround: true });
      window.drawnLabels.clear();
      return door;
    }, id);
    await fixture.waitForFunction(label => window.drawnLabels.has(label), door.label, { timeout: 2000 });
    check(`overlap label: ${door.label}`, true);
    return door;
  };
  const holdDoor = async (id, key) => {
    const { x, y, h } = await overlapDoor(id);
    if (key) await fixture.keyboard.down(key);
    else {
      await fixture.mouse.move(x, y - h / 2);
      await fixture.mouse.down();
    }
    await fixture.waitForFunction(() => romanBot.game.doorProgress >= .4, null, { timeout: 2000 });
    check(`desktop hold at ${id}`, await fixture.evaluate(() =>
      window.drawnLabels.has('E') && romanBot.game.player.attackT > 1 && !romanBot.game.fade));
    await fixture.waitForFunction(() => !!romanBot.game.fade, null, { timeout: 2000 });
    if (key) await fixture.keyboard.up(key);
    else await fixture.mouse.up();
    check(`entering ${id} locks travel`, await fixture.evaluate(id => {
      const g = romanBot.game;
      return g.fade.door.id === id && g.player.invuln > 0 && !romanBot.travelDoor(id) && !romanBot.travelEdge('left');
    }, id));
  };
  await fixture.evaluate(() => romanBot.teleport('rome', 'gate'));
  await fixture.waitForFunction(rendered);
  await holdDoor('gate', 'e');
  await fixture.waitForFunction(() => romanBot.game.fade?.wait > .4, null, { timeout: 3000 });
  check('slow destination holds at black', await fixture.evaluate(() =>
    romanBot.location().level === 'rome' && romanBot.game.fade.t === romanBot.game.fade.half &&
    window.drawnLabels.has('Italian Countryside') && window.drawnLabels.has('Loading…')));
  releaseFirst();
  await arrive('fields', 'west');
  await fixture.getByRole('heading', { name: 'The North Road', exact: true }).waitFor();
  await fixture.locator('#story-next').click();
  await fixture.waitForFunction(() => !romanBot.game.story && document.getElementById('story').hidden);
  check('slide blocked until neighbour loads', await fixture.evaluate(() => !romanBot.travelEdge('right')));
  releaseNext();
  await fixture.waitForFunction(() => romanBot.game.isScreenReady(romanBot.screens.find(sc => sc.id === 'fields-2')));
  check('slide released after decode', await fixture.evaluate(() => romanBot.travelEdge('right')));
  await fixture.waitForFunction(rendered);
  await holdDoor('ostia-path');
  await arrive('docks', 'west');
  await holdDoor('boat', 's');
  await arrive('rome', 'tiber');
  check('loop preserves all three visits', await fixture.evaluate(() =>
    romanBot.game.travelStack.map(o => o.level).join(',') === 'rome,fields,docks'));

  const entries = await fixture.evaluate(() => {
    // The entry sweep tests travel and rendered media without advancing the plot.
    for (const screen of romanBot.screens) {
      for (const story of screen.stories ?? []) romanBot.game.storiesSeen.add(story.id);
      if (screen.capture) romanBot.game.unlockedRoutes.add(screen.capture.completes);
      if (screen.storyTransfer) romanBot.game.unlockedRoutes.add(screen.storyTransfer.completes);
    }
    return Object.values(romanBot.levels).flatMap(level =>
      Object.keys(level.entries).map(key => [level.id, key]));
  });
  for (const [id, key] of entries) {
    check(`teleport ${id}.${key}`, await fixture.evaluate(([level, entry]) =>
      romanBot.teleport(level, entry), [id, key]));
    await arrive(id, key);
  }
  // Visit the next dock screen and follow the countryside to the Alpine stairs.
  for (const [id, key, steps] of [['docks', 'west', 1], ['fields', 'ostia-path', 3]]) {
    await fixture.evaluate(([id, key]) => romanBot.teleport(id, key), [id, key]);
    for (let i = 0; i < steps; i++) {
      await fixture.waitForFunction(() => {
        const { game, screens } = romanBot;
        const next = screens.find(sc => sc.id === game.level.screens[game.screenIndex + 1]);
        return game.isScreenReady(next);
      });
      check(`${id} next screen`, await fixture.evaluate(() => romanBot.travelEdge('right')));
      await fixture.waitForFunction(rendered);
    }
  }
  await holdDoor('stairs-up', 'e');
  await arrive('alps', 'west');
  check('the Alpine cave edge does not travel outdoors', await fixture.evaluate(() => !romanBot.travelEdge('left')));
  await holdDoor('fields-return', 'e');
  await arrive('fields', 'stairs-up');
  await fixture.evaluate(() => romanBot.teleport('rome', 'ostia-road'));
  await holdDoor('ostia-road', 'ArrowDown');
  await arrive('docks', 'east');
  // Walk the whole western route. Only jump when stopped against a
  // vertical face. Release during each slide to check its exact landing.
  async function west(screen) {
    await fixture.evaluate(() => {
      romanBot.game.enemies.length = 0;
      romanBot.game.spawnTimer = 1e9;
    });
    await fixture.keyboard.down('ArrowLeft');
    for (let jumps = 0; jumps <= 3; jumps++) {
      const event = await fixture.waitForFunction(() => {
        const { player: p, slide, fade } = romanBot.game;
        if (slide || fade) return 'cross';
        const moving = romanBot.input.moveX === -1 && p.dir === -1;
        if (moving && p.onGround && p.vx === 0 && p.x > 50) return 'jump';
      }, null, { timeout: 8000 });
      const outcome = await event.jsonValue();
      if (outcome === 'cross') break;
      await fixture.keyboard.down('ArrowUp');
      await fixture.waitForFunction(() => !romanBot.game.player.onGround, null, { timeout: 1000 });
      await fixture.keyboard.up('ArrowUp');
    }
    await fixture.keyboard.up('ArrowLeft');
    await fixture.waitForFunction(rendered, null, { timeout: 5000 });
    check(`walk west to ${screen}`, await fixture.evaluate(id => romanBot.game.screen.id === id, screen));
  }
  await west('docks-cranes');
  await west('docks-quay');
  await west('docks-2');
  await west('docks-1');
  check('Ostia west edge stops at the countryside path', await fixture.evaluate(() => !romanBot.travelEdge('left')));
  await holdDoor('countryside-road', 'e');
  await arrive('fields', 'ostia-path');
  await west('fields-1');
  check('the countryside edge does not travel to Rome', await fixture.evaluate(() => !romanBot.travelEdge('left')));
  await holdDoor('rome-return', 'e');
  await arrive('rome', 'gate');
  check('door sprites slide with their screens in both directions', await fixture.evaluate(() =>
    doorSlides.has(1) && doorSlides.has(-1) && !doorSlides.has('misaligned')));
  await fixture.close();
  // A separate phone context keeps this user's storage independent of the
  // traversal fixtures. Use the visible UI for every change of scenario.
  const tester = await browser.newPage({ viewport: { width: 568, height: 320 }, isMobile: true,
    hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  tester.on('pageerror', e => errors.push(String(e)));
  const testButton = name => tester.getByRole('button', { name, exact: true });
  const stored = () => tester.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await tester.goto(`http://localhost:${PORT}/`);
  await testButton('New Game').tap();
  await testButton('Skip Intro').tap();
  await tester.tap('#inventory-toggle');
  const original = await stored();
  for (let tap = 0; tap < 9; tap++) await tester.tap('#inventory-heading');
  check('no playtest UI or scenario download before tap ten', await tester.evaluate(() =>
    !document.body.textContent.includes('Playtest') && !performance.getEntriesByType('resource')
      .some(r => r.name.includes('/playtest'))));
  await tester.tap('#inventory-heading');
  await tester.waitForSelector('#playtest[open]');
  check('tenth inventory title tap opens the phone picker', await tester.evaluate(() => {
    const panel = document.querySelector('#playtest section');
    return panel.scrollWidth === panel.clientWidth && panel.scrollHeight === panel.clientHeight;
  }));
  // Hold real background requests. A canceled download can finish after
  // another launch, but it must never switch games or dismiss that picker.
  async function holdRoom(id) {
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const url = '**/' + id + '.webp';
    await tester.route(url, async route => { await held; await route.continue(); });
    await tester.selectOption('#pt-mode', 'ten');
    await tester.selectOption('#pt-stop', id);
    const request = tester.waitForRequest(url);
    await tester.tap('#pt-start');
    await request;
    return async () => {
      release();
      await tester.waitForFunction(id =>
        romanBot.game.isScreenReady(romanBot.screens.find(s => s.id === id)), id);
    };
  }
  const finishCanceled = await holdRoom('pyramid-d1-4');
  await testButton('Cancel').tap({ timeout: 2500 });
  await tester.waitForSelector('#inventory-toggle');
  check('cancel while art loads resumes the same campaign', (await stored()) === original &&
    await tester.evaluate(() => !romanBot.game.disposable && romanBot.input.enabled));
  await tester.tap('#inventory-toggle');
  for (let tap = 0; tap < 10; tap++) await tester.tap('#inventory-heading');
  const finishTimeout = await holdRoom('desert-3');
  await finishCanceled();
  check('late decode leaves the second pending selection intact', await tester.evaluate(() =>
    !romanBot.game.disposable && document.querySelector('#pt-stop')?.value === 'desert-3' &&
    document.querySelector('#pt-start').disabled && !document.querySelector('#pt-back').disabled));
  await testButton('Retry').waitFor({ timeout: 22000 });
  await finishTimeout();
  check('timed out load stays paused until explicit retry', await tester.evaluate(() =>
    !romanBot.game.disposable && !romanBot.input.enabled && !document.querySelector('#pt-mode').disabled));
  await testButton('Retry').tap();
  await tester.waitForFunction(() => romanBot.game.screen.id === 'desert-3');
  await tester.tap('#menu-toggle');
  await testButton('Choose scenario').tap();
  const finishEscape = await holdRoom('hillfort-3');
  await tester.keyboard.press('Escape');
  await tester.waitForSelector('#menu-toggle', { timeout: 2500 });
  await tester.tap('#menu-toggle');
  await testButton('Choose scenario').tap();
  await tester.selectOption('#pt-mode', 'map');
  await tester.selectOption('#pt-level', 'slave-ship');
  await tester.selectOption('#pt-stop', 'slave-ship-2');
  await tester.selectOption('#pt-side', 'right');
  await tester.tap('#pt-start');
  await tester.waitForFunction(() => romanBot.game.screen.id === 'slave-ship-2');
  await finishEscape();
  check('Escape then a new launch survives late completion with saves intact', (await stored()) === original &&
    await tester.evaluate(() => romanBot.game.screen.id === 'slave-ship-2' && romanBot.input.enabled));
  check('right-side ship arrival in a detached game', await tester.evaluate(() => {
    const g = romanBot.game;
    return g.screen.id === 'slave-ship-2' && g.player.dir === -1 && g.player.x === g.screen.respawn.right.x;
  }));
  await tester.tap('#menu-toggle');
  check('pause actions fit the 568 × 320 phone without scrolling', await tester.evaluate(() => {
    const panel = document.getElementById('menu-panel');
    return panel.scrollHeight <= panel.clientHeight && panel.scrollWidth <= panel.clientWidth;
  }));
  check('playtest has no slot management', !(await testButton('Load Game').count()) &&
    !(await testButton('Start a New Game').count()) && !(await testButton('Main Menu').count()));
  await testButton('Choose scenario').tap();
  await tester.selectOption('#pt-mode', 'story');
  await tester.selectOption('#pt-stop', 'ability-dash-learned');
  await tester.tap('#pt-start');
  await tester.waitForFunction(() => romanBot.game.screen.id === 'chasm-6' && romanBot.input.enabled);
  check('the chasm scenario starts before the reward with the helmet loaded', await tester.evaluate(() => {
    const g = romanBot.game;
    return !g.ownedAbilities.has('dash') && !g.collectedItems.has('spectral-helm') &&
      g.isScreenReady(g.screen) && g.screen.items[0].story.id === 'ability-dash-learned';
  }));
  await tester.tap('#menu-toggle');
  await testButton('Choose scenario').tap();
  await tester.selectOption('#pt-stop', 'armor');
  await tester.tap('#pt-start');
  await tester.waitForFunction(() => romanBot.game.screen.id === 'legion-forge-6' && romanBot.input.enabled);
  check('bronze armor scenario starts before collection at the forge', await tester.evaluate(() => {
    const g = romanBot.game;
    return !g.inventory.has('armor') && !g.storiesSeen.has('armor') &&
      !g.collectedItems.has('armor') && g.screen.items[0].id === 'armor';
  }));
  await tester.tap('#menu-toggle');
  await testButton('Return to Rome').tap();
  await testButton('Return for 120 coins').waitFor();
  await testButton('Cancel').tap();
  check('cancel leaves the forge and wallet untouched', await tester.evaluate(() =>
    romanBot.game.coinCount === 120 && romanBot.game.screen.id === 'legion-forge-6'));
  await testButton('Return to Rome').tap();
  await testButton('Return for 120 coins').tap();
  await tester.waitForFunction(() => romanBot.game.screen.id === 'screen-1' && romanBot.input.enabled);
  check('paid Rome recall stays inside the disposable scenario', (await stored()) === original &&
    await tester.evaluate(() => {
      const g = romanBot.game;
      return g.disposable && g.coinCount === 0 && !g.checkpoint && g.player.x === 90 && g.player.y === 420;
    }));
  await tester.tap('#menu-toggle');
  await testButton('Choose scenario').tap();
  await tester.fill('#pt-search', 'Zenon');
  await tester.selectOption('#pt-stop', 'zenon-confession');
  await tester.tap('#pt-next');
  await tester.tap('#pt-start');
  await tester.waitForSelector('#story');
  check('next beat stages the actual betrayal', await tester.evaluate(() =>
    romanBot.game.story.id === 'praetorium-betrayal' && romanBot.game.storiesSeen.has('zenon-confession')));
  await tester.tap('#story-next');
  await tester.waitForFunction(() => romanBot.game.level.id === 'praetorium-prison-1' && !romanBot.game.fade);
  await tester.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
  await tester.tap('#menu-toggle');
  await testButton('Exit playtest').tap();
  await tester.waitForFunction(() => !romanBot.game.disposable);
  check('exit restores Rome with byte-identical saves after capture and pagehide',
    (await stored()) === original && await tester.evaluate(() => romanBot.game.screen.id === 'screen-1'));
  await tester.tap('#menu-toggle');
  await testButton('Load Game').waitFor();
  check('campaign autosave resumes', (await stored()) !== original);
  await tester.close();

  check('no console errors', errors.length === 0, errors.join(' | '));
  await browser.close();
} finally {
  server.kill();
  await rm(srvDir, { recursive: true, force: true });
}
process.exit(results.every(Boolean) ? 0 : 1);
