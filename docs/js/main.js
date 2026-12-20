import M from './asset-manifest.js';
import { createInput } from './input.js';
import { abilityEffectRemaining, activeAbility, canActivateAbility, acceptPassage, beginIntro, bookCoastalPassage,
  coastalDestinations, buyAbility, buyService, canBuyAbility, canBuyArrow, canBuyHealing, canBuyRepair, cancelGameplayInput,
  cancelPlayerIdle, captureProgress, checkpointOffer, returnToCheckpoint, closeInteraction, createGame, dismissStory, progressScreen,
  readLegacyProgress, reopenStory, replayableStory, restoreProgress, skipIntro, slotAbility, slottedAbilityAt, startGame, update,
  MAX_LIVES, W, H } from './game.js';
import { INTRO_BACKGROUND_SCREEN, introAllowsMovement, introSceneVisible } from './intro.js';
import { drawStoryIllustration, render } from './render.js';
import { unlockAudio, resumeAudio, setAudioPaused, setTitleMusic, setVolume } from './audio.js';
import { createSaveStore } from './saves.js';
import { createMenu } from './menu.js';
import { createStoryDialog, journalEntries } from './story.js';
import { createInventoryDialog, createTradeDialog } from './inventory.js';
import { ABILITIES, ITEMS } from './items.js';
import { STEP } from './world.js';
import { CHILD_SPRITES, LEVELS, SCREENS, screenAt } from './screens.js';
import { ENEMY_TIERS, enemySpawn } from './enemy-tiers.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const overEl = $('gameover');
const menuEl = $('menu');
const menuToggle = $('menu-toggle');
const inventoryToggle = $('inventory-toggle');
const abilityButtons = [$('ability-slot'), $('ability-slot-2')];
const abilityControls = abilityButtons.map(button => ({
  button, icon: button.querySelector('img'), ring: button.querySelector('.ability-ring'),
  status: button.querySelector('.ability-status'),
}));
const introSkip = $('intro-skip');
// The local launcher supplies its own game document and asks for a disposable
// runtime. The published entry point has neither this query nor that launcher.
const localPlaytest = window.parent !== window &&
  ['localhost', '127.0.0.1'].includes(location.hostname) &&
  new URL(import.meta.url).searchParams.has('local-playtest');
