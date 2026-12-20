// Plain Node, no browser or npm dependencies.
import assert from 'node:assert/strict';
import { accessSync } from 'node:fs';
import M from '../docs/js/asset-manifest.js';
import { ENEMY_TIERS, enemySpawn } from '../docs/js/enemy-tiers.js';
import { HEART_BOB, PLAYER_H, touchesHeart, touchesItem } from '../docs/js/game.js';
import { ABILITIES, ITEMS } from '../docs/js/items.js';
import { INTRO_BACKGROUND_SCREEN, INTRO_GEAR_X, INTRO_IMPACT_X, createIntro } from '../docs/js/intro.js';
import { LEVELS, PORTS, SCREENS, START, W, H, screenAt } from '../docs/js/screens.js';
import {
  STEP, GRAVITY, JUMP_V, RUN_SPEED, PLAYER_W, steer, moveBody, canStand, edgePoint, besideDoor,
} from '../docs/js/world.js';
import { planCrossing, planLanding, redesignedRooms } from './screen-crossing.mjs';

const height = JUMP_V ** 2 / (2 * GRAVITY);
// Time to cross the destination height on the descending branch of the arc.
const reach = rise => RUN_SPEED * (JUMP_V + Math.sqrt(JUMP_V ** 2 - 2 * GRAVITY * rise)) / GRAVITY;
console.log(`Jump height ${height.toFixed(1)} px, level reach ${reach(0).toFixed(1)} px (80% limits ${(height * .8).toFixed(1)}, ${(reach(0) * .8).toFixed(1)})`);

function canReachPickup(sc, touches, accessible = () => true) {
  for (const solid of sc.solids) {
    const left = Math.max(solid.x0, sc.bounds.left + PLAYER_W / 2);
    const right = Math.min(solid.x1, sc.bounds.right - PLAYER_W / 2);
    for (let x = left; x <= right; x += 4) {
      if (!canStand(sc, { x, y: solid.top })) continue;
      for (const move of [-1, 0, 1]) {
        const p = { x, y: solid.top, vx: 0, vy: -JUMP_V, w: PLAYER_W, onGround: true };
        do {
          if (touches(p) && accessible(solid)) return true;
          steer(p, move, STEP);
          moveBody(p, STEP, sc);
        } while (!p.onGround && p.y <= H);
      }
    }
  }
  return false;
}

function canReachHeart(sc, heart, accessible) {
  // Require overlap at both extremes so the bob never makes the jump fail.
  return canReachPickup(sc, p => touchesHeart(p, heart.x, heart.y - HEART_BOB) &&
    touchesHeart(p, heart.x, heart.y + HEART_BOB), accessible);
}

function checkLink(link, label) {
  assert(LEVELS[link?.level]?.entries[link?.entry], `${label}: invalid target ${JSON.stringify(link)}`);
}

function checkStanding(sc, point, label) {
  assert(point && canStand(sc, point), `${label}: no safe footing at ${JSON.stringify(point)}`);
  assert(['left', 'right'].includes(point.facing), `${label}: invalid facing`);
}

assert.equal(new Set(SCREENS.map(sc => sc.id)).size, SCREENS.length, 'duplicate screen id');
const assigned = Object.values(LEVELS).flatMap(level => level.screens);
assert.deepEqual(assigned.sort(), SCREENS.map(sc => sc.id).sort(), 'every screen must belong to exactly one level');
checkLink(START, 'start');
const start = LEVELS[START.level].entries[START.entry];
const firstScreen = screenAt(LEVELS[START.level], start.screen);
assert(firstScreen.introStory, 'the start screen needs an intro story');
const thirdRomeScreen = screenAt(LEVELS.rome, 2);
assert.equal(INTRO_BACKGROUND_SCREEN.background, M.backgrounds['rome-3'], 'prologue uses the original Rome art');
assert.equal(INTRO_BACKGROUND_SCREEN.solids, thirdRomeScreen.solids, 'prologue uses Rome street footing');
const intro = createIntro(firstScreen.introStory);
assert(intro.x >= PLAYER_W / 2 && intro.x <= W - PLAYER_W / 2,
  'prologue spawn must fit on the street');
