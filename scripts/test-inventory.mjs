import assert from 'node:assert/strict';
import test from 'node:test';
import {
  beginIntro, buyAbility, buyService, canBuyAbility, captureProgress, closeInteraction, createGame, dismissStory, giveItem, goToLevel, handoffItem, nearbyHoldTarget, removeItem,
  restoreProgress, skipIntro, startGame, travelDoor, travelEdge, update,
} from '../docs/js/game.js';
import { createInventoryDialog, createTradeDialog } from '../docs/js/inventory.js';
import { createSaveStore } from '../docs/js/saves.js';
import { LEVELS, SCREENS, screenAt } from '../docs/js/screens.js';
import { journalEntries } from '../docs/js/story.js';
import { STEP } from '../docs/js/world.js';
import { planCrossing } from './screen-crossing.mjs';

const grailId = 'holy-grail';
const abyssEnd = { screen: 5, x: 912, y: 337, facing: 'right' };
const tick = (g, controls) => update(g, STEP, { moveX: 0, ...controls });

function memoryStorage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

function peaceful(g) {
  g.enemies.fill({ alive: false });
  g.spawnTimer = 10000;
}

function finishTravel(g) {
  for (let i = 0; i < 180 && (g.slide || g.fade); i++) {
    tick(g);
    assert.equal(g.story, null, 'no parchment over a transition');
  }
  assert(!g.slide && !g.fade);
}

function jump(g) {
  peaceful(g);
  tick(g, { jumpHeld: true });
  for (let i = 0; i < 96 && !g.story && !g.player.onGround; i++) tick(g);
}

test('inventory grants and removals autosave and stay isolated across slots', () => {
  const storage = memoryStorage();
  const saves = createSaveStore(storage);
  const first = saves.create({});
  const second = saves.create({ inventory: null });
  const g = createGame({ legacy: false });
  restoreProgress(g, saves.load(first).progress);
  assert.deepEqual([...g.inventory], []);
  g.onProgress = () => saves.update(first, captureProgress(g));

  assert(!giveItem(g, 'missing'));
  assert(giveItem(g, grailId));
  assert(!giveItem(g, grailId));
  assert.deepEqual(createSaveStore(storage).load(first).progress.inventory, [grailId]);
  assert.deepEqual(saves.load(first).progress.collectedItems, []);
  assert(!handoffItem(g, { requestedItem: 'missing' }, grailId));
  assert(!removeItem(g, 'missing'));
  restoreProgress(g, saves.load(second).progress);
  assert.deepEqual([...g.inventory], []);
  restoreProgress(g, saves.load(first).progress);
  assert.deepEqual([...g.inventory], [grailId]);
  assert(removeItem(g, grailId));
  assert(!removeItem(g, grailId));
  assert.deepEqual(createSaveStore(storage).load(first).progress.inventory, []);
});

test('Avitus sells Alexandria-priced healing and both repairs, with purchases saved per slot', () => {
  const storage = memoryStorage();
  const saves = createSaveStore(storage);
  const level = LEVELS['gaul-coast'];
  const harbour = screenAt(level, 4);
  const avitus = harbour.doors.find(door => door.id === 'avitus');
  const damaged = {
    location: { level: level.id, screen: harbour.id, x: avitus.x, y: avitus.y },
    storiesSeen: harbour.stories.map(story => story.id),
    lives: 2, coinCount: 24, inventory: ['armor', 'pyramid-armor'], shield: false, secondShield: false,
  };
  const id = saves.create(damaged);
  const other = saves.create(damaged);
  const g = createGame({ legacy: false });
  restoreProgress(g, saves.load(id).progress);
  g.onProgress = () => saves.update(id, captureProgress(g));
  assert(!buyService(g, 'heal') && !buyService(g, 'repair'));
  assert.equal(nearbyHoldTarget(g), avitus);
  for (let i = 0; i < 2 / STEP && !g.interaction; i++) tick(g, { doorHeld: true });
  assert.deepEqual(g.interaction, { kind: 'shop', name: 'Avitus' });

  const { x, y } = g.player;
  tick(g, { moveX: 1, jumpHeld: true, attack: true });
  assert.equal(g.player.x, x);
  assert.equal(g.player.y, y);
  assert(g.player.attackT > 1);
  assert(!travelEdge(g, 'left'));

  assert(buyService(g, 'heal'));
  assert.equal(g.lives, 3);
  assert.equal(g.coinCount, 14);
  assert(!buyService(g, 'heal'), 'a full player cannot buy another heart');
  assert(buyService(g, 'repair'));
  assert.equal(g.coinCount, 9);
  assert(g.shield && !g.secondShield);
  assert(buyService(g, 'repair'));
  assert.equal(g.coinCount, 4);
  assert(g.shield && g.secondShield);
  assert(!buyService(g, 'repair'));
  closeInteraction(g);

  const reloaded = createSaveStore(storage);
  restoreProgress(g, reloaded.load(id).progress);
  assert.equal(g.screen, harbour);
  assert.equal(g.coinCount, 4);
  assert.equal(g.lives, 3);
  assert(g.shield && g.secondShield);
  assert.equal(g.interaction, null);
  assert.deepEqual(reloaded.load(other).progress, damaged);
});

