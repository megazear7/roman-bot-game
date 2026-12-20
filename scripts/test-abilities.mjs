import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import M from '../docs/js/asset-manifest.js';
import {
  ABILITY_HOLD, abilityEffectRemaining, buyAbility, buyService, canActivateAbility, canBuyHealing, canBuyRepair,
  cancelGameplayInput, captureProgress, closeInteraction, createGame, dismissStory, giveItem, goToLevel,
  heartIsShielded, restoreProgress, slotAbility, startGame, travelEdge, update,
} from '../docs/js/game.js';
import { createInput } from '../docs/js/input.js';
import { ABILITIES } from '../docs/js/items.js';
import { createSaveStore } from '../docs/js/saves.js';
import { LEVELS, SCREENS, screenAt } from '../docs/js/screens.js';
import { journalEntries } from '../docs/js/story.js';
import { RUN_SPEED, STEP } from '../docs/js/world.js';

const frames = (g, n, input) => {
  for (let i = 0; i < n; i++) update(g, STEP, { moveX: 0, ...input });
};
const seconds = (g, s, input) => frames(g, Math.round(s / STEP), input);
const holdFrames = Math.round(ABILITY_HOLD / STEP);

function safe(g) {
  g.enemies.fill({ alive: false });
  g.spawnTimer = 100000;
}

function game(progress = {}) {
  const g = createGame({ legacy: false });
  g.reducedMotion = true;
  restoreProgress(g, { storiesSeen: ['treverorum-arrival'], ...progress });
  assert(goToLevel(g, 'fabrica', 'west'));
  safe(g);
  return g;
}

function stand(g, target) {
  Object.assign(g.player, { x: target.x, y: target.y, vx: 0, vy: 0, onGround: true, stun: 0, invuln: 0 });
}

function holdDoor(g, id) {
  safe(g);
  const door = g.screen.doors.find(door => door.id === id);
  assert(door, `${g.screen.id} / ${id}`);
  stand(g, door);
  frames(g, 1);
  frames(g, Math.ceil(1 / STEP) + 1, { doorHeld: true });
}

function finishTravel(g, expected) {
  for (let i = 0; i < 240 && (g.slide || g.fade); i++) frames(g, 1);
  assert(!g.fade && !g.slide);
  assert.equal(g.screen.id, expected);
  safe(g);
}

function edge(g, side, expected) {
  assert(travelEdge(g, side));
  finishTravel(g, expected);
}

function pickUp(g, id) {
  safe(g);
  const item = g.screen.items.find(item => item.id === id);
  const floor = g.screen.solids.find(solid => solid.x0 < item.x && item.x < solid.x1);
  stand(g, { x: item.x, y: floor.top });
  frames(g, 1);
  assert(g.inventory.has(id));
  assert(g.collectedItems.has(id));
}

function enemyAt(g, x, y, tier = 'mine-bot') {
  const enemy = { alive: true, x, y, tier, min: x, max: x, dir: 1, speed: 0, hp: 8, spawnT: 1 };
  g.enemies = [enemy];
  return enemy;
}

test('one held slot activates, recharges independently, and cannot be chained during an effect', () => {
  const g = game({ lives: 2, ownedAbilities: ['ward', 'draught', 'fleet-foot'], slottedAbility: 'ward' });
  assert(!slotAbility(g, 'standard'));
  assert(!slotAbility(g, 'ward'));
  const firstPress = {};
  frames(g, holdFrames - 1, { abilityPress: firstPress });
  assert(g.abilityProgress > .9 && !g.abilityTimers.ward);
  frames(g, 1);
  assert.equal(g.abilityProgress, 0);
  seconds(g, ABILITY_HOLD, { abilityPress: {} });
  assert.equal(abilityEffectRemaining(g, 'ward'), 20);
  assert(slotAbility(g, 'draught'));
  assert(!canActivateAbility(g));
  const heldTooEarly = {};
  seconds(g, 20 + ABILITY_HOLD, { abilityPress: heldTooEarly });
  assert.equal(g.lives, 2);
  assert.equal(abilityEffectRemaining(g, 'ward'), 0);
  assert(g.abilityTimers.ward > 89 && g.abilityTimers.ward < 90);
  assert(canActivateAbility(g));
  frames(g, 1);
  seconds(g, ABILITY_HOLD, { abilityPress: {} });
  assert.equal(g.lives, 3);
  assert.equal(g.abilityTimers.draught, 60);
  const coolingPress = {};
  seconds(g, 60.75, { abilityPress: coolingPress });
  assert.equal(g.abilityTimers.draught, undefined);
  assert(!canActivateAbility(g), 'full hearts also prevent using a draught');
  g.lives--;
  seconds(g, 1, { abilityPress: coolingPress });
  assert.equal(g.lives, 2, 'a press begun during recharge must be released');
  assert(slotAbility(g, 'ward'));
  assert(!canActivateAbility(g));
  seconds(g, 30);
  assert(canActivateAbility(g));
});

