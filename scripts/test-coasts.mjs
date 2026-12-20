import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import {
  acceptPassage, buyService, captureProgress, closeInteraction, createGame, dismissStory,
  doorPromptLabel, giveItem, goToLevel, nearbyDoor,
  nearbyHoldTarget, reopenStory, restoreProgress, startGame, travelDoor, travelEdge, update,
} from '../docs/js/game.js';
import { createSaveStore } from '../docs/js/saves.js';
import { H, LEVELS, screenAt } from '../docs/js/screens.js';
import { journalEntries } from '../docs/js/story.js';
import { besideDoor, canStand, edgePoint, STEP } from '../docs/js/world.js';
import { planCrossing } from './screen-crossing.mjs';

const { 'gaul-coast': gaul, 'britain-coast': britain, 'hadrians-wall': wall } = LEVELS;
const levels = [gaul, britain, wall];
const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });
const asset = path => new URL(path, new URL('../docs/', import.meta.url));

function peaceful(g) {
  g.enemies.fill({ alive: false });
  g.spawnTimer = Infinity;
}

function enter(g, level, index, point = screenAt(level, index).respawn.left) {
  assert(goToLevel(g, level.id, { screen: index, ...point }));
  peaceful(g);
}

function clearStory(g) {
  tick(g);
  if (g.story) dismissStory(g);
}

function settle(g) {
  for (let i = 0; i < 180 && (g.slide || g.fade); i++) {
    tick(g);
    assert.equal(g.story, null, 'parchment waits for the transition');
  }
  assert(!g.slide && !g.fade);
  peaceful(g);
}

function pathToEdge(g, dir) {
  for (const input of planCrossing(g.screen, g.player, dir)) {
    tick(g, input);
    if (g.story?.awardsAbility === 'bow') dismissStory(g);
  }
}

function pushEdge(g, dir) {
  const from = g.screen;
  for (let i = 0; i < 600 && g.screen === from && !g.fade; i++) tick(g, { moveX: dir });
  settle(g);
  assert.notEqual(g.screen, from, `could not leave ${from.id}`);
}

function advanceTo(g, id) {
  while (g.screen.id !== id) {
    clearStory(g);
    pathToEdge(g, 1);
    pushEdge(g, 1);
  }
  clearStory(g);
}

function approach(g, id) {
  const door = g.screen.doors.find(item => item.id === id);
  assert(door, id);
  // Route through the actual collision before stopping inside the hold area.
  const support = ({ x, y }) => g.screen.solids.findIndex(s => s.x0 <= x && x <= s.x1 && s.top === y);
  const start = support(g.player), end = support(door);
  if (start !== end) {
    const solids = g.screen.solids.slice(Math.min(start, end), Math.max(start, end) + 1);
    for (const input of planCrossing({ ...g.screen, solids }, g.player, Math.sign(end - start))) {
      tick(g, input);
      if (g.story?.awardsAbility === 'bow') dismissStory(g);
      if (nearbyDoor(g) === door) break;
    }
  }
  for (let i = 0; i < 300 && nearbyDoor(g) !== door; i++) {
    tick(g, { moveX: Math.sign(door.x - g.player.x) });
  }
  assert.equal(nearbyDoor(g), door, `could not approach ${g.screen.id}.${id}`);
  return door;
}

function hold(g) {
  for (let i = 0; i < 123 && !g.fade && !g.story && !g.interaction; i++) tick(g, { doorHeld: true });
}

function webpHeader(path) {
  const bytes = readFileSync(asset(path));
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', path);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', path);
  return bytes;
}

