import M from './asset-manifest.js';
import { W, H, SCREENS, moveBody } from './world.js';
import { sfx } from './audio.js';

export const PLAYER_H = 105; // on-screen body height (helmet top to bottom) in world px
const RUN_SPEED = 270;
const JUMP_V = 830; // ~150 px jump height, comfortably clears the 66-77 px steps
const COYOTE = 0.08;
const INVULN = 1.5;
export const ATTACK = {
  dur: M.attack.count / M.attack.fps,
  cooldown: 0.4,
  hitFrom: 0.09,
  hitTo: 0.27,
  reach: 100,
};
const KILL_SCORE = 10;
const STAR_SCORE = 25;
const STAR_PICKUP_R = 48;
const STAR_RESPAWN = [15, 20];
const ENEMY_W = 46;
const ENEMY_H = 34;
const BEST_KEY = 'romanBot.best';
// Slide transition between screens: hold right at the right edge for EDGE_HOLD s,
// then slide for SLIDE_DUR s (eased). Input is locked, enemy AI frozen, player
// invulnerable for the whole slide.
export const EDGE_HOLD = 0.5;
export const EDGE_DIST = 20; // px from the right bound that count as "at the edge"
export const SLIDE_DUR = 1.0;
export const easeSlide = (q) => q * q * (3 - 2 * q); // smoothstep

const rand = (a, b) => a + Math.random() * (b - a);

export function createGame() {
  const g = {
    state: 'title', // title | playing | over
    time: 0,
    score: 0,
    starCount: 0,
    best: Number(localStorage.getItem(BEST_KEY)) || 0,
    lives: 3,
    heartFx: [9, 9, 9], // seconds since each heart slot was lost (drives the one-shot heart-lose animation)
    toast: { text: '', t: 9 },
    screenIndex: 0,
    screen: SCREENS[0],
    slide: null, // { t, dur } while a slide transition is running
    edgeT: 0, // seconds the player has held right at the right edge (reset by moving/jumping/releasing)
    player: {
      x: SCREENS[0].spawn.x, y: SCREENS[0].spawn.y, w: 60, h: 95, vx: 0, vy: 0, onGround: true, dir: 1,
      invuln: 0, stun: 0, coyote: 0, attackT: 9, cooldown: 0, attackBuffer: 0, dead: false, deadT: 0,
    },
    enemies: [],
    spawnTimer: -1,
    stars: [],
    starsClearTimer: -1,
    particles: Array.from({ length: 160 }, () => ({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, size: 3, color: '#fff' })),
    texts: Array.from({ length: 10 }, () => ({ life: 0, x: 0, y: 0, text: '', color: '#fff' })),
    onGameOver: null,
    onSlideStart: null,
    onSlideEnd: null,
  };
  g.enemies = Array.from({ length: 8 }, () => ({ alive: false, x: 0, y: 0, min: 0, max: 0, dir: 1, speed: 50, t: 0, spawnT: 0 }));
  return g;
}

export function startGame(g) {
  g.state = 'playing';
  g.score = 0;
  g.starCount = 0;
  g.lives = 3;
  g.heartFx.fill(9);
  g.toast.t = 9;
  enterScreen(g, 0, false);
  respawnPlayer(g, 0.8);
  resetScreenEntities(g);
}

// Make `index` the current screen. `slide` marks a transition (main.js animates
// the backgrounds); a fresh game / restart enters screen 0 without one.
function enterScreen(g, index, slide) {
  g.screenIndex = index;
  g.screen = SCREENS[index];
  g.edgeT = 0;
  if (slide) {
    g.slide = { t: 0, dur: SLIDE_DUR };
    if (g.onSlideStart) g.onSlideStart(g);
  } else {
    g.slide = null;
  }
}

function resetScreenEntities(g) {
  const sc = g.screen;
  for (const e of g.enemies) e.alive = false;
  for (let i = 0; i < 3; i++) spawnEnemy(g);
  g.spawnTimer = -1;
  g.stars = sc.stars.map((s, i) => ({ x: s.x, y: s.y, alive: true, timer: 0, phase: (i * 0.37) % 1 }));
  g.starsClearTimer = -1;
  for (const p of g.particles) p.life = 0;
  for (const t of g.texts) t.life = 0;
}