test('keyboard and pointer holds stay on the ability control and release on cancel or pause', t => {
  const g = game({ ownedAbilities: ['ward'], slottedAbility: 'ward' });
  const win = new EventTarget();
  const button = Object.assign(new EventTarget(), {
    hidden: false,
    setPointerCapture(id) { this.captured = id; },
    hasPointerCapture(id) { return this.captured === id; },
    releasePointerCapture() { this.captured = null; },
    getBoundingClientRect: () => ({ left: 450, right: 550, top: 0, bottom: 60 }),
  });
  globalThis.addEventListener = win.addEventListener.bind(win);
  globalThis.matchMedia = () => ({ matches: false });
  t.after(() => {
    delete globalThis.addEventListener;
    delete globalThis.matchMedia;
  });
  const input = createInput(new EventTarget(), g, { scale: 1, ox: 0, oy: 0 }, [button]);
  input.state.enabled = true;
  const tick = n => {
    for (let i = 0; i < n; i++) {
      input.poll();
      assert(!input.state.attack && !input.state.doorHeld);
      update(g, STEP, input.state);
    }
  };
  const touch = (type, x = 500) => button.dispatchEvent(Object.assign(new Event(type, { cancelable: true }),
    { pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: 30 }));
  const key = (type, repeat = false) => win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }),
    { code: 'KeyQ', repeat }));

  assert.equal(touch('pointerdown'), false);
  tick(holdFrames - 1);
  touch('pointermove', 560);
  assert.equal(button.captured, null);
  tick(holdFrames);
  assert(!g.abilityTimers.ward);
  touch('pointerdown');
  tick(holdFrames - 1);
  touch('pointercancel');
  tick(holdFrames);
  assert(!g.abilityTimers.ward);
  key('keydown');
  tick(holdFrames - 1);
  input.state.enabled = false;
  input.reset();
  cancelGameplayInput(g);
  key('keydown', true);
  input.state.enabled = true;
  key('keydown', true);
  tick(holdFrames);
  assert(!g.abilityTimers.ward);
  key('keyup');
  key('keydown');
  tick(holdFrames);
  assert.equal(abilityEffectRemaining(g, 'ward'), 20);
  key('keyup');
  seconds(g, 110);
  touch('pointerdown');
  tick(holdFrames);
  touch('pointerup');
  assert.equal(abilityEffectRemaining(g, 'ward'), 20);
});

test('slots save learned abilities, selection, Journal and active or recharging timers independently', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const saves = createSaveStore(storage);
  const old = saves.create({ inventory: ['armor'], shield: false });
  const newer = saves.create({ ownedAbilities: ['ward', 'fleet-foot'], slottedAbility: 'ward' });
  const g = game(saves.load(newer).progress);
  g.onProgress = () => saves.update(newer, captureProgress(g));
  seconds(g, ABILITY_HOLD, { abilityPress: {} });
  seconds(g, 3);
  assert(slotAbility(g, 'fleet-foot'));
  const saved = createSaveStore(storage).load(newer).progress;

  restoreProgress(g, saves.load(old).progress);
  assert.deepEqual([...g.ownedAbilities], []);
  assert.deepEqual(g.abilityTimers, {});
  assert.equal(g.slottedAbility, null);
  assert(g.inventory.has('armor') && !heartIsShielded(g, 0));

  restoreProgress(g, saved);
  assert.equal(g.slottedAbility, 'fleet-foot');
  assert.deepEqual([...g.ownedAbilities], ['ward', 'fleet-foot']);
  assert(Math.abs(abilityEffectRemaining(g, 'ward') - 17) < 1e-6);
  assert.deepEqual(journalEntries(g.storiesSeen).map(entry => entry.id),
    ['treverorum-arrival', ABILITIES.ward.story.id, ABILITIES['fleet-foot'].story.id]);
  safe(g);
  seconds(g, 22);
  restoreProgress(g, JSON.parse(JSON.stringify(captureProgress(g))));
  assert(Math.abs(g.abilityTimers.ward - 85) < 1e-6);
  assert(canActivateAbility(g));
});

