// Physics for the current screen's definition (docs/js/screens.js).
// All geometry lives in the 1024x576 world space of the screen definitions.
import { W, H, GRAVITY, MAX_FALL, SCREENS } from './screens.js';

export { W, H, SCREENS };
const EPS = 0.01;

// Move an axis-aligned body whose (x, y) is its bottom-centre ("feet") on the
// given screen. Horizontal walls are the vertical faces of the solids (x0/x1 of
// any solid the body's feet hang below its top); the body lands on solid tops
// when falling through them. The screen's bounds act as walls: bounds.left < 0
// or bounds.right > W would clamp, but the engine keeps them at the world edge
// and blocks transitions separately (see game.js).
export function moveBody(b, dt, screen) {
  const hw = b.w / 2;
  const solids = screen.solids;
  const prevX = b.x;
  b.x += b.vx * dt;
  if (b.x < hw) { b.x = hw; b.vx = 0; }
  if (b.x > W - hw) { b.x = W - hw; b.vx = 0; }
  // Horizontal: vertical faces of blocks are walls.
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (b.y > s.top + EPS && b.x + hw > s.x0 && b.x - hw < s.x1) {
      if (prevX + hw <= s.x0 + EPS) b.x = s.x0 - hw;
      else if (prevX - hw >= s.x1 - EPS) b.x = s.x1 + hw;
      else b.x = b.x - s.x0 < s.x1 - b.x ? s.x0 - hw : s.x1 + hw;
      b.vx = 0;
    }
  }
  // Vertical: land on block tops when falling through them.
  const prevY = b.y;
  b.vy = Math.min(b.vy + GRAVITY * dt, MAX_FALL);
  b.y += b.vy * dt;
  b.onGround = false;
  if (b.vy >= 0) {
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (b.x + hw > s.x0 && b.x - hw < s.x1 && prevY <= s.top + EPS && b.y >= s.top) {
        b.y = s.top;
        b.vy = 0;
        b.onGround = true;
      }
    }
  }
}