test('all 15 new rooms use WebP paintings, fixed patrols and cross both ways with real inputs', () => {
  const g = createGame({ legacy: false });
  startGame(g);
  const counts = [[1, 2, 3, 3, 0], [1, 2, 3, 4, 4], [2, 3, 4, 4, 4]];
  const coins = [[3, 3, 4, 4, 0], [3, 3, 4, 4, 5], [3, 4, 4, 5, 5]];
  const guards = ['gaul-coast-bot', 'britain-bot', 'wall-bot'];
  const heartScreens = [3, 1, 2];
  for (const [zone, level] of levels.entries()) {
    assert.equal(level.screens.length, 5);
    const bot = webpHeader(M.bots[guards[zone]].src);
    assert.equal(bot.toString('ascii', 12, 16), 'VP8X');
    assert(bot[20] & 0x10, 'bot has alpha');
    for (const [index, id] of level.screens.entries()) {
      const screen = screenAt(level, index);
      assert.equal(id, `${level.id}-${index + 1}`);
      const painting = webpHeader(screen.background.image);
      assert.equal(painting.toString('ascii', 12, 16), 'VP8 ');
      assert.equal(painting.readUInt16LE(26) & 0x3fff, 960);
      assert.equal(painting.readUInt16LE(28) & 0x3fff, 540);
      assert(screen.enemies.fixedRoster);
      assert.equal(screen.enemies.max, counts[zone][index]);
      assert(screen.enemies.lanes.every(({ tier }) => tier === guards[zone] || (zone < 2 && tier === 'slime')));
      assert.equal(screen.coins.length, coins[zone][index]);
      assert.equal(screen.hearts.length, index === heartScreens[zone] ? 1 : 0);
      assert.equal(!!screen.flag, index === 4);
      for (const dir of [-1, 1]) {
        const side = dir === 1 ? 'left' : 'right';
        enter(g, level, index, edgePoint(screen, side));
        clearStory(g);
        pathToEdge(g, dir);
        const destination = dir === 1 ? screen.solids.at(-1) : screen.solids[0];
        assert.equal(g.player.y, destination.top, `${id} direction ${dir}`);
        assert(g.player.x > destination.x0 && g.player.x < destination.x1);
        assert.equal(g.lives, 3);
      }
    }
  }
  assert(ENEMY_TIERS['wall-bot'].contactDamage > ENEMY_TIERS['britain-bot'].contactDamage);
  assert(ENEMY_TIERS['britain-bot'].speed[0] > ENEMY_TIERS['gaul-coast-bot'].speed[0]);
});

test('the coast road requires crossing the whole Gaul pass and returns to the palisade', () => {
  const g = createGame({ legacy: false });
  startGame(g);
  peaceful(g);
  for (const [screen, id, destination] of [
    ['rome-3', 'gate', 'fields-1'],
    ['fields-5', 'stairs-up', 'alps-cave-1'],
    ['alps-cave-6', 'stairs-up', 'alps-heights-1'],
  ]) {
    advanceTo(g, screen);
    approach(g, id);
    hold(g);
    settle(g);
    assert.equal(g.screen.id, destination);
  }
  advanceTo(g, 'alps-heights-6');
  assert(!travelEdge(g, 'right'));
  approach(g, 'gaul-passage');
  assert(g.ownedAbilities.has('bow'));
  hold(g);
  settle(g);
  clearStory(g);
  assert.equal(g.screen.id, 'gaul-pass-1');
  assert(!travelEdge(g, 'left'));
  approach(g, 'alpine-return');
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'alps-heights-6');
  approach(g, 'gaul-passage');
  hold(g);
  settle(g);
  assert.equal(travelDoor(g, 'coast-road'), false);
  const heights = LEVELS['alps-heights'];
  for (const i of heights.screens.keys()) {
    const room = screenAt(heights, i);
    assert(room.doors.every(d => d.target?.level !== gaul.id));
    assert.deepEqual(room.doors.filter(d => d.target?.level === 'gaul-pass').map(d => d.id),
      i === heights.screens.length - 1 ? ['gaul-passage'] : []);
  }
  advanceTo(g, 'gaul-pass-6');
  const road = approach(g, 'coast-road');
  assert.equal(road.label, 'Road to the Coast of Gaul');
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'gaul-coast-1');
  approach(g, 'mountain-road');
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'gaul-pass-6');
  assert.equal(g.player.x, LEVELS['gaul-pass'].entries['coast-road'].x);
});

