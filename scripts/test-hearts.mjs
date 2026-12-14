// Drive the production game loop without a browser.
import assert from 'node:assert/strict';
import { createGame, floatingHeartY, goToLevel, startGame, touchesHeart, travelDoor, travelEdge, update } from '../docs/js/game.js';
import { sfx } from '../docs/js/audio.js';
import { LEVELS, screenAt } from '../docs/js/screens.js';
import { STEP } from '../docs/js/world.js';

const KEY = 'romanBot.collectedHearts';
const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: key => saved.get(key) ?? null,
  setItem: (key, value) => saved.set(key, String(value)),
  removeItem: key => saved.delete(key),
} });
Object.defineProperty(globalThis, 'navigator', { value: {} });
let chimes = 0;
sfx.gainLife = () => { chimes++; };

function tick(g, controls = {}) {
  update(g, STEP, { moveX: 0, ...controls });
}

function advance(g, frames) {
  for (let i = 0; i < frames; i++) tick(g);
}

function cross(g, travel, route, destination) {
  assert(travel(g, route), route);
  for (let i = 0; i < 150 && (g.slide || g.fade); i++) tick(g);
  assert(!g.slide && !g.fade);
  assert.equal(g.screen.id, destination);
}

function fall(g) {
  g.player.y = 700;
  tick(g);
}

function jumpAtHeart(g, x, y, moveX = 0) {
  const heart = g.hearts[0];
  assert(heart && heart.collectedAt == null);
  g.enemies.length = 0;
  g.spawnTimer = 100;
  Object.assign(g.player, { x, y, vx: 0, vy: 0, onGround: true });
  let touched = false;
  for (let i = 0; i < 96; i++) {
    tick(g, { moveX, jumpHeld: i === 0 });
    touched ||= touchesHeart(g.player, heart.x, floatingHeartY(heart, g.time));
  }
  assert(touched, 'jump must touch the heart');
  assert(g.player.onGround, 'jump must land safely');
}

for (const [id, level] of Object.entries(LEVELS)) {
  const count = level.screens.reduce((total, _, index) => total + (screenAt(level, index).hearts?.length ?? 0), 0);
  assert.equal(count, 1, id);
}

const g = createGame();
startGame(g);
jumpAtHeart(g, 435, 420, 1);
assert.equal(g.lives, 3);
assert.equal(g.hearts[0].collectedAt, undefined);
assert.equal(g.collectedHearts.size, 0);
assert(!saved.has(KEY));
assert.equal(chimes, 0);

fall(g);
fall(g);
assert.equal(g.lives, 1);
jumpAtHeart(g, 435, 420, 1);
assert.equal(g.lives, 2);
const valley = g.hearts[0];
assert.equal(g.heartGainAt[1], valley.collectedAt);
assert.equal(chimes, 1);

cross(g, travelEdge, 'right', 'screen-2');
cross(g, travelEdge, 'left', 'screen-1');
assert.deepEqual(g.hearts, []);
cross(g, travelEdge, 'right', 'screen-2');
cross(g, travelDoor, 'ostia-road', 'docks-3');
jumpAtHeart(g, 945, 411); // Reach the heart without touching the nearby flag on landing.
assert.equal(g.lives, 3);
const walkway = g.hearts[0];
assert(walkway.collectedAt > valley.collectedAt);
assert.equal(g.heartGainAt[2], walkway.collectedAt);
assert.equal(chimes, 2);
assert.deepEqual(JSON.parse(saved.get(KEY)).map(JSON.parse), [
  ['rome', 'screen-1', 'valley'], ['docks', 'docks-3', 'east-walkway'],
]);

cross(g, travelEdge, 'right', 'screen-2');
cross(g, travelDoor, 'ostia-road', 'docks-3');
assert.deepEqual(g.hearts, []);

// A new instance acts as a page reload. Starting from the title keeps the save.
const reloaded = createGame();
startGame(reloaded);
assert.deepEqual(reloaded.hearts, []);
assert(goToLevel(reloaded, 'docks', 'east'));
assert.deepEqual(reloaded.hearts, []);
assert(goToLevel(reloaded, 'fields', 'ostia-path'));
assert.equal(reloaded.hearts[0].id, 'terrace');

for (let i = 0; i < 3; i++) fall(reloaded);
advance(reloaded, 120);
assert.equal(reloaded.state, 'over');
assert.equal(reloaded.collectedHearts.size, 2);
assert(saved.has(KEY));
startGame(reloaded); // The same entry point as "Tap to restart".
assert.equal(reloaded.lives, 3);
assert.equal(reloaded.screen.id, 'screen-1');
assert.equal(reloaded.hearts[0].id, 'valley');
assert.equal(reloaded.collectedHearts.size, 0);
assert(!saved.has(KEY));
const fresh = createGame();
startGame(fresh);
assert(goToLevel(fresh, 'docks', 'east'));
assert.equal(fresh.hearts[0].id, 'east-walkway');

assert(goToLevel(fresh, 'dungeon', 'west'));
fall(fresh);
cross(fresh, travelEdge, 'right', 'dungeon-2');
assert.equal(fresh.lives, 2);
jumpAtHeart(fresh, 962, 287);
assert.equal(fresh.lives, 3);
assert.deepEqual(JSON.parse(saved.get(KEY)).map(JSON.parse), [['dungeon', 'dungeon-2', 'catacomb-ledge']]);
cross(fresh, travelEdge, 'left', 'dungeon-1');
cross(fresh, travelEdge, 'right', 'dungeon-2');
assert.deepEqual(fresh.hearts, []);

console.log('PASS collectible heart placement, life gains and cap, revisits, reload and game-over restart');