assert(INTRO_IMPACT_X >= PLAYER_W / 2 && INTRO_IMPACT_X < INTRO_GEAR_X && INTRO_GEAR_X < W - PLAYER_W / 2,
  'prologue knockdown and gear must fit on the street in walking order');
assert.equal(intro.y, INTRO_BACKGROUND_SCREEN.respawn.right.y, 'intro feet must align with the painted street');
const storyIds = new Set();
const placedItems = new Set();
const bowLocations = new Set(['dungeon2-3', 'alps-heights-6']);
for (const sc of SCREENS) {
  if (sc.introStory) assert.equal(sc, firstScreen, 'intro story belongs on the start screen');
  const stories = [...(sc.stories ?? [])];
  if (sc.introStory) stories.push(sc.introStory);
  for (const item of sc.items ?? []) {
    const { id, x, y, story } = item;
    const duplicate = placedItems.has(id);
    if (id === 'bow-kit') {
      assert(bowLocations.delete(sc.id), `${sc.id}: unexpected bow cache`);
      assert.equal(story, ABILITIES.bow.story);
    } else {
      assert(Object.hasOwn(ITEMS, id) && !duplicate, `${sc.id}: unknown or repeated item ${id}`);
    }
    placedItems.add(id);
    assert(x >= sc.bounds.left && x <= sc.bounds.right && y >= 0 && y <= H,
      `${sc.id}: invalid item position ${id}`);
    assert(canReachPickup(sc, p => touchesItem(p, item)), `${sc.id}: unreachable item ${id}`);
    console.log(`PASS ${sc.id} item ${id}, reachable by jumping`);
    if (story && !duplicate) stories.push(story);
  }
  for (const { id, title, text, at, checkpoint, awards, awardsAbility, consumes } of stories) {
    assert([id, title, text].every(value => typeof value === 'string' && value.trim()),
      `${sc.id}: story needs an id, title and text`);
    assert(!storyIds.has(id), `${sc.id}: duplicate story id ${id}`);
    storyIds.add(id);
    if (checkpoint) assert(sc.flag && canStand(sc, sc.flag), `${sc.id}: unsafe story checkpoint ${id}`);
    if (awards) assert(Object.hasOwn(ITEMS, awards), `${sc.id}: invalid story award ${awards}`);
    if (awardsAbility) assert(Object.hasOwn(ABILITIES, awardsAbility), `${sc.id}: invalid ability award ${awardsAbility}`);
    if (consumes) assert(Object.hasOwn(ITEMS, consumes), `${sc.id}: invalid quest item ${consumes}`);
    if (at) {
      const { x, y, radius } = at;
      assert([x, y, radius].every(Number.isFinite) && x >= sc.bounds.left && x <= sc.bounds.right &&
        y >= 0 && y <= H && radius > 0, `${sc.id}: invalid story trigger ${id}`);
    }
  }
}
assert.equal(bowLocations.size, 0, 'both bow caches must be reachable');
console.log('PASS story data, prologue backdrop and street footing');
const levelsWithoutHearts = new Set([
  'alexandria', 'pyramids', 'pyramid-d1', 'pyramid-d3', 'burial-mounds-1', 'pict-village', 'villa', 'fabrica',
]);
const shortLevels = { 'burial-mounds-1': 3, 'burial-mounds-2': 3,
  'burial-mounds-3': 3, 'pict-village': 3, 'praetorium-prison-1': 3, 'praetorium-prison-2': 3,
  'masada-1': 3, 'masada-2': 3, 'slave-ship': 3, 'emerita-arena': 1, 'arena-cells-1': 3, 'arena-cells-2': 3,
  'limes-rhine': 3, 'hillfort-pits-1': 3, 'hillfort-pits-2': 3, villa: 3,
  'sibyl-cave-1': 3, 'sibyl-cave-2': 3, 'mine-1': 3, 'mine-2': 3, fabrica: 1 };
