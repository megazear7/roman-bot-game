import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cancelGameplayInput, captureProgress, COIN_LOSS_DURATION, createGame, goToLevel, readLegacyProgress,
  restoreProgress, startGame, travelEdge, update,
} from '../docs/js/game.js';
import { enemySpawn, ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import { createInput } from '../docs/js/input.js';
import { ADJECTIVES, NOUNS, createSaveStore, pickSaveName, SAVE_KEY } from '../docs/js/saves.js';
import { H, LEVELS, screenAt, START } from '../docs/js/screens.js';
import { canStand, edgePoint, STEP } from '../docs/js/world.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

test('save names come from two lists of at least 40 unique Roman words', () => {
  for (const words of [ADJECTIVES, NOUNS]) {
    assert(words.length >= 40);
    assert.equal(new Set(words).size, words.length);
    assert(words.every(word => /^[A-Z][a-z]+$/.test(word)));
  }
  const names = new Set();
  for (let i = 0; i < ADJECTIVES.length * NOUNS.length; i++) {
    const name = pickSaveName(names, () => 0);
    const [adjective, noun, extra] = name.split(' ');
    assert(ADJECTIVES.includes(adjective));
    assert(NOUNS.includes(noun));
    assert.equal(extra, undefined);
    assert(!names.has(name));
    names.add(name);
  }
  assert.equal(pickSaveName(names, () => 0), null);
});

test('independent slots survive reload, update and deletion without sharing state', () => {
  const storage = memoryStorage();
  const saves = createSaveStore(storage);
  const progress = { lives: 2, score: 25, collectedCoins: ['coin'] };
  const first = saves.create(progress);
  const second = saves.create({});
  progress.collectedCoins.push('unsaved');
  assert.deepEqual(saves.load(first).progress.collectedCoins, ['coin']);
  assert(saves.update(first, { lives: 1, score: 45 }));
  const reloaded = createSaveStore(storage);
  assert.equal(reloaded.list()[0].id, first);
  assert.deepEqual(reloaded.load(first).progress, { lives: 1, score: 45 });
  assert.deepEqual(reloaded.load(second).progress, {});
  assert.notEqual(reloaded.load(first).name, reloaded.load(second).name);

  assert(reloaded.remove(first));
  assert(!saves.update(first, { lives: 3 }));
  assert(!saves.remove(first));
  assert.equal(saves.load(first), undefined);
  assert.deepEqual(saves.list().map(slot => slot.id), [second]);
  assert(createSaveStore(storage).create({}) > second);
});

test('unavailable storage keeps the session playable', () => {
  const storage = memoryStorage();
  const saves = createSaveStore(storage);
  const id = saves.create({ score: 25 });
  storage.setItem = () => { throw new Error('Quota exceeded'); };
  assert(saves.update(id, { score: 50 }));
  assert(!saves.persistent);
  assert.equal(saves.load(id).progress.score, 50);
  assert.equal(createSaveStore(storage).load(id).progress.score, 25);
});

test('legacy flags and collected hearts migrate once, including after deletion', () => {
  const storage = memoryStorage();
  const screen = screenAt(LEVELS.docks, LEVELS.docks.screens.length - 1);
  const checkpoint = { level: 'docks', screen: screen.id, ...screen.flag };
  const heart = JSON.stringify(['rome', 'screen-2', 'existing-heart']);
  storage.setItem('romanBot.checkpoint', JSON.stringify(checkpoint));
  storage.setItem('romanBot.collectedHearts', JSON.stringify([heart]));
  const saves = createSaveStore(storage);
  saves.migrate(readLegacyProgress(storage));
  const [slot] = saves.list();
  const game = createGame({ legacy: false });
  restoreProgress(game, slot.progress);
  assert.deepEqual(game.checkpoint, checkpoint);
  assert.equal(game.screen, screen);
  assert.deepEqual([...game.collectedHearts], [heart]);
  assert(saves.remove(slot.id));
  const reloaded = createSaveStore(storage);
  reloaded.migrate(readLegacyProgress(storage));
  assert.deepEqual(reloaded.list(), []);
});

test('loading restores a run and a new game clears all of its progress', () => {
  const storage = memoryStorage();
  const saves = createSaveStore(storage);
  const game = createGame({ legacy: false });
  const level = LEVELS.docks;
  const last = level.screens.length - 1;
  const screen = screenAt(level, last);
  const checkpoint = { level: level.id, screen: screen.id, ...screen.flag };
  const coin = JSON.stringify([level.id, screen.id, 0]);
  const id = saves.create({
    location: { ...checkpoint, facing: 'left' },
    checkpoint, lives: 1, score: 35, collectedCoins: [coin], collectedHearts: ['collected-heart'],
    travelStack: [{ level: START.level, entry: LEVELS[START.level].entries[START.entry] }],
    enemies: Array(screen.enemies.max).fill(null), spawnTimer: 2,
  });
  restoreProgress(game, saves.load(id).progress);
  assert.equal(game.screen, screen);
  assert.equal(game.player.x, checkpoint.x);
  assert.equal(game.player.dir, -1);
  assert.equal(game.lives, 1);
  assert.equal(game.score, 35);
  assert.equal(game.coinCount, 1);
  assert(game.collectedCoins.has(coin));
  assert(game.collectedHearts.has('collected-heart'));
  assert(game.enemies.every(enemy => !enemy.alive));
  assert.equal(game.spawnTimer, 2);
  assert.equal(game.travelStack.length, 1);
  assert.deepEqual(game.checkpoint, checkpoint);
  const freshId = saves.create({});
  restoreProgress(game, saves.load(freshId).progress);
  assert.equal(game.level.id, START.level);
  assert.equal(game.screenIndex, LEVELS[START.level].entries[START.entry].screen);
  assert.equal(game.lives, 3);
  assert.equal(game.score, 0);
  assert.equal(game.coinCount, 0);
  assert.equal(game.collectedCoins.size, 0);
  assert.equal(game.collectedHearts.size, 0);
  assert.equal(game.travelStack.length, 0);
  assert.equal(game.checkpoint, null);
  assert.equal(game.spawnTimer, -1);
  assert.equal(saves.load(id).progress.score, 35);
});

for (const [coins, kept] of [[6, 3], [5, 3], [0, 0], [1, 1]]) {
  test(`dying with ${coins} coins saves ${kept} and animates the loss after restart`, () => {
    globalThis.navigator ??= {};
    const storage = memoryStorage();
    const saves = createSaveStore(storage);
    const id = saves.create({ coinCount: coins, lives: 2 });
    const other = saves.create({ coinCount: 19 });
    const g = createGame({ legacy: false });
    g.onProgress = () => saves.update(id, captureProgress(g));
    restoreProgress(g, saves.load(id).progress);

    g.player.y = H + 120;
    update(g, STEP, { moveX: 0 });
    assert.equal(g.lives, 1);
    assert.equal(g.coinCount, coins, 'a nonfatal fall only costs a heart');
    assert.equal(g.coinLossFx, null);

    g.player.y = H + 120;
    update(g, STEP, { moveX: 0 });
    assert(g.player.dead);
    assert.equal(g.coinCount, kept);
    assert.equal(saves.load(id).progress.coinCount, kept);
    assert.equal(g.coinLossFx, null, 'the effect waits for respawn');
    for (let i = 0; i < 120; i++) update(g, STEP, { moveX: 0 });
    assert.equal(g.state, 'over');
    assert.equal(g.coinLossFx, null);

    const reloaded = createSaveStore(storage);
    restoreProgress(g, reloaded.load(id).progress);
    assert.equal(g.coinCount, kept, 'reloading game over does not deduct again');
    startGame(g);
    assert.equal(g.state, 'playing');
    assert(!g.player.dead);
    assert.equal(g.coinCount, kept);
    const lost = coins - kept;
    assert.deepEqual(g.coinLossFx, lost ? { lost, startedAt: g.time } : null);
    assert.equal(reloaded.load(id).progress.coinCount, kept);
    assert.equal(reloaded.load(id).progress.coinsLostOnDeath, undefined);
    assert.equal(reloaded.load(other).progress.coinCount, 19);

    const x = g.player.x;
    update(g, STEP, { moveX: 1, attack: true });
    assert(g.player.x > x && g.player.attackT === 0, 'the effect does not block movement or attacks');
    assert.equal(!!g.coinLossFx, lost > 0);
    for (let t = 0; t <= COIN_LOSS_DURATION; t += STEP) update(g, STEP, { moveX: 0 });
    assert.equal(g.coinLossFx, null);
  });
}

test('an existing game-over save settles its coin penalty once on load', () => {
  const g = createGame({ legacy: false });
  restoreProgress(g, { coinCount: 7, lives: 0 });
  assert.equal(g.coinCount, 4);
  restoreProgress(g, captureProgress(g));
  assert.equal(g.coinCount, 4);
  startGame(g);
  assert.equal(g.coinLossFx.lost, 3);
});

test('screen changes autosave safe arrivals and commit route history at the fade midpoint', () => {
  const storage = memoryStorage();
  const saves = createSaveStore(storage);
  const id = saves.create({});
  const game = createGame({ legacy: false });
  restoreProgress(game);
  game.onProgress = g => saves.update(id, captureProgress(g));
  const priorScreen = game.screen;
  assert(travelEdge(game, 'right'));
  assert(game.slide);
  const snapshot = JSON.parse(storage.getItem(SAVE_KEY)).slots[0].progress;
  assert.notEqual(priorScreen, game.screen);
  assert.equal(snapshot.location.screen, game.screen.id);
  assert.equal(snapshot.location.x, game.slide.target.x);
  assert.equal(snapshot.location.y, game.slide.target.y);

  const origin = edgePoint(game.screen, 'right');
  assert(goToLevel(game, 'docks', 'east', { via: origin }));
  assert.equal(game.travelStack.length, 1);
  assert.equal(captureProgress(game).travelStack.length, 0);
  while (game.fade && !game.fade.entered) update(game, STEP, { moveX: 0 });
  const landed = saves.load(id).progress;
  assert.equal(landed.location.level, 'docks');
  assert.equal(landed.travelStack.length, 1);
  assert.equal(landed.travelStack[0].level, START.level);
});

test('saving an encounter restores surviving enemies to their lanes and keeps empty roster slots', () => {
  const game = createGame({ legacy: false });
  restoreProgress(game);
  assert(goToLevel(game, 'dungeon', 'west'));
  const spawn = enemySpawn(game.screen.enemies.lanes[0]);
  const lane = game.screen.solids[spawn.lane];
  const tier = ENEMY_TIERS[spawn.tier];
  const min = lane.x0 + tier.width / 2;
  const max = lane.x1 - tier.width / 2;
  game.enemies.fill({ alive: false });
  game.enemies[0] = {
    alive: true, lane, tier: tier.id, hp: tier.hp - 1, x: min, y: lane.top,
    min, max, dir: 1, speed: tier.speed[0], phase: 2, spawnT: 0.9,
  };
  game.spawnTimer = 2;
  const saved = JSON.parse(JSON.stringify(captureProgress(game)));
  restoreProgress(game, saved);
  assert.equal(game.enemies[0].lane, lane);
  assert.equal(game.enemies[0].hp, tier.hp - 1);
  assert.deepEqual(captureProgress(game).enemies, saved.enemies);
  assert.equal(game.spawnTimer, 2);
});

test('a menu reset drops held keys, pending taps and gameplay holds', t => {
  const game = createGame({ legacy: false });
  restoreProgress(game);
  assert(goToLevel(game, 'rome', 'ostia-road'));
  const target = game.screen.doors[0];
  Object.assign(game.player, { x: target.x, y: target.y });
  const canvas = new EventTarget();
  const win = new EventTarget();
  globalThis.addEventListener = win.addEventListener.bind(win);
  globalThis.matchMedia = () => ({ matches: false });
  t.after(() => {
    delete globalThis.addEventListener;
    delete globalThis.matchMedia;
  });
  const input = createInput(canvas, game, { ox: 0, oy: 0, scale: 1 });
  input.state.enabled = true;
  input.layout(1024, 576);
  const key = (code, repeat = false) =>
    win.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat }));
  const touch = type => canvas.dispatchEvent(Object.assign(new Event(type), {
    pointerType: 'touch', pointerId: 1, clientX: target.x, clientY: target.y,
  }));
  key('KeyE');
  input.poll();
  update(game, STEP, input.state);
  assert(game.doorProgress > 0);
  touch('pointerdown');

  input.state.enabled = false;
  input.reset();
  cancelGameplayInput(game);
  key('KeyJ');
  touch('pointerup');
  input.state.enabled = true;
  key('KeyE', true);
  input.poll();
  assert.equal(game.doorProgress, 0);
  assert.equal(game.doorHold, null);
  assert(!input.state.attack);
  assert(!input.state.doorHeld);
  key('KeyE');
  input.poll();
  assert(input.state.doorHeld);
});

