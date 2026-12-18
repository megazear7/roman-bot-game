import assert from 'node:assert/strict';
import { accessSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import { createGame, dismissStory, goToLevel, startGame, update } from '../docs/js/game.js';
import { LEVELS, screenAt } from '../docs/js/screens.js';
import { STEP, besideDoor, edgePoint } from '../docs/js/world.js';
import { planCrossing } from './screen-crossing.mjs';

const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });

function enter(g, levelId, index, side) {
  const screen = screenAt(LEVELS[levelId], index);
  assert(goToLevel(g, levelId, { screen: index, ...edgePoint(screen, side) }));
  if (screen.stories?.some(story => !g.storiesSeen.has(story.id))) {
    tick(g);
    dismissStory(g);
  }
}

function peaceful(g) {
  g.enemies.length = 0;
  g.spawnTimer = Infinity;
}

const slime = 'slime', scarab = 'scarab-bot', guard = 'mummy-bot', elite = 'mummy-bot-elite';
const rosters = {
  alexandria: [[slime, slime], [slime, slime], [slime, slime, slime], [slime, slime], [slime, slime], [slime, slime]],
  desert: [[scarab, scarab], [scarab, scarab], [scarab, scarab], [scarab, scarab],
    [scarab, scarab, scarab], [scarab, scarab, scarab]],
  pyramids: [[scarab, scarab], [scarab, scarab, scarab], [scarab, scarab],
    [scarab, scarab, scarab], [scarab, scarab, scarab], [scarab, scarab]],
  'pyramid-d1': [[scarab, guard], [scarab, guard], [scarab, guard], [scarab, guard],
    [guard, scarab, scarab], [scarab, guard]],
  'pyramid-d2': [[scarab, guard, elite], [scarab, elite], [scarab, guard, elite], [scarab, guard, elite],
    [scarab, elite, elite], [scarab, elite]],
  'pyramid-d3': [[scarab, elite], [elite, scarab, elite], [elite, scarab, elite],
    [elite, scarab, elite, elite], [elite, scarab, elite, elite], [scarab, elite, 'nemesis-northman']],
};
const carthageRoster = [[slime], [slime, slime], [slime, scarab], [scarab, scarab], [scarab, scarab]];

test('Egypt has 36 rooms with registered relative art and increasing dungeon darkness', () => {
  for (const [id, roster] of Object.entries(rosters)) {
    const level = LEVELS[id];
    assert.deepEqual(level.screens, roster.map((_, i) => `${id}-${i + 1}`));
    for (const i of level.screens.keys()) {
      const { background, doors, id: roomId } = screenAt(level, i);
      assert.equal(background.image, `./assets/${roomId}.webp`);
      const props = doors.filter(door => !door.embedded).map(door => M.doors[door.kind].src);
      for (const src of [background.image, ...props, M.scarabBot.src]) {
        assert.match(src, /^\.\/assets\/[^/]+\.webp$/);
        accessSync(new URL(`../docs/${src.slice(2)}`, import.meta.url));
      }
    }
  }

  let previous = 0;
  for (const depth of [1, 2, 3]) {
    const level = LEVELS[`pyramid-d${depth}`];
    const { darkness } = screenAt(level, 0);
    assert(darkness > previous);
    assert(level.screens.every((_, i) => screenAt(level, i).darkness === darkness));
    previous = darkness;
  }
  const burial = LEVELS['pyramid-d3'];
  assert.equal(burial.edges.right, 'wall');
  assert.deepEqual(screenAt(burial, 5).doors, []);
});

test('Alexandria and Giza have paired held approaches and preserved arrivals', () => {
  const { alexandria, desert, pyramids } = LEVELS;
  const gate = screenAt(alexandria, alexandria.entries.east.screen).doors.find(door => door.id === 'desert-gate');
  const back = screenAt(desert, desert.entries.west.screen).doors.find(door => door.id === 'alexandria-return');
  assert(gate.embedded && !back.embedded && back.kind === 'sign' && back.returnToOrigin);
  assert.deepEqual(gate.target, { level: 'desert', entry: 'west' });
  assert.deepEqual(back.target, { level: 'alexandria', entry: 'east' });
  assert.equal(alexandria.edges.right, 'wall');
  assert.equal(desert.edges.left, 'wall');
  const giza = screenAt(desert, desert.entries.east.screen).doors.find(door => door.id === 'giza-road');
  const desertReturn = screenAt(pyramids, pyramids.entries.west.screen).doors.find(door => door.id === 'desert-return');
  assert(giza.kind === 'sign' && !giza.embedded);
  assert(desertReturn.kind === 'sign' && !desertReturn.embedded && desertReturn.returnToOrigin);
  assert.deepEqual(giza.target, { level: 'pyramids', entry: 'west' });
  assert.deepEqual(desertReturn.target, { level: 'desert', entry: 'east' });
  assert.equal(desert.edges.right, 'wall');
  assert.equal(pyramids.edges.left, 'wall');
  assert.equal(desert.entries.east.y, pyramids.entries.west.y);
});

