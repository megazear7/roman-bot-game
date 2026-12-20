import M from './asset-manifest.js';
import { DEFAULT_ENEMY_TIER, ENEMY_TIERS, enemySpawn } from './enemy-tiers.js';
import { W, H, LEVELS, PORTS, START, screenAt } from './screens.js';
import { PLAYER_W, moveBody, steer, tryJump, edgePoint, besideDoor, canStand } from './world.js';
import { sfx } from './audio.js';
import { createIntro, updateIntro } from './intro.js';
import { ABILITIES, ITEMS } from './items.js';
import { journalEntries } from './story.js';

export const PLAYER_H = 105; // on-screen body height (helmet top to bottom) in world px
export const MAX_LIVES = 3;
export const MAX_ARROWS = 10;
export const ARROW_PRICE = 5;
export const HEAL_PRICE = 10;
export const REPAIR_PRICE = 5;
export const ABILITY_HOLD = .6;
export const COASTAL_PRICE = 50;
export const COIN_LOSS_DURATION = 0.85;
export const VOYAGE_DURATION = 3.2;
export const CAPTURE_DURATION = .6;
export const HEART_BOB = 5;
export const floatingHeartY = (heart, time) => heart.y + Math.sin(time * 2.6) * HEART_BOB;
export const touchesHeart = (p, x, y) => Math.hypot(p.x - x, p.y - PLAYER_H / 2 - y) < 34;
const INVULN = 1.5;
export const ATTACK = {
  dur: M.attack.count / M.attack.fps,
  cooldown: 0.4,
  hitFrom: 0.09,
  hitTo: 0.27,
  reach: 100,
};
const COIN_SCORE = 25;
const COIN_PICKUP_R = 48;
const FLAG_REACH = 24;
export const FLAG_HEIGHT = 92;
const ENEMY_CONTACT_PADDING = 24 - 6;
const ENEMY_SPAWN_RADIUS = 230;
const DEEP_RESPAWN_CLEARANCE = 100;
const STOMP_BOUNCE_V = 360;
const BOW_RANGE = 390;
const ARROW_SPEED = 760;
export const WOUNDED_DURATION = 0.32;
const WOUND_KNOCKBACK_TIME = 0.10;
const WOUND_KNOCKBACK_DIST = 16;
const BEST_KEY = 'romanBot.best';
const HEARTS_KEY = 'romanBot.collectedHearts';
const CHECKPOINT_KEY = 'romanBot.checkpoint';
const FADE_HALF = 0.4;
const DOOR_WALK = 0.3;
const HOLD_DURATION = 1;
const HISTORY_LIMIT = 16;
export const EDGE_HOLD = 0.25;
export const EDGE_DIST = 20;
export const SLIDE_DUR = 1.0;
export const easeSlide = (q) => q * q * (3 - 2 * q); // smoothstep

const rand = (a, b) => a + Math.random() * (b - a);

// Horizontal friction approaches zero asymptotically.
export const playerIsStill = p => p.onGround && Math.abs(p.vx) < 0.01 && p.vy === 0;

export function cancelPlayerIdle(g) {
  const idle = g.playerIdle;
  idle.delay = null;
  idle.elapsed = null;
  idle.frame = -1;
}

function updatePlayerIdle(g, dt, hasInput) {
  const p = g.player;
  if (hasInput || g.doorHold || g.fade || !playerIsStill(p) ||
      p.stun > 0 || p.attackT < ATTACK.dur || p.attackBuffer > 0) {
    cancelPlayerIdle(g);
    return;
  }

  const idle = g.playerIdle;
  if (idle.elapsed !== null) {
    const clip = M.idleAnimations[idle.last];
    idle.elapsed += dt;
    if (idle.elapsed >= clip.duration) {
      cancelPlayerIdle(g);
      idle.delay = rand(3, 7);
    } else {
      // A frame index outside the sheet displays the neutral pose.
      while (idle.frame < clip.count && idle.elapsed >= clip.frameTimes[idle.frame + 1]) idle.frame++;
    }
    return;
  }

  idle.delay ??= rand(3, 5);
  idle.delay = Math.max(0, idle.delay - dt);
  if (idle.delay > 0 || !idle.ready) return;
  const count = M.idleAnimations.length;
  const choice = Math.floor(Math.random() * (idle.last < 0 ? count : count - 1));
  idle.last = idle.last >= 0 && choice >= idle.last ? choice + 1 : choice;
  idle.elapsed = 0;
}

function readStorage(key, storage) {
  try { return (storage ?? globalThis.localStorage).getItem(key); } catch { return null; }
}

function readCollectedHearts(storage) {
  try {
    return pickupKeys(JSON.parse(readStorage(HEARTS_KEY, storage)));
  } catch { /* ignore malformed saves */ }
  return new Set();
}

function pickupKeys(values) {
  return new Set(Array.isArray(values) ? values.filter(id => typeof id === 'string') : []);
}

function savedScreen(point) {
  if (typeof point?.level !== 'string' || !Object.hasOwn(LEVELS, point.level)) return null;
  const level = LEVELS[point.level];
  return screenAt(level, level.screens.indexOf(point.screen));
}

function savedFooting(screen, point) {
  if (canStand(screen, point)) return point;
  const legacy = screen.legacySolids && canStand({ ...screen, solids: screen.legacySolids }, point);
  // Some Judaean rooms have both pre-art and flat-floor saves. Projecting
  // onto the first floor is only safe while the whole room is still flat.
  if (legacy && screen.solids.length === 1) return { ...point, y: screen.solids[0].top };
  if (legacy || (screen.previousSolids && canStand({ ...screen, solids: screen.previousSolids }, point))) {
    const landings = screen.solids.map(solid => {
      const left = solid.x0 + PLAYER_W / 2, right = solid.x1 - PLAYER_W / 2;
      return { ...point, x: Math.max(left, Math.min(right, point.x)), y: solid.top };
    }).filter(landing => canStand(screen, landing));
    const distance = landing => Math.hypot(landing.x - point.x, landing.y - point.y);
    return landings.sort((a, b) => distance(a) - distance(b))[0] ?? null;
  }
  return null;
}

function validCheckpoint(saved) {
  const screen = savedScreen(saved);
  if (!screen?.flag || saved.x !== screen.flag.x) return null;
  const point = savedFooting(screen, saved);
  return point?.y === screen.flag.y ? point : null;
}

export function readLegacyProgress(storage) {
  let checkpoint = null;
  try { checkpoint = validCheckpoint(JSON.parse(readStorage(CHECKPOINT_KEY, storage))); }
  catch { /* ignore malformed saves */ }
  return { checkpoint, collectedHearts: [...readCollectedHearts(storage)] };
}

function startingPoint(checkpoint) {
  const level = LEVELS[checkpoint?.level ?? START.level];
  const entry = checkpoint
    ? { screen: level.screens.indexOf(checkpoint.screen), x: checkpoint.x, y: checkpoint.y, facing: 'left' }
    : level.entries[START.entry];
  return { level, entry };
}

export function createGame({ disposable = false, legacy = true } = {}) {
  if (disposable) legacy = false;
  const { checkpoint, collectedHearts } = legacy
    ? readLegacyProgress() : { checkpoint: null, collectedHearts: [] };
  const { level, entry } = startingPoint(checkpoint);
  return {
    state: 'title', // title | playing | over
    time: 0,
    score: 0,
    coinCount: 0,
    coinsLostOnDeath: 0,
    coinLossFx: null,
    collectedCoins: new Set(),
    disposable,
    best: disposable ? 0 : Number(readStorage(BEST_KEY)) || 0,
    lives: MAX_LIVES,
    heartFx: [9, 9, 9], // seconds since each heart slot was lost (drives the one-shot heart-lose animation)
    heartGainAt: [-Infinity, -Infinity, -Infinity],
    collectedHearts: new Set(collectedHearts),
    hearts: [],
    toast: { text: '', t: 9 },
    checkpoint,
    level,
    screenIndex: entry.screen,
    screen: screenAt(level, entry.screen),
    travelStack: [],
    returnEdge: null,
    fade: null,
    slide: null,
    story: null,
    capture: null,
    interaction: null,
    passageOffered: false,
    storiesSeen: new Set(),
    inventory: new Set(),
    shield: false,
    secondShield: false,
    thirdShield: false,
    gildedShields: Array(MAX_LIVES).fill(false),
    ownedAbilities: new Set(),
    slottedAbility: null,
    secondSlottedAbility: null,
    abilityTimers: {},
    abilityHold: null,
    abilityProgress: 0,
    arrows: 0,
    arrow: null,
    discoveredPorts: new Set(),
    voyage: null,
    collectedItems: new Set(),
    unlockedRoutes: new Set(),
    intro: null,
    introDone: undefined, // older slots have no intro or cosmetic shield
    edgeT: 0,
    edgeArmed: false,
    doorHold: null, // shared by door and checkpoint holds
    doorProgress: 0,
    doorBlocked: false,
    player: {
      x: entry.x, y: entry.y, w: PLAYER_W, h: 95, vx: 0, vy: 0, onGround: true, dir: entry.facing === 'left' ? -1 : 1,
      wallJumpUsed: false,
      invuln: 0, damageBlink: false, stun: 0, coyote: 0, attackT: 9, attackId: 0, cooldown: 0, attackBuffer: 0, dead: false, deadT: 0,
    },
    playerIdle: { ready: false, delay: null, elapsed: null, last: -1, frame: -1 },
    enemies: [],
    spawnTimer: -1,
    coins: [],
    coinsCleared: false,
    particles: Array.from({ length: 160 }, () => ({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, size: 3, color: '#fff' })),
    texts: Array.from({ length: 10 }, () => ({ life: 0, x: 0, y: 0, text: '', color: '#fff' })),
    prepareLevel: null,
    isScreenReady: () => true, // headless simulation has no media
    onGameOver: null,
    onSlideStart: null,
    onSlideEnd: null,
    onProgress: null,
    legacy,
  };
}

