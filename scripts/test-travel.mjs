// Exercise transitions with real engine ticks and in-memory links only.
import assert from 'node:assert/strict';
import { createGame, startGame, update, goToLevel, travelEdge, travelDoor } from '../docs/js/game.js';
import { LEVELS, SCREENS } from '../docs/js/screens.js';
import { STEP } from '../docs/js/world.js';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '250' } });
const g = createGame();
const p = g.player;
const tick = (moveX = 0, jumpHeld = false, attack = false) => update(g, STEP, { moveX, jumpHeld, attack });
function advance(seconds, moveX = 0) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) tick(moveX);
}
function peaceful() {
  g.enemies.length = 0;
  g.spawnTimer = 1e9;
}
function finishTravel() {
  for (let i = 0; i < 150 && (g.slide || g.fade); i++) tick();
  assert(!g.slide && !g.fade && p.onGround);
}
function position(x, y, dir) {
  assert.deepEqual([p.x, p.y, p.dir], [x, y, dir]);
}
function totals() {
  return [g.lives, g.score, g.starCount, g.best];
}

startGame(g);
peaceful();
advance(2, -1);
position(30, 420, -1);
assert(!g.slide && !g.fade);
Object.assign(p, { x: 994, y: 245, vx: 0 });
advance(.3, 1);
assert(g.edgeT > .25 && !g.slide);
tick();
assert.equal(g.edgeT, 0);
advance(.51, 1);
assert.equal(g.slide.dir, 1);
finishTravel();
position(70, 243, 1);
peaceful();
advance(.5, -1);
assert(!g.slide && g.edgeT > .25);
advance(.25, -1);
assert.equal(g.slide.dir, -1);
const frozen = structuredClone(g.enemies);
const before = totals();
for (let i = 0; i < 60; i++) tick(1, true, true);
assert.deepEqual(g.enemies, frozen);
assert(p.x > 450 && p.x < 700 && p.invuln > 0 && p.attackT === 9);
finishTravel();
position(954, 245, -1);
assert.deepEqual(totals(), before);
Object.assign(p, { x: 523, y: 680 });
advance(.1);
position(934, 245, -1);
assert.equal(g.lives, 2);
console.log('PASS edge holds, slides, frozen enemies, totals and reverse respawn');

// Walk down from the east, jump onto the stone and clear the gap heading west.
assert(goToLevel(g, 'rome', 'east'));
peaceful();
advance(2, 1);
position(994, 243, 1);
assert(!g.slide && !g.fade);
advance(2, -1);
position(605, 392, -1);
tick(-1, true);
advance(.38, -1);
advance(.4);
assert(p.y === 318 && p.onGround && p.x >= 483 && p.x <= 575);
for (let i = 0; p.x > 493 && i < 60; i++) tick(-1);
tick(-1, true);
advance(.75, -1);
assert(p.y === 243 && p.onGround && p.x < 352 && g.lives === 2);
console.log('PASS right wall and continuous east-to-west traversal of screen 2');

// A test-only destination reuses screen 2 at local index 0. A static link
// loops back into Rome, then two unlinked edges unwind in reverse order.
LEVELS.fixture = {
  id: 'fixture', name: 'Test', screens: ['screen-2'],
  entries: { in: { ...LEVELS.rome.entries.east, screen: 0 } },
  edges: { left: null, right: { level: 'rome', entry: 'start' } },
};
SCREENS[0].doors.push({
  id: 'test', kind: 'gate', x: 260, y: 420, w: 72, h: 120, label: 'Test',
  target: { level: 'fixture', entry: 'in' },
});
goToLevel(g, 'rome', 'start');
const saved = totals();
assert(!travelDoor(g, 'missing') && !goToLevel(g, 'rome', 'missing'));
assert(travelDoor(g, 'test'));
assert(!travelEdge(g, 'right') && !travelDoor(g, 'test'));
advance(.3);
assert.equal(g.level.id, 'rome');
finishTravel();
assert(g.level.id === 'fixture' && g.screen === SCREENS[1] && g.screenIndex === 0);
position(934, 243, -1);
assert(travelEdge(g, 'right'));
finishTravel();
position(90, 420, 1);
assert.equal(g.travelStack.length, 2);
assert(travelEdge(g, 'left'));
finishTravel();
position(954, 243, -1);
assert(travelEdge(g, 'left'));
finishTravel();
position(190, 420, -1);
assert.equal(g.travelStack.length, 0);
assert.deepEqual(totals(), saved);
assert(!travelEdge(g, 'left'));
assert(travelDoor(g, 'test'));
startGame(g);
assert(!g.fade && !g.travelStack.length);
position(90, 420, 1);
console.log('PASS door, static edge, loop, nested returns, restart and invalid targets');
