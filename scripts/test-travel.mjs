// Exercise transitions with real engine ticks and in-memory links only.
import assert from 'node:assert/strict';
import { createGame, startGame, update, goToLevel, travelEdge, travelDoor, nearbyDoor, holdPromptPosition, ringY, removeItem,
  captureProgress, restoreProgress } from '../docs/js/game.js';
import { createInput } from '../docs/js/input.js';
import { render } from '../docs/js/render.js';
import { LEVELS, SCREENS, screenAt, START, W, H } from '../docs/js/screens.js';
import { STEP, edgePoint } from '../docs/js/world.js';
import { planCrossing } from './screen-crossing.mjs';

const storage = new Map([['romanBot.best', '250']]);
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
} });
const g = createGame();
// The story tests cover dismissal. These crossings focus on geometry and transitions.
for (const screen of SCREENS) {
  for (const story of screen.stories ?? []) g.storiesSeen.add(story.id);
  for (const item of screen.items ?? []) if (item.story) g.storiesSeen.add(item.story.id);
}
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
  return [g.lives, g.score, g.coinCount, g.best];
}

startGame(g);
peaceful();
advance(2, -1);
position(30, 420, -1);
assert(!g.slide && !g.fade);
Object.assign(p, { x: 994, y: 245, vx: 0 });
advance(.125, 1);
assert(g.edgeT > .1 && !g.slide);
tick();
assert.equal(g.edgeT, 0);
advance(.25 - STEP, 1);
assert(!g.slide);
tick(1);
assert.equal(g.slide.dir, 1);
finishTravel();
position(70, 243, 1);
peaceful();
advance(.25, -1);
assert(!g.slide && g.edgeT > 0);
advance(.2, -1);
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

function playerSpriteDrawn() {
  const idle = {};
  let drawn = false;
  const ctx = new Proxy({
    canvas: { width: W, height: H },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage(image) { if (image === idle) drawn = true; },
  }, { get: (target, name) => target[name] ?? (() => {}) });
  render(ctx, g, { idle }, { dpr: 1, scale: 1, ox: 0, oy: 0, vw: W, vh: H,
    safe: { left: 0, top: 0 } }, { joy: {} });
  return drawn;
}
for (let i = 0; i < 12 && Math.floor(p.invuln * 12) % 2 === 0; i++) tick();
assert.equal(Math.floor(p.invuln * 12) % 2, 1);
assert(!playerSpriteDrawn(), 'a fall still blinks');
assert(travelEdge(g, 'right'));
finishTravel();
assert.equal(Math.floor(p.invuln * 12) % 2, 1);
assert(playerSpriteDrawn(), 'the sprite stays visible after a slide');
console.log('PASS slide arrivals stay visible and fall recovery still blinks');

// Walk down from the east, jump onto the stone and clear the gap heading west.
assert(goToLevel(g, 'rome', 'gate'));
peaceful();
assert(travelEdge(g, 'left'));
finishTravel();
position(954, 243, -1);
peaceful();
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
console.log('PASS continuous east-to-west traversal of screen 2');

function cross(fn, route, expected) {
  assert(fn(g, route), route);
  finishTravel();
  assert.equal(g.screen.id, expected);
  checkSpawns();
}

goToLevel(g, 'rome', 'gate');
g.isScreenReady = () => false;
assert(travelDoor(g, 'gate'));
advance(1.1);
assert.equal(g.screen.id, 'rome-3');
assert.equal(g.fade.t, g.fade.half);
assert(g.fade.wait > .35);
g.isScreenReady = () => true;
finishTravel();
position(80, 333, 1);
assert.equal(Math.floor(p.invuln * 12) % 2, 1);
assert(playerSpriteDrawn(), 'the sprite stays visible after a fade');
peaceful();
Object.assign(p, { x: 994, y: 448 });
g.isScreenReady = () => false;
advance(.9, 1);
assert(!g.slide && g.edgeT > .8);
tick();
assert.equal(g.edgeT, 0);
g.isScreenReady = () => true;
console.log('PASS fade waits for media and pending edge holds can be cancelled');