export function startGame(g) {
  const restarting = g.state === 'over';
  const lost = restarting ? g.coinsLostOnDeath : 0;
  resetRun(g, restarting ? { coinCount: g.coinCount } : undefined);
  g.shield = g.inventory.has('armor');
  g.secondShield = g.inventory.has('pyramid-armor');
  g.thirdShield = g.inventory.has('lorica-x-fretensis');
  g.gildedShields.fill(g.inventory.has('gilded-lorica'));
  const { level, entry } = startingPoint(g.checkpoint);
  if (goToLevel(g, level.id, entry) && lost) g.coinLossFx = { lost, startedAt: g.time };
}

function count(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function resetRun(g, progress) {
  g.state = 'playing';
  g.time = 0;
  g.score = count(progress?.score);
  g.collectedCoins = pickupKeys(progress?.collectedCoins);
  g.coinCount = progress?.coinCount == null ? g.collectedCoins.size : count(progress.coinCount);
  g.coinsLostOnDeath = 0;
  g.coinLossFx = null;
  g.lives = Number.isInteger(progress?.lives) ? Math.max(0, Math.min(MAX_LIVES, progress.lives)) : MAX_LIVES;
  g.heartFx.fill(9);
  g.heartGainAt.fill(-Infinity);
  g.toast.text = '';
  g.toast.t = 9;
  g.interaction = g.voyage = g.capture = null;
  g.abilityHold = null;
  g.abilityProgress = 0;
  g.player.attackId = 0;
  g.playerIdle.last = -1;
}

export function captureProgress(g) {
  const p = g.player;
  // Commit a paid fare or scripted transfer with its destination, even during the fade.
  const transfer = g.fade?.saveDestination && !g.fade.entered ? g.fade : null;
  const level = transfer?.level ?? g.level;
  const screen = transfer ? screenAt(level, transfer.entry.screen) : g.screen;
  const point = transfer?.entry ?? g.slide?.target ?? (!p.dead && canStand(g.screen, p) ? p : g.respawn);
  return {
    location: { level: level.id, screen: screen.id, x: point.x, y: point.y,
      facing: point.facing ?? (p.dir < 0 ? 'left' : 'right') },
    respawn: transfer ? undefined : g.respawn,
    lives: g.lives,
    score: g.score,
    coinCount: g.coinCount,
    coinsLostOnDeath: g.lives === 0 ? g.coinsLostOnDeath : undefined,
    collectedCoins: [...g.collectedCoins],
    collectedHearts: [...g.collectedHearts],
    checkpoint: g.checkpoint,
    storiesSeen: [...g.storiesSeen],
    inventory: [...g.inventory],
    shield: g.shield,
    secondShield: g.secondShield,
    thirdShield: g.thirdShield,
    gildedShields: g.gildedShields.slice(),
    ownedAbilities: [...g.ownedAbilities],
    slottedAbility: g.slottedAbility,
    secondSlottedAbility: g.secondSlottedAbility,
    abilityTimers: { ...g.abilityTimers },
    arrows: g.arrows,
    discoveredPorts: [...g.discoveredPorts],
    passageOffered: g.passageOffered,
    collectedItems: [...g.collectedItems],
    unlockedRoutes: [...g.unlockedRoutes],
    introDone: g.introDone,
    travelStack: !g.fade?.entered && g.fade?.originStack ? g.fade.originStack : g.travelStack.slice(),
    returnEdge: transfer ? null : g.returnEdge,
    enemies: transfer ? undefined : g.enemies.map(e => {
      if (!e.alive) return null;
      const { tier, hp, x, y, min, max, dir, speed, phase, spawnT } = e;
      return { tier, hp, x, y, min, max, dir, speed, phase, spawnT, lane: g.screen.solids.indexOf(e.lane) };
    }),
    spawnTimer: g.spawnTimer,
  };
}

function progressEntry(progress, checkpoint) {
  const screen = savedScreen(progress?.location);
  const point = screen && savedFooting(screen, progress.location);
  if (!point) return startingPoint(checkpoint);
  const level = LEVELS[point.level];
  return { level, entry: { ...point, screen: level.screens.indexOf(point.screen) } };
}

export function progressScreen(progress) {
  const { level, entry } = progressEntry(progress, validCheckpoint(progress?.checkpoint));
  return screenAt(level, entry.screen);
}

export function restoreProgress(g, progress) {
  resetRun(g, progress);
  g.story = g.intro = null;
  g.storiesSeen = pickupKeys(progress?.storiesSeen);
  g.inventory = pickupKeys(progress?.inventory);
  g.shield = g.lives > 0 && g.inventory.has('armor') && progress?.shield !== false;
  g.secondShield = g.lives > 0 && g.inventory.has('pyramid-armor') && progress?.secondShield !== false;
  g.thirdShield = g.lives > 0 && g.inventory.has('lorica-x-fretensis') && progress?.thirdShield !== false;
  g.gildedShields = Array.from({ length: MAX_LIVES }, (_, i) =>
    g.lives > 0 && g.inventory.has('gilded-lorica') && progress?.gildedShields?.[i] !== false);
  g.ownedAbilities = new Set([...pickupKeys(progress?.ownedAbilities)].filter(id => Object.hasOwn(ABILITIES, id)));
  g.slottedAbility = g.ownedAbilities.has(progress?.slottedAbility) ? progress.slottedAbility : null;
  if (!Object.hasOwn(progress ?? {}, 'secondSlottedAbility') && !g.slottedAbility) {
    g.slottedAbility = g.ownedAbilities.values().next().value ?? null;
  }
  const second = progress?.secondSlottedAbility;
  g.secondSlottedAbility = second !== g.slottedAbility && g.ownedAbilities.has(second) ? second : null;
  // Owners from before quivers have no count. An empty quiver is valid progress.
  g.arrows = g.ownedAbilities.has('bow') ? Math.min(MAX_ARROWS, count(progress.arrows ?? MAX_ARROWS)) : 0;
  g.abilityTimers = {};
  let activeRestored = false;
  for (const id of g.ownedAbilities) {
    const { duration, recharge, story } = ABILITIES[id];
    const saved = progress?.abilityTimers?.[id];
    if (Number.isFinite(saved) && saved > 0) {
      const limit = g.lives > 0 && !activeRestored ? duration + recharge : recharge;
      g.abilityTimers[id] = Math.min(saved, limit);
      activeRestored ||= g.abilityTimers[id] > recharge;
    }
    g.storiesSeen.add(story.id);
  }
  g.discoveredPorts = pickupKeys(progress?.discoveredPorts);
  // Old slots have no discovery list, but their coastal Journal clues record visits.
  if (!Array.isArray(progress?.discoveredPorts)) {
    for (const { level, discoveryClue } of Object.values(PORTS)) {
      if (g.storiesSeen.has(discoveryClue)) g.discoveredPorts.add(level);
    }
  }
  g.passageOffered = progress?.passageOffered === true;
  g.collectedItems = pickupKeys(progress?.collectedItems);
  if (g.inventory.has('armor')) g.collectedItems.add('armor');
  if (g.ownedAbilities.has('bow')) g.collectedItems.add('bow-kit');
  if (g.ownedAbilities.has('dash')) g.collectedItems.add('spectral-helm');
  g.unlockedRoutes = pickupKeys(progress?.unlockedRoutes);
  // Loading an unfinished prologue resumes at the normal, equipped start.
  g.introDone = typeof progress?.introDone === 'boolean' ? true : undefined;
  g.checkpoint = validCheckpoint(progress?.checkpoint);
  g.collectedHearts = pickupKeys(g.lives > 0 ? progress?.collectedHearts : undefined);
  const { level, entry } = progressEntry(progress, g.checkpoint);
  if (g.lives === 0) {
    g.state = 'over';
    // Older slots recorded the full balance until the player restarted.
    if (progress?.coinsLostOnDeath == null) takeDeathCoins(g);
    else g.coinsLostOnDeath = Math.min(count(progress.coinsLostOnDeath), g.coinCount);
  }
  g.slide = g.fade = null;
  g.prepareLevel?.(level, entry.screen);
  g.travelStack = (Array.isArray(progress?.travelStack) ? progress.travelStack.slice(-HISTORY_LIMIT) : [])
    .flatMap(origin => {
      if (!Object.hasOwn(LEVELS, origin?.level) || !origin.entry) return [];
      const screen = screenAt(LEVELS[origin.level], origin.entry.screen);
      const entry = screen && savedFooting(screen, origin.entry);
      return entry ? [{ ...origin, entry }] : [];
    });
  // The first preview reached the aqueduct from the crypts, then the vault
  // from the aqueduct. Discard only that obsolete path while inside either
  // moved tier. Its new stairs have safe fallback arrivals without a stack.
  const origin = g.travelStack.at(-1);
  if ((level.id === 'aqueduct' && origin?.level === 'dungeon3') ||
      (level.id === 'vault' && origin?.level === 'aqueduct')) g.travelStack.length = 0;
  // The original Hollow opened on Heights 1. Keep the rest of that
  // journey but climb back onto the new bridge landing on Heights 3.
  if (level.id === 'armor-cave' && origin?.level === 'alps-heights' && origin.entry.screen === 0) {
    origin.entry = { ...LEVELS['alps-heights'].entries['armor-cave'] };
  }
  const sameScreen = screenAt(level, entry.screen) === savedScreen(progress?.location);
  enterScreen(g, level, entry, sameScreen ? progress : null);
  g.player.dead = g.state === 'over';
}

function enemySlotOpen(g, spawn) {
  const tier = ENEMY_TIERS[enemySpawn(spawn).tier];
  return !g.unlockedRoutes.has(spawn?.defeatUnlock ?? tier.defeatUnlock) &&
    (!spawn?.requires || spawn.requires.every(flag => g.unlockedRoutes.has(flag)));
}

function restoreEnemies(g, screen, saved) {
  if (!Array.isArray(saved) || saved.length !== screen.enemies.max) return null;
  const enemies = saved.map((e, index) => {
    const slot = screen.enemies.fixedRoster ? screen.enemies.lanes[index] : null;
    const configured = slot && ENEMY_TIERS[enemySpawn(slot).tier];
    if (e === null || (slot && !enemySlotOpen(g, slot)) ||
        ((slot?.defeatUnlock || configured?.defeatUnlock) && e?.tier !== configured.id)) return { alive: false };
    const onLane = lane => lane && e.y === lane.top && lane.x0 <= e.min && e.max <= lane.x1;
    const legacy = onLane(screen.legacySolids?.[e?.lane]);
    const half = ENEMY_TIERS[e?.tier]?.width / 2;
    const patrol = slot?.patrol;
    const patrolMoved = patrol && (e?.min !== patrol[0] + half || e?.max !== patrol[1] - half);
    if (screen.previousSolids && (patrolMoved || !onLane(screen.solids[e?.lane])) &&
        (legacy || onLane(screen.previousSolids[e?.lane]))) {
      // Keep wounded enemies and empty slots when terrain or patrols move.
      // Random encounters can use either replacement lane.
      const replacement = slot ?? screen.enemies.lanes[index];
      if (!replacement || !half || !(e.min <= e.x && e.x <= e.max)) return null;
      const ground = screen.solids[replacement.lane];
      const [left, right] = replacement.patrol ?? [ground.x0, ground.x1];
      const min = left + half, max = right - half;
      e = { ...e, lane: replacement.lane, y: ground.top, min, max, x: Math.max(min, Math.min(e.x, max)) };
    } else if (legacy && !screen.previousSolids) {
      e = { ...e, lane: 0, y: screen.solids[0].top };
    }
    const lane = screen.solids[e?.lane];
    if (!lane || !Object.hasOwn(ENEMY_TIERS, e.tier)) return null;
    // Preserve the wounds, patrol and defeated slots when replacing old enemies.
    const tier = configured?.replacesTier === e.tier ? configured.id : e.tier;
    if (e.y !== lane.top ||
        ![e.min, e.max, e.x, e.speed, e.phase, e.spawnT].every(Number.isFinite) ||
        !(lane.x0 <= e.min && e.min <= e.x && e.x <= e.max && e.max <= lane.x1) ||
        !(e.hp > 0 && e.hp <= ENEMY_TIERS[tier].hp) || ![-1, 1].includes(e.dir)) return null;
    return { ...e, tier, lane, alive: true, swordHit: null, flashUntil: 0, woundedUntil: 0, spawnedAt: -e.spawnT };
  });
  return enemies.every(Boolean) ? enemies : null;
}

export function cancelGameplayInput(g) {
  g.doorHold = null;
  g.doorProgress = g.edgeT = g.player.attackBuffer = 0;
  g.doorBlocked = false;
  g.abilityHold = null;
  g.abilityProgress = 0;
}

export function beginIntro(g) {
  const { level, entry } = startingPoint(null);
  const story = screenAt(level, entry.screen).introStory;
  if (!story || g.state !== 'playing' || g.story || g.intro ||
      g.level !== level || g.screenIndex !== entry.screen || g.slide || g.fade) return false;
  g.intro = createIntro(story);
  g.introDone = false;
  cancelGameplayInput(g);
  cancelPlayerIdle(g);
  return true;
}

function finishIntro(g) {
  g.intro = g.story = null;
  g.introDone = true;
  cancelGameplayInput(g);
  g.onProgress?.(g);
}

export function skipIntro(g) {
  if (!g.intro) return false;
  finishIntro(g);
  return true;
}

function openStory(g, story) {
  g.story = story;
  cancelGameplayInput(g);
  cancelPlayerIdle(g);
  if (g.storiesSeen.has(story.id)) return;
  // Record at opening so reloading an open parchment does not repeat it.
  g.storiesSeen.add(story.id);
  if (story.unlocks) g.unlockedRoutes.add(story.unlocks);
  if (story.discovers) g.discoveredPorts.add(story.discovers);
  if (story.consumes) removeItem(g, story.consumes, { save: false });
  if (story.awards) addItem(g, story.awards);
  if (story.awardsAbility) learnAbility(g, story.awardsAbility);
  if (story.checkpoint) {
    const { x, y } = g.screen.flag;
    g.checkpoint = { level: g.level.id, screen: g.screen.id, x, y };
  }
  g.onProgress?.(g);
}

export function replayableStory(g) {
  if (!canTravel(g)) return;
  const { stories, introStory } = g.screen;
  if (stories?.length > 1) {
    let latest;
    for (const id of g.storiesSeen) latest = stories.find(story => story.id === id) ?? latest;
    if (latest) return latest;
  }
  const story = stories?.[0] ?? introStory;
  if (g.storiesSeen.has(story?.id)) return story;
  if (g.screen.chapter) return journalEntries(g.storiesSeen).findLast(entry => entry.chapter === g.screen.chapter);
}

export function reopenStory(g, story = replayableStory(g)) {
  if (!story || !g.storiesSeen.has(story.id) || g.story || g.intro || g.interaction) return;
  openStory(g, story);
  return story;
}

export function dismissStory(g) {
  if (!g.story) return false;
  if (g.story.id === 'chief-nemesis' && !g.unlockedRoutes.has('nemesis-defeated')) {
    const chief = g.screen.doors.find(door => door.chief);
    if (chief) g.interaction = { kind: 'passage', passage: { ...chief.passage, price: 30 } };
  }
  g.story = null;
  if (g.intro?.phase === 'story') g.intro.phase = 'gear';
  return true;
}

function addItem(g, id) {
  if (typeof id !== 'string' || !Object.hasOwn(ITEMS, id) || g.inventory.has(id)) return false;
  g.inventory.add(id);
  if (id === 'armor') g.shield = true;
  if (id === 'pyramid-armor') g.secondShield = true;
  if (id === 'lorica-x-fretensis') g.thirdShield = true;
  if (id === 'gilded-lorica') g.gildedShields.fill(true);
  return true;
}

export function giveItem(g, id) {
  if (!addItem(g, id)) return false;
  g.onProgress?.(g);
  return true;
}

export function removeItem(g, id, { save = true } = {}) {
  if (!g.inventory.delete(id)) return false;
  if (id === 'armor') g.shield = false;
  if (id === 'pyramid-armor') g.secondShield = false;
  if (id === 'lorica-x-fretensis') g.thirdShield = false;
  if (id === 'gilded-lorica') g.gildedShields.fill(false);
  if (save) g.onProgress?.(g);
  return true;
}

export function handoffItem(g, npc, id) {
  if (!npc || npc.requestedItem !== id || !g.inventory.has(id)) return false;
  if (npc.unlocks) {
    if (g.unlockedRoutes.has(npc.unlocks)) return false;
    g.unlockedRoutes.add(npc.unlocks);
  }
  return removeItem(g, id);
}

export function canBuyHealing(g) {
  return g.interaction?.kind === 'shop' && !g.interaction.repairOnly && g.lives < MAX_LIVES && g.coinCount >= HEAL_PRICE;
}

const armorShields = [
  ['armor', 'shield'], ['pyramid-armor', 'secondShield'], ['lorica-x-fretensis', 'thirdShield'],
];

function repairableShield(g) {
  if (g.inventory.has('gilded-lorica')) {
    const index = g.gildedShields.indexOf(false);
    return index < 0 ? undefined : index;
  }
  return armorShields.find(([id, shield]) => g.inventory.has(id) && !g[shield])?.[1];
}

export function canBuyRepair(g) {
  return g.interaction?.kind === 'shop' && g.coinCount >= REPAIR_PRICE && repairableShield(g) !== undefined;
}

export function canBuyArrow(g) {
  return g.interaction?.kind === 'shop' && g.ownedAbilities.has('bow') &&
    g.arrows < MAX_ARROWS && g.coinCount >= ARROW_PRICE;
}

export function buyService(g, service) {
  if (service === 'arrow' && canBuyArrow(g)) {
    g.coinCount -= ARROW_PRICE;
    g.arrows++;
  } else if (service === 'heal' && canBuyHealing(g)) {
    g.coinCount -= HEAL_PRICE;
    gainHeart(g);
  } else if (service === 'repair' && canBuyRepair(g)) {
    g.coinCount -= REPAIR_PRICE;
    const shield = repairableShield(g);
    if (typeof shield === 'number') g.gildedShields[shield] = true;
    else g[shield] = true;
  } else return false;
  g.onProgress?.(g);
  return true;
}

function learnAbility(g, id) {
  if (id === 'bow' && !g.ownedAbilities.has(id)) g.arrows = MAX_ARROWS;
  if (!g.ownedAbilities.size) g.slottedAbility = id;
  g.ownedAbilities.add(id);
  g.storiesSeen.add(ABILITIES[id].story.id);
}

export function canBuyAbility(g, id) {
  return g.interaction?.kind === 'shop' && !!g.interaction.abilities?.includes(id) &&
    Object.hasOwn(ABILITIES, id) && !g.ownedAbilities.has(id) && g.coinCount >= ABILITIES[id].price;
}

export function buyAbility(g, id) {
  if (!canBuyAbility(g, id)) return false;
  g.coinCount -= ABILITIES[id].price;
  learnAbility(g, id);
  g.onProgress?.(g);
  return true;
}

const ABILITY_SLOTS = ['slottedAbility', 'secondSlottedAbility'];

export function slottedAbilityAt(g, slot) {
  return g[ABILITY_SLOTS[slot]];
}

export function slotAbility(g, id, slot = 0) {
  const field = ABILITY_SLOTS[slot];
  const other = ABILITY_SLOTS[1 - slot];
  if (!field || (id !== null && !g.ownedAbilities.has(id)) || g[field] === id) return false;
  if (id !== null && g[other] === id) g[other] = g[field];
  g[field] = id;
  g.abilityProgress = 0;
  if (g.abilityHold) g.abilityHold.eligible = false;
  g.onProgress?.(g);
  return true;
}

export function abilityEffectRemaining(g, id) {
  return Math.max(0, (g.abilityTimers[id] ?? 0) - (ABILITIES[id]?.recharge ?? 0));
}

export function activeAbility(g) {
  return Object.keys(g.abilityTimers).find(id => abilityEffectRemaining(g, id) > 0);
}

export function canActivateAbility(g, slot = 0) {
  const id = slottedAbilityAt(g, slot);
  return g.ownedAbilities.has(id) && !g.abilityTimers[id] && !activeAbility(g) &&
    canTravel(g) && !g.capture &&
    (id !== 'bow' || g.arrows > 0) && (id !== 'draught' || g.lives < MAX_LIVES);
}

function updateAbilityTimers(g, dt) {
  for (const id of Object.keys(g.abilityTimers)) {
    const remaining = g.abilityTimers[id] - dt;
    if (remaining <= 1e-9) delete g.abilityTimers[id];
    else if (Math.abs(remaining - ABILITIES[id].recharge) <= 1e-9) g.abilityTimers[id] = ABILITIES[id].recharge;
    else g.abilityTimers[id] = remaining;
  }
}

function updateAbilityHold(g, dt, press) {
  if (!press) {
    g.abilityHold = null;
    g.abilityProgress = 0;
    return;
  }
  const slot = press.slot ?? 0;
  if (g.abilityHold?.press !== press) {
    g.abilityHold = { press, eligible: canActivateAbility(g, slot) };
    g.abilityProgress = 0;
  }
  if (!g.abilityHold.eligible) return;
  if (!canActivateAbility(g, slot)) {
    g.abilityHold.eligible = false;
    g.abilityProgress = 0;
    return;
  }
  g.abilityProgress += dt / ABILITY_HOLD;
  if (g.abilityProgress < 1 - 1e-9) return;
  g.abilityProgress = 0;
  g.abilityHold.eligible = false;
  const id = slottedAbilityAt(g, slot);
  const { duration, recharge } = ABILITIES[id];
  // Keep the active interval at the front of the saved recharge timer.
  g.abilityTimers[id] = duration + recharge;
  if (id === 'draught') gainHeart(g);
  if (id === 'bow') {
    g.arrows--;
    g.arrow = shoot(g);
  }
  g.onProgress?.(g);
}

export function closeInteraction(g) {
  g.interaction = null;
}

export function acceptPassage(g) {
  if (g.interaction?.kind !== 'passage') return false;
  return buyPassage(g, g.interaction.passage, g.interaction.passage.price);
}

export function coastalDestinations(g) {
  if (!g.screen.port || !g.unlockedRoutes.has('coastal-travel')) return [];
  return Object.values(PORTS).filter(port => port.level !== g.screen.port.port &&
    g.discoveredPorts.has(port.level) && (!port.requires || g.unlockedRoutes.has(port.requires)));
}

export function bookCoastalPassage(g, destination) {
  if (g.interaction?.kind !== 'coastal') return false;
  const port = coastalDestinations(g).find(port => port.level === destination);
  return !!port && buyPassage(g, port, COASTAL_PRICE);
}

function buyPassage(g, { level, entry }, price) {
  if (g.coinCount < price || !goToLevel(g, level, entry, { via: 'paid-passage' })) return false;
  g.coinCount -= price;
  closeInteraction(g);
  g.onProgress?.(g);
  return true;
}

export function touchesItem(player, { x, y }) {
  return Math.hypot(player.x - x, player.y - PLAYER_H / 2 - y) < 32;
}

function collectItem(g) {
  const item = g.screen.items?.find(item => !g.collectedItems.has(item.id) && touchesItem(g.player, item));
  if (!item) return false;
  const { id, x, y, story } = item;
  // Save the grant, world pickup and story seen flag together.
  if (!story?.awardsAbility) addItem(g, id);
  g.collectedItems.add(id);
  if (!g.reducedMotion) {
    burst(g, x, y, '#ffcf56', 20, 250);
    burst(g, x, y, '#fff4c2', 10, 150);
    floatText(g, x, y - 32, ITEMS[id].name, '#ffe27a');
  }
  if (story && !g.storiesSeen.has(story.id)) {
    openStory(g, story);
    return true;
  }
  g.onProgress?.(g);
  return false;
}

// Named entries and recorded return positions use the same placement path.
// No via means a fresh start or debug teleport. A real crossing switches
// screens under black, and records exactly one origin (or consumes one).
export function goToLevel(g, levelId, entryId, { via, door } = {}) {
  if (g.story || g.intro) return false;
  const level = LEVELS[levelId];
  const entry = typeof entryId === 'string' ? level?.entries?.[entryId] : entryId;
  const screen = entry && level && screenAt(level, entry.screen);
  if (!screen || !canStand(screen, entry)) return false;
  cancelPlayerIdle(g);
  g.prepareLevel?.(level, entry.screen);
  if (!via) {
    g.travelStack.length = 0;
    g.slide = g.fade = null;
    enterScreen(g, level, entry);
    g.onProgress?.(g);
  } else {
    const saveDestination = via === 'paid-passage' || via === 'story-transfer';
    const originStack = saveDestination ? undefined : g.travelStack.slice();
    if (via === 'return') g.travelStack.pop();
    else if (saveDestination) g.travelStack.length = 0;
    else {
      g.travelStack.push({ level: g.level.id, entry: { screen: g.screenIndex, ...via } });
      if (g.travelStack.length > HISTORY_LIMIT) g.travelStack.shift();
    }
    g.fade = { t: 0, half: FADE_HALF, level, entry, saveDestination, originStack };
    if (door) {
      if (!g.reducedMotion) {
        g.fade.door = door;
        g.fade.walk = 0;
      }
      if (door.x !== g.player.x) g.player.dir = Math.sign(door.x - g.player.x);
      g.player.attackT = 9;
      sfx.door();
    }
    g.player.invuln = Math.max(g.player.invuln, 2 * FADE_HALF);
    g.doorHold = null;
    g.doorProgress = 0;
  }
  return true;
}

function enterScreen(g, level, entry, progress) {
  g.capture = g.arrow = null;
  // A burst belongs to its launch room, never to the next arrival or reload.
  if (abilityEffectRemaining(g, 'dash')) g.abilityTimers.dash = ABILITIES.dash.recharge;
  g.level = level;
  g.screenIndex = entry.screen;
  g.screen = screenAt(level, entry.screen);
  g.returnEdge = null;
  if (progress?.returnEdge && g.travelStack.length && Object.values(level.entries).some(arrival =>
    arrival.screen === entry.screen && arrival.returnEdge === progress.returnEdge)) {
    g.returnEdge = progress.returnEdge;
  }
  g.edgeT = 0;
  const bounds = g.screen.bounds;
  g.edgeArmed = Math.min(entry.x - bounds.left, bounds.right - entry.x) > PLAYER_W / 2 + EDGE_DIST;
  g.doorHold = null;
  g.doorProgress = 0;
  g.doorBlocked = false;
  const { left, right } = g.screen.respawn;
  const fallback = Math.abs(entry.x - right.x) < Math.abs(entry.x - left.x) ? right : left;
  g.respawn = (progress?.respawn && savedFooting(g.screen, progress.respawn)) || fallback;
  placePlayer(g, entry, 0.8);
  // Place first so the spawn exclusion zone surrounds the landing point.
  const sc = g.screen;
  if (sc.port) {
    g.discoveredPorts.add(sc.port.port);
    if (sc.port.port === 'north-coast' && g.unlockedRoutes.has('wife-freed')) {
      g.unlockedRoutes.add('coastal-travel');
    }
  }
  const roster = restoreEnemies(g, sc, progress?.enemies);
  g.enemies = roster ?? Array.from({ length: sc.enemies.max }, () => ({ alive: false }));
  g.spawnTimer = roster && Number.isFinite(progress.spawnTimer) ? progress.spawnTimer : -1;
  if (!roster) {
    for (let i = 0; i < Math.min(3, sc.enemies.max); i++) spawnEnemy(g, ENEMY_SPAWN_RADIUS);
  }
  g.coins = sc.coins.map(({ x, y }, i) => {
    const key = JSON.stringify([level.id, sc.id, i]);
    return { x, y, key, alive: !g.collectedCoins.has(key), phase: (i * 0.37) % 1 };
  });
  g.coinsCleared = g.coins.every(coin => !coin.alive);
  g.hearts = [];
  for (const heart of sc.hearts ?? []) {
    const key = JSON.stringify([level.id, sc.id, heart.id]);
    if (!g.collectedHearts.has(key)) g.hearts.push({ ...heart, key });
  }
  for (const p of g.particles) p.life = 0;
  for (const t of g.texts) t.life = 0;
}

function placePlayer(g, point, invuln, damageBlink = false) {
  cancelPlayerIdle(g);
  const p = g.player;
  p.x = point.x; p.y = point.y; p.vx = 0; p.vy = 0;
  p.dir = point.facing === 'left' ? -1 : 1;
  p.onGround = true; p.coyote = 0; p.wallJumpUsed = false;
  p.invuln = invuln; p.stun = 0; p.attackT = 9; p.cooldown = 0; p.attackBuffer = 0;
  p.damageBlink = damageBlink;
  p.dead = false; p.deadT = 0;
}

// Enemies stay within the solid they spawn on, including while chasing.
function spawnEnemy(g, respawnClearance) {
  const random = g.spawnRandom ?? Math.random;
  const range = (min, max) => min + random() * (max - min);
  const { fixedRoster, lanes, speedScale = 1 } = g.screen.enemies;
  const vacancy = g.enemies.find(en => !en.alive);
  if (!vacancy || !lanes.length) return;
  // A fall can return the bot to its checkpoint immediately after a spawn.
  const entries = Object.values(g.level.entries).filter(entry => entry.screen === g.screenIndex);
  for (let tries = 0; tries < 30; tries++) {
    const index = Math.floor(random() * lanes.length);
    const e = fixedRoster ? g.enemies[index] : vacancy;
    if (e.alive) continue;
    const spawn = enemySpawn(lanes[index]);
    const lane = g.screen.solids[spawn.lane];
    const tier = ENEMY_TIERS[spawn.tier];
    if (!enemySlotOpen(g, lanes[index])) continue;
    const [left, right] = lanes[index].patrol ?? [lane.x0, lane.x1];
    const min = left + tier.width / 2, max = right - tier.width / 2;
    if (min > max) continue;
    const x = range(min, max);
    const nearRoute = entries.some(entry => Math.abs(x - entry.x) < 90) ||
      g.screen.doors.some(door => Math.abs(x - door.x) < door.w / 2 + 60) ||
      (g.screen.port && Math.abs(x - g.screen.port.x) < g.screen.port.w / 2 + 60);
    const nearPlayer = Math.hypot(x - g.player.x, lane.top - g.player.y) <= ENEMY_SPAWN_RADIUS;
    const nearRespawn = Math.hypot(x - g.respawn.x, lane.top - g.respawn.y) <= respawnClearance;
    // Fixed rosters assign each slot a tier and a ledge. The older random
    // encounters hold one enemy on narrow ledges and two on wide ones.
    const occupants = g.enemies.filter(en => en.alive && en.lane === lane);
    const occupied = fixedRoster
      ? occupants.some(en => Math.abs(en.x - x) < tier.width)
      : occupants.length >= (lane.x1 - lane.x0 > 150 ? 2 : 1);
    if (nearRoute || nearPlayer || nearRespawn || occupied) continue;
    Object.assign(e, {
      alive: true, tier: tier.id, hp: tier.hp, swordHit: null, flashUntil: 0, woundedUntil: 0,
      x, y: lane.top, lane, min, max,
      dir: random() < 0.5 ? -1 : 1,
      speed: range(...tier.speed) * speedScale,
      phase: range(0, 10), spawnT: 0, spawnedAt: g.time,
    });
    return;
  }
}

const knockbackProgress = elapsed => 1 - (1 - Math.min(1, Math.max(0, elapsed / WOUND_KNOCKBACK_TIME))) ** 2;

function moveEnemy(e, tier, p, dt, time) {
  const staggerEnds = e.woundedUntil - WOUNDED_DURATION + WOUND_KNOCKBACK_TIME;
  if (time - dt < staggerEnds) {
    const elapsed = time - staggerEnds + WOUND_KNOCKBACK_TIME;
    const dx = WOUND_KNOCKBACK_DIST * (knockbackProgress(elapsed) - knockbackProgress(elapsed - dt));
    // The patrol bounds include the enemy's half-width, keeping it on the ledge and out of walls.
    e.x = Math.max(e.min, Math.min(e.max, e.x + e.knockbackDir * dx));
    dt = time - staggerEnds;
    if (dt <= 0) return;
  }
  if (tier.chaseRange > 0 && Math.hypot(p.x - e.x, p.y - e.y) <= tier.chaseRange) {
    const target = Math.max(e.min, Math.min(e.max, p.x));
    const dx = target - e.x;
    e.dir = Math.sign(dx) || e.dir;
    e.x += Math.sign(dx) * Math.min(Math.abs(dx), e.speed * tier.chaseMultiplier * dt);
    return;
  }
  e.x += e.dir * e.speed * dt;
  if (e.x < e.min) { e.x = e.min; e.dir = 1; }
  if (e.x > e.max) { e.x = e.max; e.dir = -1; }
}

function burst(g, x, y, color, n, speed, shape = null) {
  for (const pt of g.particles) {
    if (n <= 0) break;
    if (pt.life > 0) continue;
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.65);
    pt.x = x; pt.y = y;
    pt.vx = Math.cos(a) * v; pt.vy = Math.sin(a) * v - speed * 0.3;
    pt.max = pt.life = shape ? rand(0.18, WOUNDED_DURATION) : rand(0.35, 0.7);
    pt.size = shape ? rand(2, 5) : rand(3, 7);
    pt.color = color;
    pt.shape = shape;
    n--;
  }
}

