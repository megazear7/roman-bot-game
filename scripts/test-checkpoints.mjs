import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createGame, dismissStory, goToLevel, MAX_LIVES, nearbyHoldTarget, ringY, startGame, update } from '../docs/js/game.js';
import { createInput } from '../docs/js/input.js';
import { H, LEVELS, screenAt, START } from '../docs/js/screens.js';
import { canStand, edgePoint, STEP } from '../docs/js/world.js';
import { planCrossing } from './screen-crossing.mjs';

const KEY = 'romanBot.checkpoint';
const storage = new Map();
let writes;
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => { writes++; storage.set(key, value); },
  removeItem: key => storage.delete(key),
} });
Object.defineProperty(globalThis, 'navigator', { value: {} });

beforeEach(() => {
  storage.clear();
  writes = 0;
});

function tick(g, controls) {
  update(g, STEP, { moveX: 0, ...controls });
}

function hold(g, seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) tick(g, { doorHeld: true });
}

function quietFlagScreen(g, level, point) {
  assert(goToLevel(g, level.id, { screen: level.screens.length - 1, ...point }));
  g.enemies.length = 0;
  g.spawnTimer = 100;
}

function walkToFlag(g, level) {
  const index = level.screens.length - 1;
  const screen = screenAt(level, index);
  assert(canStand(screen, screen.flag));
  const start = edgePoint(screen, 'left');
  quietFlagScreen(g, level, start);
  if (screen.stories?.length) {
    tick(g);
    dismissStory(g);
  }
  for (const controls of planCrossing(screen, start, 1)) {
    if (nearbyHoldTarget(g) === screen.flag) break;
    tick(g, controls);
    if (g.story) dismissStory(g);
  }
  const approach = Math.sign(screen.flag.x - g.player.x);
  for (let i = 0; i < 5 / STEP && nearbyHoldTarget(g) !== screen.flag; i++) {
    tick(g, { moveX: approach });
    if (g.story) dismissStory(g);
  }
  assert.equal(nearbyHoldTarget(g), screen.flag);
  return { level: level.id, screen: screen.id, ...screen.flag };
}

function saveAtFlag(g, level) {
  const checkpoint = walkToFlag(g, level);
  hold(g, 1.05);
  assert.deepEqual(g.checkpoint, checkpoint);
  return checkpoint;
}

function assertAt(g, { level, screen, x, y }) {
  assert.deepEqual({ level: g.level.id, screen: g.screen.id, x: g.player.x, y: g.player.y }, { level, screen, x, y });
}

test('each final flag requires a full hold and saves its location once', () => {
  const g = createGame();
  startGame(g);
  // Scripted checkpoints are covered with the Hispania story flow.
  for (const level of Object.values(LEVELS)) {
    const final = screenAt(level, level.screens.length - 1);
    for (const story of final.stories ?? []) {
      if (story.checkpoint) g.storiesSeen.add(story.id);
    }
  }
  const levelsWithFinalFlags = Object.values(LEVELS).filter(level => screenAt(level, level.screens.length - 1).flag);
  for (const [i, level] of levelsWithFinalFlags.entries()) {
    const checkpoint = walkToFlag(g, level);
    assert.equal(writes, i);
    hold(g, .9);
    assert(g.doorProgress > .89 && g.doorProgress < .91);
    assert.equal(writes, i);
    hold(g, .15);
    assert.deepEqual(JSON.parse(storage.get(KEY)), checkpoint);
    assert.equal(g.toast.text, 'Checkpoint saved');
    assert(g.toast.t < 2.2);
    hold(g, 2.35);
    assert(g.toast.t > 2.2);
    assert.equal(writes, i + 1);
  }
});

test('standing at a flag and releasing a partial hold leave the checkpoint unset', () => {
  const g = createGame();
  startGame(g);
  const flag = screenAt(LEVELS.dungeon, LEVELS.dungeon.screens.length - 1).flag;
  quietFlagScreen(g, LEVELS.dungeon, flag);
  for (let i = 0; i < 2 / STEP; i++) tick(g);
  assert.equal(g.checkpoint, null);
  assert.equal(g.doorProgress, 0);
  assert.equal(g.toast.text, '');

  hold(g, .6);
  tick(g);
  hold(g, .6);
  assert(g.doorProgress > .59 && g.doorProgress < .61);
  assert.equal(writes, 0);
  hold(g, .45);
  assert.equal(writes, 1);
});