assert(!travelEdge(g, 'left'));
cross(travelDoor, 'rome-return', 'rome-3');
cross(travelDoor, 'gate', 'fields-1');
cross(travelEdge, 'right', 'fields-2');
cross(travelEdge, 'right', 'fields-3');
cross(travelEdge, 'right', 'fields-4');
cross(travelEdge, 'right', 'fields-5');
assert(!travelEdge(g, 'right'));
cross(travelEdge, 'left', 'fields-4');
cross(travelEdge, 'left', 'fields-3');
cross(travelEdge, 'left', 'fields-2');
cross(travelDoor, 'ostia-path', 'docks-1');
cross(travelDoor, 'boat', 'screen-1');
assert(!travelEdge(g, 'left'));
cross(travelEdge, 'right', 'screen-2');
cross(travelDoor, 'ostia-road', 'docks-3');
position(944, 411, -1);
assert(!travelEdge(g, 'right'));
cross(travelDoor, 'rome-road', 'screen-2');
cross(travelDoor, 'ostia-road', 'docks-3');
cross(travelEdge, 'left', 'docks-cranes');
cross(travelEdge, 'left', 'docks-quay');
cross(travelEdge, 'left', 'docks-2');
cross(travelEdge, 'left', 'docks-1');
assert(!travelEdge(g, 'left'));
cross(travelDoor, 'countryside-road', 'fields-2');
position(334, 448, -1);
console.log('PASS surface door and edge routes and hard walls');

function hold(seconds, controls = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    update(g, STEP, { moveX: 0, doorHeld: true, ...controls });
  }
}

function standAt(id) {
  peaceful();
  const door = g.screen.doors.find(d => d.id === id);
  Object.assign(p, { x: door.x, y: door.y, onGround: true, vx: 0, vy: 0, invuln: 0 });
  assert.equal(nearbyDoor(g), door);
  return door;
}

function landed(level, name) {
  const e = LEVELS[level].entries[name];
  assert.equal(g.level.id, level);
  assert.equal(g.screenIndex, e.screen);
  position(e.x, e.y, e.facing === 'right' ? 1 : -1);
  assert(p.onGround && !g.fade && !g.slide);
}

function enter(id, level, entry) {
  const door = standAt(id);
  const visits = g.travelStack.length;
  const saved = totals();
  hold(.5);
  assert(Math.abs(g.doorProgress - .5) < .01 && !g.fade);
  tick();
  assert(g.doorProgress > 0 && g.doorProgress < .5);
  advance(.2);
  assert(!g.doorProgress && !g.fade && p.attackT > 1);
  hold(1.1);
  assert(g.fade.door === door && g.fade.walk > 0 && g.fade.walk < 1 && !g.fade.t);
  assert(!travelDoor(g, id) && !travelEdge(g, 'left'));
  assert.equal(g.travelStack.length, visits + 1);
  assert(p.invuln > 0 && p.attackT > 1);
  hold(.4, { jumpHeld: true, attack: true, moveX: -1 });
  assert(g.fade.t > 0 && p.onGround && p.x === door.x && p.attackT > 1);
  finishTravel();
  landed(level, entry);
  checkSpawns();
  assert.deepEqual(totals(), saved);
}

function returnBy(id, level, entry) {
  const visits = g.travelStack.length;
  const door = standAt(id);
  hold(.4);
  assert(g.doorProgress > .3 && !g.fade);
  advance(.3);
  assert(!g.doorProgress && !g.fade);
  hold(1.1);
  assert.equal(g.fade?.door, door);
  finishTravel();
  assert.equal(g.travelStack.length, Math.max(0, visits - 1));
  landed(level, entry);
}

