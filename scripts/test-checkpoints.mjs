import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createGame, goToLevel, MAX_LIVES, startGame, update } from '../docs/js/game.js';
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

function walkToFlag(g, level) {
  const index = level.screens.length - 1;
  const screen = screenAt(level, index);
  assert.deepEqual(level.screens.filter((_, i) => screenAt(level, i).flag), [screen.id]);
  assert(canStand(screen, screen.flag));
  const start = edgePoint(screen, 'left');
  assert(goToLevel(g, level.id, { screen: index, ...start }));
  g.enemies.length = 0;
  g.spawnTimer = 100;
  for (const controls of planCrossing(screen, start, 1)) tick(g, controls);
  for (let i = 0; i < 5 / STEP && g.checkpoint?.screen !== screen.id; i++) tick(g, { moveX: 1 });
  assert.equal(g.checkpoint?.screen, screen.id);
  return { level: level.id, screen: screen.id, ...screen.flag };
}

function assertAt(g, { level, screen, x, y }) {
  assert.deepEqual({ level: g.level.id, screen: g.screen.id, x: g.player.x, y: g.player.y }, { level, screen, x, y });
}

test('reaching each final flag saves its location and shows a toast once', () => {
  const g = createGame();
  startGame(g);
  for (const [i, level] of Object.values(LEVELS).entries()) {
    const checkpoint = walkToFlag(g, level);
    assert.deepEqual(JSON.parse(storage.get(KEY)), checkpoint);
    assert.equal(g.toast.text, 'Checkpoint saved');
    assert(g.toast.t < 2.2);
    for (let frame = 0; frame < 280; frame++) tick(g);
    assert(g.toast.t > 2.2);
    assert.equal(writes, i + 1);
  }
});

test('reload places both the title and the new run at the last flag', () => {
  const g = createGame();
  startGame(g);
  walkToFlag(g, LEVELS.rome);
  const checkpoint = walkToFlag(g, LEVELS.dungeon);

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
  const checkpoint = walkToFlag(g, LEVELS.docks);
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
