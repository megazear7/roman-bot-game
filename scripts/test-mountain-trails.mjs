import assert from 'node:assert/strict';
import test from 'node:test';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import { createGame, dismissStory, goToLevel, startGame, update } from '../docs/js/game.js';
import { LEVELS, screenAt } from '../docs/js/screens.js';
import { STEP, edgePoint } from '../docs/js/world.js';

const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });
const heights = LEVELS['alps-heights'];
const gaul = LEVELS['gaul-pass'];

function enter(g, level, screen, side) {
  assert(goToLevel(g, level.id, { screen, ...edgePoint(screenAt(level, screen), side) }));
  if (g.screen.stories?.some(story => !g.storiesSeen.has(story.id))) {
    tick(g);
    dismissStory(g);
  }
}

function peaceful(g) {
  for (const enemy of g.enemies) enemy.alive = false;
  g.spawnTimer = Infinity;
}

test('the summit chasm costs one heart, preserves progress and has a heart on a crossable jump', () => {
  const g = createGame();
  startGame(g);
  enter(g, heights, 5, 'right');
  peaceful(g);
  Object.assign(g.player, g.screen.flag);
  for (let i = 0; i < 1.1 / STEP; i++) tick(g, { doorHeld: true });
  const checkpoint = g.checkpoint;
  assert.equal(checkpoint?.screen, 'alps-heights-6');

  for (const [side, x, dir] of [['left', 469, 1], ['right', 865, -1]]) {
    enter(g, heights, 3, side);
    peaceful(g);
    const { screen, coins, player } = g;
    Object.assign(player, { x, y: 349, invuln: 10 });
    tick(g);
    const collected = coins.find(coin => coin.x === x);
    assert(!collected.alive);
    const { lives, score, coinCount } = g;
    for (let i = 0; i < 4 / STEP && g.lives === lives; i++) tick(g, { moveX: dir });
    assert.equal(g.lives, lives - 1);
    assert.equal(g.screen, screen);
    assert.equal(g.respawn, screen.respawn[side]);
    assert.deepEqual([player.x, player.y], [g.respawn.x, g.respawn.y]);
    assert(player.onGround && player.invuln > 0);
    assert.equal(g.checkpoint, checkpoint);
    assert.deepEqual([g.score, g.coinCount, collected.alive], [score, coinCount, false]);

    if (side === 'left') {
      Object.assign(player, { x: 510, y: 349 });
      for (let i = 0; i < 1 / STEP && player.x < 546; i++) tick(g, { moveX: 1 });
      assert(player.x >= 546 && player.onGround);
      tick(g, { moveX: 1, jumpHeld: true });
      for (let i = 0; i < .8 / STEP; i++) tick(g, { moveX: 1 });
      assert(player.onGround && player.x > 722);
      assert.equal(g.lives, lives);
      assert(Number.isFinite(g.hearts[0].collectedAt));
    }
  }
  enter(g, heights, 3, 'left');
  assert.deepEqual(g.hearts, []);
});

test('each mountain trail patrol can spawn on its bank, with arrival and stair clearance', t => {
  let seed = 29;
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const g = createGame();
  startGame(g);
  for (const [level, indices] of [[heights, heights.screens.keys()], [gaul, gaul.screens.keys()], [LEVELS.alps, [5]]]) {
    for (const index of indices) {
      const spawned = new Set();
      for (const side of ['left', 'right']) {
        enter(g, level, index, side);
        const { screen, player, enemies } = g;
        for (const enemy of enemies.filter(e => e.alive)) {
          for (const point of [player, g.respawn]) {
            assert(Math.hypot(enemy.x - point.x, enemy.y - point.y) > 230, screen.id);
          }
        }
        for (let i = 0; i < 12 / STEP; i++) {
          // Idle out of range to allow any deferred patrols to fill.
          player.y = -1000;
          tick(g);
          for (const [slot, enemy] of enemies.entries()) {
            if (!enemy.alive) continue;
            const { width } = ENEMY_TIERS[enemy.tier];
            assert(screen.solids.includes(enemy.lane) && enemy.lane.bottom == null, screen.id);
            assert.equal(enemy.y, enemy.lane.top);
            assert(enemy.x - width / 2 >= enemy.lane.x0 - .001, screen.id);
            assert(enemy.x + width / 2 <= enemy.lane.x1 + .001, screen.id);
            for (const door of screen.doors) {
              assert(Math.abs(enemy.x - door.x) >= (door.w + width) / 2, screen.id);
            }
            if (screen.enemies.fixedRoster) {
              const { lane, tier, patrol: [left, right] } = screen.enemies.lanes[slot];
              assert.equal(enemy.tier, tier);
              assert.equal(enemy.lane, screen.solids[lane]);
              assert(enemy.x - width / 2 >= left - .001 && enemy.x + width / 2 <= right + .001, screen.id);
            }
            spawned.add(slot);
          }
        }
      }
      assert.equal(spawned.size, g.screen.enemies.max, g.screen.id);
    }
  }
});