for (const [id, level] of Object.entries(LEVELS)) {
  assert.equal(level.id, id);
  assert((shortLevels[id] ? level.screens.length === shortLevels[id] : level.screens.length >= 4) && level.name, id);
  let hearts = 0;
  for (const [index, screenId] of level.screens.entries()) {
    const sc = screenAt(level, index);
    assert(sc, `${id}: unknown screen ${screenId}`);
    hearts += sc.hearts?.length ?? 0;
    if (index > 0) {
      const previous = screenAt(level, index - 1);
      const dy = edgePoint(previous, 'right').y - edgePoint(sc, 'left').y;
      // The slide carries the hero between painted landings of different
      // heights. Retain the original tolerance on the other rooms.
      const limit = redesignedRooms.has(sc.id) || redesignedRooms.has(previous.id) ? PLAYER_W / 2 : 2;
      assert(Math.abs(dy) <= limit, `${screenId}: mismatched floor at join (${dy}px)`);
    }
  }
  assert.equal(hearts, levelsWithoutHearts.has(id) ? 0 : 1, `${id}: unexpected heart count`);
  const final = screenAt(level, level.screens.length - 1);
  assert(final.flag && canStand(final, final.flag), `${id}: final flag needs safe footing`);
  for (const [key, entry] of Object.entries(level.entries)) {
    const sc = screenAt(level, entry.screen);
    assert(Number.isInteger(entry.screen) && sc, `${id}.${key}: invalid screen index`);
    checkStanding(sc, entry, `${id}.${key}`);
  }
  for (const side of ['left', 'right']) {
    assert.equal(level.edges[side], 'wall', `${id}.${side}: use a held entrance for inter-level travel`);
  }
}

const { dungeon, rome } = LEVELS;
assert.deepEqual(dungeon.screens, Array.from({ length: 6 }, (_, i) => `dungeon-${i + 1}`));
assert.equal(dungeon.entries.west.screen, 0);
assert.equal(dungeon.edges.right, 'wall');
function checkStairReturn(level, id, target) {
  assert.equal(level.edges.left, 'wall');
  const door = screenAt(level, 0).doors.find(door => door.id === id);
  assert(door?.embedded && door.returnToOrigin);
  assert.deepEqual(door.target, target);
}
checkStairReturn(dungeon, 'rome-return', { level: 'rome', entry: 'stairs-down' });
const exit = rome.entries['stairs-down'];
assert(exit.screen > 0, 'stairs must be beyond the first Rome screen');
const stairsScreen = screenAt(rome, exit.screen);
assert.equal(stairsScreen.doors.length, 1, 'stairs need their own screen');
const [stairs] = stairsScreen.doors;
assert(stairs.embedded && stairs.kind === 'stairs-down');
assert.deepEqual(stairs.target, { level: 'dungeon', entry: 'west' });
assert.deepEqual(exit, { screen: exit.screen, ...besideDoor(stairsScreen, stairs, stairs.x) });

for (const [i, id] of dungeon.screens.entries()) {
  const { background, enemies } = screenAt(dungeon, i);
  assert.equal(background.image, `./assets/${id}.webp`);
  const tiers = enemies.lanes.map(entry => enemySpawn(entry).tier);
  assert(tiers.length > 0 && tiers.every(tier => tier === 'skeleton' || tier === 'skeleton-elite'), id);
  assert.equal(tiers.includes('skeleton-elite'), i >= 3, `${id}: elite placement`);
}
const dungeonArt = [
  stairsScreen.background.image,
  ...Object.values(M.skeletons).map(({ src }) => src),
  ...dungeon.screens.map(id => M.backgrounds[id].image),
];
for (const src of dungeonArt) {
  assert.match(src, /^\.\/assets\/[^/]+\.webp$/);
  accessSync(new URL(src, new URL('../docs/', import.meta.url)));
}
console.log('PASS dungeon art, tiers, final flag, stairs return and east wall');

