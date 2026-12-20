import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { test } from 'node:test';
import { levels, mapArcs, screens, levelCodes, screenCodes, matchingScreens, storyArcs, thumbnail } from '../dev/campaign.js';
import { LEVELS, SCREENS } from '../docs/js/screens.js';
import { stops } from '../docs/js/playtest.js';

test('the review route covers every level and screen once in native screen order', () => {
  assert.deepEqual(levels.map(level => level.id).sort(), Object.keys(LEVELS).sort());
  assert.deepEqual(screens.map(({ screen }) => screen.id).sort(), SCREENS.map(screen => screen.id).sort());
  assert.deepEqual(screens.map(({ screen }) => screen.id), levels.flatMap(level => level.screens));
  assert.equal(mapArcs[0].levels[0].id, 'rome');
  assert.equal(levels.at(-1).id, 'villa');
  assert(levels.indexOf(LEVELS.alexandria) < levels.indexOf(LEVELS['gaul-pass']));
  assert(levels.indexOf(LEVELS['praetorium-prison-2']) < levels.indexOf(LEVELS['slave-ship']));
  assert(levels.indexOf(LEVELS['arena-cells-2']) < levels.indexOf(LEVELS.emerita));
});

test('all 63 levels have unique static two-letter codes that survive title edits', async () => {
  assert.equal(Object.keys(levelCodes).length, 63);
  assert.deepEqual(Object.keys(levelCodes).sort(), Object.keys(LEVELS).sort());
  assert.equal(new Set(Object.values(levelCodes)).size, 63);
  assert(Object.values(levelCodes).every(code => /^[A-Z]{2}$/.test(code)));
  assert(Object.isFrozen(levelCodes));

  const names = levels.map(level => level.name);
  try {
    levels.forEach(level => { level.name = 'Renamed Region'; });
    const renamed = await import('../dev/campaign.js?renamed');
    assert.deepEqual(renamed.levelCodes, levelCodes);
  } finally {
    levels.forEach((level, index) => { level.name = names[index]; });
  }
});

test('all 288 screens have unique four-character codes in native screen order', () => {
  assert.equal(screenCodes.size, 288);
  assert.equal(new Set(screenCodes.values()).size, 288);
  for (const level of levels) {
    for (const [position, id] of level.screens.entries()) {
      const code = screenCodes.get(id);
      assert.match(code, /^[A-Z]{2}\d{2}$/);
      assert.equal(code.slice(0, 2), levelCodes[level.id]);
      assert.equal(Number(code.slice(2)), position + 1);
    }
  }
});

test('the catalog filter matches case-insensitive codes and existing search terms', () => {
  for (const { name, levels } of mapArcs) {
    for (const level of levels) {
      assert.deepEqual(matchingScreens(name, level, levelCodes[level.id].toLowerCase()), level.screens);
      for (const id of level.screens) {
        assert.deepEqual(matchingScreens(name, level, ' ' + screenCodes.get(id).toLowerCase() + ' '), [id]);
      }
    }
  }
  const villa = LEVELS.villa;
  assert.deepEqual(matchingScreens('Homecoming', villa, 'HOMECOMING'), villa.screens);
  assert.deepEqual(matchingScreens('Homecoming', villa, 'family villa'), villa.screens);
  assert.deepEqual(matchingScreens('Homecoming', villa, 'villa-2'), ['villa-2']);
  assert.deepEqual(matchingScreens('Homecoming', villa, 'screen 3'), ['villa-3']);
  assert.deepEqual(matchingScreens('Homecoming', villa, 'FV04'), []);
  assert.deepEqual(matchingScreens('Homecoming', villa, ''), villa.screens);
});

test('story arcs preserve every scenario in the shared itinerary', () => {
  assert(storyArcs.every(arc => arc.stops.length));
  assert.deepEqual(storyArcs.flatMap(arc => arc.stops), stops);
});

test('every thumbnail points to an existing game still or poster', async () => {
  for (const { screen } of screens) {
    const path = thumbnail(screen);
    assert.match(path, /^\/docs\/assets\/.*\.(webp|png|jpg)$/);
    await access(new URL('..' + path, import.meta.url));
  }
});

test('the Netlify document has no route, script, or stylesheet for the developer desk', async () => {
  const config = await readFile(new URL('../netlify.toml', import.meta.url), 'utf8');
  assert.match(config, /^\s*publish\s*=\s*"docs"\s*$/m);
  const game = await readFile(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(game, /local-playtest|desk\.js|frame\.js|desk\.css/);
  for (const file of ['dev/index.html', 'desk.js', 'frame.js', 'dev.html']) {
    await assert.rejects(access(new URL('../docs/' + file, import.meta.url)), { code: 'ENOENT' });
  }
});

test('the real developer server accepts loopback hosts and rejects the live host on every entry route', async () => {
  const server = spawn(process.execPath, ['dev/server.mjs'], {
    env: { ...process.env, PLAYTEST_PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  try {
    const address = await Promise.race([
      once(server.stdout, 'data').then(([chunk]) => chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]),
      once(server, 'exit').then(() => { throw new Error('Playtest server exited before startup'); }),
    ]);
    const port = new URL(address).port;
    const status = (path, host) => new Promise((resolve, reject) => {
      request(address + path, { headers: { Host: host } }, response => {
        response.resume();
        resolve(response.statusCode);
      }).on('error', reject).end();
    });
    for (const path of ['/', '/dev/desk.js', '/docs/', '/docs/frame.js']) {
      assert.equal(await status(path, 'lastlegionary.megazear7.com'), 403, path);
      assert.equal(await status(path, '127.0.0.1:' + port), 200, path);
    }
    assert.equal(await status('/', 'localhost:' + port), 200);
    assert.equal(await status('/docs/sw.js', '127.0.0.1:' + port), 404);
    const range = await fetch(address + '/docs/assets/bg.mp4', { headers: { Range: 'bytes=0-31' } });
    assert.equal(range.status, 206);
    assert.equal((await range.arrayBuffer()).byteLength, 32);
  } finally {
    server.kill();
  }
});
