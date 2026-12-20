import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import {
  ATTACK, COASTAL_PRICE, PLAYER_H, VOYAGE_DURATION, bookCoastalPassage, buyService,
  acceptPassage, canBuyRepair, captureProgress, closeInteraction, coastalDestinations, createGame,
  dismissStory, giveItem, goToLevel, heartIsShielded, nearbyHoldTarget, restoreProgress,
  startGame, travelEdge, update,
} from '../docs/js/game.js';
import { createSaveStore } from '../docs/js/saves.js';
import { LEVELS, PORTS, H, screenAt } from '../docs/js/screens.js';
import { journalEntries } from '../docs/js/story.js';
import { STEP, edgePoint } from '../docs/js/world.js';

const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });

function run(g, seconds, input) {
  for (let i = 0; i < Math.ceil(seconds / STEP); i++) tick(g, input);
}

function settle(g) {
  for (let i = 0; i < 160 && (g.slide || g.fade); i++) tick(g);
  assert(!g.slide && !g.fade);
}

function peaceful(g) {
  g.enemies = [];
  g.spawnTimer = Infinity;
}

function fresh() {
  const g = createGame({ legacy: false });
  startGame(g);
  return g;
}

function visit(g, id, index, side = 'left') {
  const sc = screenAt(LEVELS[id], index);
  assert(goToLevel(g, id, { screen: index, ...edgePoint(sc, side) }));
  return sc;
}

function hold(g, target) {
  Object.assign(g.player, { x: target.x, y: target.y, vx: 0, vy: 0, onGround: true });
  tick(g);
  assert.equal(nearbyHoldTarget(g), target);
  run(g, 1.03, { doorHeld: true });
  tick(g);
}

function webp(src) {
  const data = readFileSync(new URL(src, new URL('../docs/', import.meta.url)));
  assert.equal(data.toString('ascii', 0, 4), 'RIFF');
  assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  return data;
}

test('all 32 northern rooms have optimized backgrounds, land links, checkpoints and regional enemies', () => {
  const route = ['pict-lands', 'highlands', 'mountains', 'north-coast'];
  const tiers = ['pict-lands-bot', 'highlands-bot', 'mountain-bot', 'north-coast-bot'];
  for (const [index, id] of route.entries()) {
    const level = LEVELS[id];
    assert.equal(level.screens.length, 5);
    assert.equal(level.edges.left, 'wall');
    assert.equal(level.edges.right, 'wall');
    if (!index) {
      const gate = screenAt(level, 0).doors.find(door => door.id === 'wall-return');
      assert(gate?.embedded);
      assert.deepEqual(gate.target, { level: 'hadrians-wall', entry: 'north-road' });
    }
    if (route[index + 1]) {
      const forward = screenAt(level, 4).doors.find(door => door.target?.level === route[index + 1]);
      const back = screenAt(LEVELS[route[index + 1]], 0).doors.find(door => door.target?.level === id);
      assert(forward?.embedded && back?.embedded);
      assert.equal(forward.target.entry, back.id);
      assert.equal(back.target.entry, forward.id);
    }
    for (const i of level.screens.keys()) {
      const room = screenAt(level, i);
      const enemyFree = id === 'north-coast' && i === 4;
      assert.equal(!room.enemies.max, enemyFree);
      assert(room.enemies.lanes.every(lane => lane.tier === tiers[index]));
      assert(room.coins.length);
    }
    assert(screenAt(level, 4).flag);
  }
  const rooms = [...route, 'burial-mounds-1', 'burial-mounds-2', 'burial-mounds-3', 'pict-village']
    .flatMap(id => LEVELS[id].screens);
  assert.equal(rooms.length, 32);
  for (const id of rooms) {
    const data = webp(M.backgrounds[id].image);
    const lossless = id === 'north-coast-5';
    assert.equal(data.toString('ascii', 12, 16), lossless ? 'VP8L' : 'VP8 ');
    const dimensions = lossless ? data.readUInt32LE(21) : 0;
    assert.equal(lossless ? (dimensions & 0x3fff) + 1 : data.readUInt16LE(26) & 0x3fff, 960);
    assert.equal(lossless ? ((dimensions >>> 14) & 0x3fff) + 1 : data.readUInt16LE(28) & 0x3fff, 540);
  }
  for (const id of [...tiers, 'barrow-wight-bot', 'barrow-guardian-bot', 'nemesis-northman']) {
    webp(M.bots[id].src);
  }
  for (const id of ['magic-sword', 'pyramid-armor', 'pict-villager', 'coastal-ship']) webp(M.equipment[id].src);
  webp(M.doors['pict-chief'].src);
  for (const src of [M.magicBlade.idle, M.magicBlade.attack, ...M.magicBlade.idleAnimations]) webp(src);
  assert.equal(LEVELS['pict-village'].edges.left, 'wall');
  assert(LEVELS['pict-village'].screens.every((_, i) => !screenAt(LEVELS['pict-village'], i).enemies.max));
});