for (const [depth, upperId] of [[2, 'dungeon'], [3, 'dungeon2']]) {
  const level = LEVELS[`dungeon${depth}`];
  assert.deepEqual(level.screens, Array.from({ length: 6 }, (_, i) => `dungeon${depth}-${i + 1}`));
  assert.equal(level.edges.right, 'wall');
  checkStairReturn(level, depth === 2 ? 'dungeon-return' : 'catacombs-return', { level: upperId, entry: 'stairs-down' });
  assert.equal(level.entries.west.screen, 0);
  const upper = LEVELS[upperId];
  const exit = upper.entries['stairs-down'];
  assert.equal(exit.screen, 5);
  const stairsRoom = screenAt(upper, exit.screen);
  const [door] = stairsRoom.doors;
  assert(door.embedded && door.kind === 'stairs-down');
  assert.deepEqual(door.target, { level: level.id, entry: 'west' });
  assert.deepEqual(exit, { screen: exit.screen, ...besideDoor(stairsRoom, door, door.x) });
  for (const [i, id] of level.screens.entries()) {
    const sc = screenAt(level, i);
    assert.equal(sc.background.image, `./assets/${id}.webp`);
    accessSync(new URL(`../docs/assets/${id}.webp`, import.meta.url));
    assert.equal(!!sc.flag, i === 5, id);
    assert.equal(sc.hearts.length, i === 5 ? 1 : 0, id);
    assert(sc.coins.length > 0, id);
    assert(sc.solids.length > 1 || (depth === 3 && i === 5), `${id}: missing platforms`);
  }
}
const sealedCrypt = screenAt(LEVELS.dungeon3, 5);
assert.deepEqual(sealedCrypt.doors.map(d => d.target), [{ level: 'ossuary', entry: 'west' }]);
checkStairReturn(LEVELS.ossuary, 'crypt-return', { level: 'dungeon3', entry: 'stairs-down' });
checkStairReturn(LEVELS.chasm, 'ossuary-return', { level: 'ossuary', entry: 'stairs-down' });
checkStairReturn(LEVELS.vault, 'ostia-return', { level: 'docks', entry: 'stairs-down' });
checkStairReturn(LEVELS.aqueduct, 'vault-return', { level: 'vault', entry: 'stairs-down' });
assert.deepEqual(sealedCrypt.flag, { x: 967, y: 337 });
assert(sealedCrypt.items.some(i => i.id === 'holy-grail' && i.x === 912 && i.y === 156));
assert.equal(sealedCrypt.enemies.max, 0, `${sealedCrypt.id}: expected zero enemy slots`);
assert.equal(sealedCrypt.enemies.lanes.length, 0, `${sealedCrypt.id}: expected no enemy spawn lanes`);
console.log(`PASS ${sealedCrypt.id} has no enemy spawns`);
console.log('PASS deeper dungeon room art, platforms, stairs, return links, hearts and flags');

const { alps, fields } = LEVELS;
assert.equal(alps.name, 'Alpine Mountain Caves');
assert.deepEqual(alps.screens, Array.from({ length: 6 }, (_, i) => `alps-cave-${i + 1}`));
assert.equal(alps.entries.west.screen, 0);
assert.equal(alps.edges.right, 'wall');
checkStairReturn(alps, 'fields-return', { level: 'fields', entry: 'stairs-up' });
const alpineReturn = fields.entries['stairs-up'];
const alpineEntrance = screenAt(fields, alpineReturn.screen);
assert.equal(alpineEntrance.id, 'fields-5');
assert.equal(alpineEntrance.doors.length, 1);
const [stairsUp] = alpineEntrance.doors;
assert(stairsUp.embedded && stairsUp.kind === 'stairs-up');
assert.deepEqual(stairsUp.target, { level: 'alps', entry: 'west' });
assert.deepEqual(alpineReturn, { screen: alpineReturn.screen, ...besideDoor(alpineEntrance, stairsUp, stairsUp.x) });
for (const [i, id] of alps.screens.entries()) {
  const sc = screenAt(alps, i);
  assert.equal(sc.background.image, `./assets/${id}.webp`);
  assert(sc.coins.length > 0 && sc.enemies.lanes.length > 0, id);
  assert(sc.enemies.lanes.every(entry => enemySpawn(entry).tier === 'frost-bot'), id);
  assert.equal(sc.doors.length, i === 0 || i === 5 ? 1 : 0, id);
  assert.equal(!!sc.flag, i === 5, id);
}
for (const src of [alpineEntrance.background.image, M.frostBot.src, ...alps.screens.map(id => M.backgrounds[id].image)]) {
  assert.match(src, /^\.\/assets\/[^/]+\.webp$/);
  accessSync(new URL(src, new URL('../docs/', import.meta.url)));
}
console.log('PASS Alpine art, frost bot lanes, final flag, stairs return and east wall');