test('a legacy ability migrates to slot 1 and both slots retain independent timers through reload', () => {
  const g = game({ lives: 2, ownedAbilities: ['ward', 'draught'], slottedAbility: 'ward' });
  assert.equal(g.secondSlottedAbility, null);
  assert(slotAbility(g, 'draught', 1));
  seconds(g, ABILITY_HOLD, { abilityPress: { slot: 0 } });
  assert(!canActivateAbility(g, 1), 'a second equipped ability cannot chain into an active effect');
  seconds(g, 20);
  assert(!canActivateAbility(g, 0));
  assert(canActivateAbility(g, 1));
  seconds(g, ABILITY_HOLD, { abilityPress: { slot: 1 } });
  assert.equal(g.lives, 3);
  restoreProgress(g, JSON.parse(JSON.stringify(captureProgress(g))));
  assert.equal(g.slottedAbility, 'ward');
  assert.equal(g.secondSlottedAbility, 'draught');
  assert(g.abilityTimers.ward < 90 && g.abilityTimers.ward > 89);
  assert.equal(g.abilityTimers.draught, 60);
  assert(slotAbility(g, null, 0));
  restoreProgress(g, captureProgress(g));
  assert.equal(g.slottedAbility, null, 'an explicitly empty first slot stays empty');
  assert.equal(g.secondSlottedAbility, 'draught');
  restoreProgress(g, { ...captureProgress(g), slottedAbility: 'draught' });
  assert.equal(g.secondSlottedAbility, null, 'duplicate saved choices are repaired');
});

test('both alternative bow caches share one free grant and one Journal entry across reloads', () => {
  const spots = [['dungeon2', 2, 491, 317], ['alps-heights', 5, 155, 350]];
  assert.deepEqual(SCREENS.filter(s => s.items?.some(i => i.id === 'bow-kit')).map(s => s.id),
    ['dungeon2-3', 'alps-heights-6']);
  function approach(g, [level, screen, x, y]) {
    assert(goToLevel(g, level, { screen, x: x - 54, y, facing: 'right' }));
    safe(g);
    for (let i = 0; i < 90 && !g.story && g.player.x < x; i++) frames(g, 1, { moveX: 1 });
  }
  for (const first of spots) {
    const g = game({ coinCount: 37 });
    approach(g, first);
    assert.equal(g.story?.id, ABILITIES.bow.story.id);
    assert.equal(g.coinCount, 37);
    assert.equal(g.slottedAbility, 'bow');
    assert.equal(g.arrows, 10);
    assert(!g.inventory.has('bow-kit'));
    restoreProgress(g, JSON.parse(JSON.stringify(captureProgress(g))));
    for (const spot of spots) {
      approach(g, spot);
      assert.equal(g.story, null);
      assert.deepEqual([...g.ownedAbilities], ['bow']);
      assert(g.collectedItems.has('bow-kit'));
    }
    assert.equal(journalEntries(g.storiesSeen).filter(entry => entry.id === ABILITIES.bow.story.id).length, 1);
  }
  const old = game({ ownedAbilities: ['ward', 'bow'], slottedAbility: 'ward', secondSlottedAbility: 'bow',
    abilityTimers: { bow: 4 }, storiesSeen: ['fields-northbound', ABILITIES.bow.story.id] });
  assert(old.collectedItems.has('bow-kit'));
  assert.equal(old.secondSlottedAbility, 'bow');
  assert.equal(old.abilityTimers.bow, 3);
  for (const spot of spots) {
    approach(old, spot);
    assert(!old.story && old.abilityTimers.bow > 2);
  }
});

test('a completed bow hold sends one forward shot with exactly three seconds of recharge', () => {
  const g = game({ ownedAbilities: ['ward', 'bow'], slottedAbility: 'ward', secondSlottedAbility: 'bow',
    storiesSeen: ['fields-northbound'] });
  assert(goToLevel(g, 'fields', 'west'));
  safe(g);
  stand(g, { x: 100, y: 333 });
  const target = enemyAt(g, 340, 333, 'slime');
  frames(g, holdFrames - 1, { abilityPress: { slot: 1 } });
  assert.equal(g.arrow, null);
  frames(g, 1);
  const hold = { slot: 1 };
  frames(g, holdFrames, { abilityPress: hold });
  assert.equal(g.abilityTimers.bow, 3);
  assert.equal(g.arrows, 9);
  assert(g.arrow?.x > g.player.x);
  seconds(g, 1, { abilityPress: hold });
  assert.equal(target.hp, 7);
  assert.equal(g.player.attackId, 0);
  assert.equal(g.arrow, null);
  assert(canActivateAbility(g, 0));
  const state = captureProgress(g);
  assert(!Object.hasOwn(state, 'arrow'));
  restoreProgress(g, state);
  safe(g);
  assert.equal(g.secondSlottedAbility, 'bow');
  frames(g, Math.round(2 / STEP) - 1, { abilityPress: hold });
  assert(!canActivateAbility(g, 1));
  frames(g, 1, { abilityPress: hold });
  assert(canActivateAbility(g, 1));
  assert.equal(g.arrow, null, 'a hold started during recharge needs a fresh press');
  frames(g, 1);
  frames(g, holdFrames, { abilityPress: { slot: 1 } });
  assert.equal(g.abilityTimers.bow, 3);
});