function floatText(g, x, y, text, color) {
  const t = g.texts.find((tt) => tt.life <= 0) || g.texts[0];
  t.x = x; t.y = y; t.text = text; t.color = color; t.life = 1;
}

function hitEnemy(g, e, tier, damage = 1) {
  e.hp = (e.hp ?? tier.hp) - damage;
  if (e.hp > 0) {
    e.flashUntil = g.time + tier.hitFlash.duration;
    e.woundedUntil = g.time + WOUNDED_DURATION;
    e.knockbackDir = Math.sign(e.x - g.player.x) || g.player.dir;
    const { color, shape } = tier.woundChip ?? { color: tier.hitFlash.color, shape: 'chip' };
    const bodyHeight = tier.spriteScale ? PLAYER_H * tier.spriteScale :
      tier.sprite.kind === 'sheet' ? PLAYER_H : tier.height;
    burst(g, e.x, e.y - bodyHeight / 2, color, 6, 150, shape);
    return;
  }
  e.alive = false;
  g.score += tier.score;
  burst(g, e.x, e.y - tier.height / 2, '#a45be0', 22, 300);
  burst(g, e.x, e.y - tier.height / 2, tier.hitFlash.color, 8, 220);
  floatText(g, e.x, e.y - tier.height - 10, `+${tier.score}`, '#ffe27a');
  sfx.pop();
  const slot = g.screen.enemies.fixedRoster ? g.screen.enemies.lanes[g.enemies.indexOf(e)] : null;
  const defeatUnlock = slot?.defeatUnlock ?? tier.defeatUnlock;
  if (defeatUnlock) {
    g.unlockedRoutes.add(defeatUnlock);
    const story = g.screen.stories?.find(story => story.requires === defeatUnlock);
    if (story) openStory(g, story);
    else g.onProgress?.(g);
  }
}