const heights = LEVELS['alps-heights'];
const gaul = LEVELS['gaul-pass'];
const caveExit = alps.entries['stairs-up'];
assert.equal(caveExit.screen, 5);
const caveExitScreen = screenAt(alps, caveExit.screen);
const [heightsStairs] = caveExitScreen.doors;
assert(heightsStairs.embedded && heightsStairs.kind === 'stairs-up');
assert.deepEqual(heightsStairs.target, { level: heights.id, entry: 'west' });
assert.deepEqual(caveExit, { screen: 5, ...besideDoor(caveExitScreen, heightsStairs, heightsStairs.x) });
assert.deepEqual(heights.edges, {
  left: 'wall', right: 'wall',
});
checkStairReturn(heights, 'caves-return', { level: alps.id, entry: 'stairs-up' });
assert.equal(gaul.edges.left, 'wall');
const alpineRoadReturn = screenAt(gaul, 0).doors.find(door => door.id === 'alpine-return');
assert(alpineRoadReturn?.kind === 'sign' && !alpineRoadReturn.embedded && alpineRoadReturn.returnToOrigin);
assert.deepEqual(alpineRoadReturn.target, { level: heights.id, entry: 'east' });
assert.equal(gaul.edges.right, 'wall');
const gaulPassage = screenAt(heights, heights.screens.length - 1).doors.find(door => door.id === 'gaul-passage');
assert(gaulPassage.kind === 'sign' && !gaulPassage.embedded);
assert.deepEqual(gaulPassage.target, { level: gaul.id, entry: 'west' });
assert.equal(heights.entries.east.screen, 5);
assert.equal(gaul.entries.west.screen, 0);
assert.equal(heights.entries.east.y, gaul.entries.west.y);
const palisade = screenAt(gaul, 5);
assert(palisade.palisade && palisade.bounds.right < W);
const heightsStart = screenAt(heights, 0);
assert(!heightsStart.flag && !heightsStart.doors.some(d => d.id === 'armor-cave'));
const armorEntrance = screenAt(heights, 2).doors.find(d => d.id === 'armor-cave');
const armorRoom = screenAt(LEVELS['armor-cave'], 0);
const [armorExit] = armorRoom.doors;
assert.deepEqual(armorEntrance.target, { level: 'armor-cave', entry: 'stairs' });
assert.deepEqual(armorExit.target, { level: heights.id, entry: 'armor-cave' });
assert(armorEntrance.embedded && armorExit.embedded && armorExit.returnToOrigin);
assert.equal(armorRoom.background.image, './assets/armor-cave-1.webp');
accessSync(new URL(armorRoom.background.image, new URL('../docs/', import.meta.url)));
assert.deepEqual(SCREENS.filter(sc => sc.items?.some(i => i.id === 'armor')).map(sc => sc.id), ['legion-forge-6']);
const passes = [...heights.screens, ...gaul.screens];
const coastRoutes = SCREENS.filter(sc => passes.includes(sc.id)).flatMap(sc =>
  sc.doors.filter(d => d.target?.level === 'gaul-coast').map(() => sc.id));
