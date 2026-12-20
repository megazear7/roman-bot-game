import assert from 'node:assert/strict';
import test from 'node:test';
import { LEVELS, SCREENS } from '../docs/js/screens.js';
import { ABILITIES } from '../docs/js/items.js';
import { highlights, rooms, scenario, stops } from '../docs/js/playtest.js';
import { STEP, canStand } from '../docs/js/world.js';
import { bookCoastalPassage, buyAbility, captureProgress, checkpointOffer, returnToCheckpoint, dismissStory, nearbyHoldTarget,
  travelDoor, update } from '../docs/js/game.js';
import { planCrossing } from './screen-crossing.mjs';

function tick(g, controls = {}, n = 1) {
  for (let i = 0; i < n; i++) update(g, STEP, { moveX: 0, ...controls });
}
const play = stop => scenario({ stop });

test('both entries and resets on every live screen use safe ground and independent state', () => {
  assert.equal(rooms.size, SCREENS.length);
  assert.equal(new Set(highlights).size, 10);
  for (const id of highlights) assert(rooms.has(id));
  for (const level of Object.values(LEVELS)) {
    for (const room of level.screens) for (const side of ['left', 'right']) {
      const g = scenario({ room, side });
      assert.equal(g.level, level);
      assert.equal(g.screen.id, room);
      const { x, y, facing } = g.screen.respawn[side];
      assert.deepEqual([g.player.x, g.player.y, g.player.dir], [x, y, facing === 'left' ? -1 : 1]);
      assert(canStand(g.screen, g.player) && canStand(g.screen, g.respawn));
      assert(g.disposable && !g.legacy && !g.onProgress);
      const first = captureProgress(g);
      tick(g, {}, 5);
      assert.equal(g.player.x, x, room);
      assert(!g.fade && !g.capture && !g.voyage);
      g.inventory.clear();
      g.lives = 0;
      assert.deepEqual(captureProgress(scenario({ room, side })), first, room);
    }
  }
});

test('every unique story including shop awards, item stories and archive has a stop', () => {
  const all = SCREENS.flatMap(s => [s.introStory, ...s.stories ?? [], ...s.items?.map(i => i.story) ?? []]);
  all.push(...Object.values(ABILITIES).map(a => a.story));
  assert.deepEqual(new Set(stops.filter(s => s.story).map(s => s.id)), new Set(all.filter(Boolean).map(s => s.id)));
  assert.equal(stops.length, new Set(stops.map(s => s.id)).size);
  for (const { id, story, screen, level, pickup, target, hint } of stops) {
    const g = play(id);
    assert.equal(g.screen, screen, id);
    assert.equal(g.level, level);
    assert(hint && canStand(screen, g.player) && canStand(screen, g.respawn));
    if (id === 'judaea-story-continues') { assert.equal(g.story, story); continue; }
    assert(!g.storiesSeen.has(id), id);
    if (story?.requires) assert(g.unlockedRoutes.has(story.requires), id);
    if (story?.consumes) assert(g.inventory.has(story.consumes), id);
    if (story?.unlocks) assert(!g.unlockedRoutes.has(story.unlocks), id);
    if (target) {
      assert.equal(nearbyHoldTarget(g), target, id);
      tick(g, { doorHeld: true }, 122);
      if (id === 'grail-return') {
        assert(!g.inventory.has('holy-grail') && g.unlockedRoutes.has('britain-passage'));
      } else if (id === 'chief-passage' || id === 'general-offer') {
        assert.equal(g.interaction.kind, 'passage');
      } else if (id === 'caesarea-ship') {
        assert(bookCoastalPassage(g, 'caesarea'));
      } else if (target.shop && !target.quest) {
        assert(buyAbility(g, story.awardsAbility));
        assert(g.ownedAbilities.has(story.awardsAbility));
      } else if (story) {
        assert.equal(g.story, story, id);
        if (story.awards) assert(g.inventory.has(story.awards));
        if (story.consumes) assert(!g.inventory.has(story.consumes));
      } else assert.equal(g.fade?.level.id, target.target.level, id);
    } else if (pickup) {
      assert(!g.collectedItems.has(pickup.id) && !g.inventory.has(pickup.id));
      // Test contact on the actual item, including mid-jump pickups.
      Object.assign(g.player, { x: pickup.x, y: pickup.y + g.player.h / 2 });
      tick(g);
      assert(g.collectedItems.has(pickup.id), id);
      if (pickup.story) assert.equal(g.story, pickup.story);
    } else if (story) {
      if (story.at) {
        tick(g);
        assert(!g.story);
        g.enemies = [];
        g.spawnTimer = 99;
        for (const controls of planCrossing(screen, g.player, 1)) {
          tick(g, controls);
          if (g.story) break;
        }
        tick(g, { moveX: 1 }, 160);
      } else tick(g, {}, id === 'rome-intro' ? 1200 : 100);
      assert.equal(g.story?.id, id, id);
    }
  }
});