test('jumping or moving away cancels a flag hold until the input is released', () => {
  const g = createGame();
  startGame(g);
  const flag = screenAt(LEVELS.dungeon, LEVELS.dungeon.screens.length - 1).flag;
  for (const controls of [{ jumpHeld: true }, { moveX: -1 }]) {
    quietFlagScreen(g, LEVELS.dungeon, flag);
    hold(g, .6);
    tick(g, { doorHeld: true, ...controls });
    assert.equal(g.doorHold, null);
    hold(g, 1.5);
    assert.equal(g.doorProgress, 0);
    assert.equal(writes, 0);
  }
  tick(g);
  hold(g, 1.05);
  assert.equal(writes, 1);
});

test('an enemy hit on the last tick interrupts the flag save', () => {
  const g = createGame();
  startGame(g);
  const flag = screenAt(LEVELS.dungeon, LEVELS.dungeon.screens.length - 1).flag;
  quietFlagScreen(g, LEVELS.dungeon, flag);
  hold(g, .99);
  assert(g.doorProgress > .98 && g.doorProgress < 1);
  g.enemies.push({
    alive: true, x: flag.x - 5, y: flag.y, dir: 1, min: flag.x - 20, max: flag.x, speed: 0, spawnT: 1,
  });
  update(g, 2 * STEP, { moveX: 0, doorHeld: true });
  assert.equal(g.lives, MAX_LIVES - 1);
  assert.equal(g.doorHold, null);
  assert.equal(g.checkpoint, null);
  assert.equal(writes, 0);
});

test('touching the flag ring supports tap attacks, cancelled holds and a full hold', () => {
  const g = createGame();
  startGame(g);
  const flag = screenAt(LEVELS.dungeon, LEVELS.dungeon.screens.length - 1).flag;
  quietFlagScreen(g, LEVELS.dungeon, flag);

  const canvas = new EventTarget();
  const win = new EventTarget();
  globalThis.addEventListener = win.addEventListener.bind(win);
  globalThis.matchMedia = () => ({ matches: false });
  const view = { ox: 120, oy: 12, scale: .65 };
  const input = createInput(canvas, g, view);
  input.layout(906, 400);
  input.state.enabled = true;
  function pointer(type, age = 0) {
    const event = new Event(type);
    Object.assign(event, {
      pointerId: 1, pointerType: 'touch',
      clientX: view.ox + flag.x * view.scale, clientY: view.oy + ringY(flag) * view.scale,
    });
    Object.defineProperty(event, 'timeStamp', { value: performance.now() - age });
    canvas.dispatchEvent(event);
  }
  function poll(seconds) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      input.poll();
      update(g, STEP, input.state);
    }
  }

  pointer('pointerdown');
  pointer('pointerup');
  poll(STEP);
  assert(g.player.attackT < .1);
  assert.equal(writes, 0);
  poll(.5);

  pointer('pointerdown', 200);
  poll(.4);
  assert(g.doorProgress > .45);
  pointer('pointercancel');
  poll(.2);
  assert.equal(g.doorProgress, 0);
  assert.equal(writes, 0);

  pointer('pointerdown', 200);
  poll(.85);
  pointer('pointerup');
  assert.equal(writes, 1);
  assert.equal(g.toast.text, 'Checkpoint saved');
  assert(g.player.attackT > 1);
});

test('reload places both the title and the new run at the last flag', () => {
  const g = createGame();
  startGame(g);
  saveAtFlag(g, LEVELS.rome);
  const checkpoint = saveAtFlag(g, LEVELS.dungeon);

  const reloaded = createGame();
  assert.equal(reloaded.state, 'title');
  assertAt(reloaded, checkpoint);
  startGame(reloaded);
  assertAt(reloaded, checkpoint);
  assert.equal(reloaded.state, 'playing');
  assert.equal(reloaded.lives, MAX_LIVES);
  tick(reloaded);
  assert.equal(writes, 2);
});

test('game-over restart returns to the flag after leaving its level', () => {
  const g = createGame();
  startGame(g);
  const checkpoint = saveAtFlag(g, LEVELS.docks);
  assert(goToLevel(g, START.level, START.entry));
  for (let i = 0; i < MAX_LIVES; i++) {
    g.player.y = H + 120;
    tick(g);
  }
  for (let i = 0; i < 120; i++) tick(g);
  assert.equal(g.state, 'over');

  startGame(g);
  assertAt(g, checkpoint);
  assert.equal(g.state, 'playing');
  assert.equal(g.lives, MAX_LIVES);
  assert.deepEqual(JSON.parse(storage.get(KEY)), checkpoint);
});

