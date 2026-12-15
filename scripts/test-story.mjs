import assert from 'node:assert/strict';
import test from 'node:test';
import {
  beginIntro, captureProgress, createGame, dismissStory, goToLevel, restoreProgress, skipIntro, startGame,
  travelEdge, update,
} from '../docs/js/game.js';
import { INTRO_GEAR_X, INTRO_EXIT_X } from '../docs/js/intro.js';
import { createSaveStore } from '../docs/js/saves.js';
import { LEVELS, START, screenAt } from '../docs/js/screens.js';
import { createStoryDialog } from '../docs/js/story.js';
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
  for (let i = 0; i < 15 / STEP && !reached(); i++) update(game, STEP, input);
  assert(reached(), 'did not reach the expected phase within 15 seconds');
}

function store() {
  let data = null;
  return createSaveStore({
    getItem: () => data,
    setItem: (_key, value) => { data = value; },
  });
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

test('the parchment keeps keyboard input and focus until its closing animation finishes', async t => {
  const animations = [];
  const elements = Object.fromEntries(['story', 'story-panel', 'story-heading', 'story-text', 'story-next', 'story-skip']
    .map(id => [id, Object.assign(new EventTarget(), {
      hidden: true,
      focus() { document.activeElement = this; },
      animate() { return { finished: new Promise(resolve => animations.push(resolve)) }; },
    })]));
  const window = new EventTarget();
  globalThis.document = { getElementById: id => elements[id] };
  globalThis.addEventListener = window.addEventListener.bind(window);
  t.after(() => {
    delete globalThis.document;
    delete globalThis.addEventListener;
  });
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
  dialog.show(startingScreen.introStory, true);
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

test('the prologue plays in order and freezes normal hazards until the gear and exit', () => {
  const game = gameWithProgress({ introDone: false });
  assert(beginIntro(game));
  assert(!beginIntro(game));
  const before = captureProgress(game);
  const input = { moveX: 1, jumpHeld: true, attack: true, doorHeld: true };
  for (const phase of ['family', 'approach', 'fall', 'abduction', 'rise', 'story']) {
    tickUntil(game, () => game.intro.phase === phase, input);
    assert.equal(game.intro.x, start.x);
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
  tickUntil(game, () => game.intro.phase === 'exit', input);
  assert(Math.abs(game.intro.x - INTRO_GEAR_X) <= 24);
  assert.equal(game.introDone, false);
  tickUntil(game, () => game.intro.phase === 'depart', input);
  assert.equal(game.intro.x, INTRO_EXIT_X);
  tickUntil(game, () => game.intro.phase === 'arrival');
  tickUntil(game, () => game.intro === null);
  assert.equal(game.introDone, true);
  assert.deepEqual(captureProgress(game).location, before.location);
  assert.equal(game.score, 0);
  update(game, STEP, { moveX: 1 });
  assert(game.player.x > start.x);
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
  }
});

test('reduced motion keeps the same story and gear steps and bypasses the exit fade', () => {
  const game = gameWithProgress({ introDone: false });
  game.reducedMotion = true;
  assert(beginIntro(game));
  for (let i = 0; i < 4 / STEP; i++) update(game, STEP, idle());
  assert.equal(game.story, startingScreen.introStory);
  assert(dismissStory(game));
  tickUntil(game, () => game.intro.phase === 'depart', { moveX: 1 });
  update(game, STEP, idle());
  update(game, STEP, idle());
  assert.equal(game.intro, null);
  assert.equal(game.introDone, true);
});
