import assert from 'node:assert/strict';
import { H } from '../docs/js/screens.js';
import { STEP, PLAYER_W, canStand, moveBody, steer, touchesWall, tryJump } from '../docs/js/world.js';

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
    if (!moveX && p.onGround && Math.abs(p.vx) < .1 && p.y === to.top && canStand(sc, p)) return { p, inputs };
  }
}

// Plan from a real arrival point, carrying the landing position and
// velocity into each successive jump. The travel test replays these
// controls through the full game update, including the final edge hold.
export function planCrossing(sc, start, dir, lower = false) {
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