test('the bow turns toward a foe behind the hero but stops at raised terrain', () => {
  const g = game({ ownedAbilities: ['bow'], slottedAbility: 'bow', storiesSeen: ['fields-northbound'] });
  assert(goToLevel(g, 'fields', 'west'));
  safe(g);
  stand(g, { x: 350, y: 333 });
  g.player.dir = -1;
  const behind = enemyAt(g, 416, 333);
  frames(g, holdFrames, { abilityPress: {} });
  assert.equal(g.arrows, 9);
  assert(g.arrow?.x > g.player.x);
  seconds(g, 1);
  assert.equal(behind.hp, 7);
  assert.equal(g.arrow, null);
  seconds(g, 4);

  const wall = screenAt(LEVELS['hadrians-wall'], 1);
  assert(goToLevel(g, 'hadrians-wall', { screen: 1, ...wall.respawn.left }));
  safe(g);
  const blocked = enemyAt(g, 396, wall.solids[3].top);
  frames(g, holdFrames, { abilityPress: {} });
  seconds(g, 1);
  assert.equal(blocked.hp, 8);
  assert.equal(g.arrow, null);
});

test('the Sibyl awards the Ward, which blocks contact and fall damage for exactly 20 seconds', () => {
  const g = game();
  assert(goToLevel(g, 'fields', 'cumae-road'));
  const road = g.screen.doors.find(door => door.id === 'cumae-road');
  assert.equal(road.kind, 'sign');
  assert(!road.embedded);
  holdDoor(g, 'cumae-road');
  finishTravel(g, 'sibyl-cave-1-1');
  edge(g, 'right', 'sibyl-cave-1-2');
  edge(g, 'right', 'sibyl-cave-1-3');
  holdDoor(g, 'sibyl-descent');
  finishTravel(g, 'sibyl-cave-2-1');
  edge(g, 'right', 'sibyl-cave-2-2');
  edge(g, 'right', 'sibyl-cave-2-3');
  holdDoor(g, 'sibyl-npc');
  assert.equal(g.story.id, ABILITIES.ward.story.id);
  assert.equal(g.slottedAbility, 'ward');
  assert(journalEntries(g.storiesSeen).includes(g.story));
  dismissStory(g);

  seconds(g, ABILITY_HOLD, { abilityPress: {} });
  const e = enemyAt(g, g.player.x, g.player.y);
  frames(g, 1);
  assert.equal(g.lives, 3);
  assert.equal(g.player.stun, 0);
  e.alive = false;
  g.player.y = 800;
  frames(g, 1);
  assert.equal(g.lives, 3);
  assert.equal(g.player.y, g.respawn.y);
  frames(g, Math.round(20 / STEP) - 3);
  assert(abilityEffectRemaining(g, 'ward') > 0);
  frames(g, 1);
  assert.equal(abilityEffectRemaining(g, 'ward'), 0);
  assert.equal(g.abilityTimers.ward, 90);
  g.player.invuln = 0;
  enemyAt(g, g.player.x, g.player.y);
  frames(g, 1);
  assert.equal(g.lives, 1);

  edge(g, 'left', 'sibyl-cave-2-2');
  edge(g, 'left', 'sibyl-cave-2-1');
  holdDoor(g, 'return');
  finishTravel(g, 'sibyl-cave-1-3');
  edge(g, 'left', 'sibyl-cave-1-2');
  edge(g, 'left', 'sibyl-cave-1-1');
  holdDoor(g, 'return');
  finishTravel(g, 'fields-2');
  assert.deepEqual(g.travelStack, []);
});

test('the Fabrica commissions Hercynian ore, consumes it once and repairs the gilded lorica', () => {
  const g = game({ coinCount: 15 });
  assert(goToLevel(g, 'treverorum', 'fabrica-gate'));
  holdDoor(g, 'fabrica-gate');
  finishTravel(g, 'fabrica-1');
  holdDoor(g, 'smith-npc');
  assert.equal(g.story?.id, 'fabrica-iron-request');
  dismissStory(g);
  holdDoor(g, 'smith-npc');
  assert.equal(g.interaction?.name, 'Imperial Fabrica');
  assert(!canBuyHealing(g));
  closeInteraction(g);
  holdDoor(g, 'return');
  finishTravel(g, 'treverorum-1');

  assert(goToLevel(g, 'silva-hercynia', 'mine-road'));
  holdDoor(g, 'mine-road');
  finishTravel(g, 'mine-1-1');
  edge(g, 'right', 'mine-1-2');
  edge(g, 'right', 'mine-1-3');
  holdDoor(g, 'mine-descent');
  finishTravel(g, 'mine-2-1');
  edge(g, 'right', 'mine-2-2');
  edge(g, 'right', 'mine-2-3');
  pickUp(g, 'iron-ore');
  edge(g, 'left', 'mine-2-2');
  edge(g, 'left', 'mine-2-1');
  holdDoor(g, 'return');
  finishTravel(g, 'mine-1-3');
  edge(g, 'left', 'mine-1-2');
  edge(g, 'left', 'mine-1-1');
  holdDoor(g, 'return');
  finishTravel(g, 'silva-hercynia-2');
  assert.deepEqual(g.travelStack, []);

  restoreProgress(g, JSON.parse(JSON.stringify(captureProgress(g))));
  assert(goToLevel(g, 'fabrica', 'west'));
  let saved;
  g.onProgress = () => { saved = captureProgress(g); };
  holdDoor(g, 'smith-npc');
  assert.equal(g.story?.id, 'fabrica-gilded-lorica');
  assert(!saved.inventory.includes('iron-ore'));
  assert(saved.collectedItems.includes('iron-ore'));
  assert(saved.inventory.includes('gilded-lorica'));
  assert.deepEqual(saved.gildedShields, [true, true, true]);
  restoreProgress(g, saved);
  assert([0, 1, 2].every(index => heartIsShielded(g, index)));

  enemyAt(g, g.player.x, g.player.y);
  g.player.invuln = 0;
  frames(g, 1);
  assert.equal(g.lives, 2, 'two damage breaks the top shield and spends its heart');
  assert.deepEqual(g.gildedShields, [true, true, false]);
  holdDoor(g, 'smith-npc');
  assert.equal(g.interaction?.name, 'Imperial Fabrica');
  assert(canBuyRepair(g));
  const balance = g.coinCount;
  assert(buyService(g, 'repair'));
  assert.equal(g.coinCount, balance - 5);
  assert(heartIsShielded(g, 2));
  assert(!canBuyRepair(g));
});

