import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import {
  bookCoastalPassage, buyService, canBuyRepair, captureProgress, coastalDestinations, createGame,
  dismissStory, goToLevel, heartIsShielded, nearbyHoldTarget, reopenStory, restoreProgress, startGame,
  travelDoor, travelEdge, update,
} from '../docs/js/game.js';
import { H, LEVELS, PORTS, screenAt } from '../docs/js/screens.js';
import { createSaveStore } from '../docs/js/saves.js';
import { journalEntries } from '../docs/js/story.js';
import { canStand, STEP } from '../docs/js/world.js';
import { planCrossing, planLanding } from './screen-crossing.mjs';

const regions = {
  caesarea: 5,
  'judaean-hills': 5,
  hierosolyma: 5,
  'praetorium-prison-1': 3,
  'praetorium-prison-2': 3,
  wilderness: 5,
  'masada-1': 3,
  'masada-2': 3,
};
const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });

function quiet(g) {
  g.enemies.fill({ alive: false });
  g.spawnTimer = Infinity;
}

function visit(g, level, screen, point) {
  assert(goToLevel(g, level, { screen, ...point }));
  quiet(g);
}

function settle(g) {
  for (let i = 0; i < 240 && (g.slide || g.fade); i++) tick(g);
  assert(!g.fade && !g.slide);
  quiet(g);
}

function hold(g, target) {
  assert.equal(nearbyHoldTarget(g), target);
  for (let i = 0; i < 122 && !g.story && !g.fade && !g.interaction; i++) tick(g, { doorHeld: true });
}

function fresh(progress) {
  const g = createGame({ legacy: false });
  restoreProgress(g, progress);
  return g;
}

function slots(g) {
  let data = null;
  const store = createSaveStore({ getItem: () => data, setItem: (_, next) => { data = next; } });
  const selected = store.create(captureProgress(g));
  const other = store.create(captureProgress(g));
  g.onProgress = () => store.update(selected, captureProgress(g));
  return { saved: () => store.load(selected).progress, other: () => store.load(other).progress };
}

function readStory(g, id) {
  assert.equal(g.story?.id, id);
  assert(dismissStory(g));
}

test('the Roman deserter unlocks Caesarea in just one slot and the normal booking charges 50 coins once', () => {
  const g = fresh({ unlockedRoutes: ['coastal-travel'], storiesSeen: ['ostia-alexandria-rumor'] });
  const { saved, other } = slots(g);
  const ostia = screenAt(LEVELS.docks, 1).port;
  visit(g, 'docks', 1, ostia);
  assert(!coastalDestinations(g).some(port => port.level === 'caesarea'));

  const deserter = screenAt(LEVELS.rhine, 4).doors.find(door => door.id === 'roman-deserter');
  visit(g, 'rhine', 4, deserter);
  tick(g);
  assert.equal(g.story, null, 'approach alone does not start the conversation');
  hold(g, deserter);
  assert.match(g.story.text, /Zenon of Tyre.*Caesarea Maritima/);
  readStory(g, 'rhine-deserter');
  assert.deepEqual(journalEntries(g.storiesSeen).at(-1)?.title, 'The Deserter’s Testimony');
  restoreProgress(g, saved());
  assert(g.discoveredPorts.has('caesarea') && g.unlockedRoutes.has('caesarea-passage'));
  assert(!other().discoveredPorts.includes('caesarea') && !other().unlockedRoutes.includes('caesarea-passage'));
  tick(g);
  assert.equal(g.story, null);
  assert.equal(reopenStory(g)?.id, 'rhine-deserter');
  dismissStory(g);
  hold(g, deserter);
  readStory(g, 'rhine-deserter');
  assert.equal([...g.storiesSeen].filter(id => id === 'rhine-deserter').length, 1);

  visit(g, 'docks', 1, ostia);
  hold(g, ostia);
  assert.deepEqual(coastalDestinations(g).find(port => port.level === 'caesarea'), PORTS.caesarea);
  g.coinCount = 49;
  assert(!bookCoastalPassage(g, 'caesarea'));
  assert.equal(g.coinCount, 49);
  g.coinCount = 73;
  assert(bookCoastalPassage(g, 'caesarea'));
  assert.equal(saved().location.screen, 'caesarea-1');
  assert.equal(saved().coinCount, 23);
  restoreProgress(g, saved());
  assert.equal(g.screen.id, 'caesarea-1');
  tick(g);
  readStory(g, 'caesarea-arrival');
  assert.equal(g.coinCount, 23);
  assert(coastalDestinations(g).some(port => port.level === 'docks'));
  assert.equal(reopenStory(g)?.id, 'caesarea-arrival');
  dismissStory(g);
});