test('the general and ships enforce a per-slot Grail exchange followed by a round trip', () => {
  const storage = new Map();
  const saves = createSaveStore({
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  });
  const first = saves.create({});
  const second = saves.create({});
  let activeSlot = first;
  const g = createGame({ legacy: false });
  restoreProgress(g, saves.load(first).progress);
  enter(g, gaul, 4);
  const [general, ship] = g.screen.doors;
  assert.equal(general.kind, 'roman-general-v2');
  webpHeader(M.doors[general.kind].src);
  g.onProgress = game => saves.update(activeSlot, captureProgress(game));

  assert.equal(travelDoor(g, ship.id), false);
  clearStory(g);
  approach(g, general.id);
  hold(g);
  assert.equal(g.interaction?.kind, 'passage');
  closeInteraction(g);
  tick(g);
  hold(g);
  assert.equal(g.story, general.story);
  assert.equal(g.unlockedRoutes.size, 0);
  dismissStory(g);
  tick(g);
  giveItem(g, 'holy-grail');
  assert.equal(travelDoor(g, ship.id), false, 'carrying the Grail does not open the ship');
  assert.equal(doorPromptLabel(g, ship), 'Passage requires the Holy Grail');
  assert.equal(doorPromptLabel(g, general), 'Give the Holy Grail');
  hold(g);
  const handedOff = saves.load(first).progress;
  assert.deepEqual(handedOff.inventory, []);
  assert.deepEqual(handedOff.unlockedRoutes, [ship.requires]);

  activeSlot = second;
  restoreProgress(g, saves.load(second).progress);
  assert.equal(g.unlockedRoutes.size, 0);
  enter(g, gaul, 4, ship);
  assert.equal(nearbyHoldTarget(g), undefined);
  clearStory(g);
  hold(g);
  assert.equal(g.fade, null);

  activeSlot = first;
  restoreProgress(g, handedOff);
  peaceful(g);
  assert.equal(g.inventory.has('holy-grail'), false);
  assert.equal(doorPromptLabel(g, general), 'Passage granted');
  approach(g, ship.id);
  assert.equal(nearbyHoldTarget(g), ship);
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'britain-coast-1');
  const [returnShip] = g.screen.doors;
  assert.equal(g.player.x, besideDoor(g.screen, returnShip, returnShip.x).x);
  clearStory(g);
  approach(g, returnShip.id);
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'gaul-coast-5');
  assert.equal(g.inventory.has('holy-grail'), false);
  assert.equal(g.unlockedRoutes.has(ship.requires), true);
  approach(g, ship.id);
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'britain-coast-1');
});

test('the general is flanked by stationary soldiers and no hostile roster can respawn', () => {
  const g = createGame({ legacy: false });
  startGame(g);
  assert(goToLevel(g, gaul.id, 'britain-ship'));
  const soldiers = g.screen.soldiers.map(({ x, y }) => ({ x, y }));
  assert.equal(soldiers.length, 3);
  assert(webpHeader(M.equipment['roman-soldier'].src)[20] & 0x10);
  assert.deepEqual(g.screen.enemies.lanes, []);
  clearStory(g);
  for (let i = 0; i < 1200; i++) tick(g);
  assert.deepEqual(g.enemies, []);
  assert.deepEqual(g.screen.soldiers, soldiers);
  restoreProgress(g, { ...captureProgress(g), enemies: [{ tier: 'slime' }] });
  assert.deepEqual(g.enemies, []);
});

test('the Grail prompt and handoff take precedence over the unused Ostia offer', () => {
  const g = createGame({ legacy: false });
  restoreProgress(g, { coinCount: 23 });
  const [general] = screenAt(gaul, 4).doors;
  enter(g, gaul, 4, general);
  clearStory(g);

  assert.equal(doorPromptLabel(g, general), general.label);
  assert(giveItem(g, 'holy-grail'));
  assert.equal(nearbyHoldTarget(g), general);
  assert.equal(doorPromptLabel(g, general), 'Give the Holy Grail');
  hold(g);
  assert.equal(g.interaction, null);
  assert.equal(g.passageOffered, false);
  assert.equal(g.inventory.has('holy-grail'), false);
  assert(g.unlockedRoutes.has(general.unlocks));

  tick(g);
  assert.equal(doorPromptLabel(g, general), general.label);
  hold(g);
  assert.deepEqual(g.interaction, { kind: 'passage', passage: general.passage });
  assert(acceptPassage(g));
  assert.equal(g.coinCount, 3);
});