let localPaused = false;
// Keep the live objects (including in-flight combat and travel) paused in
// memory. No serialization or restoring from a possibly older autosave.
const campaign = createGame({ legacy: false, disposable: localPlaytest });
let game = campaign;
let suspendedId, currentScenario;
const normalMenu = menuToggle.cloneNode(true);
const startScreen = game.screen;
let storage;
if (!localPlaytest) {
  try { storage = window.localStorage; } catch { /* allow a session without device storage */ }
}
const saves = createSaveStore(storage);
let activeId = null;
let mainBackdrop = true;
let volume = 1;
try {
  const saved = storage?.getItem('romanBot.volume');
  if (saved?.trim() && Number(saved) >= 0 && Number(saved) <= 1) volume = Number(saved);
  else if (storage?.getItem('romanBot.muted') === 'true') volume = 0;
} catch { /* use the default */ }
setVolume(volume);
setAudioPaused(true);
canvas.hidden = true;
const view = { dpr: 1, scale: 1, ox: 0, oy: 0, vw: 0, vh: 0, safe: { top: 0, right: 0, bottom: 0, left: 0 } };
const input = createInput(canvas, game, view, abilityButtons);
const img = {};
const portrait = matchMedia('(orientation: portrait)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const storyArt = $('story-art');
const storyArtContext = storyArt.getContext('2d');
let illustration, illustrationStart;
let ready = false;
let overShownAt = 0;

// Both media types share the same strip. Only videos have playback state.
const backgroundScreens = [...SCREENS, INTRO_BACKGROUND_SCREEN];
const bgs = backgroundScreens.map(({ background }, i) => {
  const el = document.createElement(background.video ? 'video' : 'img');
  if (background.video) {
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    el.preload = 'auto';
  }
  el.setAttribute('aria-hidden', 'true');
  el.className = 'bg-video';
  el.id = `bg${i}`;
  document.body.insertBefore(el, canvas);
  return el;
});

// Full-viewport "side bar" backdrop: one cover-scaled, blurred, darkened copy of
// each screen's poster, sitting behind everything. On wide screens the 16:9
// background videos can't cover the extra width; the blurred backdrop fills it
// so there are no dark bars. CSS (object-fit: cover + filter) does the work.
const backdrops = backgroundScreens.map((sc, i) => {
  const el = document.createElement('img');
  el.className = 'bg-backdrop';
  if (sc.background.mirrored) el.style.transform = 'scale(-1.1, 1.1)';
  el.id = `backdrop${i}`;
  el.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(el, bgs[0]);
  return el;
});

let backgroundsDirty = true;
let visibleScreen;
let contextLost = false;
const paused = () => portrait.matches || document.hidden || contextLost;
const menuOpen = () => !menuEl.hidden;
const storyDialog = createStoryDialog({
  ready: () => !paused(),
  reducedMotion,
  pause() { syncControls(); pauseMedia(); },
  dismiss: skip => skip && game.intro ? skipIntro(game) : dismissStory(game),
  reopen: () => ready && !overlayOpen() && reopenStory(game),
  reread: chapter => journalEntries(game.storiesSeen).filter(story => story.chapter === chapter).reverse(),
  illustrate(kind) {
    illustration = kind;
    illustrationStart = undefined;
    storyArt.hidden = !kind;
    if (kind) {
      storyArtContext?.clearRect(0, 0, storyArt.width, storyArt.height);
      loadChildren().catch(() => { /* keep the parchment readable if artwork fails */ });
      if (kind === 'meal') loadVillaSupper();
    }
  },
  resume: resumePlay,
});
const storyOpen = storyDialog.isOpen;
const canOpenInventory = () => ready && !paused() && !localPaused && !overlayOpen() &&
  game.state === 'playing' && !game.intro && !game.story && !game.voyage && !game.capture;
const inventory = createInventoryDialog({
  canOpen: canOpenInventory,
  playtest: localPlaytest ? undefined : unlockPicker,
  items: () => game.inventory,
  reducedMotion,
  pause() { syncControls(); pauseMedia(); },
  resume: resumePlay,
});
const inventoryOpen = inventory.isOpen;
const trade = createTradeDialog({
  reducedMotion,
  pause() { syncControls(); pauseMedia(); },
  resume: resumePlay,
  actions: {
    coins: () => game.coinCount,
    canHeal: () => canBuyHealing(game),
    arrows: () => game.arrows,
    canBuyArrow: () => canBuyArrow(game),
    canRepair: () => canBuyRepair(game),
    buy: service => buyService(game, service),
    canBuyAbility: id => canBuyAbility(game, id),
    ownsAbility: id => game.ownedAbilities.has(id),
    buyAbility: id => buyAbility(game, id),
    accept: () => acceptPassage(game),
    destinations: () => coastalDestinations(game),
    sail: destination => bookCoastalPassage(game, destination),
    dismiss: () => closeInteraction(game),
  },
});
// No scenario data, menu or debug globals on a normal startup.
let picker, unlocking = false;
const pickerOpen = () => unlocking || !!picker?.isOpen();
async function unlockPicker() {
  unlocking = true;
  try {
    if (!picker) {
      const { createPicker } = await import('./playtest-picker.js');
      picker = createPicker({
        pause: pauseForPicker, resume: resumePlay, prepare: prepareScenario, start: startScenario, reducedMotion,
      });
    }
    unlocking = false;
    await picker.open(currentScenario);
  } catch (err) {
    unlocking = false;
    console.error(err);
    game.toast = { text: 'Playtest unavailable. Check your connection.', t: 0 };
    resumePlay();
  }
}
const overlayOpen = () => pickerOpen() || menuOpen() || storyOpen() || inventoryOpen() || trade.isOpen();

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
  const width = Math.round(vw * view.dpr), height = Math.round(vh * view.dpr);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  for (const [i, v] of bgs.entries()) {
    // The first 24 source pixels overlap the previous painting. Display
    // them once, keeping the remaining art in the 1024-unit world rect.
    const { overlap = 0, mirrored } = backgroundScreens[i].background;
    const extra = W * view.scale * overlap / (960 - overlap);
    Object.assign(v.style, {
      // After mirroring, the cropped strip sits beyond the right edge.
      left: `${mirrored ? 0 : -extra}px`, top: `${view.oy}px`,
      clipPath: extra ? `inset(0 0 0 ${extra}px)` : 'none',
      width: `${W * view.scale + extra}px`, height: `${H * view.scale}px`,
    });
  }
  backgroundsDirty = true;
  input.layout(vw, vh, view.safe);
}
addEventListener('resize', resize);
addEventListener('orientationchange', resize);
addEventListener('fullscreenchange', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
portrait.addEventListener('change', resize);
resize();

// Sprites are static sheets. Retain one loaded image per sheet for the whole run.
function loadImage(src, priority = 'auto') {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.fetchPriority = priority;
    im.onload = async () => {
      try { await im.decode(); } catch { /* drawImage can decode a loaded sheet */ }
      if (im.complete && im.naturalWidth && im.naturalHeight) resolve(im);
      else reject(new Error(`Invalid sprite sheet: ${src}`));
    };
    im.onerror = () => reject(new Error(`Failed to load ${src}`));
    im.src = src;
  });
}

