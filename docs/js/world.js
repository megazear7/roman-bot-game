// Shared by the fixed-step game loop and the level checker.
export const STEP = 1 / 120;
export const GRAVITY = 2300;
export const MAX_FALL = 1400;
export const RUN_SPEED = 270;
export const JUMP_V = 830;
export const PLAYER_W = 60;
const EPS = 0.01;
const COYOTE = 0.08;
const WALL_JUMP_V = JUMP_V * 1.05;

export function steer(p, moveX, dt, speedMultiplier = 1) {
  const k = Math.min(1, dt * (p.onGround ? 16 : 8));
  p.vx += (moveX * RUN_SPEED * speedMultiplier - p.vx) * k;
}

// Screen bounds clamp movement for travel. Only solid faces provide a push-off.
export function touchesWall(body, screen, dir) {
  const edge = body.x + dir * body.w / 2;
  return screen.solids.some(s =>
    withinWall(body.y, s) && Math.abs(edge - (dir > 0 ? s.x0 : s.x1)) <= EPS);
}

function withinWall(y, solid) {
  return y > solid.top + EPS && y < (solid.bottom ?? Infinity);
}

export function tryJump(p, screen, moveDir, jumpHeld, dt) {
  p.coyote = p.onGround ? COYOTE : p.coyote - dt;
  const normal = jumpHeld && p.coyote > 0 && p.vy >= 0;
  const wall = !normal && !p.onGround && !p.wallJumpUsed && moveDir &&
    touchesWall(p, screen, -moveDir);
  if (p.stun > 0 || (!normal && !wall)) return false;
  if (wall) {
    p.vx = moveDir * RUN_SPEED;
    p.wallJumpUsed = true;
  }
  p.vy = wall ? -WALL_JUMP_V : -JUMP_V;
  p.onGround = false;
  p.coyote = 0;
  return true;
}

// A standing point needs support under its centre and clearance on both sides.
export function canStand(screen, { x, y }) {
  const left = x - PLAYER_W / 2, right = x + PLAYER_W / 2;
  return left >= screen.bounds.left && right <= screen.bounds.right &&
    screen.solids.some(s => s.x0 <= x && x <= s.x1 && s.top === y) &&
    !screen.solids.some(s => left < s.x1 && right > s.x0 && withinWall(y, s));
}

// Walk in from a screen boundary, or return beside a door on the approach
// side. If a wall or a drop blocks that side, try the other side.
export function edgePoint(screen, side) {
  const left = side === 'left';
  const x = screen.bounds[side] + (left ? 70 : -70);
  // Prefer the floor that reaches the boundary when a gallery overlaps it.
  const edge = left ? screen.solids[0] : screen.solids.at(-1);
  const solid = edge.x0 <= x && x <= edge.x1 ? edge :
    screen.solids.find(s => x >= s.x0 && x <= s.x1);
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
    if (withinWall(b.y, s) && b.x + hw > s.x0 && b.x - hw < s.x1) {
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
