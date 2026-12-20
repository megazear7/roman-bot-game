import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import {
  captureProgress, createGame, dismissStory, goToLevel, doorIsVisible, nearbyDoor, nearbyHoldTarget, reopenStory,
  restoreProgress, startGame, travelDoor, travelEdge, update,
} from '../docs/js/game.js';
import { drawStoryIllustration } from '../docs/js/render.js';
import { createSaveStore } from '../docs/js/saves.js';
import { CHILD_SPRITES, LEVELS, screenAt } from '../docs/js/screens.js';
import { journalEntries } from '../docs/js/story.js';
import { canStand, STEP } from '../docs/js/world.js';

const counts = {
  treverorum: [0, 2, 2, 3, 3],
  'limes-rhine': [2, 3, 3],
  'silva-hercynia': [3, 4, 4, 4, 4],
  teutoburg: [3, 3, 4, 4, 4],
  hillfort: [3, 4, 4, 4, 4],
  'hillfort-pits-1': [4, 4, 4],
  'hillfort-pits-2': [5, 4, 1],
  villa: [0, 0, 0],
};
const chapterRooms = Object.keys(counts).flatMap(id => LEVELS[id].screens.map((_, i) => screenAt(LEVELS[id], i)));
const beats = [
  'treverorum-arrival', 'limes-rhine-crossing', 'hercynian-forest', 'teutoburg-marshes', 'gibuld-hillfort',
  'hillfort-pits', 'gibuld-defeated', 'children-rescued', 'family-reunited', 'game-won',
];
const flags = ['gibuld-defeated', 'children-rescued', 'villa-arrived', 'game-won'];
const tick = (g, input = {}) => update(g, STEP, { moveX: 0, ...input });
const seen = g => journalEntries(g.storiesSeen).filter(story => story.chapter === 'germania').map(story => story.id);

function fresh(progress = {}) {
  const g = createGame({ legacy: false });
  restoreProgress(g, { unlockedRoutes: ['hispania-complete'], ...progress });
  g.reducedMotion = true;
  return g;
}

function remember(g) {
  let data = null;
  const store = createSaveStore({ getItem: () => data, setItem: (_, value) => { data = value; } });
  const first = store.create(captureProgress(g));
  const second = store.create(captureProgress(g));
  g.onProgress = () => store.update(first, captureProgress(g));
  return {
    saved: () => store.load(first).progress,
    sibling: () => store.load(second).progress,
  };
}

function stand(g, point) {
  assert(canStand(g.screen, point));
  Object.assign(g.player, { x: point.x, y: point.y, onGround: true, vx: 0, vy: 0, stun: 0, invuln: 90 });
}

function settle(g) {
  for (let i = 0; i < 180 && (g.slide || g.fade); i++) tick(g);
  assert(!g.slide && !g.fade);
  assert(canStand(g.screen, g.player));
}

function edge(g, side, destination) {
  assert(travelEdge(g, side), `${g.screen.id} ${side}`);
  settle(g);
  assert.equal(g.screen.id, destination);
}

function holdDoor(g, id, destination) {
  const door = g.screen.doors.find(d => d.id === id);
  stand(g, door);
  assert.equal(nearbyHoldTarget(g), door);
  for (let i = 0; i < 122 && !g.fade; i++) tick(g, { doorHeld: true });
  assert(g.fade, id);
  settle(g);
  assert.equal(g.screen.id, destination);
}

function story(g, id) {
  tick(g);
  assert.equal(g.story?.id, id);
  assert(dismissStory(g));
}

function deterministicSpawns(t) {
  let random = 1827;
  t.mock.method(Math, 'random', () => {
    random = (Math.imul(1664525, random) + 1013904223) >>> 0;
    return random / 2 ** 32;
  });
}