// Ray/rectangle entry distance. Use the same test for sight lines and the
// moving tip, including vertical shots and the underside of a timber shelf.
function rayBox({ x, y, dx, dy }, left, right, top, bottom) {
  if ((!dx && (x < left || x > right)) || (!dy && (y < top || y > bottom))) return Infinity;
  const nearX = dx ? ((dx > 0 ? left : right) - x) / dx : -Infinity;
  const farX = dx ? ((dx > 0 ? right : left) - x) / dx : Infinity;
  const nearY = dy ? ((dy > 0 ? top : bottom) - y) / dy : -Infinity;
  const farY = dy ? ((dy > 0 ? bottom : top) - y) / dy : Infinity;
  const entry = Math.max(0, nearX, nearY);
  return entry <= Math.min(farX, farY) ? entry : Infinity;
}

function rightBoundary(g) {
  const { gate, bounds } = g.screen;
  return gate && !g.unlockedRoutes.has(gate.requires) ? gate.x : bounds.right;
}

function clearDistance(g, ray) {
  const screen = g.screen;
  const { x, y, dx, dy } = ray;
  let distance = Math.min(dx ? ((dx > 0 ? rightBoundary(g) : screen.bounds.left) - x) / dx : Infinity,
    dy ? ((dy > 0 ? H : 0) - y) / dy : Infinity);
  for (const s of screen.solids) {
    distance = Math.min(distance, rayBox(ray, s.x0, s.x1, s.top, s.bottom ?? H));
  }
  return distance;
}