test('the gilded lorica replaces lower shield coverage and restores on checkpoint restart', () => {
  const g = game({ inventory: ['lorica-x-fretensis'], coinCount: 4 });
  assert.deepEqual([0, 1, 2].map(index => heartIsShielded(g, index)), [true, false, false]);
  assert(giveItem(g, 'gilded-lorica'));
  assert(giveItem(g, 'armor') && giveItem(g, 'pyramid-armor'));
  assert.deepEqual([0, 1, 2].map(index => heartIsShielded(g, index)), [true, true, true]);
  g.player.y = 800;
  frames(g, 1);
  assert.equal(g.lives, 3);
  assert(!heartIsShielded(g, 2));
  restoreProgress(g, JSON.parse(JSON.stringify(captureProgress(g))));
  assert(!heartIsShielded(g, 2));
  g.interaction = { kind: 'shop' };
  assert(!buyService(g, 'repair'));
  g.coinCount++;
  assert(buyService(g, 'repair'));
  assert.equal(g.coinCount, 0);
  assert(heartIsShielded(g, 2));
  g.gildedShields.fill(false);
  startGame(g);
  assert.deepEqual(g.gildedShields, [true, true, true]);
});

test('the Alexandria merchant sells each ability once and Fleet Foot changes actual movement', () => {
  const g = game({ coinCount: 99, lives: 2 });
  assert(goToLevel(g, 'alexandria', { screen: 1, x: 660, y: 477 }));
  holdDoor(g, 'merchant');
  assert.equal(g.interaction?.kind, 'shop');
  assert(!buyAbility(g, 'draught'));
  assert(!buyAbility(g, 'ward'));
  g.coinCount = 200;
  assert(buyAbility(g, 'draught'));
  assert.equal(g.coinCount, 100);
  assert.equal(g.slottedAbility, 'draught');
  assert(!buyAbility(g, 'draught'));
  assert(buyAbility(g, 'fleet-foot'));
  assert.equal(g.coinCount, 0);
  assert.equal(g.slottedAbility, 'draught');
  assert.deepEqual(journalEntries(g.storiesSeen).slice(-2).map(entry => entry.title),
    ['Healing Draught', 'Fleet Foot']);
  closeInteraction(g);
  assert(slotAbility(g, 'fleet-foot'));
  assert(goToLevel(g, 'fabrica', 'west'));
  seconds(g, ABILITY_HOLD, { abilityPress: {} });
  assert.equal(abilityEffectRemaining(g, 'fleet-foot'), 15);
  seconds(g, .8, { moveX: 1 });
  assert(Math.abs(g.player.vx - RUN_SPEED * 1.35) < .02);
  seconds(g, 14.2);
  assert.equal(g.abilityTimers['fleet-foot'], 45);
  seconds(g, .8, { moveX: 1 });
  assert(Math.abs(g.player.vx - RUN_SPEED) < .02);
});