// Doors and enemies share their sprites across levels.
const screenSprites = new Map();
function loadScreenSprite(key, src) {
  if (!screenSprites.has(key)) {
    const job = loadImage(src).then(im => { img[key] = im; }).catch(err => {
      screenSprites.delete(key);
      throw err;
    });
    screenSprites.set(key, job);
  }
  return screenSprites.get(key);
}

function loadChildren() {
  return Promise.all(CHILD_SPRITES.map(key => loadScreenSprite(key, M.equipment[key].src)));
}

function loadVillaSupper() {
  return loadScreenSprite('villa-supper', M.equipment['villa-supper'].src)
    .catch(() => { /* keep the villa and cinematic playable if the prop fails to load */ });
}

// Decode the full-size still or video poster before revealing a new
// screen. An unsupported or slow video never blocks play.
const loading = new Map();
const decoded = new Set();
function loadBackground(screen) {
  if (loading.has(screen)) return loading.get(screen);
  const i = backgroundScreens.indexOf(screen);
  const { poster, video, image } = screen.background;
  const media = bgs[i], backdrop = backdrops[i];
  backdrop.src = poster || image;
  if (video) media.poster = poster;
  media.src = video || image;
  const images = video ? [backdrop] : [backdrop, media];
  const enemyTiers = new Set(screen.enemies.lanes.map(entry => ENEMY_TIERS[enemySpawn(entry).tier]));
  const enemySheets = [...enemyTiers].map(tier => tier.sprite.src).filter(Boolean);
  const damageSheets = [...enemyTiers].flatMap(tier => tier.damageSprites ?? [])
    .filter(Boolean).map(sprite => sprite.src);
  if (screen.items?.some(item => item.id === 'magic-sword')) loadMagicBlade();
  const job = Promise.all([
    ...images.map(el => el.decode()),
    ...screen.doors.filter(door => !door.embedded).map(({ kind }) => loadScreenSprite(kind, M.doors[kind].src)),
    ...(screen.items ?? []).filter(({ id }) => ITEMS[id].sprite)
      .map(({ id }) => loadScreenSprite(id, ITEMS[id].sprite.src)),
    ...(screen.port ? [loadScreenSprite('sign', M.doors.sign.src)] : []),
    ...(screen.villagers ? [loadScreenSprite('pict-villager', M.equipment['pict-villager'].src)] : []),
    ...(screen.port?.port === 'north-coast' ? [loadScreenSprite('coastal-ship', M.equipment['coastal-ship'].src)] : []),
    ...(screen.soldiers ? [loadScreenSprite('roman-soldier', M.equipment['roman-soldier'].src)] : []),
    ...(screen.capture ? [loadScreenSprite(screen.capture.sprite.src, screen.capture.sprite.src)] : []),
    ...(screen.children || screen.meal ? [loadChildren().catch(() => { /* the story can retry the artwork */ })] : []),
    ...(screen.meal ? [loadVillaSupper()] : []),
    ...enemySheets.map(src => loadScreenSprite(src, src)),
    ...damageSheets.map(src => loadScreenSprite(src, src).catch(() => { /* draw the crack overlay */ })),
  ]).then(() => {
    decoded.add(screen);
  }).catch(err => {
    // Retry interrupted downloads without exposing a blank slide or fade.
    loading.delete(screen);
    if (!ready) throw err;
    setTimeout(() => loadBackground(screen), 1200);
  });
  loading.set(screen, job);
  return job;
}