function bowTarget(g, enemy) {
  if (!enemy.alive || !(enemy.hp > 0)) return;
  const tier = ENEMY_TIERS[enemy.tier ?? DEFAULT_ENEMY_TIER];
  const left = g.screen.bounds.left, right = rightBoundary(g);
  const y = enemy.y - tier.height / 2;
  if (enemy.x >= left && enemy.x <= right && y >= 0 && y <= H) return { x: enemy.x, y, tier };
}

function aim(from, to) {
  const x = to.x - from.x, y = to.y - from.y;
  const distance = Math.hypot(x, y);
  return { x: from.x, y: from.y, dx: distance ? x / distance : 1, dy: distance ? y / distance : 0, distance };
}

function shoot(g) {
  const { x, y, dir } = g.player;
  const origin = { x, y: y - PLAYER_H / 2 };
  const damage = g.inventory.has('barbed-arrow') ? 2 : 1;
  let best;
  for (const enemy of g.enemies) {
    const center = bowTarget(g, enemy);
    if (!center) continue;
    const ray = aim(origin, center);
    // Equal distances keep the earlier roster slot.
    if ((!best || ray.distance < best.distance) && ray.distance < clearDistance(g, ray)) {
      best = { ...ray, target: enemy, spawnedAt: enemy.spawnedAt, damage, remaining: Math.hypot(W, H) };
    }
  }
  return best ?? { x, y: y - 20, dx: dir, dy: 0, remaining: BOW_RANGE, damage };
}