test('all eight Judaea levels have two-way links along the road and back up each dungeon stair', () => {
  const g = fresh({ storiesSeen: ['caesarea-arrival'] });
  for (const [id, count] of Object.entries(regions)) {
    const level = LEVELS[id];
    assert.deepEqual(level.screens, Array.from({ length: count }, (_, i) => `${id}-${i + 1}`));
    assert(screenAt(level, 0).doors.some(door => door.id === `${id}-sign`));
    assert(canStand(screenAt(level, count - 1), screenAt(level, count - 1).flag));
    for (let i = 0; i < count - 1; i++) {
      visit(g, id, i, screenAt(level, i).respawn.right);
      assert(travelEdge(g, 'right'));
      settle(g);
      assert.equal(g.screenIndex, i + 1);
      assert(travelEdge(g, 'left'));
      settle(g);
      assert.equal(g.screenIndex, i);
    }
  }
  for (const [left, right, out, back] of [
    ['caesarea', 'judaean-hills', 'hills-road', 'caesarea-return'],
    ['judaean-hills', 'hierosolyma', 'city-road', 'hills-return'],
    ['hierosolyma', 'wilderness', 'wilderness-road', 'city-return'],
  ]) {
    const index = LEVELS[left].entries.east.screen;
    const door = screenAt(LEVELS[left], index).doors.find(item => item.id === out);
    visit(g, left, index, door);
    assert(!travelEdge(g, 'right'));
    hold(g, door);
    settle(g);
    assert.equal(g.level.id, right);
    assert(!travelEdge(g, 'left'));
    const returnDoor = g.screen.doors.find(item => item.id === back);
    Object.assign(g.player, { x: returnDoor.x, y: returnDoor.y, vx: 0, vy: 0, onGround: true });
    tick(g);
    hold(g, returnDoor);
    settle(g);
    assert.equal(g.level.id, left);
  }
  for (const [upper, doorId, lower, back] of [
    ['wilderness', 'masada-entrance', 'masada-1', 'wilderness-return'],
    ['masada-1', 'masada-stairs', 'masada-2', 'upper-return'],
    ['praetorium-prison-1', 'cistern-stairs', 'praetorium-prison-2', 'cells-return'],
  ]) {
    const i = LEVELS[upper].screens.length - 1;
    const door = screenAt(LEVELS[upper], i).doors.find(item => item.id === doorId);
    visit(g, upper, i, door);
    hold(g, door);
    settle(g);
    assert.equal(g.level.id, lower);
    assert(!travelEdge(g, 'left'));
    const returnDoor = g.screen.doors.find(item => item.id === back);
    assert(door.embedded && returnDoor.embedded);
    Object.assign(g.player, { x: returnDoor.x, y: returnDoor.y, vx: 0, vy: 0, onGround: true });
    tick(g);
    hold(g, returnDoor);
    settle(g);
    assert.equal(g.level.id, upper);
    assert.equal(g.screenIndex, i);
  }
});

test('walk from the equipped cell start through the galleries and take the cistern stairs', () => {
  const g = fresh({ inventory: ['magic-sword'], lives: 2 });
  const cells = 'praetorium-prison-1';
  assert(goToLevel(g, cells, 'cell'));
  quiet(g);
  assert(g.inventory.has('magic-sword'));

  function walkTo(x, y) {
    const path = planLanding(g.screen, g.player, { x0: x - 18, x1: x + 18, top: y });
    assert(path, `${g.screen.id}: no route to (${x}, ${y})`);
    for (const controls of path) tick(g, controls);
  }

  walkTo(g.screen.coins[0].x, 326);
  assert(g.collectedCoins.has(JSON.stringify([cells, g.screen.id, 0])));

  for (let index = 1; index <= 2; index++) {
    for (const controls of planCrossing(g.screen, g.player, 1)) tick(g, controls);
    for (let i = 0; i < 3 / STEP && !g.slide; i++) tick(g, { moveX: 1 });
    assert(g.slide);
    settle(g);
    assert.equal(g.screen.id, `${cells}-${index + 1}`);
    if (index === 1) {
      const [heart] = g.hearts;
      walkTo(heart.x, 178);
      assert(g.collectedHearts.has(heart.key));
      assert.equal(g.lives, 3);
    }
  }

  const stairs = g.screen.doors.find(door => door.id === 'cistern-stairs');
  walkTo(stairs.x, stairs.y);
  hold(g, stairs);
  settle(g);
  assert.equal(g.screen.id, 'praetorium-prison-2-1');
  assert(g.inventory.has('magic-sword'));
});