test('pre-finale saves hold through Pyrenaei to Trier and the old Rhine frontier still connects', () => {
  const g = fresh({ storiesSeen: ['hispania-complete', 'hispania-story-continues'] });
  const { saved } = remember(g);
  assert(goToLevel(g, 'pyrenaei', 'east'));
  assert(!travelEdge(g, 'right'));
  holdDoor(g, 'treverorum-pass', 'treverorum-1');
  story(g, beats[0]);
  restoreProgress(g, saved());
  tick(g);
  assert(!g.story);
  assert.equal(reopenStory(g)?.id, beats[0]);
  assert(dismissStory(g));
  for (const to of ['treverorum-2', 'treverorum-3', 'treverorum-4', 'treverorum-5']) edge(g, 'right', to);
  holdDoor(g, 'frontier-road', 'rhine-1');
  assert.equal(g.screen.doors.find(d => d.id === 'gaul-trail').target.level, 'gaul-pass');
  for (const to of ['rhine-2', 'rhine-3', 'rhine-4', 'rhine-5']) edge(g, 'right', to);
  assert(g.screen.doors.some(d => d.id === 'roman-deserter'));
  holdDoor(g, 'rhine-landing', 'limes-rhine-1');
  story(g, beats[1]);
  holdDoor(g, 'frontier-return', 'rhine-5');
  holdDoor(g, 'rhine-landing', 'limes-rhine-1');
  tick(g);
  assert(!g.story);

  const earlier = fresh({ unlockedRoutes: [] });
  assert(goToLevel(earlier, 'rhine', 'east'));
  holdDoor(earlier, 'rhine-landing', 'limes-rhine-1');
  story(earlier, beats[1]);
  holdDoor(earlier, 'frontier-return', 'rhine-5');
  assert(goToLevel(earlier, 'limes-rhine', 'east'));
  assert(!travelEdge(earlier, 'right'));
  assert(!travelDoor(earlier, 'hercynian-road'));
  assert(goToLevel(earlier, 'treverorum', 'west'));
  assert(!travelEdge(earlier, 'left'));
  assert(!travelDoor(earlier, 'pyrenaei-return'));
});

test('the crossing, forest, marsh, hillfort and both pit depths have routes back and once-per-slot parchments', () => {
  const g = fresh({ storiesSeen: beats.slice(0, 2) });
  const { saved, sibling } = remember(g);
  assert(goToLevel(g, 'limes-rhine', 'west'));

  for (const [level, firstStory] of [
    ['limes-rhine', null], ['silva-hercynia', beats[2]], ['teutoburg', beats[3]], ['hillfort', beats[4]],
  ]) {
    if (firstStory) story(g, firstStory);
    for (const screen of LEVELS[level].screens.slice(1)) edge(g, 'right', screen);
    if (level === 'limes-rhine') holdDoor(g, 'hercynian-road', 'silva-hercynia-1');
    else if (level === 'teutoburg') holdDoor(g, 'hillfort-road', 'hillfort-1');
    else if (level === 'silva-hercynia') holdDoor(g, 'marsh-road', 'teutoburg-1');
  }
  holdDoor(g, 'pits-entrance', 'hillfort-pits-1-1');
  story(g, beats[5]);
  restoreProgress(g, saved());
  tick(g);
  assert(!g.story);
  assert.equal(saved().checkpoint.screen, 'hillfort-pits-1-1');
  edge(g, 'right', 'hillfort-pits-1-2');
  edge(g, 'right', 'hillfort-pits-1-3');
  holdDoor(g, 'pits-stairs', 'hillfort-pits-2-1');
  edge(g, 'right', 'hillfort-pits-2-2');
  edge(g, 'right', 'hillfort-pits-2-3');

  for (const room of ['hillfort-pits-2-2', 'hillfort-pits-2-1']) edge(g, 'left', room);
  assert(!travelEdge(g, 'left'));
  holdDoor(g, 'upper-return', 'hillfort-pits-1-3');
  for (const room of ['hillfort-pits-1-2', 'hillfort-pits-1-1']) edge(g, 'left', room);
  assert(!travelEdge(g, 'left'));
  holdDoor(g, 'hillfort-return', 'hillfort-5');
  for (const screen of [
    ...LEVELS.hillfort.screens.slice(0, -1).reverse(),
    ...['teutoburg', 'silva-hercynia', 'limes-rhine', 'rhine', 'treverorum']
      .flatMap(level => LEVELS[level].screens.slice().reverse()), 'pyrenaei-5',
  ]) {
    const pairedReturn = {
      'teutoburg-5': 'marsh-return',
      'limes-rhine-3': 'rhine-return',
      'rhine-5': 'frontier-return',
      'treverorum-5': 'treverorum-return',
      'silva-hercynia-5': 'forest-return',
      'pyrenaei-5': 'pyrenaei-return',
    }[screen];
    if (pairedReturn) holdDoor(g, pairedReturn, screen);
    else edge(g, 'left', screen);
  }
  assert.deepEqual(seen(g), beats.slice(0, 6));
  assert.deepEqual(seen(fresh(sibling())), beats.slice(0, 2));
});