test('real inputs reach the Grail from Rome and pickup is permanent after handoff', () => {
  const storage = memoryStorage();
  const saves = createSaveStore(storage);
  const slot = saves.create({ introDone: false });
  const otherSlot = saves.create({});
  const g = createGame({ legacy: false });
  restoreProgress(g, saves.load(slot).progress);
  assert(beginIntro(g) && skipIntro(g));
  g.onProgress = () => saves.update(slot, captureProgress(g));

  for (const [last, next] of [
    ['rome-4', 'dungeon-1'], ['dungeon-6', 'dungeon2-1'],
    ['dungeon2-6', 'dungeon3-1'], ['dungeon3-6', null],
  ]) {
    while (true) {
      peaceful(g);
      for (const controls of planCrossing(g.screen, g.player, 1)) {
        tick(g, controls);
        if (g.story?.awardsAbility === 'bow') {
          assert.equal(g.screen.id, 'dungeon2-3');
          assert(dismissStory(g));
        }
      }
      if (g.screen.id === last) break;
      for (let i = 0; i < 5 / STEP && !g.slide; i++) tick(g, { moveX: 1 });
      assert(g.slide, `east exit of ${g.screen.id}`);
      finishTravel(g);
    }
    if (!next) break;
    const stairs = g.screen.doors.find(door => door.id === 'stairs-down');
    for (let i = 0; i < 5 / STEP && Math.abs(g.player.x - stairs.x) > 12; i++) {
      tick(g, { moveX: Math.sign(stairs.x - g.player.x) });
    }
    assert(g.player.onGround && Math.abs(g.player.x - stairs.x) <= 12, last);
    for (let i = 0; i < 140 && !g.fade; i++) tick(g, { doorHeld: true });
    assert.equal(g.fade?.door, stairs);
    finishTravel(g);
    assert.equal(g.screen.id, next);
  }

  for (let i = 0; i < 5 / STEP && g.player.x < abyssEnd.x - 8; i++) tick(g, { moveX: 1 });
  for (let i = 0; i < 50; i++) tick(g);
  assert(Math.abs(g.player.x - abyssEnd.x) < 16 && g.player.onGround);
  assert(!g.inventory.has(grailId), 'walking under the Grail does not collect it');
  jump(g);
  assert.equal(g.story?.id, 'holy-grail-found');
  assert(g.texts.some(label => label.life > 0 && label.text === 'Holy Grail'));
  const saved = createSaveStore(storage).load(slot).progress;
  assert.deepEqual(saved.inventory, [grailId]);
  assert.deepEqual(saved.collectedItems, ['bow-kit', grailId]);
  assert.deepEqual(saved.storiesSeen, ['ability-bow-learned', 'holy-grail-found']);
  assert.deepEqual(journalEntries(g.storiesSeen).map(story => story.id), saved.storiesSeen);
  assert.equal(saves.load(otherSlot).progress.inventory, undefined);

  restoreProgress(g, saved);
  assert(g.inventory.has(grailId));
  const npc = { requestedItem: grailId };
  assert(handoffItem(g, npc, grailId));
  assert(!handoffItem(g, npc, grailId));
  const afterHandoff = createSaveStore(storage).load(slot).progress;
  assert.deepEqual(afterHandoff.inventory, []);
  assert.deepEqual(afterHandoff.collectedItems, ['bow-kit', grailId]);
  restoreProgress(g, { ...afterHandoff, lives: 0 });
  startGame(g);
  assert(goToLevel(g, 'dungeon3', abyssEnd));
  jump(g);
  assert(!g.inventory.has(grailId) && !g.story);
  assert(g.collectedItems.has(grailId));
  assert.deepEqual(journalEntries(g.storiesSeen).map(({ title }) => title), ['Bow & Arrow', 'The Holy Grail!']);

  g.onProgress = () => saves.update(otherSlot, captureProgress(g));
  restoreProgress(g, saves.load(otherSlot).progress);
  assert(goToLevel(g, 'dungeon3', abyssEnd));
  jump(g);
  assert.equal(g.story?.id, 'holy-grail-found');
  assert(g.inventory.has(grailId));
});

