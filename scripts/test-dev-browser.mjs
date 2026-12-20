import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test, before, after } from 'node:test';
import { chromium, firefox, webkit } from 'playwright';
import { screens } from '../dev/campaign.js';

let server, port, browser, context, page;
const seeded = {
  'romanBot.saves.v1': '{"nextId":2,"migrated":false,"slots":[]}',
  'romanBot.best': '8300',
  'romanBot.collectedHearts': '["screen-2"]',
  'romanBot.checkpoint': '{"level":"rome","screen":"screen-1","x":90,"y":420}',
  'romanBot.volume': '0.25',
};
const errors = [];
const engine = process.env.PLAYTEST_BROWSER ?? 'chromium';

before(async () => {
  server = spawn(process.execPath, ['dev/server.mjs'], {
    env: { ...process.env, PLAYTEST_PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const ready = await Promise.race([
    once(server.stdout, 'data').then(([chunk]) => chunk.toString()),
    once(server, 'exit').then(() => { throw new Error('Playtest server exited before startup'); }),
  ]);
  port = Number(/:(\d+)\//.exec(ready)[1]);
  const engines = { chromium, firefox, webkit, chrome: chromium };
  assert(Object.hasOwn(engines, engine), 'Unknown browser: ' + engine);
  browser = await engines[engine].launch(engine === 'chrome' ? { channel: 'chrome' } : {});
  context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.addInitScript(data => {
    if (window === window.top && !localStorage.getItem('romanBot.saves.v1')) {
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
    }
    if (window !== window.top) {
      const storage = localStorage;
      Object.defineProperty(window, 'localStorage', {
        get() {
          parent.document.documentElement.dataset.gameUsedStorage = 'true';
          return storage;
        },
      });
    }
  }, seeded);
  page = await context.newPage();
  page.on('pageerror', error => errors.push(String(error)));
});

after(async () => {
  try { await browser?.close(); }
  finally { server?.kill(); }
});

function origin() {
  return 'http://127.0.0.1:' + port;
}

const click = id => page.locator('#' + id).click();
const frame = () => page.frameLocator('iframe');
const room = id => page.locator(`[data-screen="${id}"]`);
const screenIs = id => page.waitForFunction(target =>
  document.querySelector('.screen[aria-current="true"]')?.dataset.screen === target, id);
const statusIs = status => page.waitForFunction(text => document.getElementById('status').textContent === text, status);
const beatIs = id => page.waitForFunction(target =>
  document.querySelector('.beat[aria-current="true"]')?.dataset.stop === target, id);

test('small viewports do not boot the game frame', async () => {
  const small = await browser.newPage({ viewport: { width: 915, height: 412 }, hasTouch: true });
  await small.goto(origin());
  assert(await small.locator('#desktop-only').isVisible());
  assert.equal(await small.locator('iframe').count(), 0);
  await small.close();
});

test('the desktop opens a game to the right and renders thumbnail buttons', async () => {
  await page.goto(origin());
  await screenIs('screen-1');
  assert.equal(await page.title(), 'Last Legionary');
  assert.equal(await page.locator('[data-screen]').count(), screens.length);
  assert.equal(await page.locator('#position-count').innerText(), 'Screen 1 of 288 · Level 1 of 63');
  assert.equal(await page.locator('#position-level').innerText(), 'RR · Ruins of Rome · RR01');
  assert.match(await page.locator('summary').filter({ hasText: 'Ruins of Rome' }).innerText(), /^RR · Ruins of Rome/);
  assert.equal(await room('screen-1').innerText(), 'RR01 · Screen 1');
  const sidebar = await page.locator('.admin').boundingBox();
  const game = await frame().locator('#game').boundingBox();
  assert(game.x >= sidebar.x + sidebar.width && game.width > sidebar.width);
  assert(await frame().locator('#menu').isHidden());
  await statusIs('Playing');
  assert(await page.locator('#prev-screen').isDisabled());
  assert(await page.locator('#prev-level').isDisabled());
  assert(await page.locator('#next-screen').isEnabled());
  assert(await page.locator('#next-level').isEnabled());
  assert(await page.locator('#pause').isEnabled());
  await room('screen-1').locator('img').evaluate(img => img.decode());
  assert.match(await room('screen-1').locator('img').getAttribute('src'), /\/assets\/bg\.webp$/);
});

test('screen and level controls follow the canonical route across level boundaries', async () => {
  await click('next-screen');
  await screenIs('screen-2');
  await click('prev-screen');
  await screenIs('screen-1');
  await click('next-level');
  await screenIs('fields-1');
  await click('prev-level');
  await screenIs('screen-1');
  await page.locator('#level-search').fill('rR05');
  assert(await room('screen-5').isVisible());
  assert(!(await room('screen-4').isVisible()));
  await room('screen-5').click();
  await screenIs('screen-5');
  await click('next-screen');
  await screenIs('fields-1');
  await click('prev-screen');
  await screenIs('screen-5');
  await page.locator('#level-search').fill('fv');
  assert(await room('villa-1').isVisible());
  assert(await room('villa-3').isVisible());
  assert(!(await room('screen-5').isVisible()));
  await page.locator('details').filter({ has: room('villa-1') }).getByRole('button', { name: 'Jump to level start' }).click();
  await screenIs('villa-1');
  await page.locator('#level-search').fill('villa-3');
  assert(await room('villa-3').isVisible());
  assert(!(await room('villa-2').isVisible()));
  await room('villa-3').click();
  await screenIs('villa-3');
  assert.equal(await page.locator('#position-count').innerText(), 'Screen 288 of 288 · Level 63 of 63');
  assert(await page.locator('#next-screen').isDisabled());
  assert(await page.locator('#next-level').isDisabled());
  await page.locator('#level-search').clear();
});

test('Retry jump reboots a failed game frame and enables navigation', async () => {
  const retry = await context.newPage();
  try {
    await retry.route(/\/docs\/js\/main\.js\?local-playtest$/, route => route.abort(), { times: 1 });
    await retry.goto(origin());
    await retry.getByRole('status').filter({ hasText: 'Could not load the destination' }).waitFor();
    assert(await retry.locator('#next-screen').isDisabled());
    await retry.getByRole('button', { name: 'Retry jump' }).click();
    await retry.getByRole('status').filter({ hasText: 'Playing' }).waitFor();
    assert(await retry.locator('#next-screen').isEnabled());
    assert(await retry.frameLocator('iframe').locator('#game').isVisible());
  } finally {
    await retry.close();
  }
});

test('Pause freezes gameplay across a jump and Resume restores ordinary keyboard controls', async () => {
  await click('pause');
  await statusIs('Paused');
  await page.locator('#level-search').fill('villa-1');
  await page.locator('#entry').selectOption('right');
  await room('villa-1').click();
  await screenIs('villa-1');
  await statusIs('Paused');
  assert.equal(await frame().locator('#game').getAttribute('inert'), '');
  await click('pause');
  await statusIs('Playing');
  await frame().locator('#game').focus();
  await page.keyboard.down('ArrowRight');
  try { await screenIs('villa-2'); }
  finally { await page.keyboard.up('ArrowRight'); }
  await page.keyboard.press('BracketLeft');
  await screenIs('villa-1');
  await click('reset');
  await statusIs('Playing');
});

test('story jumps replay exact ending cards and can replace an open parchment', async () => {
  await click('browse-story');
  await page.locator('#story-search').fill('Over the Alps');
  await page.locator('[data-stop="family-reunited"]').click();
  await beatIs('family-reunited');
  await screenIs('hillfort-pits-2-3');
  await frame().getByRole('heading', { name: 'Over the Alps', exact: true }).waitFor();
  await page.locator('#story-search').fill('Finis');
  await page.locator('[data-card="3"]').click();
  await beatIs('game-won');
  await frame().getByRole('heading', { name: 'Finis', exact: true }).waitFor();
  await click('next-beat');
  await beatIs('after');
  await screenIs('villa-1');
  await click('next-beat');
  await beatIs('judaea-story-continues');
  await frame().locator('#story').waitFor({ state: 'visible' });
  await click('prev-beat');
  await beatIs('after');
});

test('jumps, play, and replay leave campaign and legacy storage untouched', async () => {
  const state = await page.evaluate(async keys => ({
    storage: Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)])),
    gameUsedStorage: document.documentElement.dataset.gameUsedStorage,
    workers: (await navigator.serviceWorker.getRegistrations()).length,
  }), Object.keys(seeded));
  assert.deepEqual(state, { storage: seeded, gameUsedStorage: undefined, workers: 0 });
  assert.deepEqual(errors, []);
});
