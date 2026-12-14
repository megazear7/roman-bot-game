// Shared by the fixed-step game loop and the level checker.
export const STEP = 1 / 120;
export const GRAVITY = 2300;
export const MAX_FALL = 1400;
export const RUN_SPEED = 270;
export const JUMP_V = 830;
export const PLAYER_W = 60;
const EPS = 0.01;

export function steer(p, moveX, dt) {
  const k = Math.min(1, dt * (p.onGround ? 16 : 8));
  p.vx += (moveX * RUN_SPEED - p.vx) * k;
}

// Screen bounds clamp movement for travel. Only solid faces provide a push-off.
export function touchesWall(body, screen, dir) {
  const edge = body.x + dir * body.w / 2;
  return screen.solids.some(s =>
    body.y > s.top + EPS && Math.abs(edge - (dir > 0 ? s.x0 : s.x1)) <= EPS);
}

// A standing point needs support under its centre and clearance on both sides.
export function canStand(screen, { x, y }) {
  const left = x - PLAYER_W / 2, right = x + PLAYER_W / 2;
  return left >= screen.bounds.left && right <= screen.bounds.right &&
    screen.solids.some(s => s.x0 <= x && x <= s.x1 && s.top === y) &&
    !screen.solids.some(s => left < s.x1 && right > s.x0 && y > s.top);
}

// Walk in from a screen boundary, or return beside a door on the approach
// side. If a wall or a drop blocks that side, try the other side.
export function edgePoint(screen, side) {
  const left = side === 'left';
  const x = screen.bounds[side] + (left ? 70 : -70);
  const solid = screen.solids.find(s => x >= s.x0 && x <= s.x1);
  return { x, y: solid?.top, facing: left ? 'right' : 'left' };
}

export function besideDoor(screen, door, playerX) {
  const preferred = playerX <= door.x ? -1 : 1;
  for (const dir of [preferred, -preferred]) {
    const x = door.x + dir * ((door.w + PLAYER_W) / 2 + 4);
    const point = { x, y: door.y, facing: dir < 0 ? 'left' : 'right' };
    if (canStand(screen, point)) return point;
  }
}

// Bodies use bottom-centre coordinates. Missing floor between solids is a pit.
export function moveBody(b, dt, screen) {
  const hw = b.w / 2;
  const solids = screen.solids;
  const prevX = b.x;
  b.x += b.vx * dt;
  if (b.x < screen.bounds.left + hw) { b.x = screen.bounds.left + hw; b.vx = 0; }
  if (b.x > screen.bounds.right - hw) { b.x = screen.bounds.right - hw; b.vx = 0; }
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