assert.deepEqual(coastRoutes, [palisade.id]);
assert.equal(gaul.entries['coast-road'].screen, 5);
for (const sprite of [...Object.values(M.equipment), M.doors['merchant-bot'], M.doors['roman-general-v2']]) {
  assert.match(sprite.src, /^\.\/assets\/[^/]+\.webp$/);
  accessSync(new URL(sprite.src, new URL('../docs/', import.meta.url)));
}
for (const [level, counts, bridges] of [
  [heights, [1, 2, 2, 2, 2, 2], [2, 3, 5]],
  [gaul, [2, 2, 3, 3, 2, 2], [2, 4, 5]],
]) {
  assert.deepEqual(level.screens, counts.map((_, i) => `${level.id}-${i + 1}`));
  for (const [i, id] of level.screens.entries()) {
    const sc = screenAt(level, i);
    assert.equal(sc.background.image, `./assets/${id}.webp`);
    accessSync(new URL(`../docs/assets/${id}.webp`, import.meta.url));
    assert.equal(sc.solids.filter(s => s.bottom != null).length, Number(bridges.includes(i + 1)), id);
    assert(sc.coins.length && sc.enemies.fixedRoster, id);
    assert.equal(sc.enemies.max, counts[i], id);
    assert.equal(sc.enemies.lanes.length, counts[i], id);
    const tier = level === heights || i === 0 ? 'frost-bot' : 'slime';
    assert(sc.enemies.lanes.every(entry => enemySpawn(entry).tier === tier), id);
  }
}
const chasm = screenAt(heights, 3);
assert(chasm.solids.some((s, i) => s.x1 < chasm.solids[i + 1]?.x0));
assert.equal(chasm.hearts.length, 1);
console.log('PASS mountain trail art, links, summit chasm, bridges, rosters and palisade');

const gaulCoast = LEVELS['gaul-coast'];
const harbour = screenAt(gaulCoast, 4);
const [avitus] = harbour.doors.filter(door => door.shop);
assert.equal(harbour.id, 'gaul-coast-5');
assert.equal(harbour.coins.length, 0, 'gaul-coast-5 must have no coin pickups');
assert.equal(avitus.shop.name, 'Avitus');
assert.equal(avitus.kind, 'merchant-bot');
assert.equal(avitus.target, null);
assert.equal(harbour.enemies.max, 0);
assert(harbour.solids.some(s => s.top === avitus.y && s.x0 <= avitus.x - avitus.w / 2 &&
  s.x1 >= avitus.x + avitus.w / 2), 'Avitus needs room for the full stall');
const clearOfAvitus = ({ x, y, w = 0 }) => y !== avitus.y || Math.abs(x - avitus.x) >= (avitus.w + w) / 2;
for (const point of [...Object.values(harbour.respawn), ...Object.values(gaulCoast.entries).filter(e => e.screen === 4),
  edgePoint(harbour, 'left'), edgePoint(harbour, 'right'), harbour.flag]) {
  assert(clearOfAvitus({ ...point, w: 2 * PLAYER_W }), 'Avitus overlaps an arrival or checkpoint');
}
for (const door of [...harbour.doors, harbour.port].filter(door => door !== avitus)) {
  assert(clearOfAvitus({ ...door, w: door.w + 2 * PLAYER_W }), `Avitus overlaps the ${door.id} interaction`);
}
console.log('PASS Gaul harbour has no coin pickups and Avitus has safe footing and clear routes');

