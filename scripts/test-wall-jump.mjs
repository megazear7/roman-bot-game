import assert from 'node:assert/strict';
import test from 'node:test';
import { sfx } from '../docs/js/audio.js';
import { createGame, startGame, update } from '../docs/js/game.js';
import { createInput } from '../docs/js/input.js';
import { GRAVITY, JUMP_V, RUN_SPEED, STEP } from '../docs/js/world.js';

const tick = (g, controls) => update(g, STEP, { moveX: 0, ...controls });

function scene(player) {
  const g = createGame();
  startGame(g);
  g.screen = {
    ...g.screen,
    solids: [{ x0: 0, x1: 300, top: 500 }, { x0: 300, x1: 724, top: 200 }, { x0: 724, x1: 1024, top: 500 }],
    enemies: { max: 0, lanes: [] },
  };
  g.enemies = [];
  g.stars = [];
  Object.assign(g.player, { x: 270, y: 470, onGround: false, vy: 30, ...player });
  return g;
}

test('reversing the arrow keys or joystick pushes off either wall with a higher jump', t => {
  const jumps = t.mock.method(sfx, 'jump');
  for (const control of ['keyboard', 'joystick']) {
    for (const dir of [-1, 1]) {
      const x = dir < 0 ? 270 : 754;
      const g = scene({ x: x + dir, vx: -dir * RUN_SPEED });
      const p = g.player;
      const win = new EventTarget();
      const canvas = new EventTarget();
      globalThis.addEventListener = win.addEventListener.bind(win);
      globalThis.matchMedia = () => ({ matches: false });
      const input = createInput(canvas, g, { scale: 1, ox: 0, oy: 0 });
      input.state.enabled = true;
      input.layout(1024, 576);

      const key = (type, direction) => win.dispatchEvent(Object.assign(new Event(type), {
        code: direction < 0 ? 'ArrowLeft' : 'ArrowRight',
      }));
      const { cx, cy, max } = input.state.joy;
      const pointer = (type, direction) => canvas.dispatchEvent(Object.assign(new Event(type), {
        pointerId: 1, clientX: cx + direction * max / 2, clientY: cy, pointerType: 'touch',
      }));
      const frame = () => {
        input.poll();
        update(g, STEP, input.state);
      };

      if (control === 'keyboard') key('keydown', -dir);
      else pointer('pointerdown', -dir);
      frame();
      assert.equal(p.x, x);
      assert(p.vy > 0);
      if (control === 'keyboard') {
        key('keyup', -dir);
        key('keydown', dir);
      } else {
        pointer('pointermove', dir);
      }
      frame();
      assert.equal(input.state.jumpHeld, false);
      assert.equal(p.dir, dir);
      assert.equal(p.vx, dir * RUN_SPEED);
      assert((p.x - x) * dir > 0);
      assert(p.vy < -JUMP_V + GRAVITY * STEP);
    }
  }
  assert.equal(jumps.mock.callCount(), 4);
});

test('returning to the same face midair cannot refresh the jump, but landing does', t => {
  const jumps = t.mock.method(sfx, 'jump');
  const g = scene();
  const p = g.player;
  tick(g, { moveX: -1 });
  for (let i = 0; i < 60 && p.x !== 270; i++) tick(g, { moveX: 1 });
  assert.equal(p.x, 270);
  assert.equal(p.onGround, false);
  const vy = p.vy;
  tick(g, { moveX: -1 });
  assert.equal(p.vy, vy + GRAVITY * STEP);
  assert.equal(jumps.mock.callCount(), 1);

  for (let i = 0; i < 120 && !p.onGround; i++) tick(g, { moveX: 1 });
  assert.equal(p.onGround, true);
  assert.equal(p.x, 270);
  tick(g, { jumpHeld: true });
  assert.equal(p.vy, -JUMP_V + GRAVITY * STEP);
  tick(g, { moveX: -1 });
  assert(p.vy < -JUMP_V + GRAVITY * STEP);
  assert.equal(jumps.mock.callCount(), 3);
});

test('ground movement, screen bounds, empty air and stun offer no wall jump', t => {
  const jumps = t.mock.method(sfx, 'jump');
  const walking = scene({ onGround: true, y: 500, vy: 0 });
  tick(walking, { moveX: -1 });
  assert.equal(walking.player.onGround, true);
  assert.equal(walking.player.x, 270 - RUN_SPEED * 16 * STEP ** 2);

  for (const [player, moveX] of [
    [{ x: 30 }, 1],
    [{ x: 265 }, -1],
    [{ y: 200 }, -1],
    [{ stun: 0.2 }, -1],
    [{}, 0],
  ]) {
    const g = scene(player);
    tick(g, { moveX });
    assert(g.player.vy > 0);
  }
  assert.equal(jumps.mock.callCount(), 0);
});