test('each slot gets one Ostia offer, with payment and the destination saved together', () => {
  const saves = createSaveStore();
  const poorSlot = saves.create({ coinCount: 19 });
  const paidSlot = saves.create({ coinCount: 23 });
  const g = createGame({ legacy: false });
  let active = poorSlot;
  g.onProgress = () => saves.update(active, captureProgress(g));

  function greet() {
    assert(goToLevel(g, gaul.id, 'britain-ship'));
    clearStory(g);
    approach(g, 'roman-general');
    hold(g);
  }

  restoreProgress(g, saves.load(active).progress);
  greet();
  assert.equal(g.interaction.kind, 'passage');
  assert.equal(acceptPassage(g), false);
  assert.equal(g.coinCount, 19);
  assert(saves.load(poorSlot).progress.passageOffered);
  closeInteraction(g);
  restoreProgress(g, saves.load(active).progress);
  greet();
  assert.equal(g.interaction, null);

  active = paidSlot;
  restoreProgress(g, saves.load(active).progress);
  greet();
  assert.equal(g.interaction.kind, 'passage');
  assert(acceptPassage(g));
  assert.equal(acceptPassage(g), false);
  assert.equal(g.coinCount, 3);
  assert.equal(g.level.id, gaul.id);
  const pending = saves.load(active).progress;
  assert.equal(pending.location.level, 'docks');
  assert.equal(pending.coinCount, 3);
  assert.deepEqual(pending.unlockedRoutes, []);
  settle(g);
  const arrival = LEVELS.docks.entries.boat;
  assert.equal(g.screen.id, LEVELS.docks.screens[arrival.screen]);
  assert.equal(g.player.x, arrival.x);
  restoreProgress(g, pending);
  assert.equal(g.screen.id, LEVELS.docks.screens[arrival.screen]);
  assert.equal(g.player.x, arrival.x);
  greet();
  assert.equal(g.interaction, null);
});

test('the Hollow returns to Heights 3 and the forge awards persistent armor that renews on restart', () => {
  const g = createGame({ legacy: false });
  const heights = LEVELS['alps-heights'];
  startGame(g);
  enter(g, heights, 0);
  assert(!g.screen.flag && !g.screen.doors.some(d => d.id === 'armor-cave'));
  advanceTo(g, 'alps-heights-3');
  approach(g, 'armor-cave');
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'armor-cave-1');
  assert(!g.inventory.has('armor'));
  approach(g, 'stairs-up');
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'alps-heights-3');
  assert.equal(g.player.x, heights.entries['armor-cave'].x);
  const forge = LEVELS['legion-forge'];
  enter(g, forge, 5);
  pathToEdge(g, 1);
  for (let i = 0; i < 480 && !g.inventory.has('armor'); i++) tick(g, { moveX: 1 });
  assert(g.inventory.has('armor'));
  assert(g.collectedItems.has('armor'));
  assert(g.shield);
  assert.equal(g.story?.id, 'armor');
  dismissStory(g);
  for (let i = 0; i < 200 && nearbyHoldTarget(g) !== g.screen.flag; i++) tick(g, { moveX: 1 });
  hold(g);
  const checkpoint = { level: forge.id, screen: g.screen.id, ...g.screen.flag };
  assert.deepEqual(g.checkpoint, checkpoint);
  restoreProgress(g, captureProgress(g));
  assert(!g.story);
  assert(g.shield);
  peaceful(g);
  function fall() {
    g.player.y = H + 111;
    tick(g);
  }
  fall();
  fall();
  assert.equal(g.lives, 1);
  assert(g.shield);
  fall();
  assert.equal(g.lives, 1);
  assert(!g.shield);
  restoreProgress(g, captureProgress(g));
  assert(g.inventory.has('armor'));
  assert(!g.shield);
  fall();
  for (let i = 0; i < 120; i++) tick(g);
  assert.equal(g.state, 'over');
  startGame(g);
  assert.equal(g.screen.id, checkpoint.screen);
  assert.equal(g.player.x, checkpoint.x);
  assert.equal(g.lives, 3);
  assert(g.shield);
  assert(g.collectedItems.has('armor'));
});

