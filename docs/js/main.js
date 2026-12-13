import M from './asset-manifest.js';
import { createInput } from './input.js';
import { createGame, startGame, update, easeSlide, W, H } from './game.js';
import { render } from './render.js';
import { unlockAudio } from './audio.js';
import { SCREENS } from './screens.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const titleEl = $('title');
const overEl = $('gameover');
const input = createInput(canvas);
const game = createGame();
const view = { dpr: 1, scale: 1, ox: 0, oy: 0, vw: 0, vh: 0, safe: { top: 0, right: 0, bottom: 0, left: 0 } };
const img = {};
const STEP = 1 / 120; // fixed physics timestep: same behaviour at 60 and 120 Hz
const portrait = matchMedia('(orientation: portrait)');
let ready = false;
let overShownAt = 0;

// One background element per screen definition: a muted looping video with a
// poster fallback. Both are always in the DOM; visibility/position is driven by
// the current screen and the slide transition (translateX in CSS px). The
// poster image is also decoded into `img` so the canvas can paint it when a
// video can't play (e.g. headless Chromium has no H.264).
const bgs = SCREENS.map((sc, i) => {
  const v = document.createElement('video');
  v.src = sc.background.video;
  v.poster = sc.background.poster;
  v.muted = true;
  v.loop = true;
  v.autoplay = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.setAttribute('aria-hidden', 'true');
  v.className = 'bg-video';
  v.id = `bg${i}`;
  document.body.insertBefore(v, canvas);
  return { video: v, poster: null, playable: false, failed: false };
});

// Full-viewport "side bar" backdrop: one cover-scaled, blurred, darkened copy of
// each screen's poster, sitting behind everything. On wide screens the 16:9
// background videos can't cover the extra width; the blurred backdrop fills it
// so there are no dark bars. CSS (object-fit: cover + filter) does the work.
const backdrops = SCREENS.map((sc, i) => {
  const el = document.createElement('img');
  el.src = sc.background.poster;
  el.className = 'bg-backdrop';
  el.id = `backdrop${i}`;
  el.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(el, bgs[0].video);
  return el;
});

function setVideoStyle(v, x) {
  Object.assign(v.style, {
    left: '0px', top: `${view.oy}px`,
    width: `${W * view.scale}px`, height: `${H * view.scale}px`,
    transform: `translateX(${x}px)`,
  });
}

// Measure the OS safe-area insets (camera cutout / rounded corners) via a
// hidden probe element; env() resolves to 0 where there is no safe area.
function readSafeInsets() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;' +
    'box-sizing:content-box;width:0;height:0;' +
    'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) ' +
    'env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const safe = {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
  probe.remove();
  return safe;
}

function resize() {
  const vw = innerWidth, vh = innerHeight;
  view.dpr = Math.min(2, devicePixelRatio || 1);
  view.vw = vw;
  view.vh = vh;
  view.scale = Math.min(vw / W, vh / H);
  view.ox = (vw - W * view.scale) / 2;
  view.oy = (vh - H * view.scale) / 2;
  view.safe = readSafeInsets();
  canvas.width = Math.round(vw * view.dpr);
  canvas.height = Math.round(vh * view.dpr);
  for (const b of bgs) setVideoStyle(b.video, view.ox);
  input.layout(vw, vh, view.safe);
}
addEventListener('resize', resize);
addEventListener('orientationchange', resize);
addEventListener('fullscreenchange', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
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

function videoReady(v) {
  // Don't block forever if the browser refuses to preload video (e.g. data saver).
  return new Promise((resolve) => {
    if (v.readyState >= 2) return resolve();
    v.addEventListener('loadeddata', resolve, { once: true });
    v.addEventListener('error', resolve, { once: true });
    setTimeout(resolve, 5000);
  });
}

async function preload() {
  const jobs = [
    ['idle', M.idle.src], ['attack', M.attack.src], ['star', M.star.src],
    ['heart', M.heart.src], ['heartLose', M.heartLose.src],
  ];
  let done = 0;
  const total = jobs.length + bgs.length;
  const tick = () => { $('pct').textContent = `${Math.round((++done / total) * 100)}%`; };
  await Promise.all([
    ...jobs.map(([key, src]) => loadImage(src).then((im) => { img[key] = im; tick(); })),
    // All screen backgrounds (video + poster) are preloaded up front, so the
    // slide transition never stutters and the poster is ready as a fallback.
    ...bgs.map(async (b, i) => {
      b.poster = await loadImage(SCREENS[i].background.poster).catch(() => null);
      img[`bgPoster${i}`] = b.poster;
      await videoReady(b.video);
      b.playable = b.video.readyState >= 2 && !!b.video.videoWidth;
      b.failed = !b.playable;
      tick();
    }),
  ]);
  ready = true;
  syncBackgrounds(); // show screen 1's background before the first frame
  $('loading').hidden = true;
  $('tap-start').hidden = false;
}

function playVideo(v) {
  const p = v.play();
  if (p && p.catch) p.catch(() => { /* poster stays visible */ });
}

// Show only the current screen's background (and, mid-slide, the incoming one
// sliding in from the right). Videos are paused when off-screen to save CPU;
// both are frame-locked during a slide so the shared edge keeps matching.
function syncBackgrounds() {
  const cur = game.screenIndex;
  const sliding = !!game.slide;
  // Full-viewport backdrop: show only the current screen's copy (mid-slide,
  // crossfade between the two so there is no visible pop).
  for (let i = 0; i < backdrops.length; i++) {
    const vis = i === cur || (sliding && i === cur - 1);
    backdrops[i].style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) continue;
    if (sliding) {
      const q = easeSlide(Math.min(1, game.slide.t / game.slide.dur));
      backdrops[i].style.opacity = String(i === cur ? q : 1 - q);
    } else {
      backdrops[i].style.opacity = '1';
    }
  }
  const off = sliding ? -view.ox : 0; // world x=0 sits at screen x=ox when not sliding
  for (let i = 0; i < bgs.length; i++) {
    const b = bgs[i];
    const visible = i === cur || (sliding && i === cur - 1);
    if (!visible) {
      if (!b.video.paused) b.video.pause();
      b.video.style.visibility = 'hidden';
      continue;
    }
    b.video.style.visibility = 'visible';
    if (b.playable && b.video.paused) playVideo(b.video);
  }
  if (sliding) {
    // q: 0 -> 1 eased slide progress; both screens form one strip that moves
    // left. Outgoing screen sits at its old place minus shift; incoming screen
    // starts just off the right edge and slides to the origin.
    const q = easeSlide(Math.min(1, game.slide.t / game.slide.dur));
    const shift = q * W * view.scale; // px the strip moves left
    setVideoStyle(bgs[cur - 1].video, view.ox - shift);
    setVideoStyle(bgs[cur].video, view.ox + W * view.scale - shift);
    const a = bgs[cur - 1].video, b = bgs[cur].video;
    if (a.playable && b.playable) {
      // Keep the two loops frame-locked: match the incoming video's currentTime
      // to the outgoing one's (mod the loop length) while it slides in.
      if (Math.abs(a.currentTime - b.currentTime) > 0.15) b.currentTime = a.currentTime % (b.duration || a.duration || 1);
      if (b.paused) playVideo(b);
    }
  } else {
    setVideoStyle(bgs[cur].video, view.ox);
  }
}

