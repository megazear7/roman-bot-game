import assert from 'node:assert/strict';
import { accessSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import { createGame, goToLevel, startGame, update } from '../docs/js/game.js';
import { LEVELS, screenAt } from '../docs/js/screens.js';
import { STEP, edgePoint } from '../docs/js/world.js';
import { planCrossing } from './screen-crossing.mjs';

const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });

function enter(g, levelId, index, side) {
  const screen = screenAt(LEVELS[levelId], index);
  assert(goToLevel(g, levelId, { screen: index, ...edgePoint(screen, side) }));
}

function peaceful(g) {
  g.enemies.length = 0;
  g.spawnTimer = Infinity;
}

const slime = 'slime', scarab = 'scarab-bot', guard = 'skeleton', elite = 'skeleton-elite';
const rosters = {
  alexandria: [[slime, slime], [slime, slime], [slime, slime, slime], [slime, slime], [slime, slime], [slime, slime]],
  desert: [[scarab, scarab], [scarab, scarab], [scarab, scarab], [scarab, scarab],
    [scarab, scarab, scarab], [scarab, scarab, scarab]],
  pyramids: [[scarab, scarab], [scarab, scarab, scarab], [scarab, scarab],
    [scarab, scarab, scarab], [scarab, scarab, scarab], [scarab, scarab]],
  'pyramid-d1': [[scarab, guard], [scarab, guard], [scarab, guard], [scarab, guard],
    [guard, scarab, scarab], [scarab, guard]],
  'pyramid-d2': [[scarab, guard, elite], [scarab, elite], [scarab, guard, elite], [scarab, guard, elite],
    [scarab, elite, elite], [scarab, elite]],
  'pyramid-d3': [[scarab, elite], [elite, scarab, elite], [elite, scarab, elite],
    [elite, scarab, elite, elite], [elite, scarab, elite, elite], [scarab, elite, elite]],
};

test('Egypt has 36 rooms with registered relative art and increasing dungeon darkness', () => {
  for (const [id, roster] of Object.entries(rosters)) {
    const level = LEVELS[id];
    assert.deepEqual(level.screens, roster.map((_, i) => `${id}-${i + 1}`));
    for (const i of level.screens.keys()) {
      const { background, doors, id: roomId } = screenAt(level, i);
      assert.equal(background.image, `./assets/${roomId}.webp`);
      for (const src of [background.image, ...doors.map(door => M.doors[door.kind].src), M.scarabBot.src]) {
        assert.match(src, /^\.\/assets\/[^/]+\.webp$/);
        accessSync(new URL(`../docs/${src.slice(2)}`, import.meta.url));
      }
    }
  }

  let previous = 0;
  for (const depth of [1, 2, 3]) {
    const level = LEVELS[`pyramid-d${depth}`];
    const { darkness } = screenAt(level, 0);
    assert(darkness > previous);
    assert(level.screens.every((_, i) => screenAt(level, i).darkness === darkness));
    previous = darkness;
  }
  const burial = LEVELS['pyramid-d3'];
  assert.equal(burial.edges.right, 'wall');
  assert.deepEqual(screenAt(burial, 5).doors, []);
});

test('the Alexandria gate and the Giza approach connect in both directions', () => {
  for (const [west, east] of [['alexandria', 'desert'], ['desert', 'pyramids']]) {
    assert.deepEqual(LEVELS[west].edges.right, { level: east, entry: 'west' });
    assert.equal(LEVELS[east].entries.west.screen, 0);
    assert.deepEqual(LEVELS[east].edges.left, { level: west, entry: 'east' });
    assert.equal(LEVELS[west].entries.east.screen, 5);
    assert.equal(LEVELS[west].entries.east.y, LEVELS[east].entries.west.y);
  }
});