test('returning the lost standard teaches the rally and doubles sword and stomp damage', () => {
  const g = game({ inventory: ['magic-sword'] });
  assert(goToLevel(g, 'hadrians-wall', 'west'));
  holdDoor(g, 'signifer-npc');
  assert.equal(g.story?.id, 'find-the-legion-standard');
  dismissStory(g);
  edge(g, 'right', 'hadrians-wall-2');
  pickUp(g, 'legion-standard');
  edge(g, 'left', 'hadrians-wall-1');
  holdDoor(g, 'signifer-npc');
  assert.equal(g.story?.id, ABILITIES.standard.story.id);
  assert(g.ownedAbilities.has('standard') && !g.inventory.has('legion-standard'));
  dismissStory(g);
  seconds(g, ABILITY_HOLD, { abilityPress: {} });
  assert.equal(abilityEffectRemaining(g, 'standard'), 12);
  const e = enemyAt(g, g.player.x + 65, g.player.y);
  Object.assign(g.player, { attackT: .1, attackId: 1, dir: 1 });
  frames(g, 1);
  assert.equal(e.hp, 4, 'magic sword deals four during the rally');
  Object.assign(g.player, { x: e.x, y: e.y - 91, vy: 300, onGround: false, attackT: 9 });
  frames(g, 1);
  assert.equal(e.hp, 2, 'a stomp deals two during the rally');
  e.alive = false;
  frames(g, Math.round(12 / STEP) - 2);
  assert.equal(g.abilityTimers.standard, 60);
  holdDoor(g, 'signifer-npc');
  assert(g.story && !g.inventory.has('legion-standard'));
  assert.equal(journalEntries(g.storiesSeen).filter(entry => entry.id === ABILITIES.standard.story.id).length, 1);
});

test('side-quest backgrounds and ability sprites ship with final art', () => {
  const backgrounds = { 'fabrica-1': 'alexandria-2' };
  const levels = { 'sibyl-cave-1': 1, 'sibyl-cave-2': 2, 'mine-1': 2, 'mine-2': 3 };
  for (const [level, formerDepth] of Object.entries(levels)) {
    for (let i = 0; i < 3; i++) {
      const name = `${level}-${i + 1}`;
      assert.equal(screenAt(LEVELS[level], i).id, name);
      backgrounds[name] = `burial-mounds-${formerDepth}-${i + 1}`;
    }
  }
  const sprites = {
    doors: { 'sibyl-npc': 'pict-villager', 'smith-npc': 'merchant-bot', 'signifer-npc': 'roman-soldier' },
    bots: { 'sibyl-cave-bot': 'barrow-wight-bot', 'mine-bot': 'barrow-guardian-bot' },
    equipment: {
      'ability-bow': 'ability-standard', 'ability-ward': 'shield-heart-icon', 'ability-draught': 'heart', 'ability-fleet-foot': 'magic-sword',
      'ability-standard': 'door-sign', 'gilded-lorica': 'lorica-x-fretensis', 'iron-ore': 'armor-pickup',
      'legion-standard': 'door-sign',
    },
  };
  const read = name => readFileSync(new URL(`../docs/assets/${name}.webp`, import.meta.url));
  const notes = readFileSync(new URL('../PLACEHOLDERS.md', import.meta.url), 'utf8').split('\n');
  const finals = [
    ...Object.entries(backgrounds).map(([name, donor]) => [
      name, donor, SCREENS.find(screen => screen.id === name).background.image,
    ]),
    ...Object.entries(sprites).flatMap(([group, donors]) => Object.entries(donors).map(([name, donor]) => [
      name, donor, M[group][name].src, M[group][name],
    ])),
  ];
  assert.equal(Object.keys(backgrounds).length, 13);
  assert.equal(finals.length, 26);
  for (const [name, donor, path, sprite] of finals) {
    assert.equal(path, `./assets/${name}.webp`);
    assert(!Object.hasOwn(M.placeholderAssets, name), name);
    assert(!notes.some(line => line.startsWith(`| ${name}.webp |`)), name);
    const bytes = read(name);
    assert.notDeepEqual(bytes, read(donor), name);
    assert.equal(bytes.toString('ascii', 8, 16), sprite ? 'WEBPVP8X' : 'WEBPVP8 ', name);
    if (sprite) {
      assert(bytes[20] & 0x10, name);
      assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], [sprite.w, sprite.h], name);
    } else {
      assert.deepEqual([bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff], [960, 540], name);
    }
  }
});

test('old quivers migrate once, keep empty slots empty and spend only on completed shots', () => {
  const g = game({ ownedAbilities: ['bow'], slottedAbility: 'bow', abilityTimers: { bow: 17 } });
  assert.equal(g.abilityTimers.bow, 3);
  assert.equal(g.arrows, 10);
  restoreProgress(g, { ...captureProgress(g), arrows: 1, abilityTimers: {} });
  safe(g);
  frames(g, holdFrames - 1, { abilityPress: { slot: 0 } });
  frames(g, 1);
  assert.equal(g.arrows, 1);
  frames(g, holdFrames, { abilityPress: { slot: 0 } });
  assert.equal(g.arrows, 0);
  restoreProgress(g, captureProgress(g));
  safe(g);
  seconds(g, 6);
  frames(g, holdFrames, { abilityPress: { slot: 0 } });
  assert(!g.arrow && !canActivateAbility(g) && !g.abilityTimers.bow);
  assert.equal(g.arrows, 0);
  assert.equal(game({ ownedAbilities: ['bow'], arrows: 23 }).arrows, 10);
});

