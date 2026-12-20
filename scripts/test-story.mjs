import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import {
  beginIntro, captureProgress, createGame, dismissStory, goToLevel, nearbyHoldTarget, reopenStory, replayableStory,
  restoreProgress, skipIntro, startGame, travelEdge, update,
} from '../docs/js/game.js';
import { INTRO_BACKGROUND_SCREEN, INTRO_GEAR_X, introSceneVisible } from '../docs/js/intro.js';
import { render } from '../docs/js/render.js';
import { createSaveStore } from '../docs/js/saves.js';
import { H, LEVELS, START, W, screenAt } from '../docs/js/screens.js';
import { createStoryDialog, journalEntries } from '../docs/js/story.js';
import { STEP } from '../docs/js/world.js';

const start = LEVELS[START.level].entries[START.entry];
const startingScreen = screenAt(LEVELS[START.level], start.screen);
const idle = () => ({ moveX: 0 });

function gameWithProgress(progress) {
  const game = createGame({ legacy: false });
  restoreProgress(game, progress);
  return game;
}

function tickUntil(game, reached, input = idle()) {
  let steps = 0;
  for (; steps < 15 / STEP && !reached(); steps++) update(game, STEP, input);
  assert(reached(), 'did not reach the expected phase within 15 seconds');
  return steps * STEP;
}

function store() {
  let data = null;
  return createSaveStore({
    getItem: () => data,
    setItem: (_key, value) => { data = value; },
  });
}

function drawIntroFrame(game, scale = 1) {
  const frame = { bots: [], slimes: [], eyes: [], labels: [], rotations: [], arrows: [] };
  const origins = [];
  let x = 0;
  let path;
  const ctx = new Proxy({
    canvas: { width: W, height: H },
    globalAlpha: 1,
    save() { origins.push({ x, alpha: this.globalAlpha }); },
    restore() { ({ x, alpha: this.globalAlpha } = origins.pop()); },
    translate(dx) { x += dx; },
    rotate(angle) { frame.rotations.push(angle); },
    beginPath() { path = { points: [] }; },
    moveTo(x, y) { path.points.push([x, y]); },
    lineTo(x, y) { path.points.push([x, y]); },
    closePath() { path.closed = true; },
    stroke() { path.outline = this.strokeStyle; },
    fill() {
      if (this.fillStyle === '#ff620e') frame.bots.push(x);
      if (this.fillStyle === '#9850bb') frame.slimes.push(x);
      if (this.fillStyle === '#ffe6a6') frame.arrows.push(path);
    },
    ellipse(eyeX, _y, radiusX, radiusY) {
      if (this.fillStyle === '#251820') frame.eyes.push({ x: eyeX, radiusX, radiusY });
    },
    measureText(label) { return { width: label.length * Number.parseFloat(this.font.slice(5)) * .55 }; },
    fillText(label, x, y) {
      frame.labels.push({ label, x, y, alpha: this.globalAlpha, fontSize: Number.parseFloat(this.font.slice(5)) });
    },
    createRadialGradient() { return { addColorStop() {} }; },
  }, { get: (target, name) => target[name] ?? (() => {}) });
  const view = { scale, dpr: 1, ox: 0, oy: 0, vw: W * scale, vh: H * scale };
  render(ctx, game, { idle: {} }, view, { joy: { cx: 0, cy: 0, r: 1, dx: 0, dy: 0, knobR: 1 } });
  return frame;
}

test('entry stories pause the run and autosave once per slot across re-entry, reload and restart', t => {
  const game = gameWithProgress();
  const story = { id: 'test-entry', title: 'A Dispatch', text: 'A letter arrived.' };
  startingScreen.stories = [story];
  t.after(() => { delete startingScreen.stories; });
  const saves = store();
  const first = saves.create({});
  const second = saves.create({});
  game.onProgress = g => saves.update(first, captureProgress(g));

  update(game, STEP, { moveX: 1, jumpHeld: true, doorHeld: true, attack: true });
  assert.equal(game.story, story);
  assert.deepEqual(saves.load(first).progress.storiesSeen, [story.id]);
  const time = game.time;
  const saved = captureProgress(game);
  const pressed = { moveX: 1, jumpHeld: true, attack: true, doorHeld: true };
  update(game, 1, pressed);
  assert.equal(game.time, time);
  assert.deepEqual(captureProgress(game), saved);
  assert.equal(pressed.attack, false);
  assert.equal(game.player.attackId, 0);
  assert(!travelEdge(game, 'right'));
  assert(!goToLevel(game, 'docks', 'east'));
  assert(dismissStory(game));

  assert(travelEdge(game, 'right'));
  tickUntil(game, () => !game.slide);
  assert(travelEdge(game, 'left'));
  tickUntil(game, () => !game.slide);
  update(game, STEP, idle());
  assert.equal(game.story, null);
  restoreProgress(game, saves.load(first).progress);
  startGame(game);
  update(game, STEP, idle());
  assert.equal(game.story, null);

  const otherGame = gameWithProgress(saves.load(second).progress);
  update(otherGame, STEP, idle());
  assert.equal(otherGame.story, story);
});