function updateArrow(g, dt) {
  const arrow = g.arrow;
  if (!arrow) return;
  // Track the original enemy only. Continue on the last heading if it dies,
  // leaves the room or its spawn slot is recycled.
  const locked = arrow.target;
  if (locked) {
    const center = g.enemies.includes(locked) && locked.spawnedAt === arrow.spawnedAt && bowTarget(g, locked);
    if (center) Object.assign(arrow, aim(arrow, center));
    else arrow.target = null;
  }
  const limit = Math.min(arrow.remaining, clearDistance(g, arrow));
  const step = ARROW_SPEED * dt;
  let nearest = Math.min(step, limit);
  let target;
  for (const enemy of g.enemies) {
    const center = bowTarget(g, enemy);
    if (!center) continue;
    const { tier } = center;
    const distance = rayBox(arrow, enemy.x - tier.width / 2, enemy.x + tier.width / 2, enemy.y - tier.height, enemy.y);
    if (distance < nearest) {
      nearest = distance;
      target = { enemy, tier };
    }
  }
  if (target) hitEnemy(g, target.enemy, target.tier, arrow.damage);
  if (target || step >= limit) g.arrow = null;
  else {
    arrow.x += step * arrow.dx;
    arrow.y += step * arrow.dy;
    arrow.remaining -= step;
  }
}

function shieldSlot(g, index) {
  if (g.inventory.has('gilded-lorica')) return g.gildedShields[index] ? index : undefined;
  if (index === 0 && g.shield) return 'shield';
  if (index === Number(g.inventory.has('armor')) && g.secondShield) return 'secondShield';
  if (index === Number(g.inventory.has('armor')) + Number(g.inventory.has('pyramid-armor')) &&
      g.thirdShield) return 'thirdShield';
}

export const heartIsShielded = (g, index) => shieldSlot(g, index) !== undefined;

function loseHearts(g, damage = 1) {
  cancelPlayerIdle(g);
  if (g.doorHold) {
    g.doorHold = null;
    g.doorBlocked = true;
  }
  const previous = g.lives;
  while (damage-- > 0 && g.lives > 0) {
    const shield = shieldSlot(g, g.lives - 1);
    if (typeof shield === 'number') g.gildedShields[shield] = false;
    else if (shield) g[shield] = false;
    else g.lives--;
  }
  g.heartFx.fill(0, g.lives, previous);
  sfx.hurt();
  if (navigator.vibrate) navigator.vibrate(60);
}

function gainHeart(g) {
  g.heartFx[g.lives] = 9;
  g.heartGainAt[g.lives] = g.time;
  g.lives++;
  sfx.gainLife();
}

function collectHeart(g) {
  if (g.lives >= MAX_LIVES) return;
  for (const heart of g.hearts) {
    if (heart.collectedAt != null) continue;
    const y = floatingHeartY(heart, g.time);
    if (!touchesHeart(g.player, heart.x, y)) continue;

    heart.collectedAt = g.time;
    heart.pickupY = y;
    g.collectedHearts.add(heart.key);
    gainHeart(g);
    if (g.legacy) {
      try { localStorage.setItem(HEARTS_KEY, JSON.stringify([...g.collectedHearts])); } catch { /* storage unavailable */ }
    }
    g.onProgress?.(g);
    break;
  }
}

function saveCheckpoint(g, flag) {
  g.checkpoint = { level: g.level.id, screen: g.screen.id, x: flag.x, y: flag.y };
  let saved = g.onProgress?.(g);
  if (g.legacy) {
    try { localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(g.checkpoint)); saved = true; }
    catch { /* the checkpoint is still available for this session */ }
  }
  g.toast.text = saved ? 'Checkpoint saved' : 'Checkpoint set for this session';
  g.toast.t = 0;
}

function hurtPlayer(g, fromX, damage) {
  const p = g.player;
  g.edgeT = 0;
  loseHearts(g, damage);
  if (g.lives <= 0) {
    burst(g, p.x, p.y - 50, '#ff7a1a', 30, 320);
    killPlayer(g);
    return;
  }
  p.invuln = INVULN;
  p.damageBlink = true;
  p.stun = 0.28;
  const kd = p.x < fromX ? -1 : 1;
  p.vx = 380 * kd;
  p.vy = -440;
  p.onGround = false;
  g.onProgress?.(g);
}

function takeDeathCoins(g) {
  g.coinsLostOnDeath = Math.floor(g.coinCount / 2);
  g.coinCount -= g.coinsLostOnDeath;
}

function killPlayer(g) {
  g.player.dead = true;
  g.arrow = null;
  const active = activeAbility(g);
  if (active) g.abilityTimers[active] = ABILITIES[active].recharge;
  takeDeathCoins(g);
  g.coinLossFx = null;
  g.collectedHearts.clear();
  if (g.legacy) {
    try { localStorage.removeItem(HEARTS_KEY); } catch { /* storage unavailable */ }
  }
  g.onProgress?.(g);
}

function gameOver(g) {
  g.state = 'over';
  g.slide = null;
  if (g.score > g.best) {
    g.best = g.score;
    if (!g.disposable) {
      try { localStorage.setItem(BEST_KEY, String(g.best)); } catch { /* storage unavailable */ }
    }
  }
  sfx.over();
  g.onProgress?.(g);
  if (g.onGameOver) g.onGameOver(g);
}

function pendingCapture(g) {
  const scene = g.screen.capture;
  if (scene && g.storiesSeen.has(scene.after) && !g.unlockedRoutes.has(scene.completes)) return scene;
}

function pendingStoryTransfer(g) {
  const transfer = g.screen.storyTransfer;
  if (transfer && g.storiesSeen.has(transfer.after) && !g.unlockedRoutes.has(transfer.completes)) return transfer;
}

function canTravel(g) {
  return g.state === 'playing' && !g.player.dead && !g.slide && !g.fade && !g.story && !g.intro &&
    !g.interaction && !g.voyage && !pendingCapture(g) && !pendingStoryTransfer(g);
}

export function nearbyDoor(g) {
  const p = g.player;
  if (!canTravel(g) || !p.onGround || p.stun > 0) return;
  const isNear = d => Math.abs(p.x - d.x) < (p.w + d.w) / 2 && p.y === d.y;
  const door = g.screen.doors.find(d => isNear(d) && doorIsVisible(g, d));
  const { port } = g.screen;
  if (port && g.unlockedRoutes.has('coastal-travel') && isNear(port) &&
      (!door || Math.abs(p.x - port.x) < Math.abs(p.x - door.x))) return port;
  return door;
}

function routeIsUnlocked(g, door) {
  return !door.requires || g.unlockedRoutes.has(door.requires);
}

export function doorIsVisible(g, door) {
  return !door.hideUntilUnlocked || routeIsUnlocked(g, door);
}

function isStoryDoor(g, door) {
  return door.story?.onTalk && (!door.target || !routeIsUnlocked(g, door));
}

function npcQuestStory(g, npc) {
  const { request, reward } = npc.quest;
  if (!g.storiesSeen.has(request.id)) return request;
  if (!g.storiesSeen.has(reward.id) && g.inventory.has(reward.consumes)) return reward;
  if (!npc.shop) return g.storiesSeen.has(reward.id) ? reward : request;
}

export function doorPromptLabel(g, door) {
  if (!routeIsUnlocked(g, door)) return door.lockedLabel;
  if (door.requestedItem && g.inventory.has(door.requestedItem) &&
      !g.unlockedRoutes.has(door.unlocks)) return 'Give the Holy Grail';
  if (door.passage && !g.passageOffered) return door.label;
  if (door.quest) {
    const story = npcQuestStory(g, door);
    if (story === door.quest.reward && !g.storiesSeen.has(story.id)) return door.quest.turnInLabel;
    if (!story && door.shop) return 'Repair shields';
  }
  if (door.requestedItem && g.unlockedRoutes.has(door.unlocks)) return 'Passage granted';
  return door.label;
}

// The same grounded overlap controls the prompt, pointer routing and hold.
export function nearbyHoldTarget(g) {
  const door = nearbyDoor(g);
  if (door && ((door.target && routeIsUnlocked(g, door)) ||
      isStoryDoor(g, door) || door.quest || door.shop || door.chief || door.port || (door.passage && !g.passageOffered) ||
      (door.requestedItem && !g.unlockedRoutes.has(door.unlocks)))) return door;
  const { flag, id } = g.screen;
  const p = g.player;
  if (!flag || !canTravel(g) || !p.onGround || p.stun > 0) return;
  if (p.y !== flag.y || Math.abs(p.x - flag.x) > FLAG_REACH) return;
  if (g.checkpoint?.level === g.level.id && g.checkpoint.screen === id) return;
  return flag;
}

export const ringY = target => target.y - (target.h ?? FLAG_HEIGHT) - 32;

// Keep the ring and its label below the HUD, including the extra touch
// area beneath each ability. Move inward on high ledges to clear the hero.
export function holdPromptPosition(target, view) {
  const y = ringY(target);
  const clear = (76 + (view.safe?.top ?? 0) - view.oy) / view.scale;
  if (y - 26 < clear) {
    return { x: target.x + (target.x < W / 2 ? 116 : -116), y: clear + 26, beside: true };
  }
  return { x: target.x, y, beside: y < 145 || y - 70 < clear };
}

function updateHold(g, dt, input) {
  const target = input.doorHeld && nearbyHoldTarget(g);
  const dir = Math.abs(input.moveX) > .25 ? Math.sign(input.moveX) : 0;
  // A stick already pushed when the hold starts can stay down. A new
  // movement or jump cancels it and takes control immediately.
  const hold = g.doorHold;
  if (!input.doorHeld) g.doorBlocked = false;
  else if (input.jumpHeld || (hold && (target !== hold.target || (dir && dir !== hold.dir)))) {
    g.doorBlocked = true;
  }
  if (!target || g.doorBlocked) {
    g.doorHold = null;
    g.doorProgress = Math.max(0, g.doorProgress - dt * 6);
    return;
  }
  // Count the tap-disambiguation interval toward the one second hold.
  g.doorHold ??= { target, elapsed: 0, duration: HOLD_DURATION - (input.doorLead || 0) };
  g.doorHold.dir = dir;
  g.doorHold.elapsed += dt;
  g.doorProgress = Math.min(1, g.doorHold.elapsed / g.doorHold.duration);
}