test('entry clues open once per save and the Journal keeps each slot’s discovery order', () => {
  const storage = memoryStorage();
  const saves = createSaveStore(storage);
  const first = saves.create({ storiesSeen: ['dungeon-northbound', 'rome-intro'] });
  const second = saves.create({});
  const g = createGame({ legacy: false });
  const routes = [
    ['rome', 'gate', travelDoor, 'gate', 'fields-1', 'fields-northbound'],
    ['docks', 'west', travelEdge, 'right', 'docks-2', 'ostia-alexandria-rumor'],
    ['alexandria', 'carthage-ship', travelEdge, 'right', 'alexandria-6', 'alexandria-gaul-trail'],
    ['alps-heights', 'east', travelDoor, 'gaul-passage', 'gaul-pass-1', 'gaul-captive-trail'],
    ['alexandria', 'carthage-ship', travelDoor, 'carthage-ship', 'carthage-1', 'carthage-britain-passage'],
    ['gaul-coast', { screen: 3, ...screenAt(LEVELS['gaul-coast'], 3).respawn.right },
      travelEdge, 'right', 'gaul-coast-5', 'gaul-general-passage'],
    ['britain-coast', { screen: 1, ...screenAt(LEVELS['britain-coast'], 1).respawn.left },
      travelEdge, 'left', 'britain-coast-1', 'britain-captives-north'],
    ['hadrians-wall', { screen: 3, ...screenAt(LEVELS['hadrians-wall'], 3).respawn.right },
      travelEdge, 'right', 'hadrians-wall-5', 'wall-captives-beyond'],
    ['north-coast', 'village-road', travelDoor, 'village-road', 'pict-village-1', 'chief-nemesis'],
  ];
  const triggers = SCREENS.flatMap(screen => (screen.stories ?? [])
    .filter(story => !story.requires && !story.at && !story.onTalk && story !== screen.capture?.story)
    .map(story => `${screen.id}:${story.id}`));
  assert.deepEqual(triggers.sort(), [
    ...routes.map(([, , , , screen, story]) => `${screen}:${story}`), 'caesarea-1:caesarea-arrival',
    // These arrivals are exercised with their preceding scenes in the chapter tests.
    'slave-ship-1:slave-ship', 'emerita-arena-1:emerita-revived-games',
    'emerita-1:emerita-cells-escape', 'emerita-1:emerita-streets',
    'iter-emerita-1:iter-emerita-road-north', 'pyrenaei-1:pyrenaei-passes',
    'limes-rhine-1:limes-rhine-crossing',
    'silva-hercynia-1:hercynian-forest', 'teutoburg-1:teutoburg-marshes',
    'hillfort-1:gibuld-hillfort', 'hillfort-pits-1-1:hillfort-pits',
  ].sort());

  const reversedRoutes = routes.slice().reverse();
  for (const [id, itinerary] of [[first, routes], [second, reversedRoutes]]) {
    restoreProgress(g, saves.load(id).progress);
    assert.deepEqual(journalEntries(g.storiesSeen).map(({ title }) => title),
      id === first ? ['The Sack of Rome'] : []);
    g.onProgress = () => saves.update(id, captureProgress(g));
    for (const [level, entry, travel, exit, screen, storyId] of itinerary) {
      function arrive() {
        assert(goToLevel(g, level, entry));
        assert(travel(g, exit));
        finishTravel(g);
        assert.equal(g.screen.id, screen);
        tick(g);
      }
      assert(!saves.load(id).progress.storiesSeen?.includes(storyId));
      arrive();
      assert.equal(g.story?.id, storyId);
      assert(saves.load(id).progress.storiesSeen.includes(storyId));
      restoreProgress(g, saves.load(id).progress);
      tick(g);
      assert.equal(g.story, null);
      arrive();
      assert.equal(g.story, null);
    }
  }

  const reloaded = createSaveStore(storage);
  for (const [id, itinerary] of [[first, routes], [second, reversedRoutes]]) {
    restoreProgress(g, reloaded.load(id).progress);
    assert.deepEqual(journalEntries(g.storiesSeen).map(story => story.id),
      [...(id === first ? ['rome-intro'] : []), ...itinerary.map(route => route[5])]);
  }
});