// Walk from the current landing to the next screen or level without
// repositioning. These routes have solid ground, so jump at each riser.
function walkOut(dir, screen) {
  peaceful();
  for (let i = 0; i < 7 / STEP && !g.slide && !g.fade; i++) {
    const blocked = p.onGround && !p.vx && p.x > 50 && p.x < 974;
    tick(dir, i > 0 && blocked);
  }
  assert(g.slide || g.fade, 'walk out of ' + g.screen.id);
  finishTravel();
  assert.equal(g.screen.id, screen);
}

function checkSpawns() {
  for (const enemy of g.enemies.filter(e => e.alive)) {
    for (const point of [p, g.respawn]) {
      assert(Math.hypot(enemy.x - point.x, enemy.y - point.y) > 230, `${g.screen.id}: enemy spawned near player or checkpoint`);
    }
    for (const door of g.screen.doors) {
      assert(Math.abs(enemy.x - door.x) >= door.w / 2 + 60, `${g.screen.id}: enemy spawned near ${door.id}`);
    }
  }
}

// Traverse from one outer edge of each level to the other using engine
// input, including every interior slide. Start each return run at its
// opposite edge so the traversal also covers the dead ends and shortcuts.
g.collectedItems.add('pyramid-armor');
g.collectedItems.add('lorica-x-fretensis');
for (const route of [
  'village-open', 'wife-freed', 'family-voyage-arrived', 'praetorium-entered', 'judaea-complete',
  'hispania-complete', 'villa-arrived',
]) {
  g.unlockedRoutes.add(route);
}
for (const level of Object.values(LEVELS)) {
  for (const dir of [1, -1]) {
    const from = dir > 0 ? 'left' : 'right';
    const to = dir > 0 ? 'right' : 'left';
    const first = dir > 0 ? 0 : level.screens.length - 1;
    const last = dir > 0 ? level.screens.length - 1 : 0;
    const label = `${level.id} ${from} to ${to}`;
    const start = edgePoint(screenAt(level, first), from);
    startGame(g);
    assert(goToLevel(g, level.id, { screen: first, ...start }), label);
    for (let index = first; level.screens[index]; index += dir) {
      const sc = screenAt(level, index);
      assert.equal(g.screen, sc, label);
      checkSpawns();
      peaceful();
      for (const { moveX, jumpHeld, wallJump } of planCrossing(sc, p, dir)) {
        tick(moveX, jumpHeld);
        if (wallJump) assert(p.wallJumpUsed, `${sc.id}: expected a wall jump in the game update`);
      }
      assert(p.onGround && g.lives === 3 && !g.slide && !g.fade, `${label}: ${sc.id} crossing`);
      const link = index === last && level.edges[to];
      for (let i = 0; i < 5 / STEP && !g.slide && !g.fade; i++) tick(dir);
      if (link === 'wall') {
        assert(!g.slide && !g.fade && p.onGround && g.lives === 3, `${label}: outer wall`);
        assert.equal(p.x, sc.bounds[to] - dir * p.w / 2);
      } else {
        assert(link ? g.fade : g.slide?.dir === dir, `${label}: exit from ${sc.id}`);
        finishTravel();
        if (link) landed(link.level, link.entry);
      }
    }
    console.log(`PASS ${label}: all ${level.screens.length} screens and their exits`);
  }
}

assert(goToLevel(g, 'rome', 'stairs-down'));
enter('stairs-down', 'dungeon', 'west');
assert(!travelEdge(g, 'left'));
returnBy('rome-return', 'rome', 'stairs-down');
assert(!nearbyDoor(g));
checkSpawns();
console.log('PASS held stairs door and westbound return beside the stairs');

for (const [upper, lower, upDoor] of [
  ['dungeon', 'dungeon2', 'dungeon-return'], ['dungeon2', 'dungeon3', 'catacombs-return'],
  ['dungeon3', 'ossuary', 'crypt-return'], ['ossuary', 'chasm', 'ossuary-return'],
  ['docks', 'vault', 'ostia-return'], ['vault', 'aqueduct', 'vault-return'],
]) {
  assert(goToLevel(g, upper, 'stairs-down'));
  enter('stairs-down', lower, 'west');
  assert(!travelEdge(g, 'left'));
  returnBy(upDoor, upper, 'stairs-down');
  assert(!nearbyDoor(g));
}
console.log('PASS Roman and Ostian stair holds and westbound returns beside the stairs');