// A paid recall is travel, never a restart. Only an activated, still valid
// flag qualifies. An old save without one can still restart at the usual start.
export function checkpointOffer(g, rome = false) {
  if (!canTravel(g) || g.capture || g.lives <= 0) return null;
  const flag = rome ? null : validCheckpoint(g.checkpoint);
  if (!rome && !flag) return null;
  const { level, entry } = startingPoint(flag);
  const screen = screenAt(level, entry.screen);
  if (!canStand(screen, entry)) return null;
  if ((!rome || !g.checkpoint) && screen === g.screen && g.player.y === entry.y &&
      Math.abs(g.player.x - entry.x) < 2) return null;
  return { screen, level, entry, rome, cost: rome ? g.coinCount : Math.floor(g.coinCount / 3) };
}

export function returnToCheckpoint(g, offer) {
  const current = checkpointOffer(g, offer?.rome);
  if (!current || current.screen !== offer?.screen || current.cost !== offer.cost ||
      !g.isScreenReady(current.screen)) return false;
  const { level, entry, cost } = current;
  g.prepareLevel?.(level, entry.screen);
  // Keep a valid route back out of this branch, but never carry the
  // departure room's stack into an unrelated checkpoint.
  if (current.rome || g.level !== level) g.travelStack.length = 0;
  if (current.rome) g.checkpoint = null;
  enterScreen(g, level, entry);
  g.respawn = { x: entry.x, y: entry.y, facing: entry.facing };
  g.coinCount -= cost;
  g.onProgress?.(g);
  return true;
}

export function travelDoor(g, id) {
  if (!canTravel(g)) return false;
  const door = g.screen.doors.find(d => d.id === id);
  if (!door?.target || !routeIsUnlocked(g, door)) return false;
  const origin = g.travelStack.at(-1);
  if (door.returnToOrigin && (!origin || origin.level === door.target.level)) {
    // Checkpoint restarts can leave us inside the branch without a recorded arrival.
    return goToLevel(g, door.target.level, origin?.entry ?? door.target.entry, { via: 'return', door });
  }
  const via = besideDoor(g.screen, door, g.player.x);
  return !!via && goToLevel(g, door.target.level, door.target.entry, { via, door });
}

export function travelEdge(g, side) {
  if (!canTravel(g) || (side !== 'left' && side !== 'right')) return false;
  if (!edgeIsUnlocked(g, side)) return false;
  const origin = g.travelStack.at(-1);
  // Some arrivals provide a way back through an otherwise interior edge.
  if (side === g.returnEdge && origin) return goToLevel(g, origin.level, origin.entry, { via: 'return' });
  const dir = side === 'left' ? -1 : 1;
  const next = g.screenIndex + dir;
  if (g.level.screens[next]) {
    if (!g.isScreenReady(screenAt(g.level, next))) return false;
    startSlide(g, next, dir);
    return true;
  }
  const link = g.level.edges[side];
  if (link === 'wall') return false;
  if (link) return goToLevel(g, link.level, link.entry, { via: edgePoint(g.screen, side) });
  return !!origin && goToLevel(g, origin.level, origin.entry, { via: 'return' });
}

function edgeIsUnlocked(g, side) {
  const requires = side === 'left' ? g.screen.leftRequires : g.screen.rightRequires;
  return !requires || g.unlockedRoutes.has(requires);
}

function updateEdgeHold(g, dt, input) {
  const p = g.player;
  const { left, right } = g.screen.bounds;
  const nearLeft = p.x - p.w / 2 <= left + EDGE_DIST;
  const nearRight = p.x + p.w / 2 >= right - EDGE_DIST;
  // An arrival inside an edge zone must leave it before pushing back out.
  if (!nearLeft && !nearRight) g.edgeArmed = true;
  const atLeft = input.moveX <= -0.5 && nearLeft;
  const atRight = input.moveX >= 0.5 && nearRight;
  const side = atLeft ? 'left' : 'right';
  const next = g.screenIndex + (atLeft ? -1 : 1);
  const link = g.level.edges[side];
  const open = g.level.screens[next] || (link !== 'wall' && (link || g.travelStack.length)) ||
    (side === g.returnEdge && g.travelStack.length);
  if (!g.edgeArmed || g.doorHold || !open || !edgeIsUnlocked(g, side) || (!atLeft && !atRight) || !p.onGround || p.stun > 0) {
    g.edgeT = 0;
    return;
  }
  g.edgeT += dt;
  // While the incoming image decodes, keep the hold cancellable.
  if (g.edgeT >= EDGE_HOLD - 1e-9 && travelEdge(g, side)) g.edgeT = 0;
}

// Keep the outgoing objects frozen. The strip and player share one eased
// progress value, with the player's position already in viewport coordinates.
function startSlide(g, next, dir) {
  const out = { screen: g.screen, coins: g.coins, hearts: g.hearts, enemies: g.enemies };
  const fromX = g.player.x, fromY = g.player.y;
  const target = edgePoint(screenAt(g.level, next), dir > 0 ? 'left' : 'right');
  enterScreen(g, g.level, { screen: next, ...target });
  if (g.reducedMotion) {
    g.onProgress?.(g);
    sfx.slide();
    return;
  }
  g.slide = { out, fromX, fromY, target, dir, t: 0, dur: SLIDE_DUR, progress: 0 };
  g.player.x = fromX;
  g.player.y = fromY;
  g.player.invuln = SLIDE_DUR + 0.3;
  g.onProgress?.(g);
  sfx.slide();
  if (g.onSlideStart) g.onSlideStart(g);
}

function updateSlide(g, dt) {
  const s = g.slide;
  s.t += dt;
  s.progress = easeSlide(Math.min(1, s.t / s.dur));
  g.player.x = s.fromX + (s.target.x - s.fromX) * s.progress;
  g.player.y = s.fromY + (s.target.y - s.fromY) * s.progress;
  if (s.t >= s.dur) {
    g.slide = null;
    if (g.onSlideEnd) g.onSlideEnd(g);
  }
}

function updateFade(g, dt) {
  const f = g.fade;
  if (f.door && f.walk < 1) {
    f.walk = Math.min(1, f.walk + dt / DOOR_WALK);
    return;
  }
  f.t += dt;
  if (!f.entered && f.t >= f.half) {
    if (!g.isScreenReady(screenAt(f.level, f.entry.screen))) {
      f.t = f.half;
      f.wait = (f.wait || 0) + dt;
      return;
    }
    enterScreen(g, f.level, f.entry);
    g.returnEdge = f.entry.returnEdge ?? null;
    f.entered = true;
    f.wait = 0;
    g.onProgress?.(g);
  }
  if (f.t >= 2 * f.half) g.fade = null;
}

function finishStoryTransfer(g, { destination: { level, entry }, completes }) {
  if (!goToLevel(g, level, entry, { via: 'story-transfer' })) return;
  const point = g.fade.entry;
  g.checkpoint = { level, screen: screenAt(g.fade.level, point.screen).id, x: point.x, y: point.y };
  g.capture = null;
  g.unlockedRoutes.add(completes);
  g.onProgress?.(g);
}

function updateCapture(g, dt, input) {
  const scene = pendingCapture(g);
  if (!scene) return false;
  input.attack = false;
  // A save made on the capture parchment resumes at the transfer.
  if (g.storiesSeen.has(scene.story.id)) {
    finishStoryTransfer(g, scene);
  } else {
    if (!g.capture) {
      cancelGameplayInput(g);
      cancelPlayerIdle(g);
      g.player.attackT = 9;
      g.capture = { elapsed: 0 };
    }
    g.capture.elapsed += dt;
    if (g.reducedMotion || g.capture.elapsed >= CAPTURE_DURATION) openStory(g, scene.story);
  }
  return true;
}