test('pits at all pyramid depths cost one heart and preserve progress on the arrival bank', () => {
  const g = createGame();
  for (const [level, index, side] of [['pyramid-d1', 0, 'right'], ['pyramid-d2', 5, 'right'], ['pyramid-d3', 3, 'left']]) {
    startGame(g);
    enter(g, level, 5, 'right');
    peaceful(g);
    Object.assign(g.player, g.screen.flag);
    for (let i = 0; i < 1.1 / STEP; i++) tick(g, { doorHeld: true });
    const checkpoint = g.checkpoint;
    assert.equal(checkpoint?.screen, `${level}-6`);

    const [coin] = g.coins;
    const ground = g.screen.solids.find(solid => coin.x > solid.x0 + 30 && coin.x < solid.x1 - 30);
    assert(ground);
    Object.assign(g.player, { x: coin.x, y: ground.top });
    tick(g);
    assert.equal(coin.alive, false);
    enter(g, level, index, side);
    peaceful(g);
    const { screen, lives } = g;
    let score;
    for (let i = 0; i < 4 / STEP && lives === g.lives; i++) {
      score = g.score;
      tick(g, { moveX: side === 'left' ? 1 : -1 });
    }
    assert.equal(g.lives, lives - 1);
    assert.equal(g.screen, screen);
    assert.equal(g.respawn, screen.respawn[side]);
    assert.deepEqual([g.player.x, g.player.y], [g.respawn.x, g.respawn.y]);
    assert(g.player.onGround && g.player.invuln > 0);
    assert.equal(g.checkpoint, checkpoint);
    assert.equal(g.score, score);
    assert(g.collectedCoins.has(coin.key));
  }
});

test('the oasis crossing and a jump from the tomb shelf collect their hearts', () => {
  const g = createGame();
  startGame(g);
  enter(g, 'desert', 2, 'left');
  peaceful(g);
  g.lives = 2;
  for (const input of planCrossing(g.screen, g.player, 1)) tick(g, input);
  assert.equal(g.hearts[0].id, 'oasis-crossing');
  assert(Number.isFinite(g.hearts[0].collectedAt));
  assert.equal(g.lives, 3);
  assert(g.player.onGround);

  enter(g, 'pyramid-d2', 4, 'left');
  peaceful(g);
  g.lives = 2;
  const [heart] = g.hearts;
  const shelf = g.screen.solids.find(s => s.x0 < heart.x && heart.x < s.x1);
  for (const input of planCrossing(g.screen, g.player, 1)) {
    tick(g, input);
    if (g.player.onGround && g.player.y === shelf.top && Math.abs(g.player.vx) < 1) break;
  }
  assert.equal(g.player.y, shelf.top);
  assert(g.player.onGround);
  assert.equal(heart.id, 'tomb-shelf');
  assert.equal(heart.collectedAt, undefined);
  tick(g, { jumpHeld: true });
  for (let i = 0; i < 1 / STEP; i++) tick(g);
  assert(Number.isFinite(heart.collectedAt));
  assert.equal(g.lives, 3);
  assert(g.player.onGround);
  enter(g, 'pyramid-d2', 4, 'right');
  assert.deepEqual(g.hearts, []);
});

test('every Egypt roster slot spawns on solid ground with clearance and patrols its own bank', t => {
  let seed = 103;
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const g = createGame();
  startGame(g);
  for (const [level, rooms] of Object.entries(rosters)) {
    for (const [index, roster] of rooms.entries()) {
      const sc = screenAt(LEVELS[level], index);
      const { lanes, max, fixedRoster } = sc.enemies;
      assert.deepEqual(lanes.map(entry => entry.tier), roster, sc.id);
      assert.equal(max, roster.length, sc.id);
      assert(fixedRoster, sc.id);
      const spawned = new Set();
      for (const side of ['left', 'right']) {
        enter(g, level, index, side);
        g.player.invuln = Infinity;
        const seen = new Set();
        for (let i = 0; i < 21 / STEP; i++) {
          for (const [slot, enemy] of g.enemies.entries()) {
            if (!enemy.alive) continue;
            const { lane, tier, patrol: [left, right] } = lanes[slot];
            const { width, hp } = ENEMY_TIERS[tier];
            const ground = sc.solids[lane];
            assert.equal(enemy.tier, tier, sc.id);
            assert.equal(enemy.hp, hp, sc.id);
            assert.equal(enemy.lane, ground, sc.id);
            assert.equal(ground.bottom, undefined, sc.id);
            assert.equal(enemy.y, ground.top, sc.id);
            assert(enemy.x - width / 2 >= left - .001 && enemy.x + width / 2 <= right + .001, sc.id);
            for (const door of sc.doors) {
              assert(Math.abs(enemy.x - door.x) >= (door.w + width) / 2, sc.id);
            }
            if (!seen.has(slot)) {
              assert(Math.hypot(enemy.x - g.player.x, enemy.y - g.player.y) > 228, sc.id);
              seen.add(slot);
              spawned.add(slot);
            }
          }
          tick(g);
        }
      }
      assert.equal(spawned.size, roster.length, `${sc.id}: missing roster slot`);
    }
  }
});