test('shops sell one arrow at a time, charge exactly five coins and respect capacity', () => {
  const g = game({ ownedAbilities: ['bow'], arrows: 9, coinCount: 11 });
  assert(!buyService(g, 'arrow'));
  for (const [level, screen, id] of [['fields', 2, 'merchant'], ['emerita', 0, 'merchant'],
    ['alexandria', 1, 'merchant'], ['gaul-coast', 4, 'avitus'], ['fabrica', 0, 'smith-npc']]) {
    const shop = screenAt(LEVELS[level], screen).doors.find(d => d.id === id)?.shop;
    assert(shop, level);
    g.interaction = { ...shop, kind: 'shop' };
    g.coinCount = 11;
    g.arrows = 9;
    assert(buyService(g, 'arrow'));
    assert(!buyService(g, 'arrow'));
    assert.deepEqual([g.arrows, g.coinCount], [10, 6]);
    g.arrows = 7;
    g.coinCount = 4;
    assert(!buyService(g, 'arrow'));
    assert.deepEqual([g.arrows, g.coinCount], [7, 4]);
  }
});

test('the Barbed Arrow is a permanent two-damage upgrade that spends one ordinary arrow', () => {
  const g = game({ ownedAbilities: ['bow'], slottedAbility: 'bow', arrows: 4 });
  assert(goToLevel(g, 'gaul-pass', { screen: 1, x: 668, y: 378, facing: 'right' }));
  safe(g);
  frames(g, 1);
  assert(g.inventory.has('barbed-arrow'));
  assert.equal(g.story?.id, 'barbed-arrow-found');
  restoreProgress(g, captureProgress(g));
  assert(goToLevel(g, 'fields', 'west'));
  safe(g);
  g.storiesSeen.add('fields-northbound');
  stand(g, { x: 100, y: 333 });
  const target = enemyAt(g, 340, 333, 'slime');
  frames(g, holdFrames, { abilityPress: { slot: 0 } });
  seconds(g, 1);
  assert.deepEqual([target.hp, g.arrows], [6, 3]);
});

test('bow ranks visible centres, keeps roster order on ties and tracks motion at elevation', () => {
  const g = game({ ownedAbilities: ['bow'], slottedAbility: 'bow', arrows: 2 });
  stand(g, { x: 485, y: 477 });
  const foe = enemyAt(g, 275, 399);
  const tie = { ...foe, x: 695, min: 695, max: 695 };
  const high = { ...foe, x: 590, min: 590, max: 590, y: 182 };
  g.enemies.push(tie, high, { ...foe, alive: false, x: 481 }, { ...foe, hp: 0, x: 370, min: 370, max: 370 });
  frames(g, holdFrames, { abilityPress: {} });
  assert.equal(g.arrow.target, foe);
  assert(g.arrow.dx < 0 && g.arrow.dy < 0);
  assert.equal(g.arrows, 1);
  assert.equal(g.abilityTimers.bow, 3);
  Object.assign(foe, { min: 170, max: 420, speed: 100, dir: -1 });
  seconds(g, .6);
  assert.notEqual(foe.x, 275);
  assert.deepEqual([foe.hp, tie.hp, high.hp], [7, 8, 8]);
  assert.equal(g.arrow, null);
});

test('bow skips an occluded closer enemy and never follows a dead target or a recycled slot', () => {
  const g = game({ ownedAbilities: ['bow'], slottedAbility: 'bow' });
  g.screen = { ...g.screen, solids: [...g.screen.solids, { x0: 579, x1: 635, top: 290 }] };
  stand(g, { x: 480, y: 477 });
  const blocked = enemyAt(g, 702, 477);
  const open = { ...blocked, x: 186, min: 186, max: 186, y: 379 };
  g.enemies.push(open);
  frames(g, holdFrames, { abilityPress: {} });
  assert.equal(g.arrow.target, open);
  const { dx, dy } = g.arrow;
  open.alive = false;
  frames(g, 1);
  assert(!g.arrow.target);
  Object.assign(open, { alive: true, spawnedAt: g.time, x: 804, min: 804, max: 804 });
  frames(g, 1);
  assert.deepEqual([g.arrow.dx, g.arrow.dy], [dx, dy]);
  seconds(g, 1);
  assert.deepEqual([blocked.hp, open.hp], [8, 8]);
  assert(!g.arrow);
});

test('without a valid target the bow fires straight, ignores offscreen actors, and uses one arrow', () => {
  const g = game({ ownedAbilities: ['bow'], slottedAbility: 'bow' });
  stand(g, { x: 180, y: 477 });
  g.player.dir = -1;
  const outside = enemyAt(g, -1, 477);
  frames(g, holdFrames, { abilityPress: {} });
  assert.deepEqual([g.arrow.dx, g.arrow.dy, g.arrows], [-1, 0, 9]);
  seconds(g, .5);
  assert(!g.arrow);
  assert.equal(outside.hp, 8);
});