test('all new rosters spawn from safe ground clear of entries, doors, respawns and the player', t => {
  deterministicSpawns(t);
  const g = fresh({ storiesSeen: beats });
  for (const [id, roster] of Object.entries(counts)) {
    const level = LEVELS[id];
    assert.equal(level.screens.length, roster.length, id);
    for (const [i, max] of roster.entries()) {
      const screen = screenAt(level, i);
      assert.equal(screen.enemies.max, max, screen.id);
      const appeared = new Set();
      for (const side of ['left', 'right']) {
        assert(goToLevel(g, id, { screen: i, ...screen.respawn[side] }));
        stand(g, g.player);
        const verify = (enemy, j) => {
          const { width } = ENEMY_TIERS[enemy.tier];
          assert(screen.solids.includes(enemy.lane) && enemy.lane.bottom == null);
          assert(enemy.x - width / 2 >= enemy.lane.x0 && enemy.x + width / 2 <= enemy.lane.x1);
          assert(Math.hypot(enemy.x - g.player.x, enemy.y - g.player.y) > 230);
          for (const door of screen.doors) assert(Math.abs(enemy.x - door.x) >= door.w / 2 + 60);
          for (const entry of Object.values(level.entries).filter(entry => entry.screen === i)) {
            assert(Math.abs(enemy.x - entry.x) >= 90);
          }
          appeared.add(j);
        };
        g.enemies.forEach((e, j) => { if (e.alive) verify(e, j); });
        for (let attempt = 0; attempt < 240 && appeared.size < max; attempt++) {
          const vacant = g.enemies.map(e => !e.alive);
          g.spawnTimer = STEP / 2;
          tick(g);
          g.enemies.forEach((e, j) => { if (e.alive && vacant[j]) verify(e, j); });
        }
      }
      assert.equal(appeared.size, max, `${screen.id} spawned slots ${[...appeared].join(', ')}`);
    }
  }
});