test('all three upland passes use held travel and return to their original approach', () => {
  const g = fresh();
  for (const [from, to, exitId, returnId] of [
    ['pict-lands', 'highlands', 'highlands-pass', 'pict-return'],
    ['highlands', 'mountains', 'mountains-pass', 'highlands-return'],
    ['mountains', 'north-coast', 'coast-pass', 'mountains-return'],
  ]) {
    const room = visit(g, from, 4);
    const exit = room.doors.find(door => door.id === exitId);
    assert.equal(travelEdge(g, 'right'), false);
    hold(g, exit);
    settle(g);
    assert.equal(g.level.id, to);
    assert.equal(travelEdge(g, 'left'), false);
    const back = g.screen.doors.find(door => door.id === returnId);
    hold(g, back);
    settle(g);
    assert.equal(g.level.id, from);
    assert.equal(g.screen.id, room.id);
    assert.equal(g.travelStack.length, 0);
  }
});

test('the village approach uses a paired hold while the jetty keeps its story lock', () => {
  const g = fresh();
  const approach = visit(g, 'north-coast', 3);
  peaceful(g);
  assert.equal(travelEdge(g, 'right'), false);
  hold(g, approach.doors.find(door => door.id === 'village-road'));
  settle(g);
  tick(g);
  assert.equal(g.screen.id, 'pict-village-1');
  assert.equal(g.story.id, 'chief-nemesis');
  dismissStory(g);
  assert.equal(g.interaction?.passage.price, 30);
  closeInteraction(g);
  assert.equal(travelEdge(g, 'left'), false);
  hold(g, g.screen.doors.find(door => door.id === 'coast-return'));
  settle(g);
  assert.equal(g.screen.id, approach.id);
  assert.equal(g.travelStack.length, 0);
  assert.equal(travelEdge(g, 'right'), false);
});

test('the Burial Mounds descend in three holds, preserve their returns and save the sword', () => {
  const g = fresh();
  let room = visit(g, 'pict-lands', 3);
  for (const [id, doorId] of [
    ['burial-mounds-1', 'mounds-entrance'], ['burial-mounds-2', 'stairs-down'], ['burial-mounds-3', 'stairs-down'],
  ]) {
    peaceful(g);
    hold(g, room.doors.find(door => door.id === doorId));
    settle(g);
    assert.equal(g.level.id, id);
    assert.equal(g.screenIndex, 0);
    room = visit(g, id, 2);
  }
  for (const depth of [1, 2, 3]) {
    const level = LEVELS[`burial-mounds-${depth}`];
    assert.equal(level.screens.length, 3);
    const count = level.screens.reduce((total, _, i) => total + screenAt(level, i).enemies.max, 0);
    assert.equal(count, [7, 9, 12][depth - 1]);
    assert.equal(screenAt(level, 0).enemies.lanes.some(lane => lane.tier === 'barrow-guardian-bot'), depth > 1);
  }

  peaceful(g);
  const [sword] = room.items;
  assert.deepEqual([sword.id, sword.x, sword.y], ['magic-sword', 664, 314]);
  Object.assign(g.player, { x: sword.x, y: 460 });
  run(g, .25, { jumpHeld: true });
  assert(g.inventory.has(sword.id));
  assert.equal(g.story.id, 'magic-sword-found');
  dismissStory(g);

  for (const [depth, destination, doorId] of [
    [3, 'burial-mounds-2-3', 'stairs-down'], [2, 'burial-mounds-1-3', 'stairs-down'],
    [1, 'pict-lands-4', 'mounds-entrance'],
  ]) {
    const firstRoom = visit(g, `burial-mounds-${depth}`, 0);
    assert.equal(travelEdge(g, 'left'), false);
    const gate = firstRoom.doors.find(door => door.id === (depth === 1 ? 'heath-return' : 'stairs-up'));
    assert(gate?.embedded);
    hold(g, gate);
    settle(g);
    assert.equal(g.screen.id, destination);
    assert.notEqual(g.player.x, g.screen.doors.find(door => door.id === doorId).x);
  }
  const save = captureProgress(g);
  restoreProgress(g, save);
  assert(g.inventory.has(sword.id) && g.collectedItems.has(sword.id));
  restoreProgress(g);
  assert(!g.inventory.has(sword.id));
});