game.isScreenReady = screen => decoded.has(screen);
game.prepareLevel = (level, index) => {
  loadBackground(screenAt(level, index));
  level.screens.forEach((_, i) => { if (i !== index) loadBackground(screenAt(level, i)); });
};

function loadMagicBlade() {
  if (img.magicBladeRequested) return;
  img.magicBladeRequested = true;
  const { idle, attack, idleAnimations } = M.magicBlade;
  Promise.all([
    loadScreenSprite('magicIdle', idle),
    loadScreenSprite('magicAttack', attack),
    ...idleAnimations.map((src, index) => loadScreenSprite(`magicIdle${index}`, src)),
  ]).catch(() => { img.magicBladeRequested = false; });
}

async function preload() {
  const jobs = [
    ['idle', M.idle.src], ['attack', M.attack.src], ['coin', M.coin.src],
    ['heart', M.heart.src], ['heartLose', M.heartLose.src], ['floatingHeart', M.floatingHeart.src],
    ['shieldHeart', M.equipment['shield-heart-icon'].src],
  ];
  let done = 0;
  const total = jobs.length + 1;
  const tick = () => { $('pct').textContent = `${Math.round((++done / total) * 100)}%`; };
  await Promise.all([
    ...jobs.map(([key, src]) => loadImage(src).then((im) => { img[key] = im; tick(); })),
    loadBackground(startScreen).then(tick),
  ]);
  ready = true;
  syncBackgrounds(); // show the starting screen's background before the first frame
  if (!localPlaytest) {
    saves.migrate(readLegacyProgress(storage));
    menu.showMain();
    setTitleMusic(true);
  }
  setAudioPaused(paused());
  game.prepareLevel(game.level, game.screenIndex);
  Promise.all(M.idleAnimations.map(({ src }) => loadImage(src, 'low'))).then(sheets => {
    img.idleAnimations = sheets;
    campaign.playerIdle.ready = game.playerIdle.ready = true;
  }).catch(() => { /* keep using the standing sprite if optional art fails */ });
}

async function playVideo(v) {
  if (!(v instanceof HTMLVideoElement) || v.error || !v.paused || paused() || localPaused || overlayOpen()) return;
  try { await v.play(); } catch { /* leave the poster visible */ }
}

// Align once when the incoming video appears. Repeated seeks during a slide
// would compete with playback on devices with limited decode capacity.
game.onSlideStart = ({ screen, slide }) => {
  const from = bgs[backgroundScreens.indexOf(slide.out.screen)], to = bgs[backgroundScreens.indexOf(screen)];
  if (from.readyState >= 2 && to.readyState >= 2 && to.duration > 0) {
    try { to.currentTime = from.currentTime % to.duration; } catch { /* not seekable */ }
  }
};

function backgroundScreen() {
  if (mainBackdrop) return startScreen;
  return introSceneVisible(game.intro) ? INTRO_BACKGROUND_SCREEN : game.screen;
}

function syncBackgrounds() {
  visibleScreen = backgroundScreen();
  const slide = mainBackdrop ? null : game.slide;
  const q = slide?.progress ?? 1;
  for (let i = 0; i < bgs.length; i++) {
    const v = bgs[i], backdrop = backdrops[i];
    const current = backgroundScreens[i] === visibleScreen;
    const visible = current || backgroundScreens[i] === slide?.out.screen;
    const visibility = visible ? 'visible' : 'hidden';
    if (v.style.visibility !== visibility) {
      backdrop.style.visibility = v.style.visibility = visibility;
      if (visible) playVideo(v);
      else v.pause?.();
    }
    if (!visible) continue;
    backdrop.style.opacity = String(current ? q : 1 - q);
    const x = view.ox + (current ? 1 - q : -q) * (slide?.dir ?? 1) * W * view.scale;
    const flip = backgroundScreens[i].background.mirrored ? ' scaleX(-1)' : '';
    v.style.transform = `translateX(${x}px)${flip}`;
  }
  backgroundsDirty = !!slide; // one final pass after landing
}

