import assert from 'node:assert/strict';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import { DEFAULT_ENEMY_TIER, ENEMY_TIERS, ENEMY_W, ENEMY_H, enemySpawn } from '../docs/js/enemy-tiers.js';
import { ATTACK, PLAYER_H, createGame, goToLevel, startGame, update } from '../docs/js/game.js';
import { render } from '../docs/js/render.js';
import { LEVELS, screenAt } from '../docs/js/screens.js';
import { STEP } from '../docs/js/world.js';

const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });

function startOnLane(t, entry, roll = 0.95) {
  const g = createGame();
  const screen = g.screen;
  const { enemies } = screen;
  screen.enemies = { max: 1, lanes: [entry] };
  t.after(() => { screen.enemies = enemies; });
  const random = t.mock.method(Math, 'random', () => roll);
  startGame(g);
  g.coins = [];
  return { g, e: g.enemies[0], p: g.player, random };
}

function combat(t, tier) {
  const scene = startOnLane(t, { lane: 0, tier });
  const { e, p } = scene;
  assert(e.alive);
  Object.assign(e, { x: 285, speed: 0, spawnT: 1 });
  Object.assign(p, { x: e.x - 60, invuln: 0 });
  return scene;
}

function swing(g) {
  tick(g, { attack: true });
  for (let i = 0; i < 50; i++) tick(g);
}

function renderedEnemy(g, sprite) {
  const sheet = {};
  let facing, drawn;
  const ctx = new Proxy({
    canvas: { width: 1024, height: 576 },
    createRadialGradient() { return { addColorStop() {} }; },
    scale(x) { facing = x; },
    drawImage(image, ...args) {
      if (image !== sheet) return;
      drawn = { facing, frameX: args[0], height: args[7] * sprite.bodyH / sprite.h };
    },
  }, { get: (target, name) => target[name] ?? (() => {}) });
  const view = { scale: 1, dpr: 1, ox: 0, oy: 0, vw: 1024, vh: 576, safe: { top: 0, left: 0, right: 0 } };
  render(ctx, g, { [sprite.src]: sheet }, view, { joy: {} });
  return drawn;
}

test('tier stats and defaults keep every surface spawn a slime', () => {
  assert.equal(DEFAULT_ENEMY_TIER, 'slime');
  const stats = ['slime', 'skeleton', 'skeleton-elite'].map(id => {
    const tier = ENEMY_TIERS[id];
    assert(tier.sprite && tier.hitFlash.duration > 0 && tier.hitFlash.color);
    return [tier.id, tier.speed, tier.hp, tier.contactDamage, tier.chaseRange, tier.chaseMultiplier, tier.score];
  });
  assert.deepEqual(stats, [
    ['slime', [38, 70], 1, 1, 0, 1, 10],
    ['skeleton', [75, 95], 2, 1, 160, 1.25, 20],
    ['skeleton-elite', [100, 125], 3, 2, 260, 1.5, 35],
  ]);
  assert.deepEqual(enemySpawn({ lane: 0 }), { lane: 0, tier: 'slime' });
  for (const level of [LEVELS.rome, LEVELS.fields, LEVELS.docks]) {
    for (const [index] of level.screens.entries()) {
      for (const entry of screenAt(level, index).enemies.lanes) assert.equal(enemySpawn(entry).tier, 'slime');
    }
  }
});

test('dungeon rooms spawn their configured skeleton tiers with separate animated sheets', t => {
  t.mock.method(Math, 'random', () => 0.5);
  const g = createGame();
  startGame(g);
  for (const [screen, tier] of [[0, 'skeleton'], [4, 'skeleton-elite']]) {
    const sc = screenAt(LEVELS.dungeon, screen);
    assert(goToLevel(g, 'dungeon', { screen, ...sc.respawn.left }));
    const e = g.enemies.find(enemy => enemy.alive);
    assert.equal(e?.tier, tier);
    assert(Math.hypot(e.x - g.player.x, e.y - g.player.y) > 230);
  }
  for (const [tier, name] of [['skeleton', 'skeleton-2hp'], ['skeleton-elite', 'skeleton-3hp']]) {
    const { sprite } = ENEMY_TIERS[tier];
    assert.equal(sprite.kind, 'sheet');
    assert.equal(sprite.src, `./assets/${name}.webp`);
    assert.equal(sprite.facing, -1);
    assert.equal(sprite.bodyH, M.idle.bodyH);
    assert(sprite.count > 1 && sprite.fps > 0);
    assert(sprite.anchorY > sprite.bodyH && sprite.anchorY < sprite.h);
  }
});

test('an untyped spawn patrols at slime speed and turns at the lane edge', t => {
  const { g, e, p } = startOnLane(t, 0);
  assert.equal(e.tier, 'slime');
  assert.equal(e.hp, 1);
  assert.equal(e.speed, 38 + 0.95 * (70 - 38));
  p.x = 300;
  e.dir = 1;
  e.x = e.max - 2 * e.speed * STEP;
  const before = e.x;
  tick(g);
  assert.equal(e.x, before + e.speed * STEP);
  tick(g);
  tick(g);
  assert.equal(e.x, e.max);
  assert.equal(e.dir, -1);
});

