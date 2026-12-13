// Headless smoke test (Galaxy S24-like landscape viewport, touch only).
// Usage: npm ci && npx playwright install chromium && npm test
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 8123;
// Serve docs/ with python's http.server. It serves .js/.mp4 correctly but knows
// nothing about .webmanifest, so run it through a tiny wrapper that adds the
// right MIME type for the manifest.
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const srvDir = await mkdtemp(join(tmpdir(), 'romanbot-srv-'));
const srvFile = join(srvDir, 'server.py');
await writeFile(srvFile, `
import http.server, functools
class H(http.server.SimpleHTTPRequestHandler):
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
  await page.waitForSelector('#tap-start', { state: 'visible', timeout: 15000 });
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
    const star = g.stars[3];
    if (!visible(g.player.x, g.player.y - 50)) return false;
    return !!g.slide || (visible(star.x, star.y) && g.enemies.some(e => e.alive && visible(e.x, e.y - 10, true)));
  };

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
    stars: romanBot.game.stars.length,
    bg0: document.getElementById('bg0').style.visibility !== 'hidden',
    bg1: document.getElementById('bg1').style.visibility !== 'hidden',
  }));
  check('after slide: on screen 2, player on left ledge', s2.idx === 1 && Math.abs(s2.x - 70) < 25 && s2.y === 243, JSON.stringify(s2));
  check('after slide: screen 2 background visible, screen 1 hidden', s2.bg1 && !s2.bg0);
  const screen2StarCount = await game(() => romanBot.screens[1].stars.length);
  check('screen 2 has its own star set', s2.stars === screen2StarCount, `stars=${s2.stars}/${screen2StarCount}`);
  // Allow for the normal invulnerability blink after landing.
  check('screen 2 player, star and slime painted',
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
  // Screen 2's right edge does not transition (no screen 3 yet).
  await game(() => { Object.assign(romanBot.game.player, { x: 994, y: 243, vx: 0, vy: 0, onGround: true }); romanBot.game.edgeT = 0; });
  await touch('touchStart', [{ x: joy.x, y: joy.y, id: 1 }]);
  await touch('touchMove', [{ x: joy.x + 44, y: joy.y, id: 1 }]);
  await sleep(1200);
  await touch('touchEnd', []);
  const noSlide = await game(() => ({ idx: romanBot.game.screenIndex, slide: !!romanBot.game.slide }));
  check('screen 2 right edge does not transition', noSlide.idx === 1 && !noSlide.slide, JSON.stringify(noSlide));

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
  check('teleport to east entry', await game(() =>
    romanBot.teleport('rome', 'east') && romanBot.location().index === 1 && romanBot.game.player.dir === -1));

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
    const bd = document.getElementById('backdrop0');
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

  // Exercise the HUD message that used to throw and leave globalAlpha at zero.
  await game(() => {
    for (const star of romanBot.game.stars) Object.assign(star, { alive: false, timer: 10 });
  });
  await page.waitForFunction(() => romanBot.game.toast.t < 1, null, { timeout: 2000 });
  // Serve the same app at the Pages prefix with a still-only second screen.
  // Empty video forces the first screen to use its poster even on H.264 hosts.
  const fixture = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1024, height: 576 } });
  fixture.on('pageerror', e => errors.push(String(e)));
  await fixture.route('**/*.mp4', route => route.fulfill({ contentType: 'video/mp4', body: '' }));
  await fixture.route('**/js/screens.js', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + `
      SCREENS[1].background = { image: SCREENS[1].background.poster };
      SCREENS[0].doors.push({ id: 'test', kind: 'gate', label: 'Test', x: 260, y: 420, w: 72, h: 120,
        target: { level: 'rome', entry: 'east' } });
    ` });
  });
  await fixture.goto(`http://localhost:${PORT}/roman-bot-game/`);
  await fixture.locator('#tap-start').click();
  check('poster loaded at Pages prefix', await fixture.evaluate(() => {
    const video = document.getElementById('bg0'), poster = document.getElementById('backdrop0');
    return video.poster === poster.src && poster.naturalWidth > 0 && video.style.visibility === 'visible';
  }));
  check('door starts level fade', await fixture.evaluate(() => romanBot.travelDoor('test') && !!romanBot.game.fade));
  await fixture.waitForFunction(() => !romanBot.game.fade);
  check('still image visible after fade', await fixture.evaluate(() => {
    const bg = document.getElementById('bg1');
    return bg instanceof HTMLImageElement && bg.naturalWidth > 0 && bg.style.visibility === 'visible' &&
      romanBot.location().screen === 'screen-2';
  }));
  check('unlinked edge starts return', await fixture.evaluate(() => romanBot.travelEdge('right')));
  await fixture.waitForFunction(() => !romanBot.game.fade);
  check('back beside door facing away', await fixture.evaluate(() =>
    romanBot.location().index === 0 && romanBot.game.player.x === 190 && romanBot.game.player.dir === -1));
  await fixture.close();
  check('no console errors', errors.length === 0, errors.join(' | '));
  await browser.close();
} finally {
  server.kill();
}
process.exit(results.every(Boolean) ? 0 : 1);