test('the Alexandria merchant pauses play and spends only the slot wallet', () => {
  const g = createGame({ legacy: false });
  startGame(g);
  const level = LEVELS.alexandria;
  enter(g, level, 1);
  g.lives = 1;
  g.coinCount = 25;
  g.collectedCoins.add('existing-coin');
  assert(buyService(g, 'heal') === false);
  approach(g, 'merchant');
  hold(g);
  assert.equal(g.interaction.kind, 'shop');
  const { time } = g;
  const { x } = g.player;
  tick(g, { moveX: 1, jumpHeld: true, attack: true });
  assert.equal(g.time, time);
  assert.equal(g.player.x, x);
  assert.equal(buyService(g, 'repair'), false);
  giveItem(g, 'armor');
  assert.equal(buyService(g, 'repair'), false);
  g.shield = false;
  const saves = createSaveStore();
  const slot = saves.create({});
  const other = saves.create({});
  g.onProgress = () => saves.update(slot, captureProgress(g));
  g.coinCount = 14;
  assert(buyService(g, 'heal'));
  assert.equal(buyService(g, 'heal'), false);
  assert.equal(buyService(g, 'repair'), false);
  g.coinCount = 15;
  assert(buyService(g, 'heal'));
  assert.equal(buyService(g, 'heal'), false);
  assert(buyService(g, 'repair'));
  assert.equal(buyService(g, 'repair'), false);
  assert.equal(g.lives, 3);
  assert.equal(g.coinCount, 0);
  assert(g.shield);
  assert(g.collectedCoins.has('existing-coin'));
  closeInteraction(g);
  restoreProgress(g, saves.load(slot).progress);
  assert.equal(g.lives, 3);
  assert.equal(g.coinCount, 0);
  assert(g.shield);
  assert(g.collectedCoins.has('existing-coin'));
  restoreProgress(g, saves.load(other).progress);
  assert(!g.inventory.has('armor'));
});

test('old Britannia saves resume safely at the revised tidal cut and lookout floor', () => {
  const game = createGame({ legacy: false });
  for (const [screen, x, y, expectedX] of [
    ['britain-coast-1', 400, 479, 400],
    ['britain-coast-1', 545, 479, 616],
    ['britain-coast-2', 594, 478, 594],
  ]) {
    restoreProgress(game, {
      location: { level: britain.id, screen, x, y, facing: 'left' },
      checkpoint: { level: britain.id, screen: 'britain-coast-5', x: 960, y: 443 },
      coinCount: 37,
    });
    assert.equal(game.screen.id, screen);
    assert.equal(game.player.x, expectedX);
    assert(canStand(game.screen, game.player));
    assert.equal(captureProgress(game).location.facing, 'left');
    assert.equal(game.coinCount, 37);
    assert.equal(game.checkpoint.screen, 'britain-coast-5');
  }
  assert(screenAt(britain, 0).doors.find(door => door.id === 'gaul-ship').embedded);
});

test('Britain leads to the Wall and the north road leads to the Pict Lands', () => {
  const g = createGame({ legacy: false });
  startGame(g);
  enter(g, britain, 4);
  pathToEdge(g, 1);
  for (let i = 0; i < 180; i++) tick(g, { moveX: 1 });
  assert.equal(g.screen.id, 'britain-coast-5');
  assert(!g.fade, 'walking into the outer boundary does not open the gate');
  approach(g, 'wall-gate');
  for (let i = 0; i < 30; i++) tick(g, { doorHeld: true });
  for (let i = 0; i < 60; i++) tick(g);
  assert(!g.fade);
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'hadrians-wall-1');
  approach(g, 'coast-gate');
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'britain-coast-5');
  assert.equal(g.travelStack.length, 0);

  enter(g, wall, 4);
  clearStory(g);
  approach(g, 'north-road');
  assert.equal(doorPromptLabel(g, nearbyDoor(g)), 'Road to the Pict Lands');
  assert.equal(nearbyHoldTarget(g).id, 'north-road');
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'pict-lands-1');
  assert.equal(travelEdge(g, 'left'), false);
  approach(g, 'wall-return');
  for (let i = 0; i < 35; i++) tick(g, { doorHeld: true });
  for (let i = 0; i < 55; i++) tick(g);
  assert.equal(g.screen.id, 'pict-lands-1');
  assert(!g.fade);
  hold(g);
  settle(g);
  assert.equal(g.screen.id, 'hadrians-wall-5');
});