assert(goToLevel(g, 'docks', 'egypt-ship'));
enter('egypt-ship', 'alexandria', 'ship');
enter('ship', 'docks', 'egypt-ship');
assert(!nearbyDoor(g));
console.log('PASS ship holds and round trip between Ostia screen 2 and Alexandria screen 1');

assert(goToLevel(g, 'alexandria', 'carthage-ship'));
assert.equal(g.screen.id, 'alexandria-5');
enter('carthage-ship', 'carthage', 'ship');
assert.equal(g.screen.id, 'carthage-1');
assert(!nearbyDoor(g));
enter('ship', 'alexandria', 'carthage-ship');
assert.equal(g.screen.id, 'alexandria-5');
assert(!nearbyDoor(g));
console.log('PASS ship holds and round trip between Alexandria screen 5 and Carthage screen 1');

assert(goToLevel(g, 'gaul-pass', 'rhine-trail'));
assert.equal(g.screen.id, 'gaul-pass-6');
standAt('rhine-trail');
tick(); // Pick up the existing trail coin within reach of the sign.
enter('rhine-trail', 'rhine', 'gaul-trail');
assert.equal(g.screen.id, 'rhine-1');
assert(!nearbyDoor(g));
enter('gaul-trail', 'gaul-pass', 'rhine-trail');
assert.equal(g.screen.id, 'gaul-pass-6');
assert(!nearbyDoor(g));
console.log('PASS trail sign holds and round trip between Gaul screen 6 and Rhine screen 1');

for (const [upper, door, lower, back] of [
  ['pyramids', 'entrance', 'pyramid-d1', 'surface-return'],
  ['pyramid-d1', 'stairs-down', 'pyramid-d2', 'upper-return'],
  ['pyramid-d2', 'stairs-down', 'pyramid-d3', 'middle-return'],
]) {
  assert(goToLevel(g, upper, door));
  enter(door, lower, 'west');
  assert(!travelEdge(g, 'left'));
  returnBy(back, upper, door);
  assert(!nearbyDoor(g));
}
console.log('PASS pyramid entrance and both stair holds with painted held returns');

goToLevel(g, 'rome', 'gate');
enter('gate', 'fields', 'west');
walkOut(1, 'fields-2');
enter('ostia-path', 'docks', 'west');
enter('boat', 'rome', 'tiber');
assert.deepEqual(g.travelStack.map(o => o.level), ['rome', 'fields', 'docks']);
goToLevel(g, 'rome', 'ostia-road');
enter('ostia-road', 'docks', 'east');
walkOut(-1, 'docks-cranes');
walkOut(-1, 'docks-quay');
walkOut(-1, 'docks-2');
walkOut(-1, 'docks-1');
enter('countryside-road', 'fields', 'ostia-path');
landed('fields', 'ostia-path');
const ostiaArrival = captureProgress(g);
assert.equal(ostiaArrival.returnEdge, 'right');
const ostiaApproach = ostiaArrival.travelStack.at(-1).entry;
assert.equal(ostiaApproach.x, 122);
walkOut(1, 'docks-1');
position(ostiaApproach.x, ostiaApproach.y, 1);
assert.equal(g.travelStack.length, ostiaArrival.travelStack.length - 1);
restoreProgress(g, ostiaArrival);
walkOut(1, 'docks-1');
position(ostiaApproach.x, ostiaApproach.y, 1);
const legacyArrival = structuredClone(ostiaArrival);
Object.assign(legacyArrival.travelStack.at(-1).entry, { x: 70, y: 411, facing: 'right' });
restoreProgress(g, legacyArrival);
walkOut(1, 'docks-1');
position(70, 411, 1);
enter('countryside-road', 'fields', 'ostia-path');
walkOut(-1, 'fields-1');
walkOut(1, 'fields-2');
walkOut(1, 'fields-3');
walkOut(-1, 'fields-2');
console.log('PASS Ostia held return, old and new saved approaches and both countryside neighbors');
walkOut(-1, 'fields-1');
assert(!travelEdge(g, 'left'));
cross(travelDoor, 'rome-return', 'rome-3');
landed('rome', 'gate');
goToLevel(g, 'docks', 'east');
enter('rome-road', 'rome', 'ostia-road');
landed('rome', 'ostia-road');
goToLevel(g, 'fields', 'ostia-path');
walkOut(1, 'fields-3');
walkOut(1, 'fields-4');
walkOut(1, 'fields-5');
enter('stairs-up', 'alps', 'west');
assert(!travelEdge(g, 'left'));
returnBy('fields-return', 'fields', 'stairs-up');
assert(!nearbyDoor(g));
checkSpawns();
console.log('PASS held doors, full surface loop and Alpine round trip');