function respawnPlayer(g, invuln) {
  const p = g.player;
  p.x = g.screen.spawn.x; p.y = g.screen.spawn.y; p.vx = 0; p.vy = 0; p.dir = 1; p.onGround = true;
  p.invuln = invuln; p.stun = 0; p.attackT = 9; p.cooldown = 0; p.attackBuffer = 0;
  p.dead = false; p.deadT = 0;
}

// Slimes patrol only within their own lane (the x-range of the solid they spawn
// on) and turn at lane edges. Lanes come from the current screen's definition.
function spawnEnemy(g) {
  const lanes = g.screen.enemies.lanes;
  const e = g.enemies.find((en) => !en.alive);
  if (!e) return;
  const p = g.player;
  let lane, x;
  for (let tries = 0; tries < 30; tries++) {
    lane = g.screen.solids[lanes[Math.floor(Math.random() * lanes.length)]];
    x = rand(lane.x0 + ENEMY_W / 2, lane.x1 - ENEMY_W / 2);
    // Narrow ledges hold one slime, wide ones two; never spawn on top of the player.
    const crowd = g.enemies.filter((en) => en.alive && en.y === lane.top).length;
    if (crowd < (lane.x1 - lane.x0 > 150 ? 2 : 1) && Math.hypot(x - p.x, lane.top - p.y) > 230) break;
  }
  e.alive = true;
  e.x = x;
  e.y = lane.top;
  e.min = lane.x0 + ENEMY_W / 2;
  e.max = lane.x1 - ENEMY_W / 2;
  e.dir = Math.random() < 0.5 ? -1 : 1;
  e.speed = rand(38, 70);
  e.t = rand(0, 10);
  e.spawnT = 0;
}

function burst(g, x, y, color, n, speed) {
  for (const pt of g.particles) {
    if (n <= 0) break;
    if (pt.life > 0) continue;
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.65);
    pt.x = x; pt.y = y;
    pt.vx = Math.cos(a) * v; pt.vy = Math.sin(a) * v - speed * 0.3;
    pt.max = pt.life = rand(0.35, 0.7);
    pt.size = rand(3, 7);
    pt.color = color;
    n--;
  }
}

function floatText(g, x, y, text, color) {
  const t = g.texts.find((tt) => tt.life <= 0) || g.texts[0];
  t.x = x; t.y = y; t.text = text; t.color = color; t.life = 1;
}

function loseHeart(g) {
  g.lives = Math.max(0, g.lives - 1);
  g.heartFx[g.lives] = 0;
  sfx.hurt();
  if (navigator.vibrate) navigator.vibrate(60);
}

function hurtPlayer(g, fromX) {
  const p = g.player;
  if (g.slide) return; // invulnerable mid-slide
  loseHeart(g);
  if (g.lives <= 0) {
    p.dead = true;
    burst(g, p.x, p.y - 50, '#ff7a1a', 30, 320);
    return;
  }
  p.invuln = INVULN;
  p.stun = 0.28;
  const kd = p.x < fromX ? -1 : 1;
  p.vx = 380 * kd;
  p.vy = -440;
  p.onGround = false;
}

function gameOver(g) {
  g.state = 'over';
  g.slide = null;
  if (g.score > g.best) {
    g.best = g.score;
    try { localStorage.setItem(BEST_KEY, String(g.best)); } catch { /* storage unavailable */ }
  }
  sfx.over();
  if (g.onGameOver) g.onGameOver(g);
}

// True while the player stands near the right edge of a screen that has a next
// screen, holding right. The hold timer resets whenever they release right,
// leave the edge zone, jump or get hurt.
function updateEdgeHold(g, dt, input) {
  if (g.slide || g.state !== 'playing') return;
  const p = g.player;
  const hasNext = g.screenIndex < SCREENS.length - 1;
  // moveBody clamps x to W - p.w/2, so "at the edge" is measured from there.
  const atEdge = p.x >= W - p.w / 2 - EDGE_DIST && p.onGround;
  if (!hasNext || !atEdge || input.moveX < 0.5 || !p.onGround || p.stun > 0 || p.invuln > 0) {
    g.edgeT = 0;
    return;
  }
  g.edgeT += dt;
  if (g.edgeT >= EDGE_HOLD) {
    g.edgeT = 0;
    startSlide(g);
  }
}

