import M from './asset-manifest.js';
import { DEFAULT_ENEMY_TIER, ENEMY_TIERS, enemyDamageState } from './enemy-tiers.js';
import { RUN_SPEED } from './world.js';
import { ITEMS } from './items.js';
import { INTRO_FADE, INTRO_GEAR_X, INTRO_IMPACT_X, introAllowsMovement, introSceneVisible } from './intro.js';
import { CHILD_SPRITES } from './screens.js';
import { abilityEffectRemaining, W, H, PLAYER_H, MAX_LIVES, floatingHeartY, ATTACK, WOUNDED_DURATION, EDGE_HOLD, FLAG_HEIGHT, doorIsVisible, nearbyDoor, nearbyHoldTarget, doorPromptLabel, holdPromptPosition, easeSlide, heartIsShielded, playerIsStill, COIN_LOSS_DURATION, VOYAGE_DURATION, CAPTURE_DURATION } from './game.js';

const COIN_SIZE = 50; // world px
const HEART_SIZE = 88; // includes room for the pickup animation around the heart
const TAU = Math.PI * 2;

const fr = { x: 0, y: 0 }; // reused to avoid per-frame allocations
function frameXY(meta, i) {
  fr.x = (i % meta.cols) * meta.cellW + meta.pad;
  fr.y = Math.floor(i / meta.cols) * meta.cellH + meta.pad;
  return fr;
}