test('old interior saves, falls and return points use safe ground on the redesigned routes', () => {
  const game = createGame({ legacy: false });
  for (const [level, index, x, y] of [
    ['praetorium-prison-2', 1, 510, 520], ['praetorium-prison-2', 1, 270, 460],
    ['judaean-hills', 2, 567, 490], ['judaean-hills', 2, 820, 411],
    ['caesarea', 2, 526, 383], ['caesarea', 2, 522, 432],
    ['dungeon', 4, 512, 448], ['slave-ship', 1, 330, 448], ['hillfort', 2, 282, 439],
    ['silva-hercynia', 3, 300, 452], ['desert', 2, 463, 463],
    ['wilderness', 2, 457, 506], ['hillfort-pits-1', 1, 517, 461],
    ['iter-emerita', 3, 460, 452], ['hierosolyma', 2, 656, 492],
    ['masada-1', 1, 462, 495], ['masada-1', 1, 350, 427],
    ['arena-cells-1', 1, 555, 462], ['sibyl-cave-1', 1, 450, 462],
    ['mine-1', 1, 490, 461], ['pyramid-d1', 1, 250, 427], ['pyramids', 4, 296, 438],
    ['pyramid-d1', 3, 260, 427], ['pyramids', 2, 420, 438],
  ]) {
    const room = screenAt(LEVELS[level], index);
    const point = { x, y, facing: 'left' };
    const coin = JSON.stringify([level, room.id, 0]);
    assert(!canStand(room, point), room.id);
    restoreProgress(game, {
      location: { level, screen: room.id, ...point }, respawn: point,
      travelStack: [{ level, entry: { screen: index, ...point } }],
      collectedCoins: [coin], lives: 3, coinCount: 17, unlockedRoutes: ['caesarea-passage'],
    });
    assert.equal(game.screen, room);
    for (const landing of [game.player, game.respawn, game.travelStack[0].entry]) {
      assert(canStand(room, landing), room.id);
      assert(Math.abs(landing.x - x) < 180, room.id);
    }
    game.player.y = H + 120;
    update(game, STEP, { moveX: 0 });
    assert.equal(game.lives, 2);
    const saved = captureProgress(game);
    restoreProgress(game, saved);
    assert.equal(game.screen, room);
    assert(canStand(room, game.player));
    assert.deepEqual(captureProgress(game).location, saved.location);
    assert(game.unlockedRoutes.has('caesarea-passage'));
    assert(!game.coins[0].alive);
    assert.equal(game.coinCount, 17 + game.collectedCoins.size - 1);
  }
});