test('only sword strikes deal two damage with the Barrow Blade', () => {
  const g = fresh();
  visit(g, 'pict-lands', 1);
  const tier = ENEMY_TIERS['pict-lands-bot'];
  const [lane] = g.screen.solids;
  const targetX = lane.x1 - 105;
  const attackX = targetX - 89;
  const e = { tier: tier.id, alive: true, lane, x: targetX, y: lane.top, min: targetX, max: targetX,
    speed: 0, dir: -1, phase: 0, spawnT: 1, hp: tier.hp };
  g.enemies = [e];
  g.spawnTimer = Infinity;
  Object.assign(g.player, { x: attackX, y: lane.top, dir: 1, attackT: ATTACK.hitFrom, attackId: 1 });
  run(g, .06);
  assert.equal(e.hp, 2);
  giveItem(g, 'magic-sword');
  Object.assign(g.player, { x: e.x, y: e.y - tier.height - 5, vy: 755, attackT: 9, onGround: false });
  tick(g);
  assert.equal(e.hp, 1, 'a stomp still deals one damage');

  e.hp = tier.hp;
  Object.assign(g.player, { x: attackX, y: lane.top, vy: 0, dir: 1, attackT: ATTACK.hitFrom, attackId: 2 });
  run(g, .06);
  assert.equal(e.hp, 1, 'a sword swing deals two damage once');
});