test('Gibuld falls once, the rescue and victory save, and the family villa stays reachable', t => {
  deterministicSpawns(t);
  const g = fresh({ storiesSeen: beats.slice(0, 6), inventory: ['magic-sword'] });
  const { saved, sibling } = remember(g);
  assert(goToLevel(g, 'hillfort-pits-2', 'west'));
  edge(g, 'right', 'hillfort-pits-2-2');
  edge(g, 'right', 'hillfort-pits-2-3');
  stand(g, g.screen.respawn.left);
  for (let i = 0; i < 900 && !g.enemies.some(e => e.alive); i++) tick(g);
  let [boss] = g.enemies;
  assert(boss.alive && boss.tier === 'king-gibuld');
  assert(boss.hp > ENEMY_TIERS['nemesis-northman'].hp);
  assert(boss.speed > ENEMY_TIERS['nemesis-northman'].speed[1]);
  function swing() {
    stand(g, { x: boss.x - 90, y: boss.y });
    boss.speed = 0;
    g.player.dir = 1;
    g.player.cooldown = 0;
    const hp = boss.hp;
    tick(g, { attack: true });
    for (let i = 0; i < 32 && boss.hp === hp; i++) tick(g);
    assert.equal(boss.hp, hp - 2);
  }
  swing();
  restoreProgress(g, captureProgress(g));
  [boss] = g.enemies;
  assert.equal(boss.hp, ENEMY_TIERS['king-gibuld'].hp - 2);
  while (boss.alive) swing();
  assert.equal(g.story.id, beats[6]);
  assert.deepEqual(seen(g), beats.slice(0, 7));
  assert(saved().unlockedRoutes.includes(flags[0]));

  restoreProgress(g, saved()); // Reload with the defeat card open.
  story(g, beats[7]);
  assert(saved().unlockedRoutes.includes(flags[1]));
  restoreProgress(g, saved()); // Reload after the rescue.
  tick(g);
  assert(g.story.skippable && g.story.illustration === 'alps');
  assert.equal(g.story.id, beats[8]);
  const openReunion = saved();
  assert.equal(openReunion.location.screen, 'hillfort-pits-2-3');
  assert(!openReunion.unlockedRoutes.includes('villa-arrived'));

  // Both closing the parchment (the Skip scene button also dismisses it)
  // and reloading while it is open resume at the villa.
  assert(dismissStory(g));
  tick(g);
  assert(g.fade && !g.fade.entered);
  const transferring = saved();
  assert.equal(transferring.location.screen, 'villa-1');
  assert.equal(transferring.checkpoint.screen, 'villa-1');
  assert(transferring.unlockedRoutes.includes(flags[2]));
  restoreProgress(g, openReunion);
  tick(g);
  assert.deepEqual(saved().location, transferring.location);
  restoreProgress(g, transferring); // Reload during the fade.
  assert.equal(g.screen.id, 'villa-1');
  tick(g);
  assert(!g.story && !g.fade && !g.enemies.length);
  edge(g, 'right', 'villa-2');
  edge(g, 'right', 'villa-3');
  tick(g);
  assert(!g.story, 'the meal waits until the player approaches');
  stand(g, g.screen.meal);
  tick(g);
  assert.equal(g.story.title, 'Game Won');
  assert(g.story.skippable && g.story.beats.length === 3);
  assert.deepEqual(seen(g), beats);
  const victory = saved();
  assert(flags.every(flag => victory.unlockedRoutes.includes(flag)));
  assert.equal(victory.location.screen, 'villa-3');
  assert.deepEqual(victory.checkpoint, { level: 'villa', screen: 'villa-3', ...g.screen.flag });

  restoreProgress(g, victory); // Reload with the cinematic open.
  tick(g);
  assert(!g.story);
  assert.equal(reopenStory(g)?.id, 'game-won');
  assert(dismissStory(g));
  edge(g, 'left', 'villa-2');
  edge(g, 'left', 'villa-1');
  assert(!travelEdge(g, 'left'));
  holdDoor(g, 'countryside-return', 'fields-3');
  holdDoor(g, 'villa-road', 'villa-1');
  startGame(g);
  assert.equal(g.screen.id, 'villa-3');
  assert(g.unlockedRoutes.has('game-won'));

  assert(goToLevel(g, 'hillfort-pits-2', 'west'));
  edge(g, 'right', 'hillfort-pits-2-2');
  edge(g, 'right', 'hillfort-pits-2-3');
  for (let i = 0; i < 1000; i++) tick(g);
  assert(!g.enemies.some(e => e.alive) && !g.story && !g.fade);
  assert.equal(reopenStory(g)?.id, 'family-reunited');
  assert(dismissStory(g));
  tick(g);
  assert(!g.fade, 'rereading the ending never forces a return to the villa');

  const other = fresh(sibling());
  assert(!flags.some(flag => other.unlockedRoutes.has(flag)));
  assert(!seen(other).slice(6).length);
  assert(goToLevel(other, 'fields', 'villa-road'));
  const villaRoad = other.screen.doors.find(d => d.id === 'villa-road');
  stand(other, villaRoad);
  assert(!doorIsVisible(other, villaRoad));
  assert(!nearbyDoor(other) && !nearbyHoldTarget(other));
  assert(!travelDoor(other, 'villa-road'));
  other.unlockedRoutes.add('villa-arrived');
  assert(doorIsVisible(other, villaRoad));
  assert.equal(nearbyDoor(other), villaRoad);
  assert.equal(nearbyHoldTarget(other), villaRoad);
  other.unlockedRoutes.delete('villa-arrived');
  assert(goToLevel(other, 'hillfort-pits-2', 'west'));
  edge(other, 'right', 'hillfort-pits-2-2');
  edge(other, 'right', 'hillfort-pits-2-3');
  for (let i = 0; i < 900 && !other.enemies.some(e => e.alive); i++) tick(other);
  assert(other.enemies.some(e => e.alive && e.tier === 'king-gibuld'));
});

