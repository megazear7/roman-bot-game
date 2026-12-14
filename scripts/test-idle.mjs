import assert from 'node:assert/strict';
import M from '../docs/js/asset-manifest.js';
import { createGame, goToLevel, startGame, travelEdge, update } from '../docs/js/game.js';
import { createInput } from '../docs/js/input.js';
import { STEP } from '../docs/js/world.js';

function quietGame(ready = true) {
  const game = createGame();
  startGame(game);
  game.enemies.length = 0;
  game.spawnTimer = Infinity;
  game.coins.length = 0;
  game.playerIdle.ready = ready;
  return game;
}

function step(game, controls = {}) {
  update(game, STEP, { moveX: 0, ...controls });
}

function advance(game, seconds, betweenTicks = () => {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    step(game);
    betweenTicks();
  }
}

function playingGame() {
  const game = quietGame();
  advance(game, 3.3);
  assert(game.playerIdle.frame >= 0, 'a motion frame should be playing');
  return game;
}

function finishClip(game) {
  const idle = game.playerIdle;
  const ticks = Math.ceil(M.idleAnimations[idle.last].duration / STEP) + 1;
  for (let i = 0; i < ticks && idle.elapsed !== null; i++) step(game);
  assert.equal(idle.elapsed, null, 'the clip finishes within its duration');
}

const random = Math.random;
try {
  Math.random = () => 0;

  const game = quietGame();
  const idle = game.playerIdle;
  advance(game, 3 - STEP, () => assert.equal(idle.elapsed, null));
  advance(game, 3 * STEP);
  assert.equal(idle.last, 0);
  assert(idle.elapsed !== null);
  assert.equal(idle.frame, -1, 'start on the neutral pose');
  advance(game, 1);
  assert(idle.frame >= 0 && idle.frame < M.idleAnimations[0].count);
  finishClip(game);
  assert.equal(idle.frame, -1, 'return to the neutral pose after one playback');
  assert.equal(idle.delay, 3);
  advance(game, 3 - STEP, () => assert.equal(idle.elapsed, null));
  advance(game, 3 * STEP);
  assert.equal(idle.last, 1, 'exclude the previous choice even when the random roll repeats');

  Math.random = () => 0.999;
  const slow = quietGame();
  advance(slow, 4.9, () => assert.equal(slow.playerIdle.elapsed, null));
  advance(slow, 0.2);
  assert.equal(slow.playerIdle.last, 3, 'the fourth clip is eligible');
  finishClip(slow);
  advance(slow, 6.9, () => assert.equal(slow.playerIdle.elapsed, null));
  advance(slow, 0.2);
  assert.equal(slow.playerIdle.last, 2, 'the third clip is eligible after the fourth');

  Math.random = () => 0;
  const loading = quietGame(false);
  advance(loading, 6, () => assert.equal(loading.playerIdle.elapsed, null));
  loading.playerIdle.ready = true;
  step(loading);
  assert.notEqual(loading.playerIdle.elapsed, null);

  for (const controls of [{ moveX: 1 }, { jumpHeld: true }, { attack: true }, { doorHeld: true }]) {
    const moving = playingGame();
    step(moving, controls);
    assert.equal(moving.playerIdle.elapsed, null);
    assert.equal(moving.playerIdle.frame, -1);
  }

  const keyboard = new EventTarget();
  globalThis.addEventListener = keyboard.addEventListener.bind(keyboard);
  globalThis.matchMedia = () => ({ matches: false });
  const controlled = playingGame();
  const canvas = new EventTarget();
  const input = createInput(canvas, controlled, {});
  input.state.enabled = true;
  for (const code of ['KeyA', 'KeyD']) {
    keyboard.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  }
  assert.equal(controlled.playerIdle.elapsed, null, 'keydown cancels between simulation steps');
  for (let i = 0; i < 6 / STEP; i++) {
    input.poll();
    assert.equal(input.state.moveX, 0);
    update(controlled, STEP, input.state);
    assert.equal(controlled.playerIdle.elapsed, null, 'opposing controls still count as input');
  }
  input.reset();
  advance(controlled, 3.3);
  assert.equal(controlled.playerIdle.last, 1, 'an interrupted clip is still excluded next time');
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { clientX: 0, clientY: 0, pointerId: 1 }));
  assert.equal(controlled.playerIdle.frame, -1, 'touching the centered joystick cancels before motion');
  input.poll();
  assert.equal(input.state.moveX, 0);
  assert.equal(input.state.active, true);

  const sliding = playingGame();
  assert(travelEdge(sliding, 'right'));
  assert.equal(sliding.playerIdle.elapsed, null);
  const traveling = playingGame();
  assert(goToLevel(traveling, 'docks', 'east'));
  assert.equal(traveling.playerIdle.elapsed, null);

  Object.defineProperty(globalThis, 'navigator', { value: {} });
  const dying = playingGame();
  dying.lives = 1;
  dying.player.y = 700;
  step(dying);
  assert.equal(dying.player.dead, true);
  assert.equal(dying.playerIdle.frame, -1);
  advance(dying, 4);
  assert.equal(dying.state, 'over');
  assert.equal(dying.playerIdle.elapsed, null);
} finally {
  Math.random = random;
}

console.log('PASS idle delays, one-shot playback, all four choices, no repeats, loading, and cancellation on input, travel and death');