// --- Fullscreen on first user gesture (when not installed as a PWA) ---
// If the page isn't already displayed fullscreen/standalone, request element
// fullscreen + landscape lock on the first pointerdown/touchend. Feature-
// detected, errors swallowed, and cheap enough that a later tap can re-request
// if the document left fullscreen unexpectedly (at most once per tap).
function tryFullscreen() {
  if (matchMedia('(display-mode: fullscreen)').matches) return;
  if (matchMedia('(display-mode: standalone)').matches) return;
  const el = document.documentElement;
  const rf = el.requestFullscreen || el.webkitRequestFullscreen;
  if (rf) {
    try {
      const p = rf.call(el, { navigationUI: 'hide' });
      if (p && p.catch) p.catch(() => {});
    } catch { /* ignore */ }
  }
  try {
    const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape');
    if (p && p.catch) p.catch(() => {});
  } catch { /* ignore */ }
}
let lastFsTap = 0;
// The game's own start/restart taps (pointerdown on an overlay) call
// e.preventDefault(), which suppresses the capture-phase pointerdown here, so
// the first fullscreen request comes from the "Tap to start" click instead —
// still a user gesture, still on the same tap that starts the game.
document.addEventListener('pointerdown', () => {
  const now = performance.now();
  if (now - lastFsTap < 100) return; // at most once per tap/gesture
  lastFsTap = now;
  tryFullscreen();
}, { capture: true });
document.addEventListener('touchend', () => {
  const now = performance.now();
  if (now - lastFsTap < 100) return;
  lastFsTap = now;
  tryFullscreen();
}, { capture: true, passive: true });
document.addEventListener('click', () => {
  const now = performance.now();
  if (now - lastFsTap < 100) return;
  lastFsTap = now;
  tryFullscreen();
}, { capture: true });

// Register the service worker (offline support) with a relative URL so it works
// under both the GitHub Pages sub-path and a Netlify preview root. Failures are
// ignored (e.g. plain-http origins where SWs are unavailable). updateViaCache:
// 'none' makes the browser always re-fetch sw.js (never serving it from the
// HTTP cache), and registration.update() on load checks for a new worker now,
// so installed apps pick up a new sw.js as soon as it is deployed.
addEventListener('load', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
});

titleEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!ready) return;
  unlockAudio();
  for (const b of bgs) if (b.playable) playVideo(b.video);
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
  startGame(game); // resets to screen 1 with fresh state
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
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !ready) return;
  for (const b of bgs) if (b.playable && b.video.style.visibility !== 'hidden') playVideo(b.video);
});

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
  if (ready) {
    syncBackgrounds();
    render(ctx, game, img, view, input.state);
  }
}
requestAnimationFrame(frame);

// Small debug/test hook (used by the smoke test).
window.romanBot = { game, view, input: input.state, screens: SCREENS };

preload().catch((err) => {
  $('pct').textContent = 'failed to load, please refresh';
  console.error(err);
});