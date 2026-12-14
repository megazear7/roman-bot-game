// Plain Node, no browser or npm dependencies.
import assert from 'node:assert/strict';
import { accessSync } from 'node:fs';
import M from '../docs/js/asset-manifest.js';
import { ENEMY_TIERS, enemySpawn } from '../docs/js/enemy-tiers.js';
import { HEART_BOB, touchesHeart } from '../docs/js/game.js';
import { LEVELS, SCREENS, START, W, H, screenAt } from '../docs/js/screens.js';
import {
  STEP, GRAVITY, JUMP_V, RUN_SPEED, PLAYER_W, steer, moveBody, canStand, edgePoint, besideDoor,
} from '../docs/js/world.js';
import { planCrossing } from './screen-crossing.mjs';

const height = JUMP_V ** 2 / (2 * GRAVITY);
// Time to cross the destination height on the descending branch of the arc.
const reach = rise => RUN_SPEED * (JUMP_V + Math.sqrt(JUMP_V ** 2 - 2 * GRAVITY * rise)) / GRAVITY;
console.log(`Jump height ${height.toFixed(1)} px, level reach ${reach(0).toFixed(1)} px (80% limits ${(height * .8).toFixed(1)}, ${(reach(0) * .8).toFixed(1)})`);

function canReachHeart(sc, heart) {
  for (const solid of sc.solids) {
    const left = Math.max(solid.x0, sc.bounds.left + PLAYER_W / 2);
    const right = Math.min(solid.x1, sc.bounds.right - PLAYER_W / 2);
    for (let x = left; x <= right; x += 4) {
      if (!canStand(sc, { x, y: solid.top })) continue;
      for (const move of [-1, 0, 1]) {
        const p = { x, y: solid.top, vx: 0, vy: -JUMP_V, w: PLAYER_W, onGround: true };
        // Require overlap at both extremes so the bob never makes the jump fail.
        do {
          if (touchesHeart(p, heart.x, heart.y - HEART_BOB) &&
              touchesHeart(p, heart.x, heart.y + HEART_BOB)) return true;
          steer(p, move, STEP);
          moveBody(p, STEP, sc);
        } while (!p.onGround && p.y <= H);
      }
    }
  }
  return false;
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
for (const [id, level] of Object.entries(LEVELS)) {
  assert.equal(level.id, id);
  assert(level.screens.length >= 4 && level.name, id);
  let hearts = 0;
  for (const [index, screenId] of level.screens.entries()) {
    const sc = screenAt(level, index);
    assert(sc, `${id}: unknown screen ${screenId}`);
    hearts += sc.hearts?.length ?? 0;
    if (index > 0) {
      const previous = screenAt(level, index - 1);
      const dy = edgePoint(previous, 'right').y - edgePoint(sc, 'left').y;
      assert(Math.abs(dy) <= 2, `${screenId}: mismatched floor at join`);
    }
  }
  assert.equal(hearts, 1, `${id}: expected one heart`);
  const final = screenAt(level, level.screens.length - 1);
  assert(final.flag && canStand(final, final.flag), `${id}: final flag needs safe footing`);
  for (const [key, entry] of Object.entries(level.entries)) {
    const sc = screenAt(level, entry.screen);
    assert(Number.isInteger(entry.screen) && sc, `${id}.${key}: invalid screen index`);
    checkStanding(sc, entry, `${id}.${key}`);
  }
  for (const side of ['left', 'right']) {
    if (level.edges[side] !== null && level.edges[side] !== 'wall') checkLink(level.edges[side], `${id}.${side}`);
  }
}

const { dungeon, rome } = LEVELS;
assert.deepEqual(dungeon.screens, Array.from({ length: 6 }, (_, i) => `dungeon-${i + 1}`));
assert.equal(dungeon.entries.west.screen, 0);
assert.equal(dungeon.edges.right, 'wall');
assert.equal(dungeon.edges.left.level, 'rome');
const exit = rome.entries[dungeon.edges.left.entry];
assert(exit.screen > 0, 'stairs must be beyond the first Rome screen');
const stairsScreen = screenAt(rome, exit.screen);
assert.equal(stairsScreen.doors.length, 1, 'stairs need their own screen');
const [stairs] = stairsScreen.doors;
assert.equal(stairs.kind, 'stairs-down');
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
  M.doors[stairs.kind].src,
  ...Object.values(M.skeletons).map(({ src }) => src),
  ...dungeon.screens.map(id => M.backgrounds[id].image),
];
for (const src of dungeonArt) {
  assert.match(src, /^\.\/assets\/[^/]+\.webp$/);
  accessSync(new URL(src, new URL('../docs/', import.meta.url)));
}
console.log('PASS dungeon art, tiers, final flag, stairs return and east wall');