test('Zenon’s confession leads to a scripted transfer saved with the cell checkpoint and equipment', () => {
  const g = fresh({ inventory: ['armor', 'pyramid-armor', 'magic-sword'], shield: false });
  const { saved } = slots(g);
  const room = screenAt(LEVELS.hierosolyma, 4);
  const zenon = room.doors.find(door => door.kind === 'zenon-trader');
  visit(g, 'hierosolyma', 4, zenon);
  assert.equal(g.enemies.length, 0);
  assert(!travelDoor(g, 'praetorium-gate'));
  tick(g);
  assert.equal(g.story, null);
  hold(g, zenon);
  assert.match(g.story.text, /Gibuld, king of the Alamanni/);
  readStory(g, 'zenon-confession');

  restoreProgress(g, saved());
  assert(!travelEdge(g, 'left'));
  tick(g, { attack: true, moveX: 1 });
  assert(g.capture && !g.story && !g.enemies.length);
  assert.equal(g.player.x, zenon.x);
  for (let i = 0; i < 120 && !g.story; i++) tick(g);
  assert.equal(g.story?.id, 'praetorium-betrayal');

  const onParchment = saved();
  readStory(g, 'praetorium-betrayal');
  tick(g);
  settle(g);
  assert.equal(g.screen.id, 'praetorium-prison-1-1', 'continuing sends the hero to the cells');

  restoreProgress(g, onParchment);
  assert.equal(g.story, null, 'a parchment already opened is not replayed on reload');
  tick(g);
  assert(g.fade && !g.fade.entered);
  assert.equal(saved().location.screen, 'praetorium-prison-1-1');
  assert.equal(saved().checkpoint.screen, 'praetorium-prison-1-1');
  assert(saved().unlockedRoutes.includes('praetorium-entered'));
  restoreProgress(g, saved());
  assert.equal(g.screen.id, 'praetorium-prison-1-1');
  assert.equal(g.checkpoint?.screen, 'praetorium-prison-1-1');
  assert.deepEqual([...g.inventory], ['armor', 'pyramid-armor', 'magic-sword']);
  assert.deepEqual([g.lives, g.shield, g.secondShield], [3, false, true]);
  assert(!travelDoor(g, 'praetorium-return'));
  assert.deepEqual(journalEntries(g.storiesSeen).map(({ id }) => id), ['zenon-confession', 'praetorium-betrayal']);
});