// Strip model: old screen [0..W] then new screen [W..2W]; the strip slides left
// by shift = ease(q)*W. The player walks RIGHT relative to the strip from the
// old screen's right edge (strip x W-30) to x=70 on the new screen, so in the
// new screen's own coordinates they travel from -30 to 70.
function startSlide(g) {
  const next = g.screenIndex + 1;
  if (next >= SCREENS.length) return;
  sfx.slide();
  // Snapshot the outgoing screen's objects so they can slide out to the left.
  g.slideOut = {
    stars: g.stars.map((s) => ({ ...s })),
    enemies: g.enemies.filter((e) => e.alive).map((e) => ({ ...e })),
  };
  enterScreen(g, next, true);
  resetScreenEntities(g);
  const p = g.player;
  // The player rides the strip: keep them visually on screen, auto-walking right,
  // ending around x=70 on the new screen's left ledge.
  p.invuln = Math.max(p.invuln, SLIDE_DUR + 0.3);
  p.stun = 0;
  p.vx = 0;
  p.vy = 0;
  p.x = W - p.w / 2; // standing at the old screen's right edge (moveBody's clamp)
  p.y = g.screen.spawn.y;
  p.onGround = true;
  p.dir = 1;
}

function updateSlide(g, dt) {
  const s = g.slide;
  s.t += dt;
  const p = g.player;
  const q = Math.min(1, s.t / s.dur);
  // Auto-walk right a short distance during the slide, ending at x=70 on the
  // new screen (eased so it settles). In strip space the player travels from
  // the old screen's right edge (x = W - w/2) to x = 70 on the new screen;
  // the renderer slides the strip under them, so on screen they move from
  // W - w/2 - shift to 70 + W - shift... they end at 70 once shift = W.
  const startX = W - p.w / 2, target = 70;
  const e = easeSlide(q); // smoothstep
  p.x = startX + (target - startX) * e;
  p.y = g.screen.spawn.y;
  p.onGround = true;
  p.vy = 0;
  p.dir = 1;
  if (q >= 1) {
    g.slide = null;
    g.slideOut = null;
    p.invuln = Math.max(p.invuln, 0.5);
    if (g.onSlideEnd) g.onSlideEnd(g);
  }
}