test('the village gate, Egypt boss and family rescue persist in Journal order per slot', () => {
  const g = fresh();
  const saves = createSaveStore();
  const slot = saves.create(captureProgress(g));
  const other = saves.create(captureProgress(g));
  g.onProgress = () => saves.update(slot, captureProgress(g));

  const coast = visit(g, 'north-coast', 3);
  assert.equal(travelEdge(g, 'right'), false);
  peaceful(g);
  hold(g, coast.doors.find(door => door.id === 'village-road'));
  settle(g);
  tick(g);
  assert.equal(g.screen.id, 'pict-village-1');
  assert.equal(g.screen.villagers.length, 5);
  assert(g.screen.villagers.filter(v => v.x < g.player.x).length >= 2);
  assert(g.screen.villagers.filter(v => v.x > g.player.x).length >= 2);
  assert.equal(g.story.id, 'chief-nemesis');
  dismissStory(g);
  assert.equal(g.interaction?.passage.price, 30);
  closeInteraction(g);
  const chief = g.screen.doors.find(door => door.chief);
  hold(g, chief);
  assert.equal(g.story.id, 'chief-nemesis');
  assert.equal(g.interaction, null);
  dismissStory(g);
  assert.equal(g.interaction?.passage.price, 30);
  closeInteraction(g);
  run(g, 2, { moveX: 1, jumpHeld: true });
  assert(g.player.x + g.player.w / 2 <= g.screen.gate.x);
  assert(!travelEdge(g, 'right'));
  assert(!travelEdge(g, 'left'));
  hold(g, g.screen.doors.find(door => door.id === 'coast-return'));
  settle(g);
  assert.equal(g.screen.id, 'north-coast-4');

  // A previously briefed save can take the offer later. The family voyage,
  // the general's one-time offer and the later chief fare are independent.
  assert(goToLevel(g, 'pict-village', 'west'));
  const briefed = captureProgress(g);
  for (const passageOffered of [true, false]) {
    restoreProgress(g, { ...briefed, coinCount: 29, passageOffered });
    tick(g);
    assert(!g.story);
    hold(g, chief);
    dismissStory(g);
    assert.equal(g.interaction.passage.price, 30);
    assert.equal(chief.passage.price, 20);
    assert(!acceptPassage(g));
    assert.equal(g.coinCount, 29);
    assert(!g.fade);
    g.coinCount = 30;
    assert(acceptPassage(g));
    assert(!acceptPassage(g));
    const paid = saves.load(slot).progress;
    assert.equal(paid.location.screen, 'docks-1');
    assert.equal(paid.coinCount, 0);
    assert.equal(paid.passageOffered, passageOffered);
    assert.deepEqual(paid.unlockedRoutes, briefed.unlockedRoutes);
    assert.deepEqual(paid.storiesSeen, briefed.storiesSeen);
    restoreProgress(g, paid);
    assert.equal(g.screen.id, 'docks-1');
    assert.equal(g.coinCount, 0);
  }

  const chamber = visit(g, 'pyramid-d3', 5);
  run(g, 16);
  const boss = g.enemies.find(e => e.alive && e.tier === 'nemesis-northman');
  assert(boss);
  assert.equal(boss.hp, 12);
  giveItem(g, 'magic-sword');
  g.player.invuln = Infinity;
  for (let attack = 1; attack <= 6; attack++) {
    Object.assign(g.player, { x: boss.x - 82, y: boss.y, dir: 1, attackT: ATTACK.hitFrom, attackId: attack });
    tick(g);
    assert.equal(boss.hp, 12 - attack * 2);
  }
  assert.equal(g.story.id, 'nemesis-defeated');
  assert(saves.load(slot).progress.unlockedRoutes.includes('nemesis-defeated'));
  dismissStory(g);
  goToLevel(g, 'pyramid-d3', { screen: 5, ...edgePoint(chamber, 'left') });
  run(g, 20);
  assert(!g.enemies.some(e => e.alive && e.tier === boss.tier));

  assert(goToLevel(g, 'pict-village', 'west'));
  tick(g);
  assert.equal(g.story.id, 'chief-opens-village');
  dismissStory(g);
  hold(g, chief);
  assert.equal(g.story.id, 'chief-opens-village');
  assert.equal(g.interaction, null);
  dismissStory(g);
  assert(travelEdge(g, 'right'));
  settle(g);
  assert(travelEdge(g, 'right'));
  settle(g);
  assert.equal(g.screen.id, 'pict-village-3');
  assert(g.screen.wife);
  assert(!g.story);
  Object.assign(g.player, g.screen.wife);
  tick(g);
  assert.equal(g.story.id, 'wife-beyond-rhine');
  restoreProgress(g, saves.load(slot).progress);
  assert(g.unlockedRoutes.has('wife-freed'));
  assert.deepEqual(journalEntries(g.storiesSeen).filter(story => story.id !== 'rome-intro')
    .map(story => story.id), ['chief-nemesis', 'nemesis-defeated', 'chief-opens-village', 'wife-beyond-rhine']);

  assert(goToLevel(g, 'pict-village', 'west'));
  hold(g, chief);
  assert.equal(g.story.id, 'chief-opens-village');
  assert.equal(g.interaction, null);
  dismissStory(g);
  assert(!travelEdge(g, 'left'));
  hold(g, g.screen.doors.find(door => door.id === 'coast-return'));
  settle(g);
  const balance = g.coinCount;
  assert(travelEdge(g, 'right'));
  settle(g);
  assert.equal(g.screen.id, 'north-coast-5');
  assert(g.unlockedRoutes.has('coastal-travel'));
  tick(g);
  assert(g.voyage);
  run(g, VOYAGE_DURATION);
  settle(g);
  tick(g);
  assert.equal(g.screen.id, 'docks-2');
  assert.equal(g.story.id, 'ostia-family-voyage');
  assert.equal(g.coinCount, balance);
  assert(saves.load(slot).progress.unlockedRoutes.includes('family-voyage-arrived'));

  restoreProgress(g, saves.load(other).progress);
  assert(!g.unlockedRoutes.has('wife-freed'));
  assert(!g.unlockedRoutes.has('nemesis-defeated'));
  visit(g, 'pyramid-d3', 5);
  run(g, 16);
  assert(g.enemies.some(e => e.alive && e.tier === boss.tier));
});