test('Carthage has five registered screens and paired ships on the two quays', () => {
  const { carthage, alexandria } = LEVELS;
  assert.deepEqual(carthage.screens, carthageRoster.map((_, i) => `carthage-${i + 1}`));
  assert.deepEqual(carthage.edges, { left: 'wall', right: 'wall' });
  for (const [i, id] of carthage.screens.entries()) {
    const sc = screenAt(carthage, i);
    assert.equal(sc.background.image, `./assets/${id}.webp`);
    accessSync(new URL(`../docs/${sc.background.image.slice(2)}`, import.meta.url));
    assert.equal(sc.doors.length, i === 0 ? 1 : 0, id);
    assert.equal(!!sc.flag, i === 4, id);
  }
  const end = screenAt(carthage, 4);
  assert(end.palisade && end.flag.x < end.bounds.right, 'the east barricade sits past the flag');

  for (const [from, index, id, to, entry] of [
    [alexandria, 4, 'carthage-ship', carthage, 'ship'],
    [carthage, 0, 'ship', alexandria, 'carthage-ship'],
  ]) {
    const sc = screenAt(from, index);
    const [door] = sc.doors;
    assert.equal(door.id, id);
    assert.equal(door.kind, 'ship');
    assert.deepEqual(door.target, { level: to.id, entry });
    assert.deepEqual(from.entries[id], { screen: index, ...besideDoor(sc, door, door.x) });
  }
});

test('all 13 Carthage coins can be collected for points and stay collected on re-entry', () => {
  const g = createGame();
  startGame(g);

  for (const [index, count] of [2, 3, 2, 3, 3].entries()) {
    const sc = screenAt(LEVELS.carthage, index);
    assert.equal(sc.coins.length, count, sc.id);
    const scoreBefore = g.score;
    const coinsBefore = g.coinCount;

    for (const [slot, { x }] of sc.coins.entries()) {
      enter(g, 'carthage', index, 'left');
      peaceful(g);
      const coin = g.coins[slot];
      const label = `${sc.id} coin ${slot + 1}`;
      assert(sc.doors.every(door => Math.abs(x - door.x) > door.w / 2), `${label}: overlaps a door`);
      const ground = sc.solids.find(solid => solid.x0 < x && x < solid.x1);
      assert(ground, `${label}: needs ground below it`);
      const standingOnGround = () => g.player.onGround && g.player.y === ground.top &&
        ground.x0 < g.player.x && g.player.x < ground.x1;

      if (coin.alive && !standingOnGround()) {
        for (const input of planCrossing(sc, g.player, 1)) {
          tick(g, input);
          if (!coin.alive || standingOnGround()) break;
        }
      }
      if (coin.alive) {
        assert(standingOnGround(), `${label}: could not reach its platform`);
        for (let i = 0; coin.alive && i < 5 / STEP; i++) {
          tick(g, { moveX: Math.sign(x - g.player.x) });
        }
      }
      assert.equal(coin.alive, false, `${label}: could not collect it`);
    }

    assert.equal(g.coinCount - coinsBefore, count, sc.id);
    assert.equal(g.score - scoreBefore, 25 * count, sc.id);
    enter(g, 'carthage', index, 'right');
    assert(g.coins.every(coin => !coin.alive), `${sc.id}: coins respawned`);
  }
});

test('pits at all pyramid depths cost one heart and preserve progress on the arrival bank', () => {
  const g = createGame();
  for (const [level, index, side] of [['pyramid-d1', 0, 'right'], ['pyramid-d2', 5, 'right'], ['pyramid-d3', 3, 'left']]) {
    startGame(g);
    enter(g, level, 5, 'right');
    peaceful(g);
    Object.assign(g.player, g.screen.flag);
    for (let i = 0; i < 1.1 / STEP; i++) tick(g, { doorHeld: true });
    const checkpoint = g.checkpoint;
    assert.equal(checkpoint?.screen, `${level}-6`);

    const [coin] = g.coins;
    const ground = g.screen.solids.find(solid => coin.x > solid.x0 + 30 && coin.x < solid.x1 - 30);
    assert(ground);
    Object.assign(g.player, { x: coin.x, y: ground.top });
    tick(g);
    assert.equal(coin.alive, false);
    enter(g, level, index, side);
    peaceful(g);
    const { screen, lives } = g;
    let score;
    for (let i = 0; i < 4 / STEP && lives === g.lives; i++) {
      score = g.score;
      tick(g, { moveX: side === 'left' ? 1 : -1 });
    }
    assert.equal(g.lives, lives - 1);
    assert.equal(g.screen, screen);
    assert.equal(g.respawn, screen.respawn[side]);
    assert.deepEqual([g.player.x, g.player.y], [g.respawn.x, g.respawn.y]);
    assert(g.player.onGround && g.player.invuln > 0);
    assert.equal(g.checkpoint, checkpoint);
    assert.equal(g.score, score);
    assert(g.collectedCoins.has(coin.key));
  }
});