test('typed spawns keep their distance and chase inside their lane', t => {
  const { g, e, p, random } = startOnLane(t, { lane: 0, tier: 'skeleton' }, 0);
  assert.equal(e.alive, false);
  random.mock.mockImplementation(() => 0.95);
  g.spawnTimer = 0;
  tick(g);
  assert(e.alive);
  assert.equal(e.tier, 'skeleton');
  assert.equal(e.hp, 2);
  assert.equal(e.speed, 94);
  assert(Math.hypot(e.x - p.x, e.y - p.y) > 230);

  const before = e.x;
  e.dir = 1;
  p.x = e.x - 100;
  tick(g);
  assert.equal(e.dir, -1);
  assert.equal(e.x, before - e.speed * 1.25 * STEP);
  Object.assign(e, { x: e.max - 0.1, dir: -1 });
  p.x = e.max + 10;
  tick(g);
  assert.equal(e.x, e.max);
});

test('Alpine frost bots patrol faster than slimes, bob and face both directions', t => {
  t.mock.method(Math, 'random', () => 0.5);
  const g = createGame();
  startGame(g);
  assert(goToLevel(g, 'alps', 'west'));
  const e = g.enemies.find(enemy => enemy.alive);
  assert.equal(e?.tier, 'frost-bot');
  assert.equal(e.hp, 3);
  assert.equal(e.speed, 66);
  const { speed, sprite } = ENEMY_TIERS[e.tier];
  assert.deepEqual(speed, ENEMY_TIERS.slime.speed.map(value => value + 12));
  assert.equal(sprite.src, './assets/frost-bot.webp');
  assert.equal(sprite.facing, 1);
  g.enemies = [e];
  e.spawnedAt = g.time - 0.4;
  const before = e.x;
  tick(g);
  assert.equal(e.x, before + e.speed * STEP);
  const right = renderedEnemy(g, sprite);
  assert.equal(right.facing, 1);
  assert(Math.abs(right.height - PLAYER_H) < 1e-9);

  e.x = e.max;
  g.time += 1 / sprite.fps;
  tick(g);
  assert.equal(e.dir, -1);
  const left = renderedEnemy(g, sprite);
  assert.equal(left.facing, -1);
  assert.notEqual(left.frameX, right.frameX);
  tick(g);
  assert.equal(e.x, e.max - e.speed * STEP);
});

for (const tier of ['skeleton', 'skeleton-elite']) {
  test(`${tier} draws and collides at two thirds of its former size`, t => {
    const { g, e, p } = combat(t, tier);
    const { width, height, sprite } = ENEMY_TIERS[tier];
    assert.equal(width, ENEMY_W * (2 / 3));
    assert.equal(height, ENEMY_H * (2 / 3));
    assert.equal(e.min, width / 2);
    assert.equal(e.max, g.screen.solids[0].x1 - width / 2);
    e.spawnedAt = g.time - 1;
    assert(Math.abs(renderedEnemy(g, sprite).height - PLAYER_H * (2 / 3)) < 1e-9);

    // 37 px was inside the old contact range of 41 px.
    p.x = e.x - 37;
    tick(g);
    assert.equal(g.lives, 3);
    p.x = e.x - 32;
    tick(g);
    assert.equal(g.lives, 3 - ENEMY_TIERS[tier].contactDamage);
  });
}

for (const [tier, hits, score] of [['skeleton', 2, 20], ['skeleton-elite', 3, 35], ['frost-bot', 3, 30]]) {
  test(`${tier} takes ${hits} separate sword swings and scores once`, t => {
    const { g, e, p } = combat(t, tier);
    for (let remaining = hits - 1; remaining >= 0; remaining--) {
      swing(g);
      assert.equal(e.hp, remaining);
      assert.equal(e.alive, remaining > 0);
      assert.equal(g.score, remaining > 0 ? 0 : score);
    }
    assert.deepEqual(g.texts.filter(text => text.life > 0).map(text => text.text), [`+${score}`]);
    swing(g);
    assert.equal(g.score, score);

    p.x = 90;
    g.spawnTimer = 0;
    tick(g);
    assert(e.alive);
    assert.equal(e.tier, tier);
    assert.equal(e.hp, hits);
    assert.equal(e.flashUntil, 0);
  });
}

test('a stomp bounces, flashes and costs one HP even during a sword swing', t => {
  const { g, e, p } = combat(t, 'skeleton');
  const top = e.y - ENEMY_TIERS.skeleton.height;
  tick(g, { attack: true });
  while (p.attackT + STEP < ATTACK.hitFrom) tick(g);
  Object.assign(p, { x: e.x, y: top - 1, vy: 300, onGround: false });
  tick(g);
  assert(e.alive);
  assert.equal(e.hp, 1);
  assert.equal(e.flashUntil, g.time + ENEMY_TIERS.skeleton.hitFlash.duration);
  assert.equal(p.y, top);
  assert(p.vy < 0);
  assert.equal(p.onGround, false);
  assert.equal(g.lives, 3);
  assert.equal(g.score, 0);
  tick(g);
  assert(p.y < top);
  assert.equal(e.hp, 1);

  Object.assign(p, { y: top - 1, vy: 300 });
  tick(g);
  assert.equal(e.alive, false);
  assert.equal(g.score, 20);
  assert(p.vy < 0);
});

test('elite contact damage animates both lost hearts and clamps at zero', t => {
  const { g, e, p } = combat(t, 'skeleton-elite');
  p.x = e.x - 30;
  tick(g);
  assert.equal(g.lives, 1);
  assert.deepEqual(g.heartFx.slice(1), [0, 0]);
  assert(p.invuln > 0);
  tick(g);
  assert.equal(g.lives, 1);
  Object.assign(p, { x: e.x - 30, y: e.y, invuln: 0 });
  tick(g);
  assert.equal(g.lives, 0);
  assert.equal(g.heartFx[0], 0);
  assert(p.dead);
});