export function update(g, dt, input) {
  g.time += dt;
  updateEffects(g, dt);
  if (g.state !== 'playing') { input.attack = false; return; }

  if (g.slide) { updateSlide(g, dt); return; } // input locked, AI frozen mid-slide

  const p = g.player;
  if (p.dead) {
    p.deadT += dt;
    if (p.deadT > 0.9) gameOver(g);
    return;
  }

  // --- movement & jumping
  p.invuln = Math.max(0, p.invuln - dt);
  p.stun = Math.max(0, p.stun - dt);
  if (p.stun <= 0) {
    const target = input.moveX * RUN_SPEED;
    const k = Math.min(1, dt * (p.onGround ? 16 : 8));
    p.vx += (target - p.vx) * k;
    if (input.moveX > 0.05) p.dir = 1;
    else if (input.moveX < -0.05) p.dir = -1;
  }
  p.coyote = p.onGround ? COYOTE : p.coyote - dt;
  if (input.jumpHeld && p.coyote > 0 && p.vy >= 0 && p.stun <= 0) {
    p.vy = -JUMP_V;
    p.onGround = false;
    p.coyote = 0;
    g.edgeT = 0;
    sfx.jump();
  }

  // --- attack
  if (input.attack) { p.attackBuffer = 0.15; input.attack = false; }
  p.attackBuffer -= dt;
  p.cooldown -= dt;
  p.attackT += dt;
  if (p.attackBuffer > 0 && p.cooldown <= 0) {
    p.attackT = 0;
    p.cooldown = ATTACK.cooldown;
    p.attackBuffer = 0;
    sfx.slash();
  }

  moveBody(p, dt, g.screen);
  updateEdgeHold(g, dt, input);

  // --- fell into the gap
  if (p.y > H + 110) {
    loseHeart(g);
    if (g.lives <= 0) { p.dead = true; return; }
    respawnPlayer(g, INVULN);
  }

  // --- enemies
  const hitting = p.attackT >= ATTACK.hitFrom && p.attackT <= ATTACK.hitTo;
  const ax0 = p.dir > 0 ? p.x - 12 : p.x - ATTACK.reach;
  const ax1 = p.dir > 0 ? p.x + ATTACK.reach : p.x + 12;
  let alive = 0;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    e.t += dt;
    e.spawnT += dt;
    e.x += e.dir * e.speed * dt;
    if (e.x < e.min) { e.x = e.min; e.dir = 1; }
    if (e.x > e.max) { e.x = e.max; e.dir = -1; }
    const ex0 = e.x - ENEMY_W / 2, ex1 = e.x + ENEMY_W / 2, ey0 = e.y - ENEMY_H;
    if (hitting && ex1 > ax0 && ex0 < ax1 && e.y > p.y - 120 && ey0 < p.y + 10) {
      e.alive = false;
      g.score += KILL_SCORE;
      burst(g, e.x, e.y - ENEMY_H / 2, '#a45be0', 22, 300);
      burst(g, e.x, e.y - ENEMY_H / 2, '#f3e3ff', 8, 220);
      floatText(g, e.x, e.y - ENEMY_H - 10, '+10', '#ffe27a');
      sfx.pop();
      continue;
    }
    alive++;
    // Harmless for half a second after spawning so a fresh slime can't ambush.
    if (p.invuln <= 0 && e.spawnT > 0.5 && ex1 - 6 > p.x - 24 && ex0 + 6 < p.x + 24 && ey0 + 6 < p.y && e.y > p.y - 88) {
      hurtPlayer(g, e.x);
      if (p.dead) return;
    }
  }
  const targetEnemies = g.score >= 150 ? 4 : 3;
  if (alive < targetEnemies && g.spawnTimer < 0) g.spawnTimer = rand(2.5, 4.5);
  if (g.spawnTimer >= 0) {
    g.spawnTimer -= dt;
    if (g.spawnTimer < 0) spawnEnemy(g);
  }

  // --- stars
  const bx = p.x, by = p.y - PLAYER_H / 2;
  let remaining = 0;
  for (const s of g.stars) {
    if (!s.alive) {
      s.timer -= dt;
      if (s.timer <= 0 && g.starsClearTimer < 0) s.alive = true;
      else continue;
    }
    if (Math.hypot(s.x - bx, s.y - by) < STAR_PICKUP_R) {
      s.alive = false;
      s.timer = rand(STAR_RESPAWN[0], STAR_RESPAWN[1]);
      g.score += STAR_SCORE;
      g.starCount++;
      burst(g, s.x, s.y, '#ffd84a', 16, 260);
      burst(g, s.x, s.y, '#fffbe0', 8, 160);
      floatText(g, s.x, s.y - 26, '+25', '#ffe27a');
      sfx.star();
      continue;
    }
    remaining++;
  }
  if (remaining === 0 && g.starsClearTimer < 0) {
    g.starsClearTimer = 1.6;
    g.toast.text = 'Stars cleared!';
    g.toast.t = 0;
    sfx.cleared();
  }
  if (g.starsClearTimer >= 0) {
    g.starsClearTimer -= dt;
    if (g.starsClearTimer < 0) {
      for (const s of g.stars) {
        s.alive = true;
        burst(g, s.x, s.y, '#fff3b0', 6, 120);
      }
    }
  }
}

function updateEffects(g, dt) {
  for (let i = 0; i < 3; i++) g.heartFx[i] += dt;
  g.toast.t += dt;
  for (const pt of g.particles) {
    if (pt.life <= 0) continue;
    pt.life -= dt;
    pt.vy += 900 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  for (const t of g.texts) {
    if (t.life <= 0) continue;
    t.life -= dt;
    t.y -= 45 * dt;
  }
}

export { W, H };