test('the cistern escape and Vandal capture save the hero in the slave ship hold and keep the Journal readable', () => {
  const g = fresh({
    inventory: ['armor', 'magic-sword'],
    unlockedRoutes: ['caesarea-passage', 'coastal-travel', 'praetorium-entered'],
    storiesSeen: ['rhine-deserter', 'caesarea-arrival', 'zenon-confession', 'praetorium-betrayal'],
  });
  g.reducedMotion = true;
  const { saved, other } = slots(g);
  const outlet = screenAt(LEVELS['praetorium-prison-2'], 2).doors.find(door => door.id === 'cistern-exit');
  visit(g, 'praetorium-prison-2', 2, outlet);
  assert(!travelDoor(g, outlet.id));
  hold(g, outlet);
  readStory(g, 'cistern-escape');
  tick(g, { attack: true });
  assert.equal(g.capture.elapsed, STEP, 'reduced motion skips the approach');
  assert(!g.enemies.some(enemy => enemy.alive));
  assert.equal(g.story?.title, 'Taken in chains to Hispania');

  restoreProgress(g, saved());
  g.isScreenReady = () => false;
  tick(g);
  assert(g.fade && !g.fade.entered);
  for (let i = 0; i < 120; i++) tick(g);
  assert(!g.fade.entered, 'the fade waits for the slave ship to load');
  assert.equal(saved().location.screen, 'slave-ship-1');
  assert.equal(saved().checkpoint.screen, 'slave-ship-1');
  assert(saved().unlockedRoutes.includes('judaea-complete'));
  assert(!other().unlockedRoutes.includes('judaea-complete'));
  restoreProgress(g, saved());
  g.isScreenReady = () => true;
  tick(g);
  readStory(g, 'slave-ship');
  assert.deepEqual(journalEntries(g.storiesSeen).map(({ title }) => title), [
    'The Deserter’s Testimony', 'Herod’s Harbour', 'Zenon’s Confession', 'Betrayed at Hierosolyma',
    'Through the Cisterns', 'Taken in chains to Hispania', 'Below Deck',
  ]);
  assert.deepEqual([...g.inventory], ['armor', 'magic-sword']);
  restoreProgress(g, saved());
  tick(g);
  assert(!g.story && !g.capture);
  assert.equal(reopenStory(g)?.id, 'slave-ship');
  dismissStory(g);
  startGame(g);
  assert.equal(g.screen.id, 'slave-ship-1', 'checkpoint restart also returns to the hold');

  assert(goToLevel(g, 'hierosolyma', 'praetorium-gate'));
  tick(g);
  assert(!g.story && !g.capture);
  assert(travelDoor(g, 'praetorium-gate'));
  settle(g);
  assert(travelDoor(g, 'praetorium-return'));
  settle(g);
  assert.equal(g.level.id, 'hierosolyma');
  visit(g, 'praetorium-prison-2', 2, outlet);
  hold(g, outlet);
  settle(g);
  assert.equal(g.level.id, 'slave-ship');
  assert(!g.story && !g.capture);
});

const lorica = 'lorica-x-fretensis';

test('a released Chapter I save can board the ship through the cisterns without replaying its capture', () => {
  const docks = { level: 'caesarea', screen: 'caesarea-1', x: 251, y: 432 };
  const g = fresh({
    location: { ...docks, facing: 'right' },
    checkpoint: docks,
    unlockedRoutes: ['caesarea-passage', 'praetorium-entered', 'judaea-complete'],
    storiesSeen: ['caesarea-arrival', 'zenon-confession', 'praetorium-betrayal',
      'cistern-escape', 'vandal-capture', 'judaea-story-continues'],
  });
  tick(g);
  assert.equal(g.screen.id, docks.screen);
  assert.equal(reopenStory(g)?.id, 'judaea-story-continues');
  dismissStory(g);

  assert(goToLevel(g, 'hierosolyma', 'praetorium-gate'));
  assert(travelDoor(g, 'praetorium-gate'));
  settle(g);
  assert.equal(g.level.id, 'praetorium-prison-1');
  const outlet = screenAt(LEVELS['praetorium-prison-2'], 2).doors.find(door => door.id === 'cistern-exit');
  visit(g, 'praetorium-prison-2', 2, outlet);
  hold(g, outlet);
  settle(g);
  assert.equal(g.screen.id, 'slave-ship-1');
  assert.equal(g.capture, null);
  tick(g);
  readStory(g, 'slave-ship');
  assert.equal(g.checkpoint.screen, 'slave-ship-1');
});

const allArmors = ['armor', 'pyramid-armor', lorica];
const shieldedHearts = g => [0, 1, 2].filter(i => heartIsShielded(g, i));

function fall(g) {
  g.player.y = H + 111;
  g.player.vy = 0;
  tick(g);
}

for (const [name, inventory, expected] of [
  ['Lorica alone', [lorica], ['heart', 'heart', 'thirdShield', 'heart']],
  ['Bronze Armor and Lorica', ['armor', lorica], ['heart', 'thirdShield', 'heart', 'shield', 'heart']],
  ['Egyptian Armor and Lorica', ['pyramid-armor', lorica], ['heart', 'thirdShield', 'heart', 'secondShield', 'heart']],
  ['all three armors', allArmors, ['thirdShield', 'heart', 'secondShield', 'heart', 'shield', 'heart']],
]) {
  test(`damage absorption order with ${name}`, () => {
    const g = fresh({ inventory });
    quiet(g);
    assert.deepEqual(shieldedHearts(g), inventory.map((_, i) => i));
    for (const loss of expected) {
      const before = { lives: g.lives, shield: g.shield, secondShield: g.secondShield, thirdShield: g.thirdShield };
      fall(g);
      if (loss === 'heart') before.lives--;
      else {
        assert.equal(before[loss], true);
        before[loss] = false;
      }
      const { lives, shield, secondShield, thirdShield } = g;
      assert.deepEqual({ lives, shield, secondShield, thirdShield }, before, `expected to lose ${loss}`);
    }
    assert(g.player.dead);
  });
}