assert(goToLevel(g, 'alps', 'stairs-up'));
enter('stairs-up', 'alps-heights', 'west');
assert(!travelEdge(g, 'left'));
returnBy('caves-return', 'alps', 'stairs-up');
assert(!nearbyDoor(g));
checkSpawns();
console.log('PASS held cave 6 exit to Alpine Heights and westbound return beside the stairs');

assert(goToLevel(g, 'alps-heights', 'armor-cave'));
standAt('armor-cave');
tick();
enter('armor-cave', 'armor-cave', 'stairs');
returnBy('stairs-up', 'alps-heights', 'armor-cave');
assert(goToLevel(g, 'armor-cave', 'stairs'));
returnBy('stairs-up', 'alps-heights', 'armor-cave');
console.log('PASS held Armor Cave return with and without prior travel history');

assert(goToLevel(g, 'fields', 'stairs-up'));
// Future-route signs still show their label without starting a hold.
const [stairs] = g.screen.doors;
const futureDoor = { ...stairs, id: 'future-route', kind: 'sign', target: null };
g.screen.doors[0] = futureDoor;
standAt(futureDoor.id);
hold(1.1);
assert(!travelDoor(g, futureDoor.id) && !g.doorProgress && !g.fade);
g.screen.doors[0] = stairs;

goToLevel(g, 'rome', 'gate');
standAt('gate');
hold(.4);
hold(.01, { jumpHeld: true });
assert(!nearbyDoor(g) && !g.doorHold);
hold(2);
assert(!g.fade && !g.doorProgress);
tick();
hold(.4);
hold(.6, { moveX: 1 });
assert(!nearbyDoor(g) && !g.fade && !g.doorProgress);
tick();
standAt('gate');
const slime = { alive: true, x: 600, y: p.y, dir: 1, min: 560, max: 980, speed: 50, spawnT: 1 };
g.enemies.push(slime);
hold(.5, { moveX: 1 });
assert(p.x === 746 && slime.x > 620 && g.doorProgress > .49);
slime.x = p.x;
const lives = g.lives;
hold(.01);
assert.equal(g.lives, lives - 1);
assert(!g.doorHold && !p.onGround);
peaceful();
hold(2);
assert(!g.fade && !g.doorProgress);
console.log('PASS movement, jump and damage cancel holds until release, enemies move while filling');