// --- Fullscreen on first user gesture (when not installed as a PWA) ---
// If the page isn't already displayed fullscreen/standalone, request element
// fullscreen + landscape lock on the first mouse press or touch release. Feature-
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
// Touch activation is available on release. Resume audio before fullscreen
// consumes the activation, and retry even if a previous gesture was denied.
function onGesture() {
  if (!ready) return;
  unlockAudio();
  if (!localPlaytest && !document.fullscreenElement && !document.webkitFullscreenElement) tryFullscreen();
}
const fullscreenOnClick = target => target.closest?.(
  '#menu button, #story button, #inventory button, #trade-dialog button, #intro-skip, #inventory-toggle, #story-reopen',
);
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest?.('.ability-control')) { if (ready) unlockAudio(); return; }
  if (e.pointerType === 'mouse' && !overlayOpen() && !fullscreenOnClick(e.target)) onGesture();
  else if (ready) unlockAudio();
}, true);
document.addEventListener('pointerup', (e) => {
  if (e.target.closest?.('.ability-control')) return;
  if (e.pointerType !== 'mouse' && !overlayOpen() && !fullscreenOnClick(e.target)) onGesture();
}, true);
document.addEventListener('click', (e) => {
  // Let an overlay button receive its click before a fullscreen resize can move it.
  if (fullscreenOnClick(e.target)) onGesture();
}, true);
document.addEventListener('keydown', (e) => {
  if (ready && !e.repeat) unlockAudio();
});

// A new worker may claim the page, but the current game keeps its loaded
// modules and sheets until the next natural navigation.
let registration;
let lastCheck = -Infinity;
async function checkForUpdate() {
  if (localPlaytest || !('serviceWorker' in navigator) || performance.now() - lastCheck < 60000) return;
  lastCheck = performance.now();
  try {
    registration ??= await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    await registration.update();
  } catch { registration = null; /* retry on the next foreground check */ }
}
addEventListener('load', checkForUpdate);

function autosave() {
  if (game.inventory.has('magic-sword')) loadMagicBlade();
  if (game.disposable || pickerOpen() || inventory.isUnlocking() || activeId === null) return false;
  return saves.update(activeId, captureProgress(game)) && saves.persistent;
}
game.onProgress = autosave;

function syncStoryControl() {
  storyDialog.syncReopen(ready && !paused() && !localPaused && !overlayOpen() && !!replayableStory(game));
}

function syncAbilityControl() {
  const hidden = !ready || paused() || localPaused || mainBackdrop || overlayOpen() || !!game.story ||
    game.state !== 'playing' || game.player.dead || !!game.intro || !!game.voyage || !!game.capture;
  const active = activeAbility(game);
  abilityControls.forEach(({ button, icon, ring, status }, slot) => {
    const id = slottedAbilityAt(game, slot);
    const ability = ABILITIES[id];
    button.hidden = hidden || !ability;
    if (button.hidden) return;
    const remaining = abilityEffectRemaining(game, id);
    const recharge = game.abilityTimers[id];
    const enabled = canActivateAbility(game, slot);
    const fullHealth = id === 'draught' && game.lives === MAX_LIVES;
    const state = remaining ? 'active' : recharge ? 'recharge' : enabled ? 'ready' : 'blocked';
    const empty = id === 'bow' && !game.arrows;
    const value = id === 'bow' ? String(game.arrows) : fullHealth && !recharge ? 'Full' : '';
    const detail = remaining ? `Active for ${Math.ceil(remaining)} seconds` :
      empty ? 'Empty quiver. Buy arrows at a shop' : recharge ? `Recharging, ${Math.ceil(recharge)} seconds left` :
      fullHealth ? 'Full health' : active ? `${ABILITIES[active].name} active` : 'Hold to activate';
    const ammo = id === 'bow' ? ` ${game.arrows} ${game.arrows === 1 ? 'arrow' : 'arrows'}.` : '';
    const label = `Slot ${slot + 1}: ${ability.name}.${ammo} ${detail}`;
    const fill = remaining ? remaining / ability.duration : recharge ? 1 - recharge / ability.recharge : Number(enabled);
    ring.style.setProperty('--ready-fill', `${fill * 100}%`);
    if (status.textContent !== value) status.textContent = value;
    if (button.dataset.state !== state) button.dataset.state = state;
    if (button.getAttribute('aria-label') !== label) {
      button.setAttribute('aria-label', label);
      button.title = remaining || recharge ? ability.name : label;
    }
    if (button.getAttribute('aria-disabled') !== String(!enabled)) {
      button.setAttribute('aria-disabled', String(!enabled));
    }
    if (icon.getAttribute('src') !== ability.icon.src) icon.src = ability.icon.src;
    const holding = game.abilityHold?.press && (game.abilityHold.press.slot ?? 0) === slot;
    ring.style.setProperty('--hold-fill', `${holding ? game.abilityProgress * 100 : 0}%`);
  });
}