test('restarting at the checkpoint after game over restores all three shields', () => {
  const room = screenAt(LEVELS.wilderness, 4);
  const checkpoint = { level: 'wilderness', screen: room.id, ...room.flag };
  const g = fresh({ inventory: allArmors, checkpoint });
  quiet(g);
  for (let i = 0; i < 6; i++) fall(g);
  for (let i = 0; i < 120 && g.state !== 'over'; i++) tick(g);
  assert.equal(g.state, 'over');
  assert.deepEqual(shieldedHearts(g), []);

  startGame(g);
  assert.equal(g.state, 'playing');
  assert.equal(g.screen, room);
  assert.deepEqual([g.player.x, g.player.y, g.lives], [room.flag.x, room.flag.y, 3]);
  assert.deepEqual(shieldedHearts(g), [0, 1, 2]);
});

test('the Alexandria merchant repairs the broken Lorica shield for five coins', () => {
  const g = fresh({ inventory: allArmors, coinCount: 4 });
  quiet(g);
  fall(g);
  assert.deepEqual(shieldedHearts(g), [0, 1]);

  const room = screenAt(LEVELS.alexandria, 1);
  assert.equal(room.id, 'alexandria-2');
  const merchant = room.doors.find(door => door.id === 'merchant');
  visit(g, 'alexandria', 1, merchant);
  hold(g, merchant);
  assert.equal(g.interaction?.kind, 'shop');
  assert(!canBuyRepair(g));
  assert(!buyService(g, 'repair'));
  assert.equal(g.coinCount, 4);
  assert.deepEqual(shieldedHearts(g), [0, 1]);

  g.coinCount = 5;
  assert(canBuyRepair(g));
  assert(buyService(g, 'repair'));
  assert.equal(g.coinCount, 0);
  assert.deepEqual(shieldedHearts(g), [0, 1, 2]);
});

test('the Masada pickup and its intact and broken shield states persist only in the active slot', () => {
  const g = fresh({ inventory: ['armor', 'pyramid-armor'] });
  const { saved, other } = slots(g);
  const room = screenAt(LEVELS['masada-2'], 2);
  const item = room.items[0];
  visit(g, 'masada-2', 2, { ...room.respawn.left, x: item.x });
  tick(g, { jumpHeld: true });
  for (let i = 0; i < 90 && !g.story; i++) tick(g);
  assert(g.inventory.has(lorica));
  readStory(g, 'masada-lorica');
  assert.equal(saved().thirdShield, true);
  const intact = fresh(saved());
  assert(intact.inventory.has(lorica));
  assert.deepEqual(shieldedHearts(intact), [0, 1, 2]);

  fall(g);
  assert.equal(saved().thirdShield, false);
  const broken = fresh(saved());
  assert(broken.inventory.has(lorica));
  assert.deepEqual(shieldedHearts(broken), [0, 1]);

  const untouched = fresh(other());
  assert(!untouched.inventory.has(lorica));
  assert(!untouched.collectedItems.has(lorica));
  assert.equal(other().thirdShield, false);
  assert.deepEqual(shieldedHearts(untouched), [0, 1]);
});

const asset = name => readFileSync(new URL(`../docs/assets/${name}.webp`, import.meta.url));

test('all 32 Judaea backgrounds and ten transparent sprites ship under their final names', () => {
  const rooms = Object.keys(regions).flatMap(level => LEVELS[level].screens);
  assert.equal(rooms.length, 32);
  for (const name of rooms) assert(!Object.hasOwn(M.placeholderAssets, name), name);
  for (const name of rooms) {
    const bytes = asset(name);
    assert.equal(M.backgrounds[name].image, `./assets/${name}.webp`);
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8 ');
    assert.deepEqual([bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff], [960, 540]);
  }
  const realSprites = {
    'zenon-trader': 'doors', 'caesarea-bot': 'bots', 'judaean-hills-bot': 'bots', 'city-guard-bot': 'bots',
    'prison-bot': 'bots', 'cistern-rat-bot': 'bots', 'wilderness-bot': 'bots',
    'vandal-slaver': 'doors', 'lorica-x-fretensis': 'equipment', 'masada-bot': 'bots',
  };
  for (const [name, group] of Object.entries(realSprites)) {
    assert(!Object.hasOwn(M.placeholderAssets, name), name);
    const bytes = asset(name);
    const { src, w, h } = M[group][name];
    assert.equal(src, `./assets/${name}.webp`);
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X');
    assert(bytes[20] & 0x10, `${name} needs transparency`);
    assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], [w, h]);
  }
});