test('the chief offers repeatable 20-coin passage after the family voyage and saves the paid arrival', () => {
  const g = fresh();
  const saves = createSaveStore();
  const slot = saves.create({
    coinCount: 19,
    passageOffered: true,
    unlockedRoutes: ['nemesis-defeated', 'village-open', 'wife-freed', 'coastal-travel', 'family-voyage-arrived'],
    storiesSeen: ['chief-nemesis', 'chief-opens-village', 'wife-beyond-rhine', 'ostia-family-voyage'],
  });
  restoreProgress(g, saves.load(slot).progress);
  g.onProgress = () => saves.update(slot, captureProgress(g));

  function greetChief() {
    assert(goToLevel(g, 'pict-village', 'west'));
    hold(g, g.screen.doors.find(door => door.chief));
    assert.equal(g.story, null);
    assert.equal(g.interaction?.kind, 'passage');
    assert.equal(g.interaction.passage.price, 20);
  }

  greetChief();
  const { x, y } = g.player;
  run(g, .25, { moveX: 1, jumpHeld: true, attack: true, doorHeld: true });
  assert.deepEqual([g.player.x, g.player.y], [x, y]);
  assert(!travelEdge(g, 'left'));
  assert(!acceptPassage(g));
  assert.equal(g.coinCount, 19);
  closeInteraction(g);

  g.coinCount = 40;
  for (const remaining of [20, 0]) {
    greetChief();
    assert(acceptPassage(g));
    assert(!acceptPassage(g));
    assert.equal(g.coinCount, remaining);
    const paid = saves.load(slot).progress;
    assert.equal(paid.coinCount, remaining);
    assert.equal(paid.location.level, 'docks');
    assert.equal(paid.location.screen, 'docks-1');
    const arrival = LEVELS.docks.entries.boat;
    settle(g);
    assert.equal(g.screen.id, 'docks-1');
    assert.deepEqual([g.player.x, g.player.y], [arrival.x, arrival.y]);
    restoreProgress(g, paid);
    assert.equal(g.screen.id, 'docks-1');
    assert.deepEqual([g.player.x, g.player.y], [arrival.x, arrival.y]);
  }
});

test('Egyptian armor is a saved second shield and the merchant repairs one shield per five coins', () => {
  const g = fresh();
  const room = visit(g, 'pyramid-d2', 4);
  peaceful(g);
  const [armor] = room.items;
  assert.deepEqual([armor.id, armor.x, armor.y], ['pyramid-armor', 518, 271]);
  giveItem(g, 'armor');
  Object.assign(g.player, { x: armor.x, y: 320 });
  tick(g);
  assert(g.inventory.has(armor.id));
  assert(g.collectedItems.has(armor.id));
  assert.equal(g.story.id, 'egyptian-armor-found');
  dismissStory(g);
  assert(heartIsShielded(g, 0) && heartIsShielded(g, 1));
  assert(!heartIsShielded(g, 2));

  const fall = () => { g.player.y = H + 111; tick(g); };
  fall();
  assert.equal(g.lives, 2);
  assert(heartIsShielded(g, 1));
  fall();
  assert.equal(g.lives, 2);
  assert(!g.secondShield && g.shield);
  fall();
  assert.equal(g.lives, 1);
  fall();
  assert.equal(g.lives, 1);
  assert(!g.shield);

  const broken = captureProgress(g);
  restoreProgress(g, broken);
  assert(!g.shield && !g.secondShield);
  const shop = visit(g, 'alexandria', 1);
  peaceful(g);
  hold(g, shop.doors.find(door => door.shop));
  g.coinCount = 9;
  assert(buyService(g, 'repair'));
  assert.equal(g.coinCount, 4);
  assert(g.shield && !g.secondShield);
  assert(!canBuyRepair(g));
  g.coinCount = 5;
  assert(buyService(g, 'repair'));
  assert.equal(g.coinCount, 0);
  assert(g.shield && g.secondShield);
  closeInteraction(g);
  g.shield = g.secondShield = false;
  startGame(g);
  assert(g.shield && g.secondShield);
  restoreProgress(g, { inventory: ['pyramid-armor'] });
  assert(heartIsShielded(g, 0) && !heartIsShielded(g, 1));
  restoreProgress(g, { inventory: ['armor'], shield: false });
  assert(!g.shield && !g.secondShield);
});