function syncControls() {
  const blocked = localPaused || overlayOpen() || !!game.story;
  const enabled = !blocked && game.state === 'playing' && !game.voyage && !game.capture &&
    (!game.intro || introAllowsMovement(game.intro));
  if (input.state.enabled !== enabled) input.reset();
  input.state.enabled = enabled;
  canvas.inert = overEl.inert = blocked;
  menuToggle.hidden = blocked;
  inventoryToggle.hidden = blocked || game.state !== 'playing' || !!game.intro || !!game.voyage || !!game.capture;
  introSkip.hidden = blocked || !game.intro;
  syncStoryControl();
  syncAbilityControl();
}

introSkip.addEventListener('click', () => {
  if (paused() || menuOpen() || !skipIntro(game)) return;
  syncControls();
  canvas.focus({ preventScroll: true });
});

function pauseForMenu() {
  autosave();
  input.state.enabled = false;
  pauseMedia();
  canvas.inert = overEl.inert = true;
  menuToggle.hidden = inventoryToggle.hidden = true;
  for (const button of abilityButtons) button.hidden = true;
  introSkip.hidden = true;
  storyDialog.syncReopen(false);
}

function resumePlay() {
  syncControls();
  canvas.focus({ preventScroll: true });
  restoreMedia();
}

function returnToMain() {
  activeId = null;
  mainBackdrop = true;
  setTitleMusic(true);
  setAudioPaused(paused());
  canvas.hidden = overEl.hidden = true;
  syncBackgrounds();
}

function activateSlot(slot, fresh = false) {
  activeId = slot.id;
  restoreProgress(game, slot.progress);
  if (fresh) beginIntro(game);
  autosave();
  mainBackdrop = false;
  setTitleMusic(false);
  canvas.hidden = false;
  overEl.hidden = true;
  if (game.state === 'over') showGameOver(game);
  syncBackgrounds();
  render(ctx, game, img, view, input.state);
}

function pauseForPicker() {
  syncControls();
  pauseMedia();
}

function switchGame(next) {
  game = next;
  input.useGame(next);
  overEl.hidden = true;
  backgroundsDirty = true;
  syncBackgrounds();
  if (game.disposable) {
    menuToggle.textContent = 'Playtest';
    menuToggle.setAttribute('aria-label', 'Playtest menu (Escape)');
  } else {
    menuToggle.replaceChildren(...normalMenu.cloneNode(true).childNodes);
    menuToggle.setAttribute('aria-label', normalMenu.getAttribute('aria-label'));
  }
}

async function prepareScenario(next) {
  const required = next.intro ? [next.screen, INTRO_BACKGROUND_SCREEN] : [next.screen];
  await Promise.all(required.map(loadBackground));
  return required.every(screen => decoded.has(screen));
}

// The caller commits only a still-current launch, after its assets decode.
function startScenario(next, choice) {
  if (!game.disposable) suspendedId = activeId;
  activeId = null;
  currentScenario = choice;
  next.playerIdle.ready = campaign.playerIdle.ready;
  next.prepareLevel = campaign.prepareLevel;
  next.isScreenReady = campaign.isScreenReady;
  next.onSlideStart = campaign.onSlideStart;
  next.onGameOver = showGameOver;
  next.onProgress = () => {
    if (next.inventory.has('magic-sword')) loadMagicBlade();
    return false;
  };
  next.onProgress();
  next.prepareLevel(next.level, next.screenIndex);
  if (localPlaytest) {
    menuEl.hidden = true;
    mainBackdrop = false;
    canvas.hidden = false;
  }
  switchGame(next);
}