test('placeholder-era saves keep their Judaea location, checkpoint, return and patrols', () => {
  const g = fresh({
    location: { level: 'masada-1', screen: 'masada-1-1', x: 800, y: 427, facing: 'right' },
    respawn: { x: 90, y: 427, facing: 'right' },
    checkpoint: { level: 'praetorium-prison-1', screen: 'praetorium-prison-1-1', x: 243, y: 462 },
    travelStack: [{ level: 'wilderness', entry: { screen: 4, x: 800, y: 445, facing: 'left' } }],
    enemies: [null, { tier: 'masada-bot', lane: 2, hp: 3, x: 880, y: 427, min: 764, max: 929,
      dir: -1, speed: 105, phase: 0, spawnT: 0 }],
  });
  const floor = g.screen.solids[0].top;
  const cell = screenAt(LEVELS['praetorium-prison-1'], 0);
  const returnRoom = screenAt(LEVELS.wilderness, 4);
  assert.deepEqual([g.screen.id, g.player.x, g.player.y], ['masada-1-1', 800, floor]);
  assert.deepEqual(g.respawn, { x: 90, y: floor, facing: 'right' });
  assert.deepEqual(g.checkpoint, { ...cell.flag, level: 'praetorium-prison-1', screen: cell.id });
  assert.deepEqual(g.travelStack[0].entry, { screen: 4, x: 800, y: returnRoom.solids[0].top, facing: 'left' });
  assert.equal(g.enemies[0].alive, false);
  assert.deepEqual([g.enemies[1].x, g.enemies[1].y, g.enemies[1].hp], [880, floor, 3]);
});

test('saved Masada treasury guards resume on wider patrols and keep their wounds', () => {
  const level = 'masada-2';
  const room = screenAt(LEVELS[level], 2);
  const y = room.solids[0].top;
  const guard = { tier: 'masada-bot', lane: 0, hp: 3, y, dir: -1, speed: 105, phase: 0, spawnT: 0 };
  const g = fresh({
    location: { level, screen: room.id, x: 290, y, facing: 'right' },
    enemies: [null, { ...guard, min: 866, max: 876, x: 871 }, { ...guard, min: 959, max: 971, x: 965 }],
  });
  g.spawnTimer = Infinity;
  for (const enemy of g.enemies.slice(1)) {
    assert(enemy.alive && enemy.hp === 3 && enemy.max - enemy.min >= 90);
  }
  const start = g.enemies.slice(1).map(enemy => enemy.x);
  for (let i = 0; i < 0.8 / STEP; i++) tick(g);
  for (const [index, enemy] of g.enemies.slice(1).entries()) {
    assert(Math.abs(enemy.x - start[index]) > 45);
  }
});

test('flat-floor cell saves keep progress when reloaded over the new water cut', () => {
  const level = 'praetorium-prison-1';
  const screen = `${level}-2`;
  const coin = JSON.stringify([level, screen, 0]);
  const heart = JSON.stringify([level, screen, `${level}-heart`]);
  const g = fresh({
    location: { level, screen, x: 560, y: 515, facing: 'right' },
    checkpoint: { level, screen: `${level}-3`, x: 943, y: 515 },
    collectedCoins: [coin],
    collectedHearts: [heart],
    enemies: [{ tier: 'prison-bot', lane: 0, hp: 2, x: 250, y: 515,
      min: 195, max: 316, dir: 1, speed: 105, phase: 0, spawnT: 0 }, null, null],
  });
  assert.equal(g.screen.id, screen);
  assert(canStand(g.screen, g.player));
  assert.equal(g.checkpoint?.y, screenAt(LEVELS[level], 2).flag.y);
  assert.equal(g.coins[0].key, coin);
  assert(!g.coins[0].alive && !g.hearts.length);
  assert.equal(g.enemies[0].hp, 2);
  assert.equal(g.enemies[0].y, g.screen.solids[0].top);
  assert(g.enemies.slice(1).every(enemy => !enemy.alive));
});