test('first jetty arrival sails to Ostia once, then only discovered ports can take a 50-coin fare', () => {
  const g = fresh();
  const saves = createSaveStore();
  const slot = saves.create(captureProgress(g));
  const other = saves.create(captureProgress(g));
  g.onProgress = () => saves.update(slot, captureProgress(g));
  assert.equal(COASTAL_PRICE, 50);
  assert.deepEqual(Object.keys(PORTS), [
    'docks', 'alexandria', 'carthage', 'gaul-coast', 'britain-coast', 'north-coast', 'caesarea',
  ]);
  for (const port of ['alexandria', 'gaul-coast', 'britain-coast']) {
    goToLevel(g, port, PORTS[port].entry);
    assert(g.discoveredPorts.has(port));
    assert.equal(nearbyHoldTarget(g), undefined);
  }
  g.unlockedRoutes.add('wife-freed');
  g.coinCount = 80;
  visit(g, 'north-coast', 3);
  assert(travelEdge(g, 'right'));
  settle(g);
  assert.equal(g.screen.id, 'north-coast-5');
  assert(g.unlockedRoutes.has('coastal-travel'));
  const jetty = captureProgress(g);
  tick(g);
  assert(g.voyage);
  assert(!travelEdge(g, 'left'));
  run(g, VOYAGE_DURATION + .03);
  assert(g.fade && !g.fade.entered);
  assert.equal(saves.load(slot).progress.location.screen, 'docks-2');
  settle(g);
  tick(g);
  assert.equal(g.story.id, 'ostia-family-voyage');
  assert.equal(g.player.y, 338);
  assert.equal(g.coinCount, 80);
  assert(journalEntries(g.storiesSeen).some(story => story.id === 'ostia-family-voyage'));
  dismissStory(g);
  // The earlier generic Ostia clue can still open independently.
  tick(g);
  dismissStory(g);
  peaceful(g);
  hold(g, g.screen.port);
  assert.equal(g.interaction.kind, 'coastal');
  assert.deepEqual(coastalDestinations(g).map(p => p.level),
    ['alexandria', 'gaul-coast', 'britain-coast', 'north-coast']);
  assert(!bookCoastalPassage(g, 'docks'));
  assert(!bookCoastalPassage(g, 'carthage'));
  g.coinCount = 49;
  assert(!bookCoastalPassage(g, 'alexandria'));
  g.coinCount = 80;
  assert(bookCoastalPassage(g, 'north-coast'));
  assert(!bookCoastalPassage(g, 'alexandria'));
  assert.equal(g.coinCount, 30);
  const paid = saves.load(slot).progress;
  assert.equal(paid.location.screen, 'north-coast-5');
  assert.equal(paid.coinCount, 30);
  restoreProgress(g, paid);
  run(g, .1);
  assert(!g.voyage && !g.story);

  restoreProgress(g, jetty);
  g.reducedMotion = true;
  run(g, .95);
  assert(g.fade && !g.voyage, 'the reduced-motion ship still leads to Ostia');
  settle(g);
  assert.equal(g.screen.id, 'docks-2');
  restoreProgress(g, saves.load(other).progress);
  assert.deepEqual([...g.discoveredPorts], []);
  assert(!g.unlockedRoutes.has('coastal-travel'));
  restoreProgress(g, { storiesSeen: ['ostia-alexandria-rumor', 'gaul-general-passage'] });
  assert.deepEqual([...g.discoveredPorts], ['docks', 'gaul-coast']);
});

test('northern patrols spawn on dry ground clear of the hero, landings and every entrance', t => {
  let state = 411;
  t.mock.method(Math, 'random', () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  });
  const g = fresh();
  for (const level of ['pict-lands', 'burial-mounds-1', 'burial-mounds-2', 'burial-mounds-3', 'highlands',
    'mountains', 'north-coast']) {
    for (const i of LEVELS[level].screens.keys()) {
      const spawned = new Set();
      for (const side of ['left', 'right']) {
        const room = visit(g, level, i, side);
        g.player.invuln = Infinity;
        const observed = new Set();
        for (let frame = 0; frame < 22 / STEP; frame++) {
          for (const [index, e] of g.enemies.entries()) {
            if (!e.alive || observed.has(index)) continue;
            const { patrol, lane } = room.enemies.lanes[index];
            const { width } = ENEMY_TIERS[e.tier];
            assert.equal(e.lane, room.solids[lane]);
            assert(e.lane.bottom == null && e.y === e.lane.top);
            assert(e.x - width / 2 >= patrol[0] && e.x + width / 2 <= patrol[1]);
            assert(Math.hypot(g.player.x - e.x, g.player.y - e.y) > 230);
            assert(Math.hypot(g.respawn.x - e.x, g.respawn.y - e.y) > (frame ? 100 : 230));
            assert(room.doors.every(door => Math.abs(e.x - door.x) >= (door.w + width) / 2));
            observed.add(index);
            spawned.add(index);
          }
          tick(g);
        }
      }
      assert.equal(spawned.size, screenAt(LEVELS[level], i).enemies.max, `${level} screen ${i + 1}`);
    }
  }
});