test('a proximity story waits for its trigger and for the arrival transition to finish', t => {
  const game = gameWithProgress();
  const next = screenAt(game.level, start.screen + 1);
  const story = { id: 'test-spot', title: 'A Marker', text: 'The old road leads east.',
    at: { x: 190, y: 243, radius: 25 } };
  next.stories = [story];
  t.after(() => { delete next.stories; });
  assert(travelEdge(game, 'right'));
  tickUntil(game, () => !game.slide);
  update(game, STEP, idle());
  assert.equal(game.story, null);
  tickUntil(game, () => game.story, { moveX: 1 });
  assert.equal(game.story, story);
  assert(Math.hypot(game.player.x - story.at.x, game.player.y - story.at.y) <= story.at.radius);
});

function storyElements(t, animations) {
  const elements = Object.fromEntries(['story', 'story-panel', 'story-heading', 'story-text', 'story-next', 'story-skip', 'story-browse', 'story-reopen']
    .map(id => [id, Object.assign(new EventTarget(), {
      dataset: {},
      hidden: true,
      focus() { document.activeElement = this; },
      animate() { return { finished: new Promise(resolve => animations.push(resolve)) }; },
    })]));
  elements['story-next'].hidden = false;
  const window = new EventTarget();
  globalThis.document = { getElementById: id => elements[id] };
  globalThis.addEventListener = window.addEventListener.bind(window);
  t.after(() => {
    delete globalThis.document;
    delete globalThis.addEventListener;
  });
  return { elements, window };
}

test('the Story button reopens the current clue without writing to the save', async t => {
  const animations = [];
  const { elements } = storyElements(t, animations);
  const game = gameWithProgress();
  let saveWrites = 0;
  game.onProgress = () => saveWrites++;
  const dialog = createStoryDialog({
    ready: () => true,
    reducedMotion: { matches: true },
    pause: refresh,
    resume: refresh,
    dismiss: () => dismissStory(game),
    reopen: () => reopenStory(game),
  });
  function refresh() { dialog.syncReopen(!!replayableStory(game)); }
  const button = elements['story-reopen'];
  const click = el => el.dispatchEvent(new Event('click'));

  refresh();
  assert(button.hidden, 'unread prologue is unavailable in regular gameplay');
  assert(goToLevel(game, 'fields', 'west'));
  const [clue] = game.screen.stories;
  update(game, STEP, idle());
  assert.equal(game.story, clue);
  dialog.show(game.story);
  assert(button.hidden);
  click(elements['story-next']);
  await new Promise(setImmediate);
  assert(!button.hidden);

  const seen = captureProgress(game).storiesSeen;
  const writes = saveWrites;
  click(button);
  assert(dialog.isOpen());
  assert.equal(game.story, clue);
  assert.equal(elements['story-heading'].textContent, clue.title);
  assert.equal(elements['story-text'].textContent, clue.text);
  assert(button.hidden);
  assert.deepEqual(captureProgress(game).storiesSeen, seen);
  assert.equal(saveWrites, writes);
  assert.deepEqual(animations, []);
  click(elements['story-next']);
  await new Promise(setImmediate);
  assert(!button.hidden);

  assert(travelEdge(game, 'right'));
  refresh();
  assert(button.hidden, 'hidden during the screen transition');
  tickUntil(game, () => !game.slide);
  refresh();
  assert(button.hidden, 'hidden on a screen without a clue');
  click(button);
  assert(!dialog.isOpen());

  restoreProgress(game, { storiesSeen: [startingScreen.introStory.id] });
  refresh();
  assert(!button.hidden, 'the seen prologue can be reread from the start screen');
  click(button);
  assert.equal(game.story, startingScreen.introStory);
  assert(elements['story-skip'].hidden);
});