const { alps, fields } = LEVELS;
assert.equal(alps.name, 'Alpine Mountain Caves');
assert.deepEqual(alps.screens, Array.from({ length: 6 }, (_, i) => `alps-cave-${i + 1}`));
assert.equal(alps.entries.west.screen, 0);
assert.deepEqual(alps.edges, { left: { level: 'fields', entry: 'stairs-up' }, right: 'wall' });
const alpineReturn = fields.entries['stairs-up'];
const alpineEntrance = screenAt(fields, alpineReturn.screen);
assert.equal(alpineEntrance.id, 'fields-5');
assert.equal(alpineEntrance.doors.length, 1);
const [stairsUp] = alpineEntrance.doors;
assert.equal(stairsUp.kind, 'stairs-up');
assert.deepEqual(stairsUp.target, { level: 'alps', entry: 'west' });
assert.deepEqual(alpineReturn, { screen: alpineReturn.screen, ...besideDoor(alpineEntrance, stairsUp, stairsUp.x) });
for (const [i, id] of alps.screens.entries()) {
  const sc = screenAt(alps, i);
  assert.equal(sc.background.image, `./assets/${id}.webp`);
  assert(sc.coins.length > 0 && sc.enemies.lanes.length > 0, id);
  assert(sc.enemies.lanes.every(entry => enemySpawn(entry).tier === 'frost-bot'), id);
  assert.equal(sc.doors.length, 0, id);
  assert.equal(!!sc.flag, i === 5, id);
}
for (const src of [M.doors['stairs-up'].src, M.frostBot.src, ...alps.screens.map(id => M.backgrounds[id].image)]) {
  assert.match(src, /^\.\/assets\/[^/]+\.webp$/);
  accessSync(new URL(src, new URL('../docs/', import.meta.url)));
}
console.log('PASS Alpine art, frost bot lanes, final flag, stairs return and east wall');

const heartIds = new Set();
for (const sc of SCREENS) {
  const { solids, id, bounds, background, doors } = sc;
  assert(background.video ? background.poster : background.image, `${id}: missing background`);
  assert(bounds.left >= 0 && bounds.right <= W && bounds.left < bounds.right, id);
  assert.equal(solids[0].x0, bounds.left, id);
  assert.equal(solids.at(-1).x1, bounds.right, id);
  for (const s of solids) assert(s.x0 < s.x1 && s.top >= 0 && s.top <= H, `${id}: invalid solid`);
  for (const entry of sc.enemies.lanes) {
    const { lane, tier } = enemySpawn(entry);
    assert(Number.isInteger(lane) && solids[lane], `${id}: invalid enemy lane ${lane}`);
    assert(typeof tier === 'string' && Object.hasOwn(ENEMY_TIERS, tier), `${id}: invalid enemy tier ${tier}`);
    assert(solids[lane].x1 - solids[lane].x0 >= ENEMY_TIERS[tier].width, `${id}: lane ${lane} too narrow for ${tier}`);
  }
  for (const side of ['left', 'right']) {
    checkStanding(sc, sc.respawn[side], `${id} respawn ${side}`);
    checkStanding(sc, edgePoint(sc, side), `${id} landing ${side}`);
  }
  assert.equal(new Set(doors.map(d => d.id)).size, doors.length, `${id}: duplicate door id`);
  for (const d of doors) {
    const label = `${id} door ${d.id}`;
    assert(M.doors[d.kind]?.src, label + ' sprite');
    assert(d.id && d.kind && d.label && d.w > 0 && d.h > 0 && canStand(sc, d), label);
    checkStanding(sc, besideDoor(sc, d, d.x), label + ' return');
    if (d.target !== null) checkLink(d.target, label);
  }
  for (const heart of sc.hearts ?? []) {
    const { id: heartId, x, y } = heart;
    const label = `${id} heart ${heartId}`;
    assert(typeof heartId === 'string' && heartId.trim() && !heartIds.has(heartId), `${label}: missing or duplicate id`);
    heartIds.add(heartId);
    assert(Number.isFinite(x) && x >= bounds.left && x <= bounds.right &&
      Number.isFinite(y) && y >= 0 && y <= H, `${label}: outside screen`);
    assert(canReachHeart(sc, heart), `${label}: no simulated jump reaches the heart`);
    console.log(`PASS ${label}, reachable by jumping`);
  }
  for (const dir of [1, -1]) {
    const path = dir > 0 ? solids : [...solids].reverse();
    const label = `${id} ${dir > 0 ? 'left to right' : 'right to left'}`;
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1], to = path[i];
      const rise = from.top - to.top;
      const gap = dir > 0 ? to.x0 - from.x1 : from.x0 - to.x1;
      const step = `${label} x=${from.x0} to x=${to.x0}`;
      assert(rise <= height * .8, `${step}: climb ${rise}px exceeds 80% of jump height`);
      assert(gap >= 0 && gap <= reach(Math.max(0, rise)) * .8, `${step}: invalid gap ${gap}px`);
    }
    const side = dir > 0 ? 'left' : 'right';
    planCrossing(sc, edgePoint(sc, side), dir);
    planCrossing(sc, sc.respawn[side], dir);
    console.log(`PASS ${label}, continuous from edge and respawn`);
  }
}