// Simulate two independent Pointer Events on a letterboxed mobile canvas.
const canvas = new EventTarget();
const win = new EventTarget();
globalThis.addEventListener = win.addEventListener.bind(win);
globalThis.matchMedia = () => ({ matches: false });
const view = { ox: 120, oy: 12, scale: .65 };
const input = createInput(canvas, g, view);
input.layout(906, 400);
input.state.enabled = true;
function pointer(type, id, x, y, age = 0) {
  const event = new Event(type);
  Object.assign(event, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch' });
  Object.defineProperty(event, 'timeStamp', { value: performance.now() - age });
  canvas.dispatchEvent(event);
}
function poll(seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    input.poll();
    update(g, STEP, input.state);
  }
}
goToLevel(g, 'rome', 'ostia-road');
standAt('ostia-road');
pointer('pointerdown', 2, 800, 100);
poll(.01);
assert(p.attackT > 1 && !g.doorProgress);
pointer('pointerup', 2, 800, 100);
poll(.01);
assert(p.attackT < .1 && !g.fade);
poll(.5);
const joy = input.state.joy;
pointer('pointerdown', 1, joy.cx + 35, joy.cy);
pointer('pointerdown', 2, 800, 100, 200);
poll(.32);
assert(joy.id === 1 && p.x === 190 && g.doorProgress > .35 && p.attackT > .5);
pointer('pointerup', 2, 800, 100);
poll(.18);
assert(joy.id === 1 && p.x > 200 && !g.doorProgress && !g.fade && p.attackT > .5);
pointer('pointerup', 1, joy.cx, joy.cy);
const highSign = holdPromptPosition(standAt('ostia-road'), view);
assert(highSign.beside && highSign.x > 190 && (highSign.y - 26) * view.scale + view.oy >= 75);
for (const [x, y] of [[190, 85], [230, 200], [highSign.x, highSign.y]]) {
  standAt('ostia-road');
  pointer('pointerdown', 3, view.ox + x * view.scale, view.oy + y * view.scale, 200);
  poll(.35);
  assert(g.doorProgress > .4);
  pointer('pointercancel', 3);
  poll(.25);
  assert(!g.doorProgress && p.attackT > 1 && !g.fade);
}
pointer('pointerdown', 4, 800, 100, 200);
poll(.9);
assert(g.fade && !g.doorHold);
pointer('pointerup', 4, 800, 100);
finishTravel();
landed('docks', 'east');
console.log('PASS short tap, simultaneous stick and hold, padded sprite and ring hit tests, pointer cancellation');

// The V key triggers the same sword attack as J / tap.
win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyV' }));
poll(.01);
assert(p.attackT < .1 && !g.fade && !g.slide);
console.log('PASS V key triggers sword attack');

// At 568×320 the Sibyl cave return ring falls inside the stick's padding.
goToLevel(g, 'sibyl-cave-1', 'west');
const caveReturn = standAt('return');
Object.assign(view, { ox: 0, oy: .25, scale: 568 / W });
input.layout(568, 320);
const rx = caveReturn.x * view.scale, ry = view.oy + ringY(caveReturn) * view.scale;
assert(Math.hypot(rx - joy.cx, ry - joy.cy) < joy.r * 1.4);
pointer('pointerdown', 5, rx, ry, 200);
poll(.35);
assert(joy.id === -1 && g.doorProgress > .4 && !g.fade);
pointer('pointercancel', 5);
poll(.25);
assert(!g.doorProgress);
console.log('PASS touch ring on the Sibyl cave return takes priority over joystick padding');

// An edge arrival inside the trigger zone cannot immediately send us back.
goToLevel(g, 'fields', { screen: 0, x: 40, y: 333, facing: 'right' });
peaceful();
advance(1, -1);
assert(!g.fade && !g.edgeT);
advance(.3, 1);
assert(p.x > 50);
assert(!travelEdge(g, 'left'));
g.travelStack.length = 0;
cross(travelDoor, 'rome-return', 'rome-3');
landed('rome', 'gate');

// Enter for real to test the recorded approach side, including input
// held through the fade.
standAt('gate');
p.x += 20;
const key = (type, code) => win.dispatchEvent(Object.assign(new Event(type), { code }));
key('keydown', 'KeyE');
poll(1.1);
assert(g.fade && g.fade.door.id === 'gate');
const origin = g.travelStack.at(-1);
assert(origin.level === 'rome' && origin.entry.x > 746);
key('keydown', 'ArrowLeft');
poll(2);
key('keyup', 'ArrowLeft');
key('keyup', 'KeyE');
landed('fields', 'west');
assert(!travelEdge(g, 'left'));
standAt('rome-return');
hold(1.1);
assert(g.fade?.door.id === 'rome-return');
finishTravel();
position(origin.entry.x, origin.entry.y, 1);
assert(!nearbyDoor(g) && g.travelStack.at(-1) !== origin);
console.log('PASS gate hold, keyboard input lock and history return beside the gate');