test('inventory takes focus and keeps gameplay keys blocked through closing', async t => {
  const animations = [];
  const ids = ['inventory', 'inventory-panel', 'inventory-heading', 'inventory-items', 'inventory-empty', 'inventory-close'];
  const elements = Object.fromEntries(ids.map(id => [id, Object.assign(new EventTarget(), {
    hidden: true,
    replaceChildren() {},
    focus() { document.activeElement = this; },
    animate() { return { finished: new Promise(resolve => animations.push(resolve)) }; },
  })]));
  const window = new EventTarget();
  globalThis.addEventListener = window.addEventListener.bind(window);
  globalThis.document = { getElementById: id => elements[id] };
  t.after(() => {
    delete globalThis.addEventListener;
    delete globalThis.document;
  });
  const events = [];
  const reducedMotion = { matches: false };
  const dialog = createInventoryDialog({
    canOpen: () => true,
    items: () => [],
    pause: () => events.push('pause'),
    resume: () => events.push('resume'),
    reducedMotion,
  });
  window.addEventListener('keydown', () => events.push('gameplay'));
  const key = (name, code = name) => window.dispatchEvent(Object.assign(
    new Event('keydown', { cancelable: true }), { key: name, code },
  ));
  assert.equal(key('i', 'KeyI'), false);
  assert.equal(document.activeElement, elements['inventory-heading']);
  assert(!elements['inventory-empty'].hidden);
  key('Tab');
  assert.equal(document.activeElement, elements['inventory-close']);
  key('Escape');
  animations.splice(0).forEach(finish => finish());
  await new Promise(setImmediate);
  assert.equal(animations.length, 2);
  assert(dialog.isOpen());
  key('ArrowRight');
  assert.deepEqual(events, ['pause']);
  animations.splice(0).forEach(finish => finish());
  await new Promise(setImmediate);
  assert(!dialog.isOpen());
  key('ArrowRight');
  assert.deepEqual(events, ['pause', 'resume', 'gameplay']);

  reducedMotion.matches = true;
  assert(dialog.open());
  elements['inventory-close'].dispatchEvent(new Event('click'));
  await new Promise(setImmediate);
  assert(!dialog.isOpen());
  assert.equal(animations.length, 0);
});