export function render(ctx, g, img, view, input) {
  const { dpr, scale, ox, oy } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // ---- world space (1024x576 per screen), clipped to the background rect
  const s = dpr * scale;
  ctx.setTransform(s, 0, 0, s, dpr * ox, dpr * oy);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  const prologue = introSceneVisible(g.intro);
  if (prologue) {
    drawIntro(ctx, g.intro, img, g.reducedMotion, scale);
  } else if (g.slide) {
    const { dir, progress, out } = g.slide;
    const shift = dir * W * progress;
    drawScreen(ctx, g, img, out, -shift);
    drawScreen(ctx, g, img, g, dir * W - shift);
  } else {
    drawScreen(ctx, g, img, g, 0);
  }
  // updateSlide already moves the player across the viewport.
  if (g.voyage) {
    drawVoyage(ctx, g, img);
  } else if (!prologue) {
    drawPlayer(ctx, g, img);
    if (g.arrow && !g.slide) drawArrow(ctx, g.arrow);
    if (g.capture) drawCapture(ctx, g, img);
    drawParticles(ctx, g);
  }
  const target = nearbyHoldTarget(g);
  const prompt = target || nearbyDoor(g);
  if (prompt) drawHoldPrompt(ctx, holdPromptPosition(prompt, view), !!target, g.doorProgress, input.showKeys, doorPromptLabel(g, prompt));
  ctx.restore();

  // ---- screen space (CSS px)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (g.fade?.t > 0) {
    ctx.save();
    ctx.globalAlpha = 1 - Math.abs(1 - g.fade.t / g.fade.half);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, view.vw, view.vh);
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.max(24, 40 * scale)}px system-ui, sans-serif`;
    outlinedText(ctx, g.fade.level.name, view.vw / 2, view.vh / 2, '#ffd56a');
    ctx.restore();
  }
  if (!g.voyage && (!g.intro || g.intro.phase === 'arrival')) drawHud(ctx, g, img, view);
  if (g.state === 'playing' && !g.fade && !g.voyage && !g.capture &&
      (!g.intro || introAllowsMovement(g.intro))) drawJoystick(ctx, input.joy);
  if (!g.reducedMotion && (g.intro?.phase === 'depart' || g.intro?.phase === 'arrival')) {
    const q = Math.min(1, g.intro.elapsed / INTRO_FADE);
    ctx.fillStyle = `rgba(22, 16, 11, ${g.intro.phase === 'depart' ? q : 1 - q})`;
    ctx.fillRect(0, 0, view.vw, view.vh);
  }
  if (g.fade?.wait > .35 || g.edgeT > EDGE_HOLD + .35) {
    ctx.save();
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    outlinedText(ctx, 'Loading…', view.vw / 2, view.vh / 2 + 44, '#fff');
    ctx.restore();
  }
}

function drawArrow(ctx, { x, y, dx, dy, damage }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.scale(1.6, 1.6);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.lineTo(-4, 0);
  ctx.strokeStyle = '#4e2c20';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#ffd087';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = damage === 2 ? '#82fff1' : '#fff4cc';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-10, -5);
  ctx.lineTo(-10, 5);
  ctx.closePath();
  ctx.moveTo(-23, 0);
  ctx.lineTo(-34, -4);
  ctx.lineTo(-31, 0);
  ctx.lineTo(-34, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCapture(ctx, g, img) {
  const { sprite, actors, y } = g.screen.capture;
  const image = img[sprite.src];
  if (!image) return;
  const q = g.reducedMotion ? 1 : easeSlide(Math.min(1, g.capture.elapsed / CAPTURE_DURATION));
  const height = 86, width = height * sprite.w / sprite.h;
  for (const [from, to] of actors) {
    const x = from + (to - from) * q;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(x < g.player.x ? 1 : -1, 1);
    ctx.drawImage(image, -width / 2, -height, width, height);
    ctx.restore();
  }
}

function drawScreen(ctx, g, img, { screen, coins, hearts, enemies }, offset) {
  ctx.save();
  ctx.translate(offset, 0);
  if (screen.darkness) {
    const shade = ctx.createRadialGradient(W / 2, H * .43, 65, W / 2, H * .43, 580);
    shade.addColorStop(0, 'rgba(4, 6, 15, 0)');
    shade.addColorStop(1, `rgba(4, 6, 15, ${screen.darkness})`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  }
  for (const solid of screen.solids) {
    if (solid.stoneBase != null) drawStone(ctx, solid);
  }
  if (screen.palisade) drawPalisade(ctx, screen.bounds.right, screen.solids.at(-1).top);
  if (screen.gate && g.unlockedRoutes.has(screen.gate.requires)) drawOpenVillageGate(ctx, screen.gate);
  const doors = screen.port && g.unlockedRoutes.has('coastal-travel')
    ? [...screen.doors, screen.port] : screen.doors;
  for (const door of doors) {
    if (door.embedded || !doorIsVisible(g, door)) continue;
    const { kind, x } = door;
    // The nearby travel post doubles as the region marker. Keep the
    // original place-name prompt without drawing two identical posts.
    if (kind === 'sign' && !door.target && screen.doors.some(other =>
      other.kind === 'sign' && other.target && Math.abs(other.x - x) < 100 && doorIsVisible(g, other))) continue;
    const { y, w, h } = door.painting ?? door;
    if (!img[kind]) continue; // a debug teleport can precede decoding
    ctx.fillStyle = 'rgba(54, 29, 15, .32)';
    ctx.beginPath();
    ctx.ellipse(x, y - (kind === 'boat' ? 12 : 2), w * .51, 5, 0, 0, TAU);
    ctx.fill();
    ctx.drawImage(img[kind], x - w / 2, y - h, w, h);
  }
  for (const villager of screen.villagers ?? []) {
    const art = M.equipment['pict-villager'];
    const height = 80, width = height * art.w / art.h;
    if (img['pict-villager']) ctx.drawImage(img['pict-villager'],
      villager.x - width / 2, villager.y - height, width, height);
  }
  if (screen.wife && !g.unlockedRoutes.has('family-voyage-arrived')) {
    drawWife(ctx, img.idle, screen.wife.x, screen.wife.y);
  }
  if (screen.port?.port === 'docks' && g.story?.id === 'ostia-family-voyage') {
    drawWife(ctx, img.idle, 710, 338);
  }
  if (screen.children && g.unlockedRoutes.has('gibuld-defeated')) {
    const { x, y } = screen.children;
    drawChild(ctx, img, 0, x - 26, y);
    drawChild(ctx, img, 1, x + 26, y);
  }
  if (screen.meal && g.unlockedRoutes.has('villa-arrived')) {
    drawFamilyMeal(ctx, img, screen.meal.x, screen.meal.y);
  }
  if (img['roman-soldier']) {
    for (const soldier of screen.soldiers ?? []) drawSoldier(ctx, g, img['roman-soldier'], soldier);
  }
  if (screen.flag) drawFlag(ctx, screen.flag, g.checkpoint?.screen === screen.id);
  drawCoins(ctx, g, img.coin, coins);
  drawHearts(ctx, g, img.floatingHeart, hearts);
  for (const item of screen.items ?? []) {
    if (!g.collectedItems.has(item.id)) drawItem(ctx, g, img, item);
  }
  for (const e of enemies) if (e.alive) drawEnemy(ctx, e, g.time, img, g.reducedMotion);
  ctx.restore();
}

function drawWife(ctx, sheet, x, y) {
  drawBareBot(ctx, sheet, x, y, FAMILY[0].size, FAMILY[0].hair, 0, 0, 0);
}

function drawChild(ctx, img, index, x, y) {
  const key = CHILD_SPRITES[index];
  if (!img[key]) return;
  const art = M.equipment[key];
  const height = index === 0 ? 49 : 42;
  const width = height * art.w / art.h;
  ctx.save();
  ctx.translate(x, y);
  if (index === 1) ctx.scale(-1, 1);
  ctx.drawImage(img[key], -width / 2, -height, width, height);
  ctx.restore();
}

function drawFamilyMeal(ctx, img, x, y, includeHero = false) {
  drawWife(ctx, img.idle, x - 37, y - 27);
  if (includeHero) drawBareBot(ctx, img.idle, x + 37, y - 10, .75, null, -1, 0, 0);
  drawChild(ctx, img, 0, x - 85, y);
  drawChild(ctx, img, 1, x + 85, y);
  if (img['villa-supper']) {
    const { w, h } = M.equipment['villa-supper'];
    const width = 136;
    const height = width * h / w;
    ctx.drawImage(img['villa-supper'], x - width / 2, y - height, width, height);
    return;
  }
  // Keep the scene readable if the supper sprite has not loaded.
  ctx.fillStyle = '#4f2b1b';
  ctx.fillRect(x - 59, y - 25, 11, 25);
  ctx.fillRect(x + 48, y - 25, 11, 25);
  ctx.fillStyle = '#80502d';
  ellipse(ctx, x, y - 30, 68, 14);
  ctx.fillStyle = '#e4d3ab';
  for (const dx of [-43, 43]) ellipse(ctx, x + dx, y - 30, 10, 4);
  ctx.fillStyle = '#deab60';
  ellipse(ctx, x, y - 33, 17, 7);
}

export function drawStoryIllustration(ctx, img, illustration, elapsed, reducedMotion) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  const x = width / 2, y = height - 15;
  const progress = reducedMotion ? 1 : easeSlide(Math.min(1, elapsed / 1.5));
  const step = reducedMotion ? 0 : Math.abs(Math.sin(elapsed * 18)) * (1 - progress) * 5;

  if (illustration === 'pits') {
    ctx.fillStyle = '#695044';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#8f6b51';
    ctx.fillRect(0, y, width, height - y);
    ctx.fillStyle = '#281e1b';
    ctx.beginPath();
    ctx.roundRect(x + 68, 9, 98, y - 9, [45, 45, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#493830';
    for (const dx of [133, 144, 155]) ctx.fillRect(x + dx, 29, 3, y - 29);
    drawBareBot(ctx, img.idle, x - 54, y, .8, null, 1, 0, 0);
    drawChild(ctx, img, 0, mix(x + 112, x - 6, progress), y - step);
    drawChild(ctx, img, 1, mix(x + 153, x + 40, progress), y - step);
    return;
  }
  if (illustration === 'alps') {
    ctx.fillStyle = '#afc8cb';
    ctx.fillRect(0, 0, width, height);
    for (const [peak, top, color] of [[x - 115, 26, '#728c95'], [x + 4, 8, '#597581'], [x + 120, 22, '#6b8592']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(peak - 92, y);
      ctx.lineTo(peak, top);
      ctx.lineTo(peak + 106, y);
      ctx.fill();
      ctx.fillStyle = '#f4eee4';
      ctx.beginPath();
      ctx.moveTo(peak - 24, top + 20);
      ctx.lineTo(peak, top);
      ctx.lineTo(peak + 32, top + 23);
      ctx.lineTo(peak + 7, top + 17);
      ctx.lineTo(peak - 2, top + 23);
      ctx.fill();
    }
    ctx.fillStyle = '#a99476';
    ctx.fillRect(0, y - 3, width, height - y + 3);
    const groupX = mix(x - 42, x + 40, progress);
    drawBareBot(ctx, img.idle, groupX + 52, y - step, .76, null, 1, 0, 0);
    drawChild(ctx, img, 0, groupX - 4, y - step);
    drawChild(ctx, img, 1, groupX - 50, y - step);
    return;
  }
  if (illustration === 'homecoming') {
    ctx.fillStyle = '#b98b60';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#dfbd90';
    ctx.fillRect(0, 4, width, 10);
    ctx.fillRect(0, y, width, height - y);
    for (const dx of [-169, 151]) {
      ctx.fillRect(x + dx, 14, 17, y - 14);
      ctx.fillRect(x + dx - 4, 13, 25, 6);
    }
  }
  if (illustration === 'meal') {
    const light = ctx.createRadialGradient(x, y - 38, 5, x, y - 38, width / 2);
    light.addColorStop(0, '#c68a4c');
    light.addColorStop(1, '#3f2825');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);
    drawFamilyMeal(ctx, img, x, y, true);
    return;
  }
  drawBareBot(ctx, img.idle, x - 95, y, .8, null, 1, 0, 0);
  drawWife(ctx, img.idle, x + 45, y);
  drawChild(ctx, img, 0, mix(x - 141, x - 20, progress), y - step);
  drawChild(ctx, img, 1, mix(x + 145, x + 99, progress), y - step);
}

function drawOpenVillageGate(ctx, { y }) {
  // Reveal the passage inside the painted gate frame.
  const left = 434, width = 151, height = 109;
  const shade = ctx.createLinearGradient(0, y - height, 0, y);
  shade.addColorStop(0, '#1b1a13');
  shade.addColorStop(.66, '#362e1d');
  shade.addColorStop(1, '#988049');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.roundRect(left, y - height, width, height, [6, 6, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = '#6a4626';
  ctx.lineWidth = 5;
  ctx.stroke();
}

function drawVoyage(ctx, g, img) {
  const { w, h } = M.equipment['coastal-ship'];
  const q = g.reducedMotion ? .5 : easeSlide(Math.min(1, g.voyage.elapsed / VOYAGE_DURATION));
  const x = 656 - 538 * q;
  const y = 362 + (g.reducedMotion ? 0 : Math.sin(g.voyage.elapsed * 6) * 3);
  const width = 254, height = width * h / w;
  ctx.fillStyle = '#0c223d38';
  ctx.fillRect(0, 0, W, H);
  if (img['coastal-ship']) ctx.drawImage(img['coastal-ship'], x - width / 2, y - height, width, height);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 33px Georgia, serif';
  outlinedText(ctx, 'Sailing to Ostia', W / 2, 83, '#ffe2a5');
  ctx.restore();
}

function drawSoldier(ctx, g, sprite, { x, y }) {
  const { w, h } = M.equipment['roman-soldier'];
  const scale = 105 / h;
  const left = x - w * scale / 2, top = y - h * scale;
  ctx.drawImage(sprite, left, top, w * scale, h * scale);
  if (g.reducedMotion) return;
  // The orange face patch contains both eyes and stays below the helmet rim.
  const phase = Math.floor(g.time / 1.4 + x / 240) % 6;
  const dx = [0, -2, -2, 0, 2, 2][phase];
  const dy = [0, 0, 1, 1, 0, -1][phase];
  ctx.drawImage(sprite, 61 - dx, 75 - dy, 42, 26,
    left + 61 * scale, top + 75 * scale, 42 * scale, 26 * scale);
}

function drawItem(ctx, g, img, { id, x, y }) {
  const shimmer = g.reducedMotion ? 0 : Math.sin(g.time * 3);
  const glow = ctx.createRadialGradient(x, y, 6, x, y, 55 + 5 * shimmer);
  glow.addColorStop(0, `rgba(255, 211, 88, ${.58 + .12 * shimmer})`);
  glow.addColorStop(1, 'rgba(255, 170, 44, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 60, y - 60, 120, 120);
  const { draw, sprite } = ITEMS[id];
  if (draw) draw(ctx, x, y, 48);
  else if (img[id]) {
    const h = 58 * sprite.h / Math.max(sprite.w, sprite.h);
    const w = 58 * sprite.w / Math.max(sprite.w, sprite.h);
    ctx.drawImage(img[id], x - w / 2, y - h / 2, w, h);
  }
}

function drawPalisade(ctx, x, y) {
  for (let i = 0; x + i * 18 < W; i++) {
    const left = x + i * 18;
    const tip = y - 153 - (i % 3) * 8;
    ctx.fillStyle = ['#76502e', '#674427', '#825b37'][i % 3];
    ctx.beginPath();
    ctx.moveTo(left, y + 4);
    ctx.lineTo(left, tip + 13);
    ctx.lineTo(left + 9, tip);
    ctx.lineTo(left + 18, tip + 13);
    ctx.lineTo(left + 18, y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ad8654';
    ctx.fillRect(left + 3, tip + 16, 2, y - tip - 14);
    ctx.fillStyle = '#52351f';
    ctx.fillRect(left + 15, tip + 15, 3, y - tip - 11);
  }
  ctx.fillStyle = '#51351f';
  ctx.fillRect(x, y - 85, W - x, 9);
  ctx.fillRect(x, y - 35, W - x, 9);
}

function drawFlag(ctx, { x, y }, saved) {
  const top = y - FLAG_HEIGHT;
  ctx.fillStyle = '#432717';
  ctx.fillRect(x - 4, top, 8, FLAG_HEIGHT);
  ctx.fillStyle = '#eed39a';
  ctx.fillRect(x - 2, top, 4, FLAG_HEIGHT - 2);
  ctx.beginPath();
  ctx.moveTo(x, top + 5);
  ctx.lineTo(x - 52, top + 5);
  ctx.lineTo(x - 42, top + 21);
  ctx.lineTo(x - 52, top + 37);
  ctx.lineTo(x, top + 37);
  ctx.closePath();
  ctx.fillStyle = saved ? '#f4c955' : '#b52835';
  ctx.fill();
  ctx.strokeStyle = '#432717';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, top, 5, 0, TAU);
  ctx.fillStyle = '#f4c955';
  ctx.fill();
  ctx.stroke();
}

function drawHoldPrompt(ctx, { x, y: cy, beside }, holdable, progress, showKeys, label = 'Set checkpoint') {
  ctx.save();
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const width = Math.ceil(ctx.measureText(label).width) + 32;
  const start = beside ? (x < W / 2 ? x + 30 : x - width - 30) : x - width / 2;
  const left = Math.max(8, Math.min(W - width - 8, Math.round(start)));
  const top = cy - (holdable && !beside ? 68 : 19);
  ctx.fillStyle = '#361e10f5';
  ctx.beginPath();
  ctx.roundRect(left, top, width, 38, 10);
  ctx.fill();
  ctx.strokeStyle = '#301809';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#efbf67';
  ctx.lineWidth = 2;
  ctx.stroke();
  outlinedText(ctx, label, left + width / 2, top + 19, '#ffebac');
  if (holdable) {
    ctx.beginPath();
    ctx.arc(x, cy, 21, 0, TAU);
    ctx.fillStyle = '#311b0ff2';
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#32190b';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#edbd6e';
    ctx.stroke();
    if (progress > 0) {
      ctx.beginPath();
      ctx.arc(x, cy, 21, -TAU / 4, TAU * (progress - .25));
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#ffdf62';
      ctx.stroke();
    }
    ctx.font = showKeys ? 'bold 22px system-ui' : 'bold 11px system-ui';
    ctx.fillStyle = '#fff1bd';
    ctx.fillText(showKeys ? 'E' : 'HOLD', x, cy + 1);
  }
  ctx.restore();
}

// Two courses of warm limestone with a projecting cap.
function drawStone(ctx, { x0, x1, top, stoneBase }) {
  const w = x1 - x0, h = stoneBase - top;
  ctx.save();
  ctx.translate(x0, top);
  ctx.fillStyle = 'rgba(70,40,18,.4)';
  ctx.fillRect(-2, h - 4, w + 9, 8);
  function block(x, y, width, height, color) {
    ctx.fillStyle = '#68442d';
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 4);
    ctx.fill();
    const face = ctx.createLinearGradient(x, y, x + width, y + height);
    face.addColorStop(0, '#ffe0a4');
    face.addColorStop(.35, color);
    face.addColorStop(1, '#996843');
    ctx.fillStyle = face;
    ctx.fillRect(x + 2, y + 2, width - 4, height - 5);
    ctx.fillStyle = '#ffdf9f';
    ctx.fillRect(x + 3, y + 2, width - 6, 3);
    ctx.fillStyle = 'rgba(95,54,28,.28)';
    ctx.fillRect(x + width - 8, y + 5, 6, height - 7);
    ctx.fillRect(x + 7, y + height - 8, 8, 2);
    ctx.fillRect(x + width * .58, y + 6, 3, 2);
    ctx.fillRect(x + width * .68, y + 8, 2, 2);
  }
  const row = (h - 16) / 2;
  block(3, 16 + row, w * .55, row, '#ba885b');
  block(3 + w * .55, 16 + row, w * .45 - 6, row, '#ce9d6b');
  block(3, 16, w - 6, row, '#d5a975');
  const cap = ctx.createLinearGradient(0, 0, w, 17);
  cap.addColorStop(0, '#ffe0a4');
  cap.addColorStop(.35, '#e8bd84');
  cap.addColorStop(1, '#996843');
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, 17, 4);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(ctx, e, time, img, reducedMotion) {
  const tier = ENEMY_TIERS[e.tier ?? DEFAULT_ENEMY_TIER];
  const damage = enemyDamageState(tier, e);
  const damagedSprite = damage?.sprite && img[damage.sprite.src] ? damage.sprite : null;
  const sprite = damagedSprite ?? tier.sprite;
  const age = time - e.spawnedAt;
  const grow = Math.min(1, age / 0.35);
  const flash = Math.max(0, ((e.flashUntil ?? 0) - time) / tier.hitFlash.duration);
  const remaining = Math.max(0, ((e.woundedUntil ?? 0) - time) / WOUNDED_DURATION);
  const shake = !reducedMotion && remaining > 0 ? Math.sin((1 - remaining) * TAU * 6) * 4 * remaining : 0;
  const bodyHeight = tier.spriteScale ? PLAYER_H * tier.spriteScale :
    tier.sprite.kind === 'sheet' ? PLAYER_H : tier.height;
  ctx.save();
  const bob = !reducedMotion && sprite.kind === 'image' ? (1 - Math.cos(age * 30 + e.phase)) * 1.5 : 0;
  ctx.translate(e.x + shake, e.y - bob);
  if (tier.sprite.kind === 'slime') {
    drawSlime(ctx, e, tier, age, grow, flash > 0.66 ? '#fff' : tier.fill);
  } else if (img[sprite.src]) {
    ctx.save();
    ctx.scale(e.dir * sprite.facing, 1);
    if (flash > 0) {
      ctx.shadowColor = '#fff';
      ctx.shadowBlur = 12 * flash;
      if (flash > 0.66) ctx.filter = 'brightness(0) invert(1)';
    }
    if (sprite.kind === 'image') {
      const scale = bodyHeight * grow / (sprite.bodyH ?? sprite.h);
      const width = sprite.bodyH ? sprite.w * scale : tier.width * grow;
      ctx.drawImage(img[sprite.src], sprite.anchorX == null ? -width / 2 : -sprite.anchorX * scale,
        -(sprite.anchorY ?? sprite.h) * scale, width, sprite.h * scale);
    } else {
      const frame = Math.floor(age * sprite.fps) % sprite.count;
      frameXY(sprite, frame);
      const scale = bodyHeight / sprite.bodyH * grow;
      ctx.drawImage(img[sprite.src], fr.x, fr.y, sprite.w, sprite.h,
        -sprite.anchorX * scale, -sprite.anchorY * scale, sprite.w * scale, sprite.h * scale);
    }
    ctx.restore();
  }
  if (damage && !damagedSprite) {
    const width = sprite.bodyH && sprite.kind === 'image' ? sprite.w * bodyHeight / sprite.bodyH : tier.width;
    drawDamageCracks(ctx, damage.hitsTaken, tier.hp, e.dir * width * grow, bodyHeight * grow);
  }
  if (tier.bossName) {
    const y = -bodyHeight - 15;
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Georgia, serif';
    outlinedText(ctx, tier.bossName, 0, y - 5, '#ffdeb1');
    ctx.fillStyle = '#261915';
    ctx.fillRect(-49, y, 98, 8);
    ctx.fillStyle = '#dc6b49';
    ctx.fillRect(-47, y + 2, 94 * e.hp / tier.hp, 4);
  }
  ctx.restore();
}

const DAMAGE_CRACKS = [
  [[-.14, -.77], [-.06, -.65], [-.11, -.55], [.04, -.42], [-.01, -.31]],
  [[.23, -.68], [.14, -.56], [.26, -.48], [.17, -.34]],
  [[-.28, -.55], [-.19, -.45], [-.27, -.36], [-.17, -.26]],
];

function drawDamageCracks(ctx, hitsTaken, maxHp, width, height) {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  for (const crack of DAMAGE_CRACKS.slice(0, hitsTaken)) {
    const [[x, y], ...points] = crack;
    ctx.moveTo(x * width, y * height);
    for (const [px, py] of points) ctx.lineTo(px * width, py * height);
  }
  ctx.lineWidth = 3 + hitsTaken / (maxHp - 1);
  ctx.strokeStyle = '#ffc5ad';
  ctx.stroke();
  ctx.lineWidth -= 2;
  ctx.strokeStyle = '#421e2d';
  ctx.stroke();
  ctx.restore();
}

function drawSlime(ctx, e, tier, age, grow, fill) {
  const sq = 1 + Math.sin((e.phase + age) * 7) * 0.08;
  const w = tier.width / sq * grow, h = tier.height * sq * grow;
  const x = 0, y = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.55, 4, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.bezierCurveTo(x - w / 2, y - h * 1.3, x + w / 2, y - h * 1.3, x + w / 2, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = tier.stroke;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.18, y - h * 0.72, w * 0.12, h * 0.1, -0.5, 0, TAU);
  ctx.fill();
  // angry eyes looking where it walks
  const ex = x + e.dir * w * 0.08, ey = y - h * 0.5;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(ex - w * 0.17, ey, 5, 6, 0, 0, TAU);
  ctx.ellipse(ex + w * 0.17, ey, 5, 6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#1a0628';
  ctx.beginPath();
  ctx.arc(ex - w * 0.17 + e.dir * 1.5, ey + 1.5, 2.6, 0, TAU);
  ctx.arc(ex + w * 0.17 + e.dir * 1.5, ey + 1.5, 2.6, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#1a0628';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(ex - w * 0.3, ey - 9);
  ctx.lineTo(ex - w * 0.06, ey - 5);
  ctx.moveTo(ex + w * 0.3, ey - 9);
  ctx.lineTo(ex + w * 0.06, ey - 5);
  ctx.stroke();
}

const RAID_SLIME = { ...ENEMY_TIERS.slime, fill: '#9850bb', stroke: '#492653' };
const CAPTURE_PROGRESS = .32;
const REDUCED_CAPTURE_PROGRESS = .5;
const FAMILY = [
  { x: W / 2 - 68, size: 2 / 3, hair: 'blonde',
    speech: { text: 'No, stop!', phase: 'approach', time: [.06, .98], reducedTime: [0, 1] } },
  { x: W / 2, size: 1 / 2, hair: 'blonde',
    speech: { text: 'Daddy!', phase: 'abduction', time: [0, CAPTURE_PROGRESS], reducedTime: [0, REDUCED_CAPTURE_PROGRESS] } },
  { x: W / 2 + 68, size: 1 / 2, hair: 'black',
    speech: { text: 'Help me!', phase: 'abduction', time: [.34, .65], reducedTime: [REDUCED_CAPTURE_PROGRESS, 1] } },
];
const mix = (a, b, q) => a + (b - a) * q;

function drawIntroSpeech(ctx, speech, x, y, intro, reducedMotion, scale) {
  if (intro.phase !== speech.phase) return;
  const [start, end] = reducedMotion ? speech.reducedTime : speech.time;
  if (intro.progress < start || intro.progress >= end) return;
  const progress = (intro.progress - start) / (end - start);
  const opacity = reducedMotion ? 1 : easeSlide(Math.min(1, progress / .12, (1 - progress) / .12));

  ctx.save();
  ctx.globalAlpha = opacity;
  const fontSize = Math.max(38, 16 / scale);
  ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = ctx.measureText(speech.text).width + 34;
  const height = fontSize + 20;
  const center = Math.max(16 + width / 2, Math.min(x, W - 16 - width / 2));
  const bottom = y - 18 + (1 - opacity) * 12;
  const tail = Math.max(center - width / 2 + 23, Math.min(x, center + width / 2 - 23));

  ctx.fillStyle = '#fff2d0';
  ctx.strokeStyle = '#422619';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tail - 9, bottom - 4);
  ctx.lineTo(x, bottom + 13);
  ctx.lineTo(tail + 9, bottom - 4);
  ctx.stroke();
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(center - width / 2, bottom - height, width, height, 12);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#27160d';
  ctx.fillText(speech.text, center, bottom - height / 2);
  ctx.restore();
}

function drawIntro(ctx, intro, img, reducedMotion, scale) {
  const { phase, progress, elapsed, x, y, dir } = intro;
  const q = reducedMotion ? 1 : easeSlide(progress);
  const moving = introAllowsMovement(intro);
  const equipped = phase === 'exit' || phase === 'depart';
  const bob = (intro.walking || phase === 'approach') && !reducedMotion ? Math.abs(Math.sin(x * .085)) * 3 : 0;
  let fallen = 0;
  let gaze = 0;
  let fear = 0;
  if (phase === 'approach') gaze = -q;
  if (phase === 'fall' || phase === 'abduction' || phase === 'rise') {
    fallen = phase === 'fall' ? q : phase === 'rise' ? 1 - q : 1;
    gaze = phase === 'fall' ? -1 + 2 * q : 1;
    fear = phase === 'fall' ? q : 1;
  }
  if (phase === 'story') { gaze = 1; fear = .55; }

  if (phase === 'family' || phase === 'approach' || phase === 'fall' || phase === 'abduction') {
    let retreat = 0;
    let reach = 0;
    if (phase === 'abduction') {
      retreat = reducedMotion ? (progress < REDUCED_CAPTURE_PROGRESS ? 0 : .4) :
        Math.max(0, (progress - CAPTURE_PROGRESS) / (1 - CAPTURE_PROGRESS));
      reach = reducedMotion ? 1 : easeSlide(Math.min(1, progress / CAPTURE_PROGRESS));
    }
    FAMILY.forEach(({ x: home, size, hair, speech }, i) => {
      const carried = retreat > 0;
      const captiveX = home + retreat * (W + 70 - FAMILY[0].x);
      const lifted = carried ? 4 + (reducedMotion ? 0 : Math.sin(elapsed * 17 + i) * 3) : 0;
      drawBareBot(ctx, img.idle, captiveX, y - lifted, size, hair,
        phase === 'family' ? 0 : -1 + 2 * reach, phase === 'abduction' ? .8 : 0, carried ? .16 : 0);
      if (phase === 'family') return;
      const atImpact = INTRO_IMPACT_X - 52 - i * 55;
      const slimeX = phase === 'approach' ? mix(-42 - i * 55, atImpact, q) :
        phase === 'fall' ? atImpact + q * 24 : mix(atImpact + 24, home + 27, reach) + captiveX - home;
      const lunge = phase === 'fall' && i === 0 && !reducedMotion ? Math.sin(progress * Math.PI) * 16 : 0;
      ctx.save();
      ctx.translate(slimeX, y - lunge);
      drawSlime(ctx, { phase: i * .4, dir: 1 }, RAID_SLIME,
        reducedMotion ? 0 : slimeX / 27, 1, RAID_SLIME.fill);
      ctx.restore();
      drawIntroSpeech(ctx, speech, captiveX, y - lifted - size * 80, intro, reducedMotion, scale);
    });
  }

  if (phase === 'gear') {
    ctx.save();
    ctx.translate(INTRO_GEAR_X, y);
    ctx.fillStyle = '#2a18155c';
    ellipse(ctx, 0, -1, 33, 5);
    drawGroundHelmet(ctx, img.idle);
    drawShield(ctx, 18, -14, .69);
    ctx.restore();
  }
  if (phase === 'exit' && elapsed < .55 && !reducedMotion) {
    const glow = ctx.createRadialGradient(x, y - 50, 8, x, y - 50, 72);
    glow.addColorStop(0, `rgba(255, 222, 130, ${.55 * (1 - elapsed / .55)})`);
    glow.addColorStop(1, '#ffde8200');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 72, y - 122, 144, 144);
  }

  if (equipped) {
    const m = M.idle;
    const k = PLAYER_H / m.bodyH;
    ctx.save();
    ctx.translate(x, y - bob);
    ctx.scale(dir, 1);
    drawShield(ctx, -47, -32);
    ctx.drawImage(img.idle, m.pad, m.pad, m.w, m.h, -m.anchorX * k, -m.anchorY * k, m.w * k, m.h * k);
    ctx.restore();
  } else {
    drawBareBot(ctx, img.idle, x + 17 * fallen, y - bob, 1, null, moving ? dir : gaze, fear, -.99 * fallen);
  }

  if (moving) {
    ctx.save();
    ctx.font = 'bold 23px Georgia, serif';
    ctx.textAlign = equipped ? 'right' : 'center';
    const labelY = y - 109;
    if (equipped) {
      const tipX = W - 16;
      const tailX = tipX - 64;
      const headX = tipX - 26;
      const arrowY = labelY - 8;
      outlinedText(ctx, 'Find your family', tailX - 12, labelY, '#ffe6a6');
      ctx.beginPath();
      ctx.moveTo(tailX, arrowY - 6);
      ctx.lineTo(headX, arrowY - 6);
      ctx.lineTo(headX, arrowY - 19);
      ctx.lineTo(tipX, arrowY);
      ctx.lineTo(headX, arrowY + 19);
      ctx.lineTo(headX, arrowY + 6);
      ctx.lineTo(tailX, arrowY + 6);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    } else {
      outlinedText(ctx, 'Take your gear', INTRO_GEAR_X, labelY, '#ffe6a6');
    }
    ctx.restore();
  }
}

function ellipse(ctx, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, TAU);
  ctx.fill();
}

function drawBareBot(ctx, sheet, x, y, size, hair, gaze, fear, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = '#27171560';
  ellipse(ctx, 0, -1, 35, 6);
  ctx.translate(0, -39 + Math.abs(tilt) * 5);
  ctx.rotate(tilt);
  // The neutral frame has a clean patch of orange below its eyes. Keep
  // that texture inside a round outline and paint the exposed crown.
  ctx.beginPath();
  ctx.ellipse(0, 0, 39, 38, 0, 0, TAU);
  ctx.fillStyle = '#ff620e';
  ctx.fill();
  ctx.strokeStyle = '#793010';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.drawImage(sheet, M.idle.pad + 49, M.idle.pad + 104, 43, 24, -40, -39, 80, 78);
  const shade = ctx.createRadialGradient(-16, -21, 2, -4, -9, 48);
  shade.addColorStop(0, '#ffd591a0');
  shade.addColorStop(.55, '#ff8c3700');
  shade.addColorStop(1, '#7d270973');
  ctx.fillStyle = shade;
  ctx.fillRect(-40, -39, 80, 78);
  ctx.restore();
  if (hair) {
    const blonde = hair === 'blonde';
    ctx.fillStyle = blonde ? '#9f5617' : '#221920';
    if (blonde) ellipse(ctx, -31, -8, 12, 25, .17);
    ellipse(ctx, -4, -29, 35, blonde ? 16 : 13, -.12);
    ctx.fillStyle = blonde ? '#ffcb60' : '#463139';
    ellipse(ctx, -13, -34, 22, 6, -.19);
    ellipse(ctx, 10, -24, 22, 8, .28);
    if (blonde) ellipse(ctx, -30, -14, 7, 20, .17);
  }
  for (const eye of [-10, 11]) {
    ctx.fillStyle = '#251820';
    ellipse(ctx, eye + gaze * 7, -3, 4.5 + fear * 2.3, 9 + fear * 3.4, -.28);
    if (fear > .5) {
      ctx.fillStyle = '#fff4cf';
      ellipse(ctx, eye + gaze * 8 - 1, -7, 1.9, 2.8);
    }
  }
  ctx.restore();
}

function drawGroundHelmet(ctx, sheet) {
  // Clip the helmet from the first idle frame above the face and sword.
  const { pad, w, h } = M.idle;
  ctx.save();
  ctx.translate(-49, -35);
  ctx.scale(.45, .45);
  ctx.beginPath();
  ctx.moveTo(2, 97);
  ctx.bezierCurveTo(0, -18, 143, -24, 143, 91);
  ctx.bezierCurveTo(126, 60, 60, 57, 2, 97);
  ctx.clip();
  ctx.drawImage(sheet, pad, pad, w, h, 0, 0, w, h);
  ctx.restore();
}

function drawShield(ctx, x, y, size = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.rotate(.16);
  ctx.fillStyle = '#8b3e32';
  ellipse(ctx, 0, 0, 15, 24);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#e9af5b';
  ctx.stroke();
  ctx.fillStyle = '#bc7845';
  ellipse(ctx, 0, 0, 6, 7);
  ctx.fillStyle = '#f8ce85';
  ellipse(ctx, -1, -1, 3, 4);
  ctx.restore();
}

function drawCoins(ctx, g, sheet, coins) {
  const m = M.coin;
  const dw = COIN_SIZE, dh = COIN_SIZE * m.h / m.w;
  for (const coin of coins) {
    if (!coin.alive) continue;
    const f = Math.floor(g.time * m.fps + coin.phase * m.count) % m.count;
    frameXY(m, f);
    const bob = Math.sin(g.time * 2.6 + coin.phase * TAU) * 4;
    ctx.drawImage(sheet, fr.x, fr.y, m.w, m.h, coin.x - dw / 2, coin.y - dh / 2 + bob, dw, dh);
  }
}

function drawHearts(ctx, g, sheet, hearts) {
  if (!hearts.length) return;
  const m = M.floatingHeart;
  const dw = HEART_SIZE, dh = dw * m.h / m.w;
  const loop = 2 * (m.idleCount - 1);
  const pulse = Math.floor(g.time * 10) % loop;
  const idleFrame = Math.min(pulse, loop - pulse);
  for (const heart of hearts) {
    const { x, collectedAt, pickupY } = heart;
    const collected = collectedAt != null;
    const f = collected ? m.idleCount + Math.floor((g.time - collectedAt) * m.fps) : idleFrame;
    if (f >= m.count) continue;
    const y = collected ? pickupY : floatingHeartY(heart, g.time);
    ctx.save();
    if (!collected) {
      ctx.globalAlpha = g.lives === MAX_LIVES ? .65 : 1;
      const glow = ctx.createRadialGradient(x, y, 10, x, y, 44);
      glow.addColorStop(0, 'rgba(255, 137, 126, .42)');
      glow.addColorStop(1, 'rgba(255, 137, 126, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 44, y - 44, 88, 88);
    }
    frameXY(m, f);
    ctx.drawImage(sheet, fr.x, fr.y, m.w, m.h, x - dw / 2, y - dh / 2, dw, dh);
    ctx.restore();
  }
}

function drawPlayer(ctx, g, img) {
  const p = g.player;
  if (p.dead) return;
  const warded = abilityEffectRemaining(g, 'ward') > 0;
  if (!warded && p.damageBlink && !g.intro && !g.slide && !g.fade &&
      p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 1) return;
  const attacking = p.attackT < ATTACK.dur;
  const { last, frame } = g.playerIdle;
  const clip = M.idleAnimations[last];
  const magic = g.inventory.has('magic-sword');
  let m = M.idle, sheet = (magic && img.magicIdle) || img.idle;
  let f = playerIsStill(p) && !g.fade && !g.slide ? 0 : Math.floor(g.time * m.fps) % m.count;
  if (attacking) {
    m = M.attack;
    sheet = (magic && img.magicAttack) || img.attack;
    f = Math.min(m.count - 1, Math.floor(p.attackT * m.fps));
  } else if (clip && frame >= 0 && frame < clip.count && img.idleAnimations?.[last]) {
    m = clip;
    sheet = (magic && img[`magicIdle${last}`]) || img.idleAnimations[last];
    f = frame;
  }
  frameXY(m, f);
  const k = PLAYER_H / m.bodyH;
  ctx.save();
  const entering = g.fade?.door && !g.fade.entered;
  const q = entering ? easeSlide(g.fade.walk) : 0;
  const size = 1 - .24 * q;
  ctx.globalAlpha = 1 - q;
  ctx.translate(entering ? p.x + (g.fade.door.x - p.x) * q : p.x, p.y - 12 * q);
  ctx.scale(p.dir * size, size);
  if (abilityEffectRemaining(g, 'dash') > 0 && !g.slide && !g.fade) {
    const trail = ctx.createLinearGradient(-158, 0, 0, 0);
    trail.addColorStop(0, '#31dfed00');
    trail.addColorStop(1, '#a7ffffed');
    ctx.fillStyle = trail;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(-63, -31 - 20 * i, i === 1 ? 94 : 70, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.rotate(Math.min(1, Math.abs(p.vx) / RUN_SPEED) * 0.07);
  if (warded) {
    const glow = ctx.createRadialGradient(0, -53, 20, 0, -53, 74);
    glow.addColorStop(0, '#ffeaaac4');
    glow.addColorStop(.7, '#f7c75884');
    glow.addColorStop(1, '#f7c75800');
    ctx.fillStyle = glow;
    ctx.fillRect(-74, -127, 148, 148);
    ctx.strokeStyle = '#fff2b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -52, 43, 59, 0, 0, TAU);
    ctx.stroke();
  }
  if (g.introDone || g.intro?.phase === 'arrival') drawShield(ctx, -47, -32);
  ctx.drawImage(sheet, fr.x, fr.y, m.w, m.h, -m.anchorX * k, -m.anchorY * k, m.w * k, m.h * k);
  ctx.restore();
  if (attacking) drawSlash(ctx, p, magic);
}

function drawSlash(ctx, p, magic) {
  const t0 = ATTACK.hitFrom - 0.02, t1 = ATTACK.hitTo + 0.05;
  if (p.attackT < t0 || p.attackT > t1) return;
  const q = (p.attackT - t0) / (t1 - t0);
  const head = -1.9 + Math.min(1, q * 1.5) * 2.9; // sweeps from overhead to low front
  const tail = Math.max(-1.9, head - 1.6);
  ctx.save();
  ctx.translate(p.x + p.dir * 10, p.y - 52);
  ctx.scale(p.dir, 1);
  ctx.globalAlpha = 1 - q * q;
  ctx.beginPath();
  ctx.arc(0, 0, 84, tail, head);
  ctx.arc(0, 0, 62, head, tail, true);
  ctx.closePath();
  ctx.fillStyle = magic ? 'rgba(201,248,255,.9)' : 'rgba(255,250,220,0.85)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = magic ? 'rgba(77,204,255,.95)' : 'rgba(255,200,80,0.9)';
  ctx.beginPath();
  ctx.arc(0, 0, 86, tail, head);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, g) {
  for (const pt of g.particles) {
    if (pt.life <= 0) continue;
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    if (pt.shape === 'ice' || pt.shape === 'bone') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.atan2(pt.vy, pt.vx));
      ctx.beginPath();
      if (pt.shape === 'ice') {
        ctx.moveTo(pt.size, 0);
        ctx.lineTo(-pt.size * .5, -pt.size * .48);
        ctx.lineTo(-pt.size * .75, pt.size * .24);
        ctx.closePath();
      } else {
        ctx.roundRect(-pt.size * .8, -pt.size * .35, pt.size * 1.6, pt.size * .7, 1);
      }
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(40,20,0,0.8)';
  for (const t of g.texts) {
    if (t.life <= 0) continue;
    ctx.globalAlpha = Math.min(1, t.life * 2);
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

function outlinedText(ctx, text, x, y, fill) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(30,15,5,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawLostCoins(ctx, sheet, x, y, size, lost, progress) {
  const m = M.coin;
  const count = Math.min(8, lost);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const q = (progress - .4 * i / Math.max(1, count - 1)) / .6;
    if (q < 0 || q >= 1) continue;
    const dx = ((i % 4) - 1.5) * .65 + .35;
    const width = size * (.78 - .22 * q);
    ctx.globalAlpha = Math.min(1, (1 - q) * 2.5);
    frameXY(m, Math.floor(q * m.count + i * 3) % m.count);
    ctx.drawImage(sheet, fr.x, fr.y, m.w, m.h, x + size * dx * q - width / 2,
      y + size * (.7 * q + 1.9 * q * q) - width / 2, width, width);
  }
  ctx.restore();
}

function drawHud(ctx, g, img, view) {
  const { scale, safe, ox, oy } = view;
  // Anchor hearts and coins to the viewport safe area so cutouts cannot cover them.
  const hs = Math.max(32, Math.min(44, 30 * scale));
  const hh = hs * M.heart.h / M.heart.w;
  const x0 = safe.left + Math.max(8, 15 * scale);
  const y0 = safe.top + Math.max(8, 12 * scale);
  const hl = M.heartLose;
  const k = hs / hl.heartW;
  for (let i = 0; i < MAX_LIVES; i++) {
    const x = x0 + i * (hs + 5), y = y0;
    if (i < g.lives || g.state === 'title') {
      const t = (g.time - g.heartGainAt[i]) / .32;
      const pop = t < 1 ? .26 * Math.sin(Math.PI * t) : 0;
      ctx.drawImage(img.heart, x - hs * pop / 2, y - hh * pop / 2, hs * (1 + pop), hh * (1 + pop));
      if (heartIsShielded(g, i) && img.shieldHeart) {
        const { w, h } = M.equipment['shield-heart-icon'];
        const shieldH = hh * .83;
        const shieldW = shieldH * w / h;
        ctx.drawImage(img.shieldHeart, x + (hs - shieldW) / 2, y + (hh - shieldH) / 2, shieldW, shieldH);
      }
      continue;
    }
    // A lost heart plays heart-lose once from frame 0, then its slot stays empty.
    const f = Math.floor(g.heartFx[i] * hl.fps);
    if (f < hl.count) {
      frameXY(hl, f);
      ctx.drawImage(img.heartLose, fr.x, fr.y, hl.w, hl.h, x - hl.heartX * k, y - hl.heartY * k, hl.w * k, hl.h * k);
    }
  }

  // The acquisition story pauses simulation, so pulse on the presentation clock.
  if (g.story?.id === 'armor' && heartIsShielded(g, 0)) {
    const pulse = g.reducedMotion ? 0 : (1 - Math.cos(performance.now() * .005)) / 2;
    ctx.save();
    ctx.translate(x0 + hs / 2, y0 + hh + 5 + pulse * 5);
    ctx.globalAlpha = 1 - .28 * pulse;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(12, 14);
    ctx.lineTo(5, 14);
    ctx.lineTo(5, 30);
    ctx.lineTo(-5, 30);
    ctx.lineTo(-5, 14);
    ctx.lineTo(-12, 14);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#351b0a';
    ctx.stroke();
    ctx.fillStyle = '#ffdf68';
    ctx.fill();
    ctx.restore();
  }

  // Spendable coins, next to the hearts.
  const m = M.coin;
  const coinSize = hs * 0.95;
  const coinX = x0 + MAX_LIVES * (hs + 5) + 8;
  const coinY = y0 + hh / 2;
  const loss = g.coinLossFx;
  let displayCoins = g.coinCount;
  if (loss) {
    const progress = Math.min(1, (g.time - loss.startedAt) / COIN_LOSS_DURATION);
    displayCoins += Math.round(loss.lost * (1 - progress));
    if (!g.reducedMotion) drawLostCoins(ctx, img.coin, coinX + coinSize / 2, coinY, coinSize, loss.lost, progress);
  }
  frameXY(m, g.reducedMotion ? 0 : Math.floor(g.time * m.fps) % m.count);
  ctx.drawImage(img.coin, fr.x, fr.y, m.w, m.h, coinX, coinY - coinSize / 2, coinSize, coinSize);
  ctx.font = `bold ${Math.round(hs * 0.62)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  outlinedText(ctx, String(displayCoins), coinX + coinSize + 5, coinY + 1, '#ffe27a');

  if (g.toast.t < 2.2) {
    const a = Math.min(1, g.toast.t * 5, (2.2 - g.toast.t) * 3);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(Math.max(24, 34 * scale))}px system-ui, sans-serif`;
    outlinedText(ctx, g.toast.text, ox + W * scale / 2, oy + H * scale * 0.24 - (1 - a) * 10, '#ffd84a');
    ctx.globalAlpha = 1;
  }
  ctx.textBaseline = 'alphabetic';
}

function drawJoystick(ctx, joy) {
  ctx.beginPath();
  ctx.arc(joy.cx, joy.cy, joy.r, 0, TAU);
  ctx.fillStyle = joy.id !== -1 ? 'rgba(140,140,140,0.38)' : 'rgba(140,140,140,0.26)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(joy.cx + joy.dx, joy.cy + joy.dy, joy.knobR, 0, TAU);
  ctx.fillStyle = 'rgba(205,205,205,0.6)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke();
}