function exitPlaytest() {
  picker = undefined;
  switchGame(campaign);
  activeId = suspendedId;
  currentScenario = suspendedId = undefined;
  resumePlay();
}

const menu = createMenu({ saves: {
  get persistent() { return saves.persistent; },
  list: () => game.disposable ? [] : saves.list(),
  remove: id => !game.disposable && saves.remove(id),
}, actions: {
  testing: () => game.disposable,
  externalPlaytest: localPlaytest,
  choose: () => picker.open(currentScenario),
  reset: () => picker.open(currentScenario, true),
  exit: exitPlaytest,
  ready: () => ready && !paused() && !localPaused && !pickerOpen() && !storyOpen() && !inventoryOpen() && !trade.isOpen(),
  activeId: () => activeId,
  checkpoint: rome => checkpointOffer(game, rome),
  async recall(offer) {
    const origin = game;
    let timer;
    try {
      await Promise.race([loadBackground(offer.screen),
        new Promise(resolve => { timer = setTimeout(resolve, 10000); })]);
      if (origin !== game || !returnToCheckpoint(game, offer)) {
        return 'Destination unavailable. No coins spent. Try again.';
      }
    } finally { clearTimeout(timer); }
  },
  stats: () => ({ score: game.score, coins: game.coinCount }),
  journal: () => journalEntries(game.storiesSeen),
  abilities: () => [...game.ownedAbilities].map(id => ({ id, ...ABILITIES[id], slot: [game.slottedAbility, game.secondSlottedAbility].indexOf(id) })),
  slotAbility: (id, slot) => slotAbility(game, id, slot),
  replay(story) {
    if (reopenStory(game, story)) storyDialog.show(story, story.skippable ? 'Skip scene' : '');
    else resumePlay();
  },
  pause: pauseForMenu,
  resume: resumePlay,
  main: returnToMain,
  volume: () => volume,
  setVolume(value) {
    volume = value;
    setVolume(volume);
    try {
      storage?.setItem('romanBot.volume', String(volume));
      storage?.setItem('romanBot.muted', String(volume === 0));
    } catch { /* applies for this session */ }
  },
  async newGame() {
    if (game.disposable) return 'Exit playtest first.';
    await loadBackground(INTRO_BACKGROUND_SCREEN);
    if (!decoded.has(INTRO_BACKGROUND_SCREEN)) return 'Could not load the opening scene. Please try again.';
    const id = saves.create({ introDone: false });
    if (id === null) return 'All save names are in use. Delete a save to start another.';
    activateSlot(saves.load(id), true);
  },
  async load(id) {
    if (game.disposable) return 'Exit playtest first.';
    const slot = saves.load(id);
    if (!slot) return 'This save is no longer available.';
    const screen = progressScreen(slot.progress);
    await loadBackground(screen);
    if (!decoded.has(screen)) return 'Could not load the saved area. Please try again.';
    if (!saves.load(id)) return 'This save is no longer available.';
    activateSlot(slot);
  },
} });
menuToggle.addEventListener('click', () => { if (!paused() && !overlayOpen()) menu.openPause(); });
inventoryToggle.addEventListener('click', inventory.open);

let restarting = false;
overEl.addEventListener('pointerdown', async (e) => {
  e.preventDefault();
  if (restarting || overlayOpen() || performance.now() - overShownAt < 700) return;
  if (localPlaytest) return;
  if (game.disposable) return picker.open(currentScenario, true);
  const id = activeId;
  const screen = progressScreen({ checkpoint: game.checkpoint });
  restarting = true;
  await loadBackground(screen);
  restarting = false;
  if (overlayOpen() || activeId !== id || game.state !== 'over' || !decoded.has(screen)) return;
  overEl.hidden = true;
  input.reset();
  input.state.enabled = true;
  backgroundsDirty = true;
  startGame(game);
  syncControls();
});

function showGameOver(g) {
  input.state.enabled = false;
  input.reset();
  $('go-score').textContent = g.score;
  $('go-coins').textContent = g.coinCount;
  $('go-best').textContent = g.best;
  if (localPlaytest) overEl.querySelector('.pulse').textContent = 'Reset the jump to try again';
  overShownAt = performance.now();
  overEl.hidden = false;
  syncControls();
}
game.onGameOver = showGameOver;