test('the oasis crossing and a jump from the tomb shelf collect their hearts', () => {
  const g = createGame();
  startGame(g);
  enter(g, 'desert', 2, 'left');
  peaceful(g);
  g.lives = 2;
  for (const input of planCrossing(g.screen, g.player, 1)) tick(g, input);
  assert.equal(g.hearts[0].id, 'oasis-crossing');
  assert(Number.isFinite(g.hearts[0].collectedAt));
  assert.equal(g.lives, 3);
  assert(g.player.onGround);

  enter(g, 'pyramid-d2', 4, 'left');
  peaceful(g);
  g.lives = 2;
  const [heart] = g.hearts;
  const shelf = g.screen.solids.find(s => s.x0 < heart.x && heart.x < s.x1);
  for (const input of planCrossing(g.screen, g.player, 1)) {
    tick(g, input);
    if (g.story?.id === 'egyptian-armor-found') dismissStory(g);
    if (g.player.onGround && g.player.y === shelf.top && Math.abs(g.player.vx) < 1) break;
  }
  assert.equal(g.player.y, shelf.top);
  assert(g.player.onGround);
  assert.equal(heart.id, 'tomb-shelf');
  assert.equal(heart.collectedAt, undefined);
  tick(g, { jumpHeld: true });
  for (let i = 0; i < 1 / STEP; i++) tick(g);
  assert(Number.isFinite(heart.collectedAt));
  assert.equal(g.lives, 3);
  assert(g.player.onGround);
  enter(g, 'pyramid-d2', 4, 'right');
  assert.deepEqual(g.hearts, []);
});

test('every Egypt and Carthage roster slot spawns on solid ground and stays clear of doors', t => {
  let seed = 103;
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const g = createGame();
  startGame(g);
  for (const [level, rooms] of Object.entries({ ...rosters, carthage: carthageRoster })) {
    for (const [index, roster] of rooms.entries()) {
      const sc = screenAt(LEVELS[level], index);
      const { lanes, max, fixedRoster } = sc.enemies;
      assert.deepEqual(lanes.map(entry => entry.tier), roster, sc.id);
      assert.equal(max, roster.length, sc.id);
      assert(fixedRoster, sc.id);
      const spawned = new Set();
      for (const side of ['left', 'right']) {
        enter(g, level, index, side);
        g.player.invuln = Infinity;
        const seen = new Set();
        for (let i = 0; i < 21 / STEP; i++) {
          for (const [slot, enemy] of g.enemies.entries()) {
            if (!enemy.alive) continue;
            const { lane, tier, patrol: [left, right] } = lanes[slot];
            const { width, hp } = ENEMY_TIERS[tier];
            const ground = sc.solids[lane];
            assert.equal(enemy.tier, tier, sc.id);
            assert.equal(enemy.hp, hp, sc.id);
            assert.equal(enemy.lane, ground, sc.id);
            assert.equal(ground.bottom, undefined, sc.id);
            assert.equal(enemy.y, ground.top, sc.id);
            assert(enemy.x - width / 2 >= left - .001 && enemy.x + width / 2 <= right + .001, sc.id);
            for (const door of sc.doors) {
              assert(Math.abs(enemy.x - door.x) >= (door.w + width) / 2, sc.id);
            }
            if (!seen.has(slot)) {
              assert(Math.hypot(enemy.x - g.player.x, enemy.y - g.player.y) > 228, sc.id);
              seen.add(slot);
              spawned.add(slot);
            }
          }
          tick(g);
        }
      }
      assert.equal(spawned.size, roster.length, `${sc.id}: missing roster slot`);
    }
  }
});

test('the Carthage heart is reachable by jumping from the aqueduct overlook', () => {
  const g = createGame();
  startGame(g);
  enter(g, 'carthage', 3, 'left');
  peaceful(g);
  g.lives = 2;
  const [heart] = g.hearts;
  assert.equal(heart.id, 'aqueduct-overlook');
  const overlook = g.screen.solids.find(s => s.x0 < heart.x && heart.x < s.x1);
  for (const input of planCrossing(g.screen, g.player, 1)) {
    tick(g, input);
    if (g.player.onGround && g.player.y === overlook.top && Math.abs(g.player.vx) < 1) break;
  }
  assert(g.player.onGround && g.player.y === overlook.top);
  for (let i = 0; i < 1 / STEP; i++) {
    const offset = (heart.x - g.player.x) / 55;
    tick(g, { moveX: Math.max(-1, Math.min(1, offset)) });
  }
  assert(Math.abs(g.player.x - heart.x) < 5);
  assert.equal(g.lives, 2);
  tick(g, { jumpHeld: true });
  for (let i = 0; i < 1 / STEP; i++) tick(g);
  assert.equal(g.lives, 3);
  assert(Number.isFinite(heart.collectedAt));
  enter(g, 'carthage', 3, 'right');
  assert.deepEqual(g.hearts, []);
});