export function update(g, dt, input) {
  if (g.story || g.interaction) { input.attack = false; return; }
  if (g.intro) {
    const event = updateIntro(g.intro, dt, input.moveX, g.reducedMotion);
    input.attack = false;
    if (event === 'story') {
      if (g.storiesSeen.has(g.intro.story.id)) g.intro.phase = 'gear';
      else openStory(g, g.intro.story);
    } else if (event === 'done') finishIntro(g);
    return;
  }
  g.time += dt;
  updateEffects(g, dt);
  if (g.state !== 'playing') { input.attack = false; return; }
  if (!g.player.dead) updateAbilityTimers(g, dt);

  if (g.slide || g.fade) {
    input.attack = false;
    updateAbilityHold(g, dt, null);
    if (g.slide) updateSlide(g, dt);
    else updateFade(g, dt);
    g.doorBlocked = !!input.doorHeld;
    return;
  }

  if (g.voyage || (g.screen.port?.port === 'north-coast' &&
      g.unlockedRoutes.has('coastal-travel') && !g.unlockedRoutes.has('family-voyage-arrived'))) {
    input.attack = false;
    if (!g.voyage) {
      g.voyage = { elapsed: 0 };
      g.prepareLevel?.(LEVELS.docks, LEVELS.docks.entries['coastal-travel'].screen);
      cancelGameplayInput(g);
      cancelPlayerIdle(g);
    }
    g.voyage.elapsed += dt;
    if ((g.voyage.elapsed >= (g.reducedMotion ? .85 : VOYAGE_DURATION)) &&
        goToLevel(g, 'docks', 'coastal-travel', { via: 'paid-passage' })) {
      g.voyage = null;
      g.unlockedRoutes.add('family-voyage-arrived');
      g.onProgress?.(g);
    }
    return;
  }

  const p = g.player;
  if (p.dead) {
    p.deadT += dt;
    if (p.deadT > 0.9) gameOver(g);
    return;
  }
  if (updateCapture(g, dt, input)) return;
  const transfer = pendingStoryTransfer(g);
  if (transfer) {
    input.attack = false;
    finishStoryTransfer(g, transfer);
    return;
  }

  // Screen entries trigger anywhere. A spot measures distance from the feet.
  const story = g.screen.stories?.find(({ id, at, requires, onTalk }) => !onTalk &&
    id !== g.screen.capture?.story.id && !g.storiesSeen.has(id) &&
    (!requires || g.unlockedRoutes.has(requires)) &&
    (!at || Math.hypot(p.x - at.x, p.y - at.y) <= at.radius));
  if (story) {
    input.attack = false;
    openStory(g, story);
    return;
  }

  updateAbilityHold(g, dt, input.abilityPress);
  const hasInput = input.active || input.moveX || input.jumpHeld || input.attack || input.doorHeld || input.abilityPress;
  const warded = abilityEffectRemaining(g, 'ward') > 0;
  const attackMultiplier = abilityEffectRemaining(g, 'standard') > 0 ? 2 : 1;

  // --- movement & jumping
  p.invuln = Math.max(0, p.invuln - dt);
  p.stun = Math.max(0, p.stun - dt);
  const moveDir = Math.abs(input.moveX) > 0.05 ? Math.sign(input.moveX) : 0;
  updateHold(g, dt, input);
  const dashing = abilityEffectRemaining(g, 'dash') > 0;
  if (dashing && !g.doorHold && p.stun <= 0) {
    // Use the regular fixed-step collision path, including locked story bounds.
    p.vx = 750 * p.dir;
    p.vy = 0;
  } else if (g.doorHold) {
    p.vx = 0;
  } else if (p.stun <= 0) {
    steer(p, input.moveX, dt, abilityEffectRemaining(g, 'fleet-foot') > 0 ? 1.35 : 1);
    if (moveDir) p.dir = moveDir;
  }
  if (!dashing && tryJump(p, g.screen, moveDir, input.jumpHeld, dt)) {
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
    p.attackId++;
    p.cooldown = ATTACK.cooldown;
    p.attackBuffer = 0;
    sfx.slash();
  }

  const prevX = p.x;
  let prevY = p.y;
  const right = rightBoundary(g);
  const screen = right === g.screen.bounds.right ? g.screen : { ...g.screen, bounds: { ...g.screen.bounds, right } };
  moveBody(p, dt, screen);
  if (dashing && (!p.vx || p.stun > 0 || abilityEffectRemaining(g, 'dash') <= dt + 1e-9)) {
    g.abilityTimers.dash = ABILITIES.dash.recharge;
    if (!p.stun) p.vx = 0;
  }
  if (p.onGround) p.wallJumpUsed = false;
  updateEdgeHold(g, dt, input);
  if (g.slide || g.fade) return;

  // --- fell into the gap
  if (p.y > H + 110) {
    g.arrow = null;
    if (!warded) loseHearts(g);
    if (g.lives <= 0) {
      killPlayer(g);
      return;
    }
    placePlayer(g, g.respawn, INVULN, true);
    g.onProgress?.(g);
    prevY = p.y;
  }

  // --- enemies
  let stomped = null;
  let stompTime = Infinity;
  const fall = p.y - prevY;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    const prevEnemyX = e.x;
    e.spawnT += dt;
    const tier = ENEMY_TIERS[e.tier ?? DEFAULT_ENEMY_TIER];
    moveEnemy(e, tier, p, dt, g.time);

    const top = e.y - tier.height;
    if (fall <= 0 || prevY > top || p.y < top) continue;
    // Check overlap when the feet cross the moving enemy's top.
    const t = (top - prevY) / fall;
    const playerX = prevX + (p.x - prevX) * t;
    const enemyX = prevEnemyX + (e.x - prevEnemyX) * t;
    if (t < stompTime && Math.abs(playerX - enemyX) < tier.width / 2 + ENEMY_CONTACT_PADDING) {
      stomped = e;
      stompTime = t;
    }
  }
  if (stomped) {
    const tier = ENEMY_TIERS[stomped.tier ?? DEFAULT_ENEMY_TIER];
    p.y = stomped.y - tier.height;
    p.vy = -STOMP_BOUNCE_V;
    p.onGround = false;
    p.coyote = 0;
    // A stomp during windup or the hit window uses this swing's hit on this enemy.
    if (p.attackT <= ATTACK.hitTo) stomped.swordHit = p.attackId;
    hitEnemy(g, stomped, tier, attackMultiplier);
    if (g.story) return;
  }

  updateArrow(g, dt);
  if (g.story) return;

  const hitting = p.attackT >= ATTACK.hitFrom && p.attackT <= ATTACK.hitTo;
  const ax0 = p.dir > 0 ? p.x - 12 : p.x - ATTACK.reach;
  const ax1 = p.dir > 0 ? p.x + ATTACK.reach : p.x + 12;
  let alive = 0;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    alive++;
    if (e === stomped) continue;
    const tier = ENEMY_TIERS[e.tier ?? DEFAULT_ENEMY_TIER];
    const ex0 = e.x - tier.width / 2, ex1 = e.x + tier.width / 2, ey0 = e.y - tier.height;
    if (hitting && e.swordHit !== p.attackId && ex1 > ax0 && ex0 < ax1 && e.y > p.y - 120 && ey0 < p.y + 10) {
      e.swordHit = p.attackId;
      hitEnemy(g, e, tier, (g.inventory.has('magic-sword') ? 2 : 1) * attackMultiplier);
      if (g.story) return;
      if (!e.alive) alive--;
      continue;
    }
    // Harmless for half a second after spawning so a fresh enemy can't ambush.
    if (!warded && p.invuln <= 0 && e.spawnT > 0.5 &&
        Math.abs(p.x - e.x) < tier.width / 2 + ENEMY_CONTACT_PADDING && ey0 + 6 < p.y && e.y > p.y - 88) {
      hurtPlayer(g, e.x, tier.contactDamage);
      if (p.dead) return;
    }
  }
  const targetEnemies = g.screen.enemies.fixedRoster
    ? g.screen.enemies.lanes.filter(spawn => enemySlotOpen(g, spawn)).length : Math.min(g.screen.enemies.max, g.score >= 150 ? 4 : 3);
  if (alive < targetEnemies && g.spawnTimer < 0) g.spawnTimer = rand(2.5, 4.5);
  if (g.spawnTimer >= 0) {
    g.spawnTimer -= dt;
    if (g.spawnTimer < 0) {
      spawnEnemy(g, g.screen.enemies.fixedRoster ? DEEP_RESPAWN_CLEARANCE : ENEMY_SPAWN_RADIUS);
    }
  }

  collectHeart(g);

  // --- coins
  const bx = p.x, by = p.y - PLAYER_H / 2;
  let remaining = 0;
  for (const coin of g.coins) {
    if (!coin.alive) continue;
    if (Math.hypot(coin.x - bx, coin.y - by) < COIN_PICKUP_R) {
      coin.alive = false;
      g.collectedCoins.add(coin.key);
      g.score += COIN_SCORE;
      g.coinCount++;
      burst(g, coin.x, coin.y, '#ffd84a', 16, 260);
      burst(g, coin.x, coin.y, '#fffbe0', 8, 160);
      floatText(g, coin.x, coin.y - 26, '+25', '#ffe27a');
      sfx.coin();
      continue;
    }
    remaining++;
  }
  if (g.coins.length && remaining === 0 && !g.coinsCleared) {
    g.coinsCleared = true;
    g.toast.text = 'Coins cleared!';
    g.toast.t = 0;
    sfx.cleared();
  }
  if (collectItem(g)) return;
  // An enemy hit even on the last tick interrupts the hold.
  if (g.doorHold && g.doorProgress === 1) {
    const { target } = g.doorHold;
    if (target === g.screen.flag || isStoryDoor(g, target) ||
        target.requestedItem || target.quest || target.shop || target.chief || target.port) {
      if (nearbyHoldTarget(g) === target) {
        const questStory = target.quest && npcQuestStory(g, target);
        if (target === g.screen.flag) saveCheckpoint(g, target);
        else if (questStory) openStory(g, questStory);
        else if (target.shop) g.interaction = { ...target.shop, kind: 'shop' };
        else if (target.port) g.interaction = { kind: 'coastal' };
        else if (isStoryDoor(g, target)) openStory(g, target.story);
        else if (target.chief) {
          // Keep the chief on the rescue quest until the family has reached Ostia.
          if (g.unlockedRoutes.has('village-open') && g.unlockedRoutes.has('family-voyage-arrived')) {
            g.interaction = { kind: 'passage', passage: target.passage };
          } else {
            const storyId = g.unlockedRoutes.has('nemesis-defeated') ? 'chief-opens-village' : 'chief-nemesis';
            openStory(g, g.screen.stories.find(story => story.id === storyId));
          }
        } else if (handoffItem(g, target, target.requestedItem)) {
          g.toast.text = 'Passage granted. The trireme is ready.';
          g.toast.t = 0;
        } else if (target.passage && !g.passageOffered) {
          g.passageOffered = true;
          g.interaction = { kind: 'passage', passage: target.passage };
          g.onProgress?.(g);
        } else openStory(g, target.story);
      }
      g.doorHold = null;
      g.doorProgress = 0;
      g.doorBlocked = true;
    } else travelDoor(g, target.id);
  }
  updatePlayerIdle(g, dt, hasInput);
}

function updateEffects(g, dt) {
  if (g.coinLossFx && g.time - g.coinLossFx.startedAt >= COIN_LOSS_DURATION) g.coinLossFx = null;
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