test('old eastern patrols keep wounds and vacant slots through two loads', () => {
  for (const [level, index, tier, y, east] of [
    ['pyramid-d1', 1, 'mummy-bot', 425, 5],
    ['pyramid-d1', 3, 'mummy-bot', 427, 3], ['pyramids', 2, 'scarab-bot', 444, 5],
  ]) {
    const game = createGame({ legacy: false });
    const room = screenAt(LEVELS[level], index);
    let saved = {
      location: { level, screen: room.id, ...room.respawn.left }, lives: 3,
      enemies: [null, { tier, lane: 2, y, min: 780, max: 925, x: 865, hp: 1, speed: 88,
        dir: -1, phase: 1, spawnT: 5 }],
    };
    for (let load = 0; load < 2; load++) {
      restoreProgress(game, saved);
      const [empty, enemy] = game.enemies;
      assert(!empty.alive);
      assert(enemy.alive && enemy.tier === tier && enemy.hp === 1);
      assert.equal(enemy.lane, room.solids[east]);
      assert.equal(enemy.y, enemy.lane.top);
      assert(enemy.lane.x0 <= enemy.min && enemy.min <= enemy.x &&
        enemy.x <= enemy.max && enemy.max <= enemy.lane.x1);
      saved = captureProgress(game);
    }
  }
});