test('Story, Inventory, Menu and both ability slots share a wrapping row', () => {
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../docs/style.css', import.meta.url), 'utf8');
  const controls = html.match(/<div id="game-controls">([\s\S]*?)<\/div>/)?.[1];
  assert.deepEqual([...controls.matchAll(/<button id="([^"]+)"/g)].map(match => match[1]),
    ['story-reopen', 'inventory-toggle', 'menu-toggle', 'ability-slot', 'ability-slot-2']);
  const layout = css.match(/#game-controls\s*\{([^}]+)\}/)?.[1];
  assert.match(layout, /display:\s*flex\b/);
  assert.match(layout, /flex-wrap:\s*wrap\b/);
  assert.match(layout, /gap:\s*\.5rem/);
});

test('the Story button browses seen Judaea parchments without changing the save', t => {
  const { elements } = storyElements(t, []);
  const game = gameWithProgress({
    location: { level: 'caesarea', screen: 'caesarea-1', x: 251, y: 432, facing: 'right' },
    storiesSeen: ['rhine-deserter', 'caesarea-arrival', 'judaea-story-continues'],
    unlockedRoutes: ['caesarea-passage', 'judaea-complete'],
  });
  game.onProgress = () => assert.fail('browsing wrote progress');
  const dialog = createStoryDialog({
    ready: () => true,
    reducedMotion: { matches: true },
    pause() {},
    resume() {},
    dismiss: () => dismissStory(game),
    reopen: () => reopenStory(game),
    reread: chapter => journalEntries(game.storiesSeen).filter(story => story.chapter === chapter).reverse(),
  });
  const browse = elements['story-browse'];
  const heading = elements['story-heading'];
  const click = element => element.dispatchEvent(new Event('click'));
  dialog.syncReopen(true);
  click(elements['story-reopen']);
  assert(!browse.hidden && elements['story-skip'].hidden);
  assert.equal(heading.textContent, 'The Story Continues');
  click(browse);
  assert.equal(heading.textContent, 'Herod’s Harbour');
  click(browse);
  assert.equal(heading.textContent, 'The Deserter’s Testimony');
  click(browse);
  assert.equal(heading.textContent, 'The Story Continues');
});

test('the reunion Skip scene button dismisses the animated parchment and sends the player to the villa', async t => {
  const { elements } = storyElements(t, []);
  const screen = screenAt(LEVELS['hillfort-pits-2'], 2);
  const game = gameWithProgress({
    location: { level: 'hillfort-pits-2', screen: screen.id, ...screen.respawn.left },
    storiesSeen: ['gibuld-defeated', 'children-rescued'],
    unlockedRoutes: ['hispania-complete', 'gibuld-defeated', 'children-rescued'],
  });
  const illustrations = [];
  let resolveClose;
  const closed = new Promise(resolve => { resolveClose = resolve; });
  const dialog = createStoryDialog({
    ready: () => true,
    reducedMotion: { matches: true },
    pause() {},
    resume: resolveClose,
    dismiss(skipped) {
      assert(skipped);
      assert(dismissStory(game));
    },
    illustrate: kind => illustrations.push(kind),
  });
  update(game, STEP, idle());
  assert(game.story.skippable);
  dialog.show(game.story, 'Skip scene');
  assert.deepEqual(illustrations, ['reunion']);
  assert.equal(elements['story-skip'].textContent, 'Skip scene');
  elements['story-skip'].dispatchEvent(new Event('click'));
  await closed;
  assert(!dialog.isOpen());
  update(game, STEP, idle());
  assert.equal(captureProgress(game).location.screen, 'villa-1');
  assert(game.unlockedRoutes.has('villa-arrived'));
});

test('the ending advances through five cards, restores villa free play, and can be replayed and skipped', async t => {
  const animations = [];
  const { elements, window } = storyElements(t, animations);
  const screen = screenAt(LEVELS.villa, 2);
  const game = gameWithProgress({
    location: { level: 'villa', screen: screen.id, ...screen.meal, facing: 'right' },
    unlockedRoutes: ['villa-arrived'],
  });
  const illustrations = [];
  const dismissals = [];
  let writes = 0;
  game.onProgress = () => writes++;
  const dialog = createStoryDialog({
    ready: () => true,
    reducedMotion: { matches: true },
    pause() {},
    resume() {},
    dismiss(skip) { dismissals.push(skip); assert(dismissStory(game)); },
    reopen: () => reopenStory(game),
    reread: chapter => journalEntries(game.storiesSeen).filter(story => story.chapter === chapter).reverse(),
    illustrate: kind => illustrations.push(kind),
  });
  const click = id => elements[id].dispatchEvent(new Event('click'));
  const key = (key, code = key) => window.dispatchEvent(Object.assign(
    new Event('keydown', { cancelable: true }), { key, code },
  ));
  update(game, STEP, idle());
  assert.equal(game.story?.id, 'game-won');
  const won = captureProgress(game);
  dialog.show(game.story, 'Skip scene');
  const cards = [
    ['Game Won', 'With Gibuld’s key you open the cell. Your son and daughter rush into your arms.', 'pits'],
    ['Over the Alps', 'You lead the children over the Alpine passes and down the old road into Italy.', 'alps'],
    ['Home at the Villa', 'Their mother is waiting at the villa. The children run to her across the courtyard.', 'homecoming'],
    ['At Supper', 'By lamplight you break bread together. The children tell their mother how far they have come.', 'meal'],
    ['Finis', 'Your family is safe. The road from the villa is yours to travel.', undefined],
  ];
  for (const [i, [title, caption, illustration]] of cards.entries()) {
    assert(dialog.isOpen());
    assert.equal(elements['story-heading'].textContent, title);
    assert.equal(elements['story-text'].textContent, caption);
    assert.equal(illustrations.at(-1), illustration);
    assert(!elements['story-skip'].hidden);
    assert.equal(elements['story-next'].textContent, i === 4 ? 'Keep playing' : 'Continue');
    update(game, STEP, { moveX: 1 });
    assert.deepEqual(captureProgress(game), won);
    if (i === 0) key('Enter');
    else if (i === 1) key(' ', 'Space');
    else click('story-next');
  }
  await new Promise(setImmediate);
  assert(!dialog.isOpen());
  assert.deepEqual(dismissals, [false]);
  assert.equal(game.screen.id, 'villa-3');
  update(game, STEP, { moveX: 1 });
  assert(game.player.x > won.location.x);
  assert.equal(game.story, null);

  const beforeReplay = captureProgress(game);
  dialog.syncReopen(true);
  click('story-reopen');
  assert.equal(elements['story-heading'].textContent, 'Game Won');
  click('story-next');
  assert.equal(elements['story-heading'].textContent, 'Over the Alps');
  click('story-skip');
  await new Promise(setImmediate);
  assert(!dialog.isOpen());
  assert.equal(game.story, null);
  assert.deepEqual(dismissals, [false, true]);
  assert.deepEqual(captureProgress(game), beforeReplay);
  assert.equal(writes, 1);
  assert.deepEqual(animations, []);
});

test('the Story button browses seen Judaea parchments without changing the save', t => {
  const { elements } = storyElements(t, []);
  const game = gameWithProgress({
    location: { level: 'caesarea', screen: 'caesarea-1', x: 251, y: 432, facing: 'right' },
    storiesSeen: ['rhine-deserter', 'caesarea-arrival', 'judaea-story-continues'],
    unlockedRoutes: ['caesarea-passage', 'judaea-complete'],
  });
  game.onProgress = () => assert.fail('browsing wrote progress');
  const dialog = createStoryDialog({
    ready: () => true,
    reducedMotion: { matches: true },
    pause() {},
    resume() {},
    dismiss: () => dismissStory(game),
    reopen: () => reopenStory(game),
    reread: chapter => journalEntries(game.storiesSeen).filter(story => story.chapter === chapter).reverse(),
  });
  const browse = elements['story-browse'];
  const heading = elements['story-heading'];
  const click = element => element.dispatchEvent(new Event('click'));
  dialog.syncReopen(true);
  click(elements['story-reopen']);
  assert(!browse.hidden && elements['story-skip'].hidden);
  assert.equal(heading.textContent, 'The Story Continues');
  click(browse);
  assert.equal(heading.textContent, 'Herod’s Harbour');
  click(browse);
  assert.equal(heading.textContent, 'The Deserter’s Testimony');
  click(browse);
  assert.equal(heading.textContent, 'The Story Continues');
});

test('the parchment keeps keyboard input and focus until its closing animation finishes', async t => {
  const animations = [];
  const { elements, window } = storyElements(t, animations);
  const events = [];
  const dialog = createStoryDialog({
    ready: () => true,
    reducedMotion: { matches: false },
    pause: () => events.push('pause'),
    resume: () => events.push('resume'),
    dismiss: skip => events.push(skip ? 'skip' : 'dismiss'),
  });
  window.addEventListener('keydown', () => events.push('gameplay'));
  const key = (name, code = name) => window.dispatchEvent(Object.assign(
    new Event('keydown', { cancelable: true }), { key: name, code },
  ));
  dialog.show(startingScreen.introStory, 'Skip Intro');
  assert.equal(document.activeElement, elements['story-heading']);
  assert.equal(key('Tab'), false);
  assert.equal(document.activeElement, elements['story-next']);
  assert.equal(key(' ', 'Space'), false);
  animations.splice(0).forEach(finish => finish());
  await new Promise(setImmediate);
  assert.equal(animations.length, 2);
  assert(dialog.isOpen());
  key('ArrowRight');
  assert.deepEqual(events, ['pause']);
  animations.splice(0).forEach(finish => finish());
  await new Promise(setImmediate);
  assert(!dialog.isOpen());
  key('ArrowRight');
  assert.deepEqual(events, ['pause', 'dismiss', 'resume', 'gameplay']);
});

test('the prologue uses the original Rome artwork and walking across the flat street starts normal play', () => {
  const game = gameWithProgress({ introDone: false });
  assert(beginIntro(game));
  assert(!beginIntro(game));
  const thirdRomeScreen = screenAt(LEVELS.rome, 2);
  assert.equal(INTRO_BACKGROUND_SCREEN.background, M.backgrounds['rome-3']);
  assert.equal(thirdRomeScreen.background, M.backgrounds['rome-3-ruined-gate']);
  assert.equal(INTRO_BACKGROUND_SCREEN.solids, thirdRomeScreen.solids);
  assert.equal(game.screen, startingScreen);
  const streetY = thirdRomeScreen.solids.at(-1).top;
  assert(introSceneVisible(game.intro));
  const before = captureProgress(game);
  const input = { moveX: 1, jumpHeld: true, attack: true, doorHeld: true };
  for (const phase of ['family', 'approach', 'fall', 'abduction', 'rise', 'story']) {
    tickUntil(game, () => game.intro.phase === phase, input);
    assert.equal(game.intro.y, streetY);
    assert.equal(game.lives, 3);
    assert.equal(game.time, 0);
    assert.deepEqual(captureProgress(game).enemies, before.enemies);
    assert(!travelEdge(game, 'right'));
  }
  assert.equal(game.story, startingScreen.introStory);
  assert.equal(input.attack, false);
  assert.deepEqual(captureProgress(game).storiesSeen, [game.story.id]);
  update(game, 1, input);
  assert.equal(game.intro.phase, 'story');
  assert(dismissStory(game));
  assert.equal(game.intro.phase, 'gear');
  assert.deepEqual(drawIntroFrame(game).arrows, []);
  const walkUntil = (reached, input) => tickUntil(game, () => {
    assert.equal(game.intro.y, streetY);
    return reached();
  }, input);
  walkUntil(() => game.intro.x === 0, { moveX: -1 });
  assert.equal(game.intro.phase, 'gear');
  walkUntil(() => game.intro.phase === 'exit', input);
  assert(Math.abs(game.intro.x - INTRO_GEAR_X) <= 24);
  assert.equal(game.introDone, false);
  for (const scale of [1, .32]) {
    const { labels, arrows } = drawIntroFrame(game, scale);
    const [exit] = labels;
    assert.equal(labels.length, 1);
    assert.equal(exit.label, 'Find your family');
    assert.equal(exit.fontSize, 23);
    assert.equal(arrows.length, 1);
    const [{ points, outline, closed }] = arrows;
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const tipX = Math.max(...xs);
    assert.equal(tipX - Math.min(...xs), 64);
    assert.equal(Math.max(...ys) - Math.min(...ys), 38);
    assert(exit.x < Math.min(...xs));
    assert(tipX >= W - 32 && tipX < W);
    assert.deepEqual(points.filter(([x]) => x === tipX), [[tipX, (Math.max(...ys) + Math.min(...ys)) / 2]]);
    assert.equal(outline, 'rgba(30,15,5,0.85)');
    assert(closed);
  }
  assert.equal(nearbyHoldTarget(game), undefined);
  walkUntil(() => game.intro.x >= W - 4, { moveX: 1 });
  assert(game.intro.x < W);
  update(game, 1, { moveX: 0, doorHeld: true });
  assert.equal(game.intro.phase, 'exit');
  assert.equal(game.doorProgress, 0);
  walkUntil(() => game.intro.phase === 'depart', { moveX: 1 });
  assert(game.intro.x >= W);
  tickUntil(game, () => game.intro.phase === 'arrival');
  assert(!introSceneVisible(game.intro));
  tickUntil(game, () => game.intro === null);
  assert.equal(game.introDone, true);
  assert.deepEqual(captureProgress(game).location, before.location);
  assert.equal(game.score, 0);
  update(game, STEP, { moveX: 1 });
  assert(game.player.x > start.x);
});

test('the hero moves left from his centered family to meet the approaching slimes and gets knocked down', () => {
  const game = gameWithProgress({ introDone: false });
  assert(beginIntro(game));
  const opening = drawIntroFrame(game);
  const [wife, daughter, son, hero] = opening.bots;
  assert(wife < daughter && daughter < son);
  assert.equal((wife + son) / 2, W / 2);
  assert(hero < wife);
  assert.deepEqual(opening.slimes, []);

  const input = { moveX: 1 };
  tickUntil(game, () => game.intro.phase === 'approach', input);
  const entry = drawIntroFrame(game);
  assert.equal(entry.slimes.length, 3);
  assert(entry.slimes.every(x => x < 0));
  tickUntil(game, () => game.intro.progress >= .5, input);
  const approaching = drawIntroFrame(game);
  assert(approaching.bots[3] < hero);
  assert(approaching.slimes[0] > 0 && approaching.slimes[0] < approaching.bots[3]);
  assert(approaching.eyes.at(-1).x < opening.eyes.at(-1).x);
  assert(Math.abs(approaching.rotations.at(-1)) < .01);

  tickUntil(game, () => game.intro.phase === 'fall', input);
  assert(game.intro.x < approaching.bots[3]);
  tickUntil(game, () => game.intro.phase === 'abduction', input);
  assert(drawIntroFrame(game).rotations.at(-1) < -.9);
});

test('the slimes take over three seconds to pull the whole family offscreen while the hero watches with widened eyes', () => {
  const game = gameWithProgress({ introDone: false });
  assert(beginIntro(game));
  const family = drawIntroFrame(game);
  tickUntil(game, () => game.intro.phase === 'abduction' && game.intro.progress >= .33);
  const caught = drawIntroFrame(game);
  const exitTime = tickUntil(game, () => game.intro.progress >= .99);
  assert(exitTime > 3);
  const fleeing = drawIntroFrame(game);
  assert.equal(fleeing.bots.length, 4);
  assert.equal(fleeing.slimes.length, 3);
  for (let i = 0; i < 3; i++) {
    assert(fleeing.bots[i] > W + 40 && fleeing.bots[i] > caught.bots[i]);
    assert(fleeing.slimes[i] > fleeing.bots[i] && fleeing.slimes[i] > caught.slimes[i]);
  }
  const calmEyes = family.eyes.slice(-2);
  const scaredEyes = fleeing.eyes.slice(-2);
  assert.equal(scaredEyes.length, 2);
  for (const [i, eye] of scaredEyes.entries()) {
    assert(eye.x > calmEyes[i].x);
    assert(eye.radiusX > calmEyes[i].radiusX);
    assert(eye.radiusY > calmEyes[i].radiusY);
  }
});

test('the wife, daughter, and son speak in turn in animated bubbles large enough for a phone', () => {
  const game = gameWithProgress({ introDone: false });
  assert(beginIntro(game));
  assert.deepEqual(drawIntroFrame(game).labels, []);
  const scale = .32;
  const lineAt = (phase, progress, speaker, text) => {
    tickUntil(game, () => game.intro.phase === phase && game.intro.progress >= progress);
    const frame = drawIntroFrame(game, scale);
    const [line] = frame.labels;
    assert.equal(frame.labels.length, 1);
    assert.equal(line.label, text);
    assert.equal(line.x, frame.bots[speaker]);
    assert(line.y < game.intro.y - 50);
    assert(line.fontSize * scale >= 16);
    return line;
  };
  const appearing = lineAt('approach', .1, 0, 'No, stop!');
  assert(appearing.alpha > 0 && appearing.alpha < 1);
  assert.equal(lineAt('approach', .45, 0, 'No, stop!').alpha, 1);
  const disappearing = lineAt('approach', .93, 0, 'No, stop!');
  assert(disappearing.alpha > 0 && disappearing.alpha < 1);
  assert.equal(lineAt('abduction', .18, 1, 'Daddy!').alpha, 1);
  const son = lineAt('abduction', .5, 2, 'Help me!');
  assert.equal(son.alpha, 1);
  assert(son.x > W / 2 + 68);
  tickUntil(game, () => game.intro.phase === 'rise');
  assert.deepEqual(drawIntroFrame(game).labels, []);
});

test('loading an unfinished prologue resumes equipped at the original start without showing the pop-up', () => {
  const saves = store();
  const id = saves.create({ introDone: false });
  const game = gameWithProgress(saves.load(id).progress);
  game.onProgress = g => saves.update(id, captureProgress(g));
  assert(beginIntro(game));
  saves.update(id, captureProgress(game));
  const firstLoad = gameWithProgress(saves.load(id).progress);
  assert.equal(firstLoad.intro, null);
  assert.equal(firstLoad.introDone, true);

  tickUntil(game, () => game.story);
  assert.equal(game.story, startingScreen.introStory);
  assert(dismissStory(game));
  tickUntil(game, () => game.intro.phase === 'exit', { moveX: 1 });
  saves.update(id, captureProgress(game));
  assert.equal(saves.load(id).progress.introDone, false);
  const secondLoad = gameWithProgress(saves.load(id).progress);
  update(secondLoad, STEP, idle());
  assert.equal(secondLoad.intro, null);
  assert.equal(secondLoad.story, null);
  assert.equal(secondLoad.introDone, true);
  assert.equal(secondLoad.player.x, start.x);
  assert.deepEqual([...secondLoad.storiesSeen], [startingScreen.introStory.id]);

  const old = gameWithProgress();
  update(old, STEP, idle());
  assert.equal(old.intro, null);
  assert.equal(old.story, null);
});

test('skip saves the equipped start immediately, including while the parchment is open', () => {
  for (const atStory of [false, true]) {
    const saves = store();
    const id = saves.create({ introDone: false });
    const game = gameWithProgress(saves.load(id).progress);
    game.onProgress = g => saves.update(id, captureProgress(g));
    assert(beginIntro(game));
    if (atStory) tickUntil(game, () => game.story);
    assert(skipIntro(game));
    assert(!skipIntro(game));
    assert.equal(game.story, null);
    assert.equal(saves.load(id).progress.introDone, true);
    const loaded = gameWithProgress(saves.load(id).progress);
    assert.equal(loaded.player.x, start.x);
    assert.equal(loaded.intro, null);
    assert.equal(loaded.introDone, true);
    assert.equal(loaded.storiesSeen.has(startingScreen.introStory.id), atStory);
    assert.deepEqual(journalEntries(loaded.storiesSeen), atStory ? [startingScreen.introStory] : []);
  }
});

test('reduced motion keeps the same story and gear steps and bypasses the exit fade', () => {
  const game = gameWithProgress({ introDone: false });
  game.reducedMotion = true;
  assert(beginIntro(game));
  const stillScene = (phase, from, to, label) => {
    tickUntil(game, () => game.intro.phase === phase && game.intro.progress >= from);
    const first = drawIntroFrame(game);
    tickUntil(game, () => game.intro.phase === phase && game.intro.progress >= to);
    const last = drawIntroFrame(game);
    assert.equal(first.labels.length, 1);
    assert.equal(first.labels[0].label, label);
    assert.equal(first.labels[0].alpha, 1);
    assert.deepEqual(last, first);
  };
  stillScene('approach', .07, .93, 'No, stop!');
  stillScene('abduction', .05, .45, 'Daddy!');
  stillScene('abduction', .55, .95, 'Help me!');
  tickUntil(game, () => game.story);
  assert.equal(game.story, startingScreen.introStory);
  assert(dismissStory(game));
  tickUntil(game, () => game.intro.phase === 'depart', { moveX: 1 });
  update(game, STEP, idle());
  update(game, STEP, idle());
  assert.equal(game.intro, null);
  assert.equal(game.introDone, true);
});