const heartIds = new Set();
for (const sc of SCREENS) {
  const { solids, id, bounds, background } = sc;
  const doors = sc.port ? [...sc.doors, sc.port] : sc.doors;
  const redesigned = redesignedRooms.has(id);
  const accessible = new Map();
  const reachable = solid => {
    if (!redesigned) return true;
    if (!accessible.has(solid)) {
      accessible.set(solid, !!planLanding(sc, edgePoint(sc, 'left'), solid));
    }
    return accessible.get(solid);
  };
  if (sc.port) {
    const port = PORTS[sc.port.port];
    checkLink(port, `${id} coastal passage`);
    assert.equal(screenAt(LEVELS[port.level], LEVELS[port.level].entries[port.entry].screen), sc);
  }
  assert(background.video ? background.poster : background.image, `${id}: missing background`);
  assert(bounds.left >= 0 && bounds.right <= W && bounds.left < bounds.right, id);
  assert.equal(solids[0].x0, bounds.left, id);
  assert.equal(solids.at(-1).x1, bounds.right, id);
  for (const s of solids) {
    assert(s.x0 < s.x1 && s.top >= 0 && s.top <= H, `${id}: invalid solid`);
    if (s.bottom != null) assert(s.bottom > s.top && s.bottom <= H, `${id}: invalid floating shelf`);
  }
  for (const entry of sc.enemies.lanes) {
    const { lane, tier } = enemySpawn(entry);
    assert(Number.isInteger(lane) && solids[lane], `${id}: invalid enemy lane ${lane}`);
    assert(typeof tier === 'string' && Object.hasOwn(ENEMY_TIERS, tier), `${id}: invalid enemy tier ${tier}`);
    assert(solids[lane].x1 - solids[lane].x0 >= ENEMY_TIERS[tier].width, `${id}: lane ${lane} too narrow for ${tier}`);
    if (entry.patrol || sc.enemies.fixedRoster) {
      const { x0, x1, top, bottom } = solids[lane];
      const [left, right] = entry.patrol ?? [x0, x1];
      assert(bottom == null && left >= x0 && right <= x1 && right - left >= ENEMY_TIERS[tier].width,
        `${id}: enemy patrol needs solid ground`);
      for (const door of doors) {
        assert(right <= door.x - door.w / 2 || left >= door.x + door.w / 2,
          `${id}: patrol overlaps ${door.id}`);
      }
      if (redesigned) {
        assert(!solids.some(s => left < s.x1 && right > s.x0 && s.top < top && top < (s.bottom ?? Infinity)),
          `${id}: patrol intersects a higher wall`);
        assert(reachable(solids[lane]), `${id}: patrol platform is inaccessible`);
      }
    }
  }
  for (const side of ['left', 'right']) {
    checkStanding(sc, sc.respawn[side], `${id} respawn ${side}`);
    checkStanding(sc, edgePoint(sc, side), `${id} landing ${side}`);
  }
  assert.equal(new Set(doors.map(d => d.id)).size, doors.length, `${id}: duplicate door id`);
  for (const d of doors) {
    const label = `${id} door ${d.id}`;
    if (d.embedded) assert(sc.background.image || sc.background.poster, label + ' painted background');
    else assert(M.doors[d.kind]?.src, label + ' sprite');
    assert(d.id && d.label && d.w > 0 && d.h > 0 && canStand(sc, d), label);
    checkStanding(sc, besideDoor(sc, d, d.x), label + ' return');
    if (redesigned && d.target) {
      const radius = (d.w + PLAYER_W) / 2 - 1;
      assert(planLanding(sc, edgePoint(sc, 'left'), { x0: d.x - radius, x1: d.x + radius, top: d.y }),
        `${label}: no route from the west landing`);
    }
    if (d.target !== null) {
      checkLink(d.target, label);
      assert(d.embedded || ['sign', 'ship', 'boat'].includes(d.kind), label + ' painted entrance or travel prop');
    }
    if (d.passage) checkLink(d.passage, label + ' paid destination');
  }
  for (const npc of [...(sc.soldiers ?? []), ...(sc.villagers ?? []), sc.wife].filter(Boolean)) {
    assert(canStand(sc, npc), `${id}: NPC needs safe footing`);
  }
  if (sc.children) {
    for (const dx of [-26, 26]) {
      assert(canStand(sc, { ...sc.children, x: sc.children.x + dx }), `${id} child needs safe footing`);
    }
  }
  if (sc.meal) assert(canStand(sc, sc.meal), `${id} meal needs safe footing`);
  if (sc.storyTransfer) {
    const { after, completes, destination } = sc.storyTransfer;
    assert(sc.stories.some(story => story.id === after && story.skippable) && completes, id);
    checkLink(destination, `${id} story transfer`);
    const level = LEVELS[destination.level];
    const { screen, x, y } = level.entries[destination.entry];
    assert.deepEqual(screenAt(level, screen).flag, { x, y }, `${id} transfer checkpoint`);
  }
  if (sc.capture) {
    checkLink(sc.capture.destination, `${id} capture`);
    const { level, entry } = sc.capture.destination;
    const arrival = LEVELS[level].entries[entry];
    assert.deepEqual(screenAt(LEVELS[level], arrival.screen).flag, { x: arrival.x, y: arrival.y },
      `${id}: the capture destination must be a valid checkpoint`);
    for (const ends of sc.capture.actors) {
      const [left, right] = [...ends].sort((a, b) => a - b);
      assert(sc.solids.some(solid => solid.top === sc.capture.y && solid.x0 < left && solid.x1 > right),
        `${id}: scripted actors need continuous footing`);
    }
  }
  for (const heart of sc.hearts ?? []) {
    const { id: heartId, x, y } = heart;
    const label = `${id} heart ${heartId}`;
    assert(typeof heartId === 'string' && heartId.trim() && !heartIds.has(heartId), `${label}: missing or duplicate id`);
    heartIds.add(heartId);
    assert(Number.isFinite(x) && x >= bounds.left && x <= bounds.right &&
      Number.isFinite(y) && y >= 0 && y <= H, `${label}: outside screen`);
    assert(canReachHeart(sc, heart, reachable), `${label}: no simulated jump reaches the heart`);
    console.log(`PASS ${label}, reachable by jumping`);
  }
  if (redesigned) {
    for (const [i, coin] of sc.coins.entries()) {
      assert(canReachPickup(sc, p => Math.hypot(p.x - coin.x, p.y - PLAYER_H / 2 - coin.y) < 48, reachable),
        `${id}: unreachable coin ${i + 1}`);
    }
    for (const item of sc.items ?? []) {
      assert(canReachPickup(sc, p => touchesItem(p, item), reachable), `${id}: unreachable item ${item.id}`);
    }
    console.log(`PASS ${id} pickups reachable from the west landing`);
  }
  for (const dir of [1, -1]) {
    const path = dir > 0 ? solids : [...solids].reverse();
    const label = `${id} ${dir > 0 ? 'left to right' : 'right to left'}`;
    // Keep a margin on floor-only routes and the Abyss Crypts return climb.
    // Other shelves can overlap or be reached by reversing off a wall face.
    const checkJumpMargin = id === 'dungeon3-5' ||
      (!redesigned && solids.every(s => s.bottom == null));
    for (let i = 1; checkJumpMargin && i < path.length; i++) {
      const from = path[i - 1], to = path[i];
      const rise = from.top - to.top;
      const gap = dir > 0 ? to.x0 - from.x1 : from.x0 - to.x1;
      const step = `${label} x=${from.x0} to x=${to.x0}`;
      assert(rise <= height * .8, `${step}: climb ${rise}px exceeds 80% of jump height`);
      assert(gap >= 0 && gap <= reach(Math.max(0, rise)) * .8, `${step}: invalid gap ${gap}px`);
    }
    const side = dir > 0 ? 'left' : 'right';
    const fromEdge = planCrossing(sc, edgePoint(sc, side), dir);
    const fromRespawn = planCrossing(sc, sc.respawn[side], dir);
    if (id === 'mine-1-2') {
      planCrossing(sc, edgePoint(sc, side), dir, true);
      planCrossing(sc, sc.respawn[side], dir, true);
      console.log(`PASS ${label}, under the trestle from edge and respawn`);
    }
    const wallJump = fromEdge.some(input => input.wallJump) || fromRespawn.some(input => input.wallJump);
    if (id === 'dungeon2-2' && dir === -1) assert(!wallJump, `${label}: return step must work without wall jumping`);
    console.log(`PASS ${label}, continuous from edge and respawn${wallJump ? ' with a wall jump' : ''}`);
  }
}
