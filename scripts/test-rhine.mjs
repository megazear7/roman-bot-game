import assert from 'node:assert/strict';
import { accessSync } from 'node:fs';
import test from 'node:test';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import { createGame, goToLevel, nearbyHoldTarget, startGame, update } from '../docs/js/game.js';
import { LEVELS, screenAt, W } from '../docs/js/screens.js';
import { besideDoor, edgePoint, STEP } from '../docs/js/world.js';
import { planCrossing } from './screen-crossing.mjs';

const { rhine, 'gaul-pass': gaul } = LEVELS;
const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });

function enter(g, index, side = 'left') {
  const screen = screenAt(rhine, index);
  assert(goToLevel(g, rhine.id, { screen: index, ...edgePoint(screen, side) }));
}

function peaceful(g) {
  g.enemies.length = 0;
  g.spawnTimer = Infinity;
}

function reachPlatform(g, platform) {
  const onPlatform = () => g.player.onGround && g.player.y === platform.top &&
    platform.x0 < g.player.x && g.player.x < platform.x1;
  if (!onPlatform()) {
    for (const input of planCrossing(g.screen, g.player, 1)) {
      tick(g, input);
      if (onPlatform() && Math.abs(g.player.vx) < .1) break;
    }
  }
  assert(onPlatform(), `${g.screen.id}: could not reach platform at x=${platform.x0}`);
}

test('the Rhine has five registered screens, paired trail signs and a final palisade and flag', () => {
  assert.deepEqual(rhine.screens, Array.from({ length: 5 }, (_, i) => `rhine-${i + 1}`));
  assert.deepEqual(rhine.edges, {
    left: 'wall', right: 'wall',
  });
  for (const [i, id] of rhine.screens.entries()) {
    const screen = screenAt(rhine, i);
    assert.equal(screen.background.image, `./assets/${id}.webp`);
    accessSync(new URL(screen.background.image, new URL('../docs/', import.meta.url)));
    assert.deepEqual(screen.doors.map(door => door.id),
      i === 0 ? ['gaul-trail', 'treverorum-return'] : i === 4 ? ['roman-deserter', 'rhine-landing'] : [], id);
    assert.equal(screen.hearts.length, i === 2 ? 1 : 0, id);
    assert.equal(!!screen.flag, i === 4, id);
  }
  const last = screenAt(rhine, 4);
  const landing = last.doors.find(door => door.id === 'rhine-landing');
  assert(landing.kind === 'sign' && !landing.embedded);
  assert(last.flag.x < last.bounds.right && last.bounds.right < W);
  for (const [from, index, id, to, entry] of [
    [gaul, 5, 'rhine-trail', rhine, 'gaul-trail'],
    [rhine, 0, 'gaul-trail', gaul, 'rhine-trail'],
  ]) {
    const screen = screenAt(from, index);
    const door = screen.doors.find(door => door.id === id);
    assert(door);
    assert.equal(door.kind, 'sign');
    assert.deepEqual(door.target, { level: to.id, entry });
    assert.deepEqual(from.entries[id], { screen: index, ...besideDoor(screen, door, door.x) });
  }

  const g = createGame();
  startGame(g);
  const { flag } = screenAt(gaul, 5);
  assert(goToLevel(g, gaul.id, { screen: 5, x: flag.x - 24, y: flag.y, facing: 'right' }));
  assert.equal(nearbyHoldTarget(g), flag, 'the sign leaves the west approach to the Gaul flag clear');
});

test('all 15 Rhine coins can be reached, award points and stay collected on re-entry', () => {
  const g = createGame();
  startGame(g);
  for (const i of rhine.screens.keys()) {
    const screen = screenAt(rhine, i);
    assert.equal(screen.coins.length, 3);
    for (const slot of screen.coins.keys()) {
      enter(g, i);
      peaceful(g);
      const coin = g.coins[slot];
      const platform = screen.solids.find(s => s.x0 < coin.x && coin.x < s.x1);
      assert(platform);
      reachPlatform(g, platform);
      for (let frame = 0; coin.alive && frame < 2 / STEP; frame++) {
        tick(g, { moveX: Math.sign(coin.x - g.player.x) });
      }
      assert.equal(coin.alive, false, `${screen.id}: could not collect coin at x=${coin.x}`);
    }
    enter(g, i, 'right');
    assert(g.coins.every(coin => !coin.alive), `${screen.id}: coins respawned`);
  }
  assert.deepEqual([g.coinCount, g.score], [15, 375]);
});

test('the Rhine heart requires a jump from the temple dais and stays collected', () => {
  const g = createGame();
  startGame(g);
  enter(g, 2);
  peaceful(g);
  g.lives = 2;
  const [heart] = g.hearts;
  const dais = g.screen.solids.find(s => s.x0 < heart.x && heart.x < s.x1);
  reachPlatform(g, dais);
  for (let frame = 0; frame < 1 / STEP; frame++) {
    const offset = (heart.x - g.player.x) / 55;
    tick(g, { moveX: Math.max(-1, Math.min(1, offset)) });
  }
  assert(g.player.onGround && Math.abs(heart.x - g.player.x) < 5);
  assert.equal(g.lives, 2);
  tick(g, { jumpHeld: true });
  for (let frame = 0; frame < 1 / STEP; frame++) tick(g);
  assert.equal(g.lives, 3);
  assert(Number.isFinite(heart.collectedAt));
  enter(g, 2, 'right');
  assert.deepEqual(g.hearts, []);
});

test('every Rhine patrol can spawn on ground clear of players, respawns and doors', t => {
  let seed = 53;
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const g = createGame();
  startGame(g);
  const slime = 'slime', guard = 'rhine-bot';
  const rosters = [[slime], [slime, slime], [slime, guard], [guard, guard], [slime, guard]];
  for (const [i, roster] of rosters.entries()) {
    const screen = screenAt(rhine, i);
    const { lanes, max, fixedRoster } = screen.enemies;
    assert.deepEqual(lanes.map(entry => entry.tier), roster, screen.id);
    assert.equal(max, roster.length, screen.id);
    assert(fixedRoster, screen.id);
    const spawned = new Set();
    for (const side of ['left', 'right']) {
      enter(g, i, side);
      const seen = new Set();
      for (let frame = 0; frame < 15 / STEP; frame++) {
        for (const [slot, enemy] of g.enemies.entries()) {
          if (!enemy.alive) continue;
          const { lane, tier, patrol: [left, right] } = lanes[slot];
          const { width } = ENEMY_TIERS[tier];
          assert.equal(enemy.tier, tier, screen.id);
          assert.equal(enemy.lane, screen.solids[lane], screen.id);
          assert.equal(enemy.lane.bottom, undefined, screen.id);
          assert.equal(enemy.y, enemy.lane.top, screen.id);
          assert(left >= enemy.lane.x0 && right <= enemy.lane.x1, screen.id);
          assert(enemy.x - width / 2 >= left - .001 && enemy.x + width / 2 <= right + .001, screen.id);
          for (const door of screen.doors) {
            assert(Math.abs(enemy.x - door.x) >= (door.w + width) / 2, screen.id);
          }
          if (seen.has(slot)) continue;
          assert(Math.hypot(enemy.x - g.player.x, enemy.y - g.player.y) > 230, screen.id);
          assert(Math.hypot(enemy.x - g.respawn.x, enemy.y - g.respawn.y) > (frame ? 100 : 230), screen.id);
          seen.add(slot);
          spawned.add(slot);
        }
        tick(g);
      }
    }
    assert.equal(spawned.size, max, `${screen.id}: missing patrol slot`);
  }
});
