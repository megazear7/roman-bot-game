import M from './asset-manifest.js';
import { createInput } from './input.js';
import { createGame, startGame, update, W, H } from './game.js';
import { render } from './render.js';
import { unlockAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const video = $('bg');
const titleEl = $('title');
const overEl = $('gameover');
const input = createInput(canvas);
const game = createGame();
const view = { dpr: 1, scale: 1, ox: 0, oy: 0, vw: 0, vh: 0 };
const img = {};
const STEP = 1 / 120; // fixed physics timestep: same behaviour at 60 and 120 Hz
const portrait = matchMedia('(orientation: portrait)');
let ready = false;
let overShownAt = 0;

function resize() {
  const vw = innerWidth, vh = innerHeight;
  view.dpr = Math.min(2, devicePixelRatio || 1);
  view.vw = vw;
  view.vh = vh;
  view.scale = Math.min(vw / W, vh / H);
  view.ox = (vw - W * view.scale) / 2;
  view.oy = (vh - H * view.scale) / 2;
  canvas.width = Math.round(vw * view.dpr);
  canvas.height = Math.round(vh * view.dpr);
  Object.assign(video.style, {
    left: `${view.ox}px`, top: `${view.oy}px`,
    width: `${W * view.scale}px`, height: `${H * view.scale}px`,
  });
  input.layout(vw, vh);
}
addEventListener('resize', resize);
portrait.addEventListener('change', resize);
resize();

const paused = () => portrait.matches || document.hidden;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => resolve(im));
    im.onerror = () => reject(new Error(`Failed to load ${src}`));
    im.src = src;
  });
}

function videoReady() {
  // Don't block forever if the browser refuses to preload video (e.g. data saver).
  return new Promise((resolve) => {
    if (video.readyState >= 2) return resolve();
    video.addEventListener('loadeddata', resolve, { once: true });
    video.addEventListener('error', resolve, { once: true });
    setTimeout(resolve, 5000);
  });
}

async function preload() {
  const jobs = [
    ['idle', M.idle.src], ['attack', M.attack.src], ['star', M.star.src],
    ['heart', M.heart.full], ['heartEmpty', M.heart.empty], ['bg', M.background.poster],
  ];
  let done = 0;
  const total = jobs.length + 1;
  const tick = () => { $('pct').textContent = `${Math.round((++done / total) * 100)}%`; };
  await Promise.all([
    ...jobs.map(([key, src]) => loadImage(src).then((im) => { img[key] = im; tick(); })),
    videoReady().then(tick),
  ]);
  ready = true;
  $('loading').hidden = true;
  $('tap-start').hidden = false;
}

function playVideo() {
  const p = video.play();
  if (p && p.catch) p.catch(() => { /* poster image stays visible */ });
}

titleEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!ready) return;
  unlockAudio();
  playVideo();
  titleEl.hidden = true;
  input.reset();
  input.state.enabled = true;
  startGame(game);
});

overEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (performance.now() - overShownAt < 700) return; // avoid instant restart from a frantic tap
  unlockAudio();
  overEl.hidden = true;
  input.reset();
  input.state.enabled = true;
  startGame(game);
});

game.onGameOver = (g) => {
  input.state.enabled = false;
  input.reset();
  $('go-score').textContent = g.score;
  $('go-stars').textContent = g.starCount;
  $('go-best').textContent = g.best;
  overShownAt = performance.now();
  overEl.hidden = false;
};

for (const ev of ['contextmenu', 'selectstart', 'dblclick', 'gesturestart']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ready) playVideo(); });

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (paused()) { acc = 0; return; }
  acc += dt;
  while (acc >= STEP) {
    input.poll();
    update(game, STEP, input.state);
    acc -= STEP;
  }
  if (ready) render(ctx, game, img, view, input.state);
}
requestAnimationFrame(frame);

// Small debug/test hook (used by the smoke test).
window.romanBot = { game, view, input: input.state };

preload().catch((err) => {
  $('pct').textContent = 'failed to load, please refresh';
  console.error(err);
});