test('Masada and Sandstone Halls retain distinct histories and original collectible indices', () => {
  const masada = screenAt(LEVELS['masada-1'], 1);
  const halls = screenAt(LEVELS['pyramid-d1'], 1);
  assert.deepEqual(masada.legacySolids, halls.previousSolids);
  assert.notEqual(masada.legacySolids, halls.previousSolids);
  assert.deepEqual(masada.previousSolids, [{ x0: 0, x1: 1024, top: 495 }]);
  assert.notDeepEqual(masada.solids, halls.solids);
  for (const [level, room] of [['masada-1', masada], ['pyramid-d1', halls]]) {
    for (const index of [0, 1]) {
      const g = createGame({ legacy: false });
      restoreProgress(g, {
        location: { level, screen: room.id, x: 240, y: 427, facing: 'left' },
        collectedCoins: [JSON.stringify([level, room.id, index])],
        collectedHearts: [JSON.stringify(['masada-1', masada.id, 'masada-1-heart'])],
      });
      assert.equal(g.screen, room);
      assert.deepEqual(g.coins.map(c => c.alive), [index !== 0, index !== 1]);
      assert.equal(g.hearts.length, 0);
    }
  }
});

test('preview players in either moved tier keep their room, flag and dash, and climb out through Ostia', () => {
  const crypt = { level: 'dungeon3', entry: { screen: 5, x: 240, y: 337, facing: 'right' } };
  const aqueduct = { level: 'aqueduct', entry: { screen: 5, x: 800, y: 427, facing: 'left' } };
  for (const level of ['aqueduct', 'vault']) for (const learned of [false, true]) {
    const g = createGame({ legacy: false });
    const room = screenAt(LEVELS[level], 5);
    const checkpoint = { level, screen: room.id, ...room.flag, facing: 'left' };
    const location = { ...checkpoint, x: level === 'vault' ? 847 : 886 };
    const progress = {
      lives: 3, location, checkpoint, inventory: ['holy-grail'],
      collectedItems: learned ? ['spectral-helm', 'holy-grail'] : ['holy-grail'],
      collectedCoins: [JSON.stringify([level, room.id, 1])],
      travelStack: level === 'vault' ? [crypt, aqueduct] : [crypt],
      storiesSeen: learned ? ['ability-dash-learned'] : [],
      ownedAbilities: learned ? ['bow', 'dash'] : ['bow'], arrows: 3,
      slottedAbility: 'bow', secondSlottedAbility: learned ? 'dash' : null,
      abilityTimers: learned ? { dash: 6.5 } : {},
    };
    restoreProgress(g, progress);
    assert.deepEqual(captureProgress(g).location, location);
    assert.deepEqual(g.checkpoint, checkpoint);
    assert(!g.travelStack.length && !g.coins[1].alive && g.coins[2].alive);
    assert.equal(g.secondSlottedAbility, learned ? 'dash' : null);
    assert.equal(g.abilityTimers.dash, learned ? 6.5 : undefined);
    assert(!g.screen.items?.length);
    update(g, STEP, { moveX: 0 });
    assert(!g.story && g.inventory.has('holy-grail') && g.arrows === 3);
    for (const tier of level === 'vault' ? ['vault'] : ['aqueduct', 'vault']) {
      const first = screenAt(LEVELS[tier], 0);
      const [door] = first.doors;
      const point = { level: tier, screen: first.id, x: door.x, y: door.y, facing: 'left' };
      restoreProgress(g, { ...captureProgress(g), location: point, respawn: point, enemies: undefined });
      for (let i = 0; i < 120 * 3; i++) update(g, STEP, { moveX: 0, doorHeld: true });
      assert.equal(g.screen.id, tier === 'vault' ? 'docks-cranes' : 'vault-6');
      assert(canStand(g.screen, g.player));
    }
    assert(!g.travelStack.length);
    assert(goToLevel(g, 'chasm', { screen: 5, x: 847, y: 281, facing: 'right' }));
    update(g, STEP, { moveX: 0 });
    assert.equal(g.story?.id, learned ? undefined : 'ability-dash-learned');
    assert(g.ownedAbilities.has('dash') && g.collectedItems.has('spectral-helm'));
  }
});