test('the three coastal parchments auto-open once per save, reopen and appear in Journal order', () => {
  const g = createGame({ legacy: false });
  restoreProgress(g);
  const fresh = captureProgress(g);
  const visits = [[gaul, 4], [britain, 0], [wall, 4]];
  const ids = [];
  for (const [level, index] of visits) {
    enter(g, level, index);
    tick(g);
    const story = g.story;
    assert.equal(story, g.screen.stories[0]);
    ids.push(story.id);
    assert.equal(journalEntries(g.storiesSeen).at(-1), story);
    const savedOpen = JSON.parse(JSON.stringify(captureProgress(g)));
    restoreProgress(g, savedOpen);
    peaceful(g);
    tick(g);
    assert.equal(g.story, null, 'restoring the open parchment does not show it again');
    assert.equal(reopenStory(g), story);
    dismissStory(g);
    enter(g, level, index);
    tick(g);
    assert.equal(g.story, null, 'return visits leave the parchment closed');
  }
  assert.deepEqual(journalEntries(g.storiesSeen).map(story => story.id), ids);
  restoreProgress(g, fresh);
  assert.deepEqual(journalEntries(g.storiesSeen), []);
  for (const [level, index] of visits) {
    enter(g, level, index);
    tick(g);
    assert.equal(g.story, g.screen.stories[0]);
    dismissStory(g);
  }
});

test('coastal patrols spawn clear of doors, entry points, the player and pits', t => {
  let seed = 53;
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const g = createGame({ legacy: false });
  startGame(g);
  for (const level of levels) {
    for (const [index, id] of level.screens.entries()) {
      const screen = screenAt(level, index);
      const spawned = new Set();
      for (const side of ['left', 'right']) {
        assert(goToLevel(g, level.id, { screen: index, ...edgePoint(screen, side) }));
        const seen = new Set();
        for (let frame = 0; frame < 15 / STEP; frame++) {
          for (const [slot, e] of g.enemies.entries()) {
            if (!e.alive) continue;
            const { lane, tier, patrol: [left, right] } = screen.enemies.lanes[slot];
            const { width } = ENEMY_TIERS[tier];
            assert.equal(e.tier, tier, id);
            assert.equal(e.lane, screen.solids[lane], id);
            assert.equal(e.lane.top, e.y, id);
            assert(e.x - width / 2 >= left - 0.001 && e.x + width / 2 <= right + 0.001, id);
            assert(screen.doors.every(d => Math.abs(d.x - e.x) >= (d.w + width) / 2), id);
            if (seen.has(slot)) continue;
            assert(Math.hypot(g.player.x - e.x, g.player.y - e.y) > 230, id);
            assert(Math.hypot(g.respawn.x - e.x, g.respawn.y - e.y) > (frame ? 100 : 230), id);
            seen.add(slot);
            spawned.add(slot);
          }
          tick(g);
          if (g.story) dismissStory(g);
        }
      }
      assert.equal(spawned.size, screen.enemies.max, `${id}: missing patrol slot`);
    }
  }
});

test('reduced motion switches coastal screens without a horizontal slide', () => {
  const g = createGame({ legacy: false });
  startGame(g);
  g.reducedMotion = true;
  enter(g, gaul, 0);
  pathToEdge(g, 1);
  pushEdge(g, 1);
  assert.equal(g.screen.id, 'gaul-coast-2');
  assert.equal(g.slide, null);
});
