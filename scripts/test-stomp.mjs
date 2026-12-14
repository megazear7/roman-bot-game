import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTACK, createGame, startGame, update } from '../docs/js/game.js';
import { sfx } from '../docs/js/audio.js';
import { JUMP_V, STEP } from '../docs/js/world.js';

const X = 275;
const FLOOR = 420;
const SLIME_TOP = FLOOR - 34;
const tick = (g, controls) => update(g, STEP, { moveX: 0, ...controls });

function scene(player, slime) {
  const g = createGame();
  startGame(g);
  const e = { alive: true, x: X, y: FLOOR, min: 23, max: 444, dir: 1, speed: 0, spawnT: 1, ...slime };
  g.enemies = [e];
  g.coins = [];
  Object.assign(g.player, { x: X, y: FLOOR, invuln: 0, onGround: false, ...player });
  return { g, e, p: g.player };
}

function assertPop(g, e, t) {
  t.mock.method(sfx, 'pop');
  return () => {
    assert.equal(e.alive, false);
    assert.equal(g.score, 10);
    assert.equal(g.lives, 3);
    assert.equal(g.particles.filter(pt => pt.life > 0).length, 30);
    assert.deepEqual(g.texts.filter(text => text.life > 0).map(text => text.text), ['+10']);
    assert.equal(sfx.pop.mock.callCount(), 1);
    assert(g.spawnTimer > 0);
  };
}

test('a jump onto a patrolling slime pops it and bounces without losing a heart', t => {
  const { g, e, p } = scene({ onGround: true }, { x: X + 50, dir: -1, speed: 70 });
  const checkPop = assertPop(g, e, t);
  tick(g, { jumpHeld: true });
  for (let i = 0; i < 120 && e.alive; i++) tick(g);
  checkPop();
  assert.equal(p.y, SLIME_TOP);
  assert(p.vy < 0 && p.vy > -JUMP_V);
  assert.equal(p.onGround, false);
  assert.equal(p.coyote, 0);
  tick(g);
  assert(p.y < SLIME_TOP);
});

test('a sword hit has the same defeat effects without bouncing', t => {
  const { g, e, p } = scene({ x: X - 60, onGround: true, attackT: ATTACK.hitFrom });
  const checkPop = assertPop(g, e, t);
  tick(g);
  checkPop();
  assert.equal(p.onGround, true);
  assert.equal(p.vy, 0);
});

test('a sword swing and stomp on the same tick pop the slime once', t => {
  const { g, e, p } = scene({ y: SLIME_TOP - 1, vy: 300, attackT: ATTACK.hitFrom });
  const checkPop = assertPop(g, e, t);
  tick(g);
  checkPop();
  assert(p.vy < 0);
});

test('walking into the side of a slime costs a heart', t => {
  const { g, e } = scene({ x: X - 40, onGround: true });
  t.mock.method(sfx, 'hurt');
  tick(g, { moveX: 1 });
  assert.equal(e.alive, true);
  assert.equal(g.score, 0);
  assert.equal(g.lives, 2);
  assert.equal(sfx.hurt.mock.callCount(), 1);
});

test('moving into the side after the feet cross the top still costs a heart', () => {
  const { g, e } = scene({ x: X + 42, y: SLIME_TOP - 0.5, vx: -270, vy: 1000 });
  tick(g, { moveX: -1 });
  assert.equal(e.alive, true);
  assert.equal(g.score, 0);
  assert.equal(g.lives, 2);
});

test('rising through the top does not count as landing', () => {
  const { g, e, p } = scene({ y: SLIME_TOP + 1, vy: -360 });
  tick(g);
  assert(p.y < SLIME_TOP);
  assert.equal(e.alive, true);
  assert.equal(g.score, 0);
  assert.equal(g.lives, 3);
});