for (const ev of ['contextmenu', 'selectstart', 'dblclick', 'gesturestart']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener('touchmove', (e) => {
  if (!e.target.closest?.('.menu-panel')) e.preventDefault();
}, { passive: false });

let last = performance.now();
let acc = 0;
function pauseMedia() {
  cancelPlayerIdle(game);
  input.reset();
  cancelGameplayInput(game);
  setAudioPaused(true);
  for (const v of bgs) v.pause?.();
}
function restoreMedia() {
  if (paused() || localPaused) return;
  if (ready && mainBackdrop) {
    setAudioPaused(false);
    resumeAudio();
    return;
  }
  if (overlayOpen()) return;
  last = performance.now();
  acc = 0;
  input.reset();
  setAudioPaused(false);
  resumeAudio();
  for (const v of bgs) if (v.style.visibility === 'visible') playVideo(v);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { autosave(); pauseMedia(); }
  else { restoreMedia(); checkForUpdate(); }
});
addEventListener('pagehide', () => { autosave(); pauseMedia(); });
addEventListener('pageshow', (e) => {
  if (e.persisted) { restoreMedia(); checkForUpdate(); }
});
document.addEventListener('freeze', pauseMedia);
document.addEventListener('resume', restoreMedia);
portrait.addEventListener('change', () => portrait.matches ? pauseMedia() : restoreMedia());
canvas.addEventListener('contextlost', () => { contextLost = true; pauseMedia(); });
canvas.addEventListener('contextrestored', () => {
  contextLost = false;
  resize();
  restoreMedia(); // the next animation frame repaints the entire 2D canvas
});

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (paused()) {
    acc = 0;
    storyDialog.syncReopen(false);
    for (const button of abilityButtons) button.hidden = true;
    return;
  }
  if (overlayOpen() || localPaused) acc = 0;
  else {
    game.reducedMotion = reducedMotion.matches;
    acc += dt;
    while (acc >= STEP && !overlayOpen()) {
      input.poll();
      const introPhase = game.intro?.phase;
      const voyage = game.voyage;
      const capture = game.capture;
      update(game, STEP, input.state);
      if (game.story && !storyOpen()) {
        const skipLabel = game.intro ? 'Skip Intro' :
          (game.story.skippable || (game.capture && game.story === game.screen.capture.story)) ? 'Skip scene' : '';
        storyDialog.show(game.story, skipLabel, [], game.startBeat);
        game.startBeat = undefined;
      }
      else if (game.interaction) trade.show(game.interaction);
      else if (introPhase !== game.intro?.phase || voyage !== game.voyage || capture !== game.capture) syncControls();
      acc -= STEP;
    }
  }
  syncStoryControl();
  syncAbilityControl();
  if (!localPaused && storyOpen() && illustration && storyArtContext && CHILD_SPRITES.every(key => img[key])) {
    illustrationStart ??= now;
    drawStoryIllustration(storyArtContext, img, illustration, (now - illustrationStart) / 1000, reducedMotion.matches);
  }
  if (ready && !mainBackdrop) {
    if (backgroundsDirty || game.slide || visibleScreen !== backgroundScreen()) syncBackgrounds();
    render(ctx, game, img, view, input.state);
  } else if (ready && backgroundsDirty) {
    syncBackgrounds();
  }
}
requestAnimationFrame(frame);

const startup = preload().catch((err) => {
  $('pct').textContent = 'failed to load, please refresh';
  console.error(err);
});

// The local frame adapter calls this only after the core assets are ready.
// Each destination must be a disposable scenario from the shared picker data.
export async function getLocalPlaytest() {
  if (!localPlaytest) return;
  await startup;
  if (!ready) throw new Error('The game assets could not load.');
  return {
    prepare: prepareScenario,
    hasOpenOverlay: () => !mainBackdrop && overlayOpen(),
    start(next, choice, isPaused) {
      if (!next.disposable) throw new Error('Expected a disposable scenario.');
      localPaused = isPaused;
      startScenario(next, choice);
      resumePlay();
    },
    pause(value) {
      localPaused = value;
      syncControls();
      if (value) pauseMedia();
      else resumePlay();
    },
    position: () => ({
      screen: game.screen.id,
      story: game.story?.id,
      over: game.state === 'over',
    }),
  };
}
