import assert from 'node:assert/strict';
import { H } from '../docs/js/screens.js';
import { STEP, PLAYER_W, canStand, moveBody, steer, touchesWall, tryJump } from '../docs/js/world.js';

export const redesignedRooms = new Set([
  'rome-4', 'north-coast-4', 'teutoburg-4',
  'highlands-1', 'highlands-2', 'highlands-3', 'highlands-4', 'pict-lands-2',
  'hadrians-wall-1', 'hadrians-wall-2', 'hadrians-wall-3', 'hadrians-wall-4', 'britain-coast-4',
  'north-coast-1', 'north-coast-2', 'north-coast-3', 'treverorum-4', 'limes-rhine-2',
  'praetorium-prison-1-1', 'praetorium-prison-1-2', 'praetorium-prison-1-3',
]);

function step(sc, p, moveX, jumpHeld = false) {
  steer(p, moveX, STEP);
  const jumped = tryJump(p, sc, moveX, jumpHeld, STEP);
  const wallJump = jumped && p.wallJumpUsed;
  moveBody(p, STEP, sc);
  if (p.onGround) p.wallJumpUsed = false;
  return wallJump;
}

function jumpTo(sc, from, to, start, dir, wallDelay) {
  const run = { ...start };
  const approach = [];
  const centre = (to.x0 + to.x1) / 2;
  // Try each grounded launch along the approach. Vary when to release the
  // stick so a narrow landing can be reached without running off its end.
  while (run.onGround && run.y === from.top && run.x >= from.x0 && run.x <= from.x1) {
    const clearance = PLAYER_W / 2;
    const leadingEdge = dir > 0 ? to.x0 : to.x1;
    // On a long landing, the centre can be beyond even a full-speed jump.
    const nearLanding = leadingEdge + dir * Math.min((to.x1 - to.x0) / 2, 4 * clearance);
    for (const brakeAt of [centre - dir * clearance, centre, centre + dir * clearance, nearLanding]) {
      const p = { ...run };
      const jump = [];
      let wallFrames = 0;
      let bounced = false;
      for (let i = 0; i < 2 / STEP; i++) {
        let moveX = (brakeAt - p.x) * dir > 0 ? dir : 0;
        if (wallDelay !== undefined && !bounced && !p.onGround && touchesWall(p, sc, dir)) {
          if (wallFrames++ >= wallDelay) moveX = -dir;
        }
        const jumpHeld = i === 0;
        const wallJump = step(sc, p, moveX, jumpHeld);
        bounced ||= wallJump;
        jump.push({ moveX, jumpHeld, wallJump });
        if (p.y > H) break;
        if (!p.onGround) continue;
        if (p.y !== to.top || p.x < to.x0 || p.x > to.x1 || !canStand(sc, p)) break;
        if (!moveX && Math.abs(p.vx) < 0.1) return { p, inputs: [...approach, ...jump] };
      }
    }
    const x = run.x;
    step(sc, run, dir);
    if (run.x === x) break;
    approach.push({ moveX: dir });
  }
}

// Walk off the lip into a cut. A jump here lands on the bridge instead.
function dropUnder(sc, start, to, dir) {
  const p = { ...start }, inputs = [];
  const centre = (to.x0 + to.x1) / 2;
  for (let i = 0; i < 2 / STEP; i++) {
    const moveX = (centre - p.x) * dir > 0 ? dir : 0;
    step(sc, p, moveX);
    inputs.push({ moveX });
    if (!moveX && p.onGround && Math.abs(p.vx) < .1 && p.y === to.top &&
        to.x0 <= p.x && p.x <= to.x1 && canStand(sc, p)) return { p, inputs };
  }
}

// Explore actual ground positions on tiered terrain. Walking and varying the
// jump run-up and braking point can reach shelves above, below or past a tread.
export function planLanding(sc, start, target) {
  const p = { x: start.x, y: start.y, vx: 0, vy: 0, w: PLAYER_W, onGround: true, coyote: 0 };
  const queue = [{ p, inputs: [] }];
  const visited = new Set();
  while (queue.length) {
    const current = queue.shift();
    const { p, inputs } = current;
    if (target.x0 <= p.x && p.x <= target.x1 && p.y === target.top) return inputs;
    const key = `${p.y}:${Math.round(p.x / 12)}`;
    if (visited.has(key)) continue;
    visited.add(key);
    const actions = [];
    for (const dir of [-1, 1]) {
      for (const travel of [6, 10, 16, 24, 35]) actions.push([dir, 0, travel]);
    }
    for (const dir of [-1, 0, 1]) {
      for (const launch of dir ? [0, 12, 24] : [0]) {
        for (const travel of dir ? [12, 24, 36, 48, 60, 72, 84] : [0]) {
          actions.push([dir, launch, launch + travel, true]);
        }
      }
    }
    for (const [dir, launch, brake, jump] of actions) {
      const body = { ...p };
      const controls = [];
      for (let frame = 0; frame < 135; frame++) {
        const moveX = frame < brake ? dir : 0;
        const jumpHeld = jump && frame === launch;
        if (jumpHeld && !body.onGround && body.coyote <= 0) break;
        const wallJump = step(sc, body, moveX, jumpHeld);
        controls.push({ moveX, jumpHeld, wallJump });
        if (body.y > H) break;
        if (moveX || !body.onGround || Math.abs(body.vx) >= 0.1) continue;
        if (canStand(sc, body) && !visited.has(`${body.y}:${Math.round(body.x / 12)}`)) {
          queue.push({ p: body, inputs: [...inputs, ...controls] });
        }
        break;
      }
    }
  }
}

// Plan from a real arrival point, carrying the landing position and
// velocity into each successive jump. The travel test replays these
// controls through the full game update, including the final edge hold.
export function planCrossing(sc, start, dir, lower = false) {
  if (redesignedRooms.has(sc.id)) {
    const target = dir > 0 ? sc.solids.at(-1) : sc.solids[0];
    const route = planLanding(sc, start, target);
    assert(route, `${sc.id}: no continuous landing to x=${target.x0} from (${start.x}, ${start.y})`);
    return route;
  }
  // A bridge and its underpass are alternatives, not consecutive landings.
  // Physics still uses every solid on both routes.
  const bridge = sc.id === 'mine-1-2' && sc.solids.find(s => s.bottom);
  const cut = bridge && sc.solids.find(b => b.x0 < bridge.x0 && bridge.x1 < b.x1 && b.top > bridge.bottom);
  const route = cut ? sc.solids.filter(s => s !== (lower ? bridge : cut)) : sc.solids;
  const path = dir > 0 ? route : [...route].reverse();
  let p = { x: start.x, y: start.y, vx: 0, vy: 0, w: PLAYER_W, onGround: true, coyote: 0 };
  const inputs = [];
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    let jump = lower && to === cut ? dropUnder(sc, p, to, dir) : jumpTo(sc, from, to, p, dir);
    // When a normal jump cannot reach a shelf, try reversing after touching
    // its face, then steer back over the top of the shelf.
    for (const delay of [0, 4, 8, 12]) {
      if (jump) break;
      jump = jumpTo(sc, from, to, p, dir, delay);
    }
    assert(jump, `${sc.id}: no continuous landing from x=${from.x0} to x=${to.x0}`);
    p = jump.p;
    inputs.push(...jump.inputs);
  }
  return inputs;
}