// Temporarily allow returns to exercise the optional history policy.
LEVELS.rome.edges.left = null;
// A test-only destination reuses screen 2 at local index 0. A static link
// loops back into Rome, then two unlinked edges unwind in reverse order.
LEVELS.fixture = {
  id: 'fixture', name: 'Test', screens: ['screen-2'],
  entries: { in: { ...SCREENS[1].respawn.right, screen: 0 } },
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
removeItem(g, 'armor'); // The armor cave crossing above picks it up.
assert(!g.fade && !g.travelStack.length);
assert.equal(g.checkpoint, null);
const entry = LEVELS[START.level].entries[START.entry];
assert.equal(g.screen, screenAt(LEVELS[START.level], entry.screen));
position(entry.x, entry.y, 1);
console.log('PASS door, static edge, loop, nested returns, restart and invalid targets');

function touchCoin(coin) {
  Object.assign(p, { x: coin.x, y: coin.y + 30, vx: 0, vy: 0 });
  tick();
}

function checkCollectedCoin(index) {
  const before = totals();
  const coin = g.coins[index];
  assert.equal(coin.alive, false);
  peaceful();
  touchCoin(coin);
  assert.deepEqual(totals(), before);
}

const firstCoin = SCREENS[0].coins[0];
assert(goToLevel(g, 'rome', 'start'));
peaceful();
touchCoin(firstCoin);
assert.deepEqual([g.score, g.coinCount], [25, 1]);
assert(!g.coinsCleared && g.toast.t > 2.2);
advance(21);
assert.deepEqual([g.score, g.coinCount], [25, 1]);
checkCollectedCoin(0);
Object.assign(p, { x: 523, y: 700 });
tick();
assert.equal(g.lives, 2);
checkCollectedCoin(0);

cross(travelEdge, 'right', 'screen-2');
peaceful();
assert(g.coins[0].alive);
touchCoin(g.coins[0]);
assert.deepEqual([g.score, g.coinCount], [50, 2]);
cross(travelDoor, 'ostia-road', 'docks-3');
cross(travelDoor, 'rome-road', 'screen-2');
checkCollectedCoin(0);
cross(travelEdge, 'left', 'screen-1');
checkCollectedCoin(0);
assert(goToLevel(g, 'docks', 'boat'));
cross(travelDoor, 'boat', 'screen-1');
checkCollectedCoin(0);

for (const coin of g.coins) {
  if (coin.alive) touchCoin(coin);
}
assert(g.coins.every(coin => !coin.alive));
const expectedCoins = SCREENS[0].coins.length + 1; // Includes the pickup on screen 2.
assert.deepEqual([g.score, g.coinCount], [25 * expectedCoins, expectedCoins]);
assert.equal(g.toast.text, 'Coins cleared!');
assert.equal(g.toast.t, 0);
const cleared = totals();
advance(21);
assert(g.coins.every(coin => !coin.alive));
assert.deepEqual(totals(), cleared);
cross(travelEdge, 'right', 'screen-2');
cross(travelEdge, 'left', 'screen-1');
checkCollectedCoin(0);
assert(g.coins.every(coin => !coin.alive));
assert(g.toast.t > 2.2);

for (let i = 0; i < 2; i++) {
  Object.assign(p, { x: 523, y: 700 });
  tick();
}
advance(1);
assert.equal(g.state, 'over');
const keptCoins = Math.ceil(expectedCoins / 2);
assert.deepEqual([g.score, g.coinCount], [25 * expectedCoins, keptCoins]);
startGame(g);
assert.deepEqual([g.score, g.coinCount], [0, keptCoins]);
assert(goToLevel(g, 'rome', 'start'));
assert(g.coins.every(coin => coin.alive));
peaceful();
touchCoin(firstCoin);
assert.deepEqual([g.score, g.coinCount], [25, keptCoins + 1]);
cross(travelEdge, 'right', 'screen-2');
assert(g.coins[0].alive);
console.log('PASS coins persist through travel and heart loss, the wallet is halved at death, and pickups return after restart');

const random = Math.random;
try {
  // Arrive from the east, with the checkpoint on screen 2's right ledge.
  assert(goToLevel(g, 'rome', 'gate'));
  cross(travelEdge, 'left', 'screen-2');
  for (const slime of g.enemies) slime.alive = false;
  Object.assign(p, { x: 70, y: 243 });

  Math.random = () => 0;
  g.spawnTimer = 0;
  tick();
  assert(!g.enemies.some(slime => slime.alive), 'a refill must keep clear of the player away from the checkpoint');

  // Every roll picks the right ledge near the checkpoint, far from the bot.
  Math.random = () => 0.99;
  g.spawnTimer = 0;
  tick();
  assert(!g.enemies.some(slime => slime.alive), 'a refill must keep the active checkpoint clear');

  // A refill can also fall due in the very tick that returns the bot there.
  Object.assign(p, { x: 523, y: 700 });
  g.spawnTimer = 0;
  tick();
  assert.equal(g.lives, 2);
  position(934, 243, -1);
  assert(!g.enemies.some(slime => slime.alive), 'a refill must defer on the respawn tick');

  // Once a later attempt samples the middle ledge, the refill can succeed.
  Math.random = () => 0.5;
  for (let i = 0; i < 4 / STEP && !g.enemies.some(slime => slime.alive); i++) tick();
  assert.equal(g.enemies.filter(slime => slime.alive).length, 1);
  checkSpawns();
} finally {
  Math.random = random;
}

console.log('PASS enemy refill protects the checkpoint, defers on heart loss and retries safely');

// The post can be wider than the travel zone beside a flag. Verify the
// image actually drawn at each signed approach, including narrow returns.
const roadPosts = [
  'gaul-passage', 'alpine-return', 'frontier-road', 'treverorum-return', 'giza-road', 'desert-return',
  'hills-road', 'caesarea-return', 'city-road', 'hills-return', 'wilderness-road', 'city-return',
  'pyrenaei-road', 'meseta-return', 'marsh-road', 'forest-return', 'countryside-return',
  'alexandria-return', 'emerita-return', 'treverorum-pass', 'pyrenaei-return', 'rhine-landing',
  'frontier-return', 'hercynian-road', 'rhine-return', 'hillfort-road', 'marsh-return',
];
for (const id of roadPosts) {
  const room = SCREENS.find(s => s.doors.some(d => d.id === id));
  const post = room.doors.find(d => d.id === id);
  assert(post.target && post.kind === 'sign' && !post.embedded, id);
  const level = Object.values(LEVELS).find(l => l.screens.includes(room.id));
  const state = createGame({ legacy: false });
  assert(goToLevel(state, level.id, { screen: level.screens.indexOf(room.id), x: post.x, y: post.y, facing: 'left' }));
  const sign = {}, drawn = [];
  const ctx = new Proxy({
    canvas: { width: W, height: H },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    drawImage(image, ...args) { if (image === sign) drawn.push(args); },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  render(ctx, state, { idle: {}, sign }, { dpr: 1, scale: 1, ox: 0, oy: 0, vw: W, vh: H,
    safe: { left: 0, top: 0 } }, { joy: {} });
  const nearby = drawn.filter(([x, , w]) => Math.abs(x + w / 2 - post.x) < 100);
  assert.deepEqual(nearby, [[post.x - 23, post.y - 98, 46, 98]], id);
}
console.log('PASS regional travel signs are grounded at all 27 holds without duplicate posts');