test('merchant and coastal dialogs hold input through their opening and closing fades', async t => {
  const animations = [];
  const ids = ['dialog', 'panel', 'heading', 'description', 'balance', 'heal', 'arrow', 'repair', 'accept', 'close', 'destinations'];
  const elements = Object.fromEntries(ids.map(id => [`trade-${id}`, Object.assign(new EventTarget(), {
    hidden: id === 'dialog',
    children: [],
    replaceChildren() { this.children = []; },
    append(button) { this.children.push(button); },
    focus() { document.activeElement = this; },
    animate(frames) { return { finished: new Promise(resolve => animations.push({ frames, resolve })) }; },
  })]));
  const window = new EventTarget();
  globalThis.addEventListener = window.addEventListener.bind(window);
  globalThis.document = {
    getElementById: id => elements[id],
    createElement: () => Object.assign(new EventTarget(), {
      dataset: {},
      append(...children) { this.children = children; this.firstChild = children[0]; },
      focus() { document.activeElement = this; },
    }),
  };
  t.after(() => {
    delete globalThis.addEventListener;
    delete globalThis.document;
  });
  const signals = [];
  const reducedMotion = { matches: false };
  let coins = 10;
  const shopper = createGame({ legacy: false });
  const dialog = createTradeDialog({
    pause: () => signals.push('pause'),
    resume: () => signals.push('resume'),
    reducedMotion,
    actions: {
      coins: () => coins,
      canHeal: () => coins >= 10,
      canRepair: () => false,
      buy: () => { coins -= 10; return true; },
      canBuyAbility: id => canBuyAbility(shopper, id),
      ownsAbility: id => shopper.ownedAbilities.has(id),
      buyAbility(id) {
        const bought = buyAbility(shopper, id);
        coins = shopper.coinCount;
        return bought;
      },
      destinations: () => [{ level: 'alexandria', name: 'Alexandria' }, { level: 'carthage', name: 'Carthage' }],
      sail: level => { signals.push(level); return true; },
      dismiss: () => signals.push('dismiss'),
    },
  });
  window.addEventListener('keydown', () => signals.push('gameplay'));
  const key = name => window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: name }));
  dialog.show({ kind: 'shop', name: 'Avitus' });
  assert.deepEqual(animations[0].frames, [{ opacity: 0 }, { opacity: 1 }]);
  assert.equal(elements['trade-heading'].textContent, 'Avitus');
  assert.equal(elements['trade-heal'].textContent, 'Restore a heart · 10 coins');
  assert.equal(elements['trade-repair'].textContent, 'Repair shield · 5 coins');
  assert.equal(document.activeElement, elements['trade-heading']);
  key('ArrowRight');
  assert.deepEqual(signals, ['pause']);
  key('Tab');
  assert.equal(document.activeElement, elements['trade-heal']);
  elements['trade-heal'].dispatchEvent(new Event('click'));
  assert.equal(elements['trade-balance'].textContent, '0 coins');
  assert.equal(document.activeElement, elements['trade-close']);
  key('Escape');
  animations.splice(0).forEach(({ resolve }) => resolve());
  await new Promise(setImmediate);
  assert.deepEqual(animations[0].frames, [{ opacity: 1 }, { opacity: 0 }]);
  key('ArrowRight');
  assert.deepEqual(signals, ['pause', 'dismiss']);
  assert(dialog.isOpen());
  animations.splice(0).forEach(({ resolve }) => resolve());
  await new Promise(setImmediate);
  assert(!dialog.isOpen());
  key('ArrowRight');
  assert.deepEqual(signals, ['pause', 'dismiss', 'resume', 'gameplay']);

  reducedMotion.matches = true;
  dialog.show({ kind: 'passage', passage: { price: 20 } });
  assert(elements['trade-accept'].disabled);
  assert(!elements['trade-accept'].hidden);
  key('Escape');
  await new Promise(setImmediate);
  assert(!dialog.isOpen());
  assert.equal(animations.length, 0);

  const destinations = elements['trade-destinations'];
  coins = 49;
  dialog.show({ kind: 'coastal' });
  assert.equal(elements['trade-heading'].textContent, 'Coastal Passage');
  assert.match(elements['trade-description'].textContent, /50 coins/);
  assert.deepEqual(destinations.children.map(button => button.textContent), ['Alexandria', 'Carthage']);
  assert(destinations.children.every(button => button.disabled));
  key('Tab');
  assert.equal(document.activeElement, elements['trade-close']);
  key('Escape');
  await new Promise(setImmediate);
  coins = 50;
  dialog.show({ kind: 'coastal' });
  key('Tab');
  assert.equal(document.activeElement, destinations.children[0]);
  key('Tab');
  assert.equal(document.activeElement, destinations.children[1]);
  destinations.children[1].dispatchEvent(new Event('click'));
  await new Promise(setImmediate);
  assert.deepEqual(signals.slice(-4), ['pause', 'carthage', 'dismiss', 'resume']);
  assert(!dialog.isOpen());
  assert.equal(animations.length, 0);

  coins = shopper.coinCount = 110;
  shopper.interaction = { kind: 'shop', abilities: ['draught', 'fleet-foot'] };
  dialog.show(shopper.interaction);
  const [draught, fleetFoot] = destinations.children;
  assert.equal(draught.firstChild.textContent, 'Healing Draught · 100 coins');
  assert.equal(fleetFoot.firstChild.textContent, 'Fleet Foot · 100 coins');
  key('Tab');
  assert.equal(document.activeElement, draught);
  draught.dispatchEvent(new Event('click'));
  assert.equal(elements['trade-balance'].textContent, '10 coins');
  assert.equal(draught.firstChild.textContent, 'Healing Draught · Learned');
  assert(draught.disabled && fleetFoot.disabled);
  assert.equal(document.activeElement, elements['trade-close']);
});

test('old Abyss saves can collect or retain the Grail and walk out west without descending', () => {
  for (const alreadyFound of [true, false]) {
    const g = createGame({ legacy: false });
    const checkpoint = { level: 'dungeon3', screen: 'dungeon3-6', x: 967, y: 337, facing: 'left' };
    restoreProgress(g, {
      checkpoint, location: { ...checkpoint, x: 912 }, lives: 3,
      inventory: alreadyFound ? [grailId] : [],
      collectedItems: alreadyFound ? [grailId] : [],
      storiesSeen: alreadyFound ? ['holy-grail-found'] : [],
    });
    assert.equal(g.screen.id, 'dungeon3-6');
    jump(g);
    if (alreadyFound) assert(!g.story);
    else {
      assert.equal(g.story?.id, 'holy-grail-found');
      dismissStory(g);
    }
    for (let i = 0; i < 600 && !g.slide; i++) tick(g, { moveX: -1 });
    finishTravel(g);
    assert.equal(g.screen.id, 'dungeon3-5');
    assert.deepEqual(g.checkpoint, checkpoint);
    assert(g.inventory.has(grailId) && !g.travelStack.length);
  }
});
