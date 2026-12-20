import assert from 'node:assert/strict';
import { accessSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import { DEFAULT_ENEMY_TIER, ENEMY_TIERS, ENEMY_W, ENEMY_H, enemyDamageState, enemySpawn } from '../docs/js/enemy-tiers.js';
import { ATTACK, PLAYER_H, WOUNDED_DURATION, captureProgress, createGame, goToLevel, restoreProgress, startGame, update } from '../docs/js/game.js';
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
  let facing, drawn, cracks = false;
  const ctx = new Proxy({
    canvas: { width: 1024, height: 576 },
    measureText(text) { return { width: text.length * 10 }; },
    createRadialGradient() { return { addColorStop() {} }; },
    scale(x) { facing = x; },
    stroke() { if (this.strokeStyle === '#421e2d') cracks = true; },
    drawImage(image, ...args) {
      if (image !== sheet) return;
      drawn = { facing, frameX: args[0], y: args[1], width: args[2],
        height: sprite.kind === 'image' ? args[3] : args[7] * sprite.bodyH / sprite.h };
    },
  }, { get: (target, name) => target[name] ?? (() => {}) });
  const view = { scale: 1, dpr: 1, ox: 0, oy: 0, vw: 1024, vh: 576, safe: { top: 0, left: 0, right: 0 } };
  render(ctx, g, { [sprite.src]: sheet }, view, { joy: {} });
  return drawn && { ...drawn, cracks };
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
    ['skeleton-elite', [100, 125], 3, 1, 260, 1.5, 35],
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

for (const [id, name, hits, score] of [
  ['skeleton', 'skeleton-2hp', 2, 20],
  ['skeleton-elite', 'skeleton-3hp', 3, 35],
  ['frost-bot', 'frost-bot', 3, 30],
]) {
  test(`${id} selects its wounded sheets with the intact scale, bob, and facing`, t => {
    const { g, e } = combat(t, id);
    const tier = ENEMY_TIERS[id];
    const intact = tier.sprite;
    assert.equal(tier.damageSprites.length, hits - 1);
    assert.equal(enemyDamageState(tier, e), null);
    for (let hitsTaken = 1; hitsTaken < hits; hitsTaken++) {
      e.hp--;
      const damage = enemyDamageState(tier, e);
      assert.equal(damage.hitsTaken, hitsTaken);
      const { sprite } = damage;
      assert.equal(sprite.src, `./assets/${name}-dmg${hitsTaken}.webp`);
      accessSync(new URL(sprite.src, new URL('../docs/', import.meta.url)));
      for (const field of ['bodyH', 'count', 'fps', 'facing']) assert.equal(sprite[field], intact[field]);
      // Without decoded damage art the intact sheet remains visible under the overlay.
      e.spawnedAt = g.time - .5;
      const base = renderedEnemy(g, intact);
      assert(base?.cracks);
      for (const dir of [-1, 1]) {
        e.dir = dir;
        const damaged = renderedEnemy(g, sprite);
        assert.equal(damaged.facing, dir * intact.facing);
        assert.equal(damaged.frameX, 4 * sprite.cellW + sprite.pad);
        assert(Math.abs(damaged.height - base.height) < 1e-9);
        assert.equal(damaged.cracks, false);
      }
    }
    assert.equal(enemyDamageState(tier, { ...e, hp: 0 }), null);
    assert.equal(enemyDamageState(tier, { ...e, alive: false }), null);
  });

  test(`${id} takes ${hits} separate sword swings and scores once`, t => {
    const { g, e, p } = combat(t, id);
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
    assert.equal(e.tier, id);
    assert.equal(e.hp, hits);
    assert.equal(e.flashUntil, 0);
    assert.equal(e.woundedUntil, 0);
  });
}

test('missing damage art selects an overlay for each surviving hit', () => {
  const tier = { hp: 4, damageSprites: [ENEMY_TIERS.skeleton.damageSprites[0]] };
  assert.equal(enemyDamageState(tier, { alive: true }), null);
  for (const hp of [2, 1]) {
    assert.deepEqual(enemyDamageState(tier, { alive: true, hp }), { hitsTaken: 4 - hp, sprite: null });
  }
  const noArt = { hp: 2 };
  assert.deepEqual(enemyDamageState(noArt, { alive: true, hp: 1 }), { hitsTaken: 1, sprite: null });
  assert.equal(enemyDamageState(noArt, { alive: false, hp: 1 }), null);
});

test('a scarab scuttles, faces both ways and uses the aligned wounded sprite after the first hit', t => {
  const { g, e, p } = combat(t, 'scarab-bot');
  const tier = ENEMY_TIERS['scarab-bot'];
  assert(e.hp === 2 && tier.speed[0] > ENEMY_TIERS.slime.speed[1]);
  e.spawnedAt = g.time - 1;
  for (const dir of [-1, 1]) {
    e.dir = dir;
    const drawn = renderedEnemy(g, tier.sprite);
    assert.equal(drawn.facing, dir);
    assert.equal(drawn.height, tier.height);
    assert.equal(drawn.cracks, false);
  }

  const before = e.x;
  tick(g, { attack: true });
  while (e.hp === 2 && p.attackT < ATTACK.hitTo) tick(g);
  assert.equal(e.hp, 1);
  assert.equal(e.woundedUntil, g.time + WOUNDED_DURATION);
  const damage = enemyDamageState(tier, e);
  assert.equal(damage.hitsTaken, 1);
  assert.equal(damage.sprite.src, './assets/scarab-bot-dmg1.webp');
  accessSync(new URL(damage.sprite.src, new URL('../docs/', import.meta.url)));
  const intact = renderedEnemy(g, tier.sprite);
  assert.deepEqual(renderedEnemy(g, damage.sprite), { ...intact, cracks: false });
  assert(renderedEnemy(g, tier.sprite).cracks);
  tick(g);
  assert(e.x > before);
  while (p.cooldown > 0) tick(g);
  swing(g);
  assert.equal(e.alive, false);
  assert.equal(g.score, tier.score);
});

test('mummy hits keep the pose registered while selecting both wound stages', t => {
  const { g, e } = combat(t, 'mummy-bot-elite');
  const tier = ENEMY_TIERS[e.tier];
  e.spawnedAt = g.time - 1;
  const intact = renderedEnemy(g, tier.sprite);
  for (const hits of [1, 2]) {
    swing(g);
    const damage = enemyDamageState(tier, e);
    assert.equal(damage.hitsTaken, hits);
    assert.equal(damage.sprite.src, `./assets/mummy-bot-dmg${hits}.webp`);
    accessSync(new URL(damage.sprite.src, new URL('../docs/', import.meta.url)));
    const pose = renderedEnemy(g, damage.sprite);
    assert.equal(pose.facing, e.dir * tier.sprite.facing);
    assert.equal(pose.cracks, false);
    assert(Math.abs(pose.height * damage.sprite.bodyH / damage.sprite.h - intact.height) < 1e-9);
    assert(Math.abs(pose.y + damage.sprite.anchorY * intact.height / damage.sprite.bodyH) < 1e-9);
  }
  swing(g);
  assert.equal(e.alive, false);
  assert.equal(g.score, 35);
});

test('a Rhine bot shows a crack after a hit without a replacement image', t => {
  const { g, e } = combat(t, 'rhine-bot');
  const tier = ENEMY_TIERS[e.tier];
  e.spawnedAt = g.time - 1;
  assert.equal(tier.sprite.src, './assets/rhine-bot.webp');
  accessSync(new URL(tier.sprite.src, new URL('../docs/', import.meta.url)));
  assert.equal(renderedEnemy(g, tier.sprite).cracks, false);
  swing(g);
  assert.deepEqual(enemyDamageState(tier, e), { hitsTaken: 1, sprite: null });
  assert(renderedEnemy(g, tier.sprite).cracks);
});

test('older fixed-roster saves keep enemy wounds and defeated slots through the art swap', () => {
  const g = createGame({ legacy: false });
  startGame(g);
  for (const [level, index, legacy, replacement] of [
    [LEVELS.rhine, 2, 'skeleton', 'rhine-bot'],
    [LEVELS['pyramid-d1'], 0, 'skeleton', 'mummy-bot'],
    [LEVELS['pyramid-d3'], 0, 'skeleton-elite', 'mummy-bot-elite'],
  ]) {
    const screen = screenAt(level, index);
    assert(goToLevel(g, level.id, { screen: index, ...screen.respawn.left }));
    const slot = screen.enemies.lanes.findIndex(entry => entry.tier === replacement);
    const { lane, patrol: [left, right] } = screen.enemies.lanes[slot];
    const y = screen.solids[lane].top;
    const saved = captureProgress(g);
    saved.enemies.fill(null);
    const enemy = { tier: legacy, hp: 1, min: left + 18, max: right - 18, x: (left + right) / 2,
      y, lane, dir: -1, speed: 80, phase: 1, spawnT: 1 };
    saved.enemies[slot] = enemy;
    restoreProgress(g, saved);
    assert.deepEqual(captureProgress(g).enemies,
      saved.enemies.map(item => item && { ...item, tier: replacement }));
  }
});

test('a stomp during sword windup consumes the swing hit on that enemy', t => {
  const { g, e, p } = combat(t, 'skeleton-elite');
  const top = e.y - ENEMY_TIERS['skeleton-elite'].height;
  Object.assign(p, { x: e.x - 12, y: top - 1, vy: 300, onGround: false });
  tick(g, { attack: true });
  assert(p.attackT < ATTACK.hitFrom);
  assert.equal(e.hp, 2);
  Object.assign(p, { x: e.x - 60, y: e.y, vy: 0, onGround: true });
  while (p.attackT <= ATTACK.hitTo) tick(g);
  assert.equal(e.hp, 2);
});

for (const [id, dir, edge, shape] of [
  ['skeleton', 1, 'max', 'bone'],
  ['frost-bot', -1, 'min', 'ice'],
]) {
  test(`${id} recoils safely to its ${edge} patrol bound and sheds ${shape} chips`, t => {
    const { g, e, p } = combat(t, id);
    e.x = e[edge] - dir * 5;
    const before = e.x;
    Object.assign(p, { x: e.x - dir * 60, dir, invuln: 1 });
    tick(g, { attack: true });
    while (e.hp === ENEMY_TIERS[id].hp && p.attackT < ATTACK.hitTo) tick(g);
    assert.equal(e.hp, ENEMY_TIERS[id].hp - 1);
    assert.equal(e.woundedUntil, g.time + WOUNDED_DURATION);
    assert.equal(g.particles.filter(pt => pt.life > 0 && pt.shape === shape).length, 6);
    tick(g);
    assert.equal(Math.sign(e.x - before), dir);
    while (g.time < e.woundedUntil) {
      tick(g);
      assert(e.x >= e.min && e.x <= e.max);
    }
    assert.equal(e.x, e[edge]);
    assert.equal(e.y, e.lane.top);
    assert(g.particles.every(pt => pt.life <= 0));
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

test('elite contact takes one heart, respects invulnerability and breaks a shield first', t => {
  const { g, e, p } = combat(t, 'skeleton-elite');
  p.x = e.x - 30;
  tick(g);
  assert.equal(g.lives, 2);
  assert.equal(g.heartFx[2], 0);
  assert(p.invuln > 0);
  tick(g);
  assert.equal(g.lives, 2);
  g.inventory.add('armor');
  g.shield = true;
  for (const shield of [true, false]) {
    Object.assign(p, { x: e.x - 30, y: e.y, invuln: 0 });
    tick(g);
    assert.equal(g.lives, 1);
    assert.equal(g.shield, shield);
  }
  Object.assign(p, { x: e.x - 30, y: e.y, invuln: 0 });
  tick(g);
  assert.equal(g.lives, 0);
  assert.equal(g.heartFx[0], 0);
  assert(p.dead);
});
