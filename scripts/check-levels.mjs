// Plain Node, no browser or npm dependencies.
import assert from 'node:assert/strict';
import M from '../docs/js/asset-manifest.js';
import { HEART_BOB, touchesHeart } from '../docs/js/game.js';
import { LEVELS, SCREENS, START, W, H, screenAt } from '../docs/js/screens.js';
import {
  STEP, GRAVITY, JUMP_V, RUN_SPEED, PLAYER_W, steer, moveBody, canStand, edgePoint, besideDoor,
} from '../docs/js/world.js';

const height = JUMP_V ** 2 / (2 * GRAVITY);
// Time to cross the destination height on the descending branch of the arc.
const reach = rise => RUN_SPEED * (JUMP_V + Math.sqrt(JUMP_V ** 2 - 2 * GRAVITY * rise)) / GRAVITY;
console.log(`Jump height ${height.toFixed(1)} px, level reach ${reach(0).toFixed(1)} px (80% limits ${(height * .8).toFixed(1)}, ${(reach(0) * .8).toFixed(1)})`);

// Also find a real jump using the fixed timestep, acceleration, body width
// and wall collisions. Start at rest, run up, then release to brake on the
// destination. Require a stable landing, without coyote time or overhang.
function canJump(sc, from, to, dir) {
  const lip = dir > 0 ? from.x1 : from.x0;
  const centre = (to.x0 + to.x1) / 2;
  for (let back = 0; back <= Math.min(from.x1 - from.x0, reach(0)); back += 4) {
    const x = lip - dir * back;
    const p = { x, y: from.top, vx: 0, vy: 0, w: PLAYER_W, onGround: true };
    if (!canStand(sc, p)) continue;
    const gap = dir > 0 ? to.x0 - from.x1 : from.x0 - to.x1;
    const launch = lip - dir * (gap ? 4 : PLAYER_W / 2);
    let jumped = false;
    for (let t = 0; t < 2; t += STEP) {
      const move = (centre - p.x) * dir > 18 ? dir : 0;
      steer(p, move, STEP);
      if (!jumped && p.onGround && (p.x - launch) * dir >= 0) {
        p.vy = -JUMP_V;
        p.onGround = false;
        jumped = true;
      }
      moveBody(p, STEP, sc);
      if (p.y > H) break;
      if (jumped && p.onGround && Math.abs(p.vx) < 0.1 && !move) {
        if (p.y === to.top && p.x >= to.x0 && p.x <= to.x1 && canStand(sc, p)) return true;
        break;
      }
    }
  }
  return false;
}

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
checkLink(START, 'start');
for (const [id, level] of Object.entries(LEVELS)) {
  assert.equal(level.id, id);
  assert(level.screens.length && level.name, id);
  for (const [index, screenId] of level.screens.entries()) {
    const sc = screenAt(level, index);
    assert(sc, `${id}: unknown screen ${screenId}`);
    if (index > 0) {
      const previous = screenAt(level, index - 1);
      const dy = edgePoint(previous, 'right').y - edgePoint(sc, 'left').y;
      assert(Math.abs(dy) <= 2, `${screenId}: mismatched floor at join`);
    }
  }
  for (const [key, entry] of Object.entries(level.entries)) {
    const sc = screenAt(level, entry.screen);
    assert(Number.isInteger(entry.screen) && sc, `${id}.${key}: invalid screen index`);
    checkStanding(sc, entry, `${id}.${key}`);
  }
  for (const side of ['left', 'right']) {
    if (level.edges[side] !== null && level.edges[side] !== 'wall') checkLink(level.edges[side], `${id}.${side}`);
  }
}

const heartIds = new Set();
for (const sc of SCREENS) {
  const { solids, id, bounds, background, doors } = sc;
  assert(background.video ? background.poster : background.image, `${id}: missing background`);
  assert(bounds.left >= 0 && bounds.right <= W && bounds.left < bounds.right, id);
  assert.equal(solids[0].x0, bounds.left, id);
  assert.equal(solids.at(-1).x1, bounds.right, id);
  for (const s of solids) assert(s.x0 < s.x1 && s.top >= 0 && s.top <= H, `${id}: invalid solid`);
  for (const lane of sc.enemies.lanes) assert(solids[lane], `${id}: invalid slime lane ${lane}`);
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
      assert(canJump(sc, from, to, dir), `${step}: no simulated landing`);
    }
    console.log(`PASS ${label}, ${path.length - 1} crossings`);
  }
}