test('the rescue and ending illustrations reuse the children sprites and respect reduced motion', () => {
  function positions(kind, elapsed, reducedMotion) {
    const children = [];
    const son = {}, daughter = {}, supper = {};
    let supperDraws = 0;
    let x;
    const ctx = new Proxy({
      canvas: { width: 384, height: 100 },
      translate(value) { x = value; },
      drawImage(image) {
        if (image === son || image === daughter) children.push(x);
        if (image === supper) supperDraws++;
      },
      createRadialGradient: () => ({ addColorStop() {} }),
    }, { get: (target, name) => target[name] ?? (() => {}) });
    drawStoryIllustration(ctx, { idle: {}, 'kid-son': son, 'kid-daughter': daughter, 'villa-supper': supper },
      kind, elapsed, reducedMotion);
    assert.equal(children.length, 2);
    assert.equal(supperDraws, Number(kind === 'meal'));
    return children;
  }
  const start = positions('homecoming', 0, false);
  const finish = positions('homecoming', 2, false);
  assert(start[0] < finish[0] && start[1] > finish[1]);
  for (const kind of ['pits', 'alps', 'homecoming', 'meal']) {
    const finalPose = positions(kind, 2, false);
    assert.deepEqual(positions(kind, 0, true), finalPose, kind);
    assert.deepEqual(positions(kind, 1, true), finalPose, kind);
    if (kind !== 'meal') assert.notDeepEqual(positions(kind, 0, false), finalPose, kind);
  }
});

test('Germania and villa art ships under its final names with original WebPs and transparent sprites', () => {
  const bots = {
    'alamanni-warrior-bot': 'mountain-bot', 'forest-bot': 'pict-lands-bot', 'marsh-bot': 'wilderness-bot',
    'hillfort-guard-bot': 'wall-bot', 'king-gibuld': 'nemesis-northman',
  };
  const donorRooms = {
    treverorum: ['alexandria', [2, 3, 4, 5, 6]],
    'limes-rhine': ['rhine', [2, 4, 5]],
    'silva-hercynia': ['pict-lands', [1, 2, 3, 4, 5]],
    teutoburg: ['rhine', [1, 2, 3, 4, 5]],
    hillfort: ['hadrians-wall', [1, 2, 3, 4, 5]],
    'hillfort-pits-1': ['burial-mounds-2', [1, 2, 3]],
    'hillfort-pits-2': ['burial-mounds-3', [1, 2, 3]],
    villa: ['pict-village', [1, 2, 3]],
  };
  const roomDonors = Object.fromEntries(Object.entries(donorRooms).flatMap(([level, [prefix, rooms]]) =>
    rooms.map((screen, index) => [`${level}-${index + 1}`, `${prefix}-${screen}`])));
  assert.equal(chapterRooms.length, 32);
  assert.deepEqual(chapterRooms.map(room => room.id), Object.keys(roomDonors));
  assert.deepEqual(CHILD_SPRITES, ['kid-son', 'kid-daughter']);
  assert.equal(Object.keys(bots).length + CHILD_SPRITES.length, 7);
  assert(!Object.keys(M.placeholderAssets).some(name => name.startsWith('ending-')));
  const read = path => readFileSync(new URL(path, import.meta.url));
  const notes = read('../PLACEHOLDERS.md').toString().split('\n');
  assert(notes.some(line => line.includes('source-assets/gen8/<name>-raw.jpg')));
  assert(notes.some(line => line.includes('./scripts/optimize-assets --gen8')));
  for (const [name, file, sprite, donor] of [
    ...chapterRooms.map(room => [room.id, room.background.image, null, roomDonors[room.id]]),
    ...Object.entries(bots).map(([name, donor]) => [name, M.bots[name].src, M.bots[name], donor]),
    ...CHILD_SPRITES.map(name => [name, M.equipment[name].src, M.equipment[name], 'pict-villager']),
    ['villa-supper', M.equipment['villa-supper'].src, M.equipment['villa-supper']],
  ]) {
    assert(!Object.hasOwn(M.placeholderAssets, name), name);
    assert(!notes.some(line => line.startsWith(`| ${name}.webp |`)), name);
    assert.equal(file, `./assets/${name}.webp`);
    const bytes = read(`../docs/assets/${name}.webp`);
    if (donor) assert.notDeepEqual(bytes, read(`../docs/assets/${donor}.webp`), name);
    const lossless = name === 'teutoburg-5';
    assert.equal(bytes.toString('ascii', 8, 16), sprite ? 'WEBPVP8X' : lossless ? 'WEBPVP8L' : 'WEBPVP8 ', name);
    if (lossless) {
      const dimensions = bytes.readUInt32LE(21);
      assert.deepEqual([(dimensions & 0x3fff) + 1, ((dimensions >>> 14) & 0x3fff) + 1], [960, 540], name);
    } else if (!sprite) {
      assert.deepEqual([bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff], [960, 540], name);
    } else {
      assert(bytes[20] & 0x10, name);
      assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], [sprite.w, sprite.h], name);
    }
  }
});