test('quest gates, arena rosters, family transfers and all ending cards', () => {
  for (const [id, door] of [['britain-locked', 'britain-ship'], ['forest-locked', 'hercynian-road']]) {
    const g = play(id);
    assert(!travelDoor(g, door) && !nearbyHoldTarget(g));
  }
  for (const [id, tier, count] of [
    ['wave-one', 'gladiator-bot', 1], ['wave-two', 'gladiator-bot', 2],
    ['arena-champion-defeated-fight', 'arena-champion', 1],
    ['nemesis-defeated-fight', 'nemesis-northman', 1], ['gibuld-defeated-fight', 'king-gibuld', 1],
  ]) {
    const g = play(id);
    assert.equal(g.enemies.filter(e => e.alive && e.tier === tier).length, count);
    if (g.level.id === 'emerita-arena') assert(!travelDoor(g, 'arena-stairs'));
  }
  const voyage = play('voyage');
  tick(voyage, { moveX: 1 }, 780);
  assert.equal(voyage.story?.id, 'ostia-family-voyage');
  const g = play('gibuld-defeated');
  for (const id of ['gibuld-defeated', 'children-rescued', 'family-reunited']) {
    tick(g);
    assert.equal(g.story.id, id);
    dismissStory(g);
  }
  tick(g, {}, 180);
  assert.equal(g.level.id, 'villa');
  assert(g.unlockedRoutes.has('villa-arrived'));
  const cards = stops.find(stop => stop.id === 'game-won').story.beats;
  for (let card = 1; card <= cards.length; card++) {
    const replay = scenario({ stop: 'game-won', card });
    assert(replay.unlockedRoutes.has('game-won') && replay.story.beats[replay.startBeat]);
    assert.equal(replay.startBeat, card - 1);
  }
  const back = play('villa');
  tick(back, { doorHeld: true }, 280);
  assert.equal(back.level.id, 'villa');
  assert(travelDoor(back, 'countryside-return'));
  tick(back, {}, 145);
  assert.equal(back.screen.id, 'fields-3');
});

test('disposable checkpoint and fatal fall never read or write device storage, including best score', () => {
  const calls = [];
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new Proxy({}, {
    get: (_, key) => (...args) => calls.push([key, ...args]),
  }) });
  try {
    const g = scenario({ room: 'pyramid-d2-5' });
    const flag = scenario({ room: 'pyramid-d2-6' });
    tick(flag, { doorHeld: true }, 125);
    assert.equal(flag.checkpoint?.screen, 'pyramid-d2-6');
    tick(flag, { moveX: -1 }, 18);
    const balance = flag.coinCount;
    assert(returnToCheckpoint(flag, checkpointOffer(flag)));
    assert.equal(flag.coinCount, balance - Math.floor(balance / 3));
    assert(returnToCheckpoint(flag, checkpointOffer(flag, true)));
    assert.equal(flag.screen.id, 'screen-1');
    assert.equal(flag.coinCount, 0);
    assert(!flag.checkpoint);
    assert.deepEqual(calls, []);
    g.score = 99999;
    for (let i = 0; i < 6 && !g.player.dead; i++) {
      g.player.y = 800;
      tick(g);
    }
    tick(g, {}, 120);
    assert.equal(g.state, 'over');
    assert.equal(g.best, 99999);
    assert.deepEqual(calls, []);
  } finally {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else delete globalThis.localStorage;
  }
});