test('the chasm helm teaches Spectral Dash once, with independent slot and recharge persistence', () => {
  const g = game({ ownedAbilities: ['bow'], slottedAbility: 'bow', arrows: 4 });
  assert(goToLevel(g, 'chasm', { screen: 5, x: 847, y: 281, facing: 'left' }));
  safe(g);
  frames(g, 1);
  assert.equal(g.story, ABILITIES.dash.story);
  assert(g.ownedAbilities.has('dash') && g.collectedItems.has('spectral-helm'));
  dismissStory(g);
  assert(slotAbility(g, 'dash', 1));
  const abilityPress = { slot: 1 };
  frames(g, holdFrames - 1, { abilityPress });
  frames(g, 1);
  assert.equal(g.player.x, 847);
  assert(canActivateAbility(g, 1));
  frames(g, holdFrames, { abilityPress });
  assert(abilityEffectRemaining(g, 'dash') > 0);
  frames(g, 23);
  assert.equal(g.player.x, 697);
  assert.equal(g.abilityTimers.dash, 8);
  assert(canActivateAbility(g, 0) && !canActivateAbility(g, 1));
  restoreProgress(g, captureProgress(g));
  assert.deepEqual([g.slottedAbility, g.secondSlottedAbility, g.arrows], ['bow', 'dash', 4]);
  safe(g);
  stand(g, { x: 847, y: 281 });
  frames(g, 959);
  assert(!g.story && !canActivateAbility(g, 1));
  frames(g, 1);
  assert(canActivateAbility(g, 1));
  assert.equal(journalEntries(g.storiesSeen).filter(s => s === ABILITIES.dash.story).length, 1);
});

test('dash carries a jump horizontally but neither dash nor arrows cross a locked gate', () => {
  const g = game({ ownedAbilities: ['dash', 'bow'], slottedAbility: 'dash', secondSlottedAbility: 'bow' });
  const abilityPress = { slot: 0 };
  stand(g, { x: 220, y: 477 });
  g.player.dir = 1;
  frames(g, holdFrames - 36, { abilityPress });
  frames(g, 1, { abilityPress, jumpHeld: true });
  frames(g, 34, { abilityPress });
  const y = g.player.y;
  assert(!g.player.onGround && y < 370);
  frames(g, 24, { abilityPress });
  assert(Math.abs(g.player.y - y) < 5 && g.player.x === 370);
  seconds(g, 9);
  assert(goToLevel(g, 'pict-village', { screen: 0, x: 443, y: 456, facing: 'right' }));
  frames(g, 1);
  assert.equal(g.story?.id, 'chief-nemesis');
  dismissStory(g);
  closeInteraction(g);
  frames(g, holdFrames + 30, { abilityPress });
  assert.equal(g.player.x, g.screen.gate.x - g.player.w / 2);
  assert(!g.unlockedRoutes.has('village-open'));
  const beyond = enemyAt(g, 730, 456);
  frames(g, holdFrames, { abilityPress: { slot: 1 } });
  assert(!g.arrow?.target);
  seconds(g, 1);
  assert(!g.arrow && beyond.hp === 8);
});

test('a charging dash stops at a stone face and cannot replay on reload', () => {
  const g = game({ ownedAbilities: ['dash'], slottedAbility: 'dash' });
  assert(goToLevel(g, 'aqueduct', { screen: 0, x: 224, y: 431, facing: 'right' }));
  safe(g);
  frames(g, holdFrames, { abilityPress: {} });
  const inFlight = captureProgress(g);
  frames(g, 24);
  assert.equal(g.player.x, g.screen.solids[1].x0 - g.player.w / 2);
  assert(!abilityEffectRemaining(g, 'dash'));
  restoreProgress(g, inFlight);
  frames(g, 24);
  assert.equal(g.player.x, inFlight.location.x);
  assert(!canActivateAbility(g) && !abilityEffectRemaining(g, 'dash'));
});

test('a timber deck blocks a vertical shot while an exposed higher target remains hittable', () => {
  const g = game({ ownedAbilities: ['bow'], slottedAbility: 'bow' });
  assert(goToLevel(g, 'mine-1', { screen: 1, x: 510, y: 505, facing: 'right' }));
  safe(g);
  const above = enemyAt(g, 510, 305);
  frames(g, holdFrames, { abilityPress: {} });
  assert(!g.arrow?.target);
  seconds(g, 5);
  assert.equal(above.hp, 8);
  stand(g, { x: 245, y: 393 });
  frames(g, holdFrames, { abilityPress: {} });
  assert.equal(g.arrow.target, above);
  seconds(g, 1);
  assert.equal(above.hp, 7);
});
