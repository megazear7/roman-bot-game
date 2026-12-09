// Level geometry in the background image's 1024x576 pixel space.
export const W = 1024;
export const H = 576;
export const GRAVITY = 2300;
export const MAX_FALL = 1400;
const EPS = 0.01;

// Solid stone blocks: walkable top at `top`, solid all the way down.
// The gap between the left ledge (ends x 467) and step 1 (starts x 578) has no floor.
export const SOLIDS = [
  { x0: 0, x1: 467, top: 420 }, // left ledge
  { x0: 578, x1: 750, top: 388 }, // step 1
  { x0: 750, x1: 835, top: 322 }, // step 2
  { x0: 835, x1: W, top: 245 }, // step 3 (highest)
];

export const SPAWN = { x: 90, y: 420 };

// Collectible star centres: hovering over each ledge plus a few that need a jump.
export const STAR_SPOTS = [
  { x: 190, y: 376 },
  { x: 380, y: 376 },
  { x: 523, y: 282 }, // over the gap, on the jump arc
  { x: 662, y: 344 },
  { x: 700, y: 236 }, // above step 1, jump to reach
  { x: 792, y: 278 },
  { x: 930, y: 201 },
  { x: 975, y: 118 }, // high above step 3, jump to reach
];

// Move an axis-aligned body whose (x, y) is its bottom-centre ("feet").
export function moveBody(b, dt) {
  const hw = b.w / 2;
  const prevX = b.x;
  b.x += b.vx * dt;
  if (b.x < hw) { b.x = hw; b.vx = 0; }
  if (b.x > W - hw) { b.x = W - hw; b.vx = 0; }
  // Horizontal: vertical faces of blocks are walls.
  for (let i = 0; i < SOLIDS.length; i++) {
    const s = SOLIDS[i];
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
    for (let i = 0; i < SOLIDS.length; i++) {
      const s = SOLIDS[i];
      if (b.x + hw > s.x0 && b.x - hw < s.x1 && prevY <= s.top + EPS && b.y >= s.top) {
        b.y = s.top;
        b.vy = 0;
        b.onGround = true;
      }
    }
  }
}