test('missing, malformed or stale saves use the normal Rome start', () => {
  const level = LEVELS[START.level];
  const entry = level.entries[START.entry];
  const startingLocation = { level: level.id, screen: level.screens[entry.screen], x: entry.x, y: entry.y };
  for (const save of [null, '{', '{"level":"toString"}', '{"level":"rome","screen":"rome-5","x":0,"y":243}']) {
    if (save !== null) storage.set(KEY, save);
    const g = createGame();
    assertAt(g, startingLocation);
    startGame(g);
    assertAt(g, startingLocation);
    assert.equal(g.player.dir, 1);
    assert.equal(g.checkpoint, null);
    assert.equal(writes, 0);
  }
});

test('paid recalls revalidate before charging and preserve progress through reload', async () => {
  const { captureProgress, restoreProgress, checkpointOffer, returnToCheckpoint } = await import('../docs/js/game.js');
  const point = { level: 'dungeon2', screen: 'dungeon2-6', x: 766, y: 380 };
  const location = { level: 'dungeon2', screen: 'dungeon2-3', x: 491, y: 317 };
  for (const rome of [true, false]) for (const coinCount of [0, 1, 2, 3, 5, 38]) {
    const g = createGame({ legacy: false });
    restoreProgress(g, { checkpoint: point, location, coinCount, lives: 2, score: 123,
      inventory: ['armor'], shield: false, collectedCoins: ['first'], collectedHearts: ['heart'],
      ownedAbilities: ['bow'], arrows: 3, storiesSeen: ['rome-intro'], unlockedRoutes: ['britain-passage'] });
    const offer = checkpointOffer(g, rome);
    assert.equal(offer.cost, rome ? coinCount : Math.floor(coinCount / 3));
    const before = captureProgress(g);
    let saved;
    g.onProgress = () => { saved = captureProgress(g); };
    g.isScreenReady = () => false;
    assert(!returnToCheckpoint(g, offer));
    assert.deepEqual(captureProgress(g), before);
    assert(!saved);
    g.isScreenReady = () => true;
    assert(returnToCheckpoint(g, offer));
    assert(!returnToCheckpoint(g, offer));
    assert.equal(saved.coinCount, coinCount - offer.cost);
    for (const k of ['score', 'lives', 'collectedCoins', 'collectedItems', 'collectedHearts', 'inventory',
      'shield', 'unlockedRoutes', 'storiesSeen', 'arrows', 'ownedAbilities']) assert.deepEqual(saved[k], before[k], k);
    restoreProgress(g, saved);
    const destination = rome ? { level: 'rome', screen: 'screen-1', x: 90, y: 420 } : point;
    assertAt(g, destination);
    assert.deepEqual(g.checkpoint, rome ? null : point);
    assert(!checkpointOffer(g));
    g.state = 'over';
    startGame(g);
    assertAt(g, destination);
  }
  const g = createGame({ legacy: false });
  restoreProgress(g, { location, checkpoint: { ...point, x: 999 }, coinCount: 19 });
  assert(!checkpointOffer(g));
  assert(!returnToCheckpoint(g, null));
  assert.equal(g.coinCount, 19);
});

test('retiring the Heights flag keeps valid saves and redirects only old Hollow returns', async () => {
  const { restoreProgress, checkpointOffer } = await import('../docs/js/game.js');
  const checkpoint = { level: 'alps-heights', screen: 'alps-heights-1', x: 125, y: 460 };
  for (const location of [checkpoint, { ...checkpoint, screen: 'alps-heights-2', x: 202, y: 186 },
    { level: 'armor-cave', screen: 'armor-cave-1', x: 890, y: 460 }]) {
    const g = createGame({ legacy: false });
    restoreProgress(g, { location, checkpoint, coinCount: 13, inventory: ['armor'], shield: false,
      travelStack: [{ level: 'alps-heights', entry: { screen: 0, x: 159, y: 460 } }] });
    assert.equal(g.screen.id, location.screen);
    if (location.level === 'armor-cave') {
      assert(canStand(g.screen, g.player));
      assert.deepEqual(g.travelStack.at(-1).entry, LEVELS['alps-heights'].entries['armor-cave']);
    } else assertAt(g, location);
    assert(!g.shield && g.collectedItems.has('armor') && !g.story);
    assert(!g.checkpoint && !checkpointOffer(g));
    assert.equal(g.coinCount, 13);
    g.state = 'over';
    startGame(g);
    assert.equal(g.screen.id, 'screen-1');
  }
});
