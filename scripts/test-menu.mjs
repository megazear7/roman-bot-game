import assert from 'node:assert/strict';
import test from 'node:test';
import { captureProgress, createGame, reopenStory, restoreProgress, slotAbility } from '../docs/js/game.js';
import { ABILITIES } from '../docs/js/items.js';
import { createMenu } from '../docs/js/menu.js';
import { render } from '../docs/js/render.js';
import { journalEntries } from '../docs/js/story.js';

function menuFixture(t, game, reducedMotion = false) {
  const animations = [];
  class Element extends EventTarget {
    children = [];
    dataset = {};
    attributes = new Map();
    text = '';

    set textContent(value) { this.text = String(value); }
    get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
    get childElementCount() { return this.children.length; }
    setAttribute(name, value) { this.attributes.set(name, value); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.text = ''; this.children = children; }
    focus() { document.activeElement = this; }
    click() { this.dispatchEvent(new Event('click')); }
    animate() { return { finished: new Promise(resolve => animations.push(resolve)) }; }
  }
  const ids = ['menu', 'menu-panel', 'menu-heading', 'menu-content', 'menu-status'];
  const elements = new Map(ids.map(id => [id, new Element()]));
  const [root, panel, heading, content] = elements.values();
  const window = new EventTarget();
  globalThis.document = { getElementById: id => elements.get(id), createElement: () => new Element() };
  globalThis.addEventListener = window.addEventListener.bind(window);
  globalThis.matchMedia = () => ({ matches: reducedMotion });
  t.after(() => {
    delete globalThis.document;
    delete globalThis.addEventListener;
    delete globalThis.matchMedia;
  });
  const events = [];
  const menu = createMenu({ saves: { list: () => [], persistent: true }, actions: {
    ready: () => true,
    stats: () => ({ score: game.score, coins: game.coinCount }),
    journal: () => journalEntries(game.storiesSeen),
    abilities: () => [...game.ownedAbilities].map(id => ({ id, ...ABILITIES[id], slot: [game.slottedAbility, game.secondSlottedAbility].indexOf(id) })),
    slotAbility: (id, slot) => slotAbility(game, id, slot),
    replay(story) {
      assert(root.hidden);
      events.push(reopenStory(game, story)?.id);
    },
    volume: () => .4,
    setVolume: value => events.push(value),
    pause: () => events.push('pause'),
    resume: () => events.push('resume'),
  } });
  return {
    menu, root, panel, heading, content, events, animations,
    escape: () => window.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' })),
    async finish(count) {
      assert.equal(animations.length, count);
      animations.splice(0).forEach(resolve => resolve());
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}

test('coins appear in the canvas HUD and the pause menu, with score only in the pause menu', async t => {
  const game = createGame({ legacy: false });
  restoreProgress(game, { score: 325, collectedCoins: ['one', 'two'] });
  const labels = [];
  const images = [];
  const ctx = new Proxy({
    canvas: { width: 1024, height: 576 },
    fillText: label => labels.push(label),
    drawImage: image => images.push(image),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (target, prop) => target[prop] ?? (() => {}) });
  const img = { coin: {}, heart: {}, idle: {} };
  render(ctx, game, img, { dpr: 1, scale: 1, ox: 0, oy: 0, safe: { top: 0, left: 0 } },
    { joy: { cx: 0, cy: 0, r: 1, dx: 0, dy: 0, knobR: 1 } });
  assert(labels.includes('2'));
  assert(!labels.some(label => /score|^325$/i.test(label)));
  assert.equal(images.filter(image => image === img.coin).length, game.coins.filter(coin => coin.alive).length + 1);
  assert.equal(images.filter(image => image === img.heart).length, game.lives);

  const { menu, root, content, escape, finish, events } = menuFixture(t, game);
  menu.showMain();
  await finish(1);
  assert(!content.children.some(child => child.className === 'menu-score'));
  root.hidden = true;
  escape();
  const [stats, actions] = content.children;
  assert.equal(stats.className, 'menu-score');
  assert.deepEqual(stats.children.map(stat => stat.children.map(child => child.textContent)),
    [['Score', '325'], ['Coins', '2']]);
  assert.deepEqual(actions.children.map(button => button.textContent),
    ['Resume', 'Start a New Game', 'Load Game', 'Main Menu', 'Return to Checkpoint', 'Return to Rome']);
  await finish(2);
  escape();
  assert.equal(root.hidden, false);
  assert.deepEqual(events, ['pause']);
  await finish(2);
  assert.equal(root.hidden, true);
  assert.deepEqual(events, ['pause', 'resume']);
});

test('Abilities opens and closes with fades in reduced motion and equips, swaps, and clears owned slots', async t => {
  const game = createGame({ legacy: false });
  restoreProgress(game, { ownedAbilities: ['ward', 'draught'], slottedAbility: 'ward' });
  const { menu, root, content, heading, escape, finish } = menuFixture(t, game, true);
  root.hidden = true;
  await menu.openPause();
  content.children.at(-1).children.find(child => child.textContent === 'Abilities').click();
  assert.equal(heading.textContent, 'Game Menu');
  await finish(1);
  assert.equal(heading.textContent, 'Abilities');
  const rows = content.children[1].children;
  assert.equal(rows.length, 2);
  assert.match(rows[0].textContent, /Ward of the Sibyl/);
  assert.match(rows[1].textContent, /Healing Draught/);
  const [ward, draught] = rows.map(row => row.children[2].children);
  assert.deepEqual(ward.map(choice => choice.attributes.get('aria-pressed')), ['true', 'false']);
  draught[1].click();
  assert.equal(game.secondSlottedAbility, null, 'opening is still modal');
  await finish(1);
  draught[1].click();
  assert.equal(game.secondSlottedAbility, 'draught');
  ward[1].click();
  assert.equal(captureProgress(game).slottedAbility, 'draught');
  assert.equal(captureProgress(game).secondSlottedAbility, 'ward');
  assert.deepEqual(ward.map(choice => choice.attributes.get('aria-pressed')), ['false', 'true']);
  ward[1].click();
  assert.equal(captureProgress(game).secondSlottedAbility, null);
  escape();
  await finish(1);
  assert.equal(heading.textContent, 'Game Menu');
  await finish(1);
});

test('Journal and parchment use menu transitions and return focus to the selected clue', async t => {
  const game = createGame({ legacy: false });
  const saved = ['rome-intro', 'holy-grail-found', 'fields-northbound'];
  restoreProgress(game, { storiesSeen: saved });
  const { menu, root, panel, heading, content, events, escape, finish } = menuFixture(t, game);
  root.hidden = true;
  menu.openPause();
  await finish(2);
  content.children.at(-1).children.find(child => child.textContent === 'Journal').click();
  assert.equal(heading.textContent, 'Game Menu');
  await finish(1);
  assert.equal(heading.textContent, 'Journal');
  const entries = content.children.at(-1).children.map(row => row.children[0]);
  assert.deepEqual(entries.map(entry => entry.textContent), ['The Sack of Rome', 'The Holy Grail!', 'The North Road']);
  await finish(1);
  panel.scrollTop = 40;
  entries[1].click();
  await finish(1);
  assert.equal(heading.textContent, 'The Holy Grail!');
  assert.equal(content.children[0].textContent, journalEntries(game.storiesSeen)[1].text);
  assert.equal(panel.scrollTop, 0);
  await finish(1);
  escape();
  await finish(1);
  assert.equal(document.activeElement.textContent, 'The Holy Grail!');
  assert.equal(panel.scrollTop, 40);
  assert.deepEqual([...game.storiesSeen], saved);
  assert.equal(game.story, null);
  assert.deepEqual(events, ['pause']);
  assert.equal(root.hidden, false);
  await finish(1);
});

test('empty Journal opens and returns without animations in reduced motion', async t => {
  const game = createGame({ legacy: false });
  const { menu, root, content, heading, animations, finish } = menuFixture(t, game, true);
  root.hidden = true;
  await menu.openPause();
  content.children.at(-1).children.find(child => child.textContent === 'Journal').click();
  await finish(0);
  assert.equal(heading.textContent, 'Journal');
  assert.equal(content.children.at(-1).textContent, 'No story clues found yet.');
  content.children[0].children[0].click();
  await finish(0);
  assert.equal(heading.textContent, 'Game Menu');
  assert.deepEqual(animations, []);
});

test('Game Won in the Journal replays the ending from outside the villa without changing progress', async t => {
  const game = createGame({ legacy: false });
  restoreProgress(game, { storiesSeen: ['game-won'], unlockedRoutes: ['villa-arrived', 'game-won'] });
  const before = captureProgress(game);
  const { menu, root, content, heading, events, finish } = menuFixture(t, game, true);
  root.hidden = true;
  await menu.openPause();
  content.children.at(-1).children.find(child => child.textContent === 'Journal').click();
  await finish(0);
  content.children.at(-1).children[0].children[0].click();
  await finish(0);
  assert.equal(heading.textContent, 'Game Won');
  content.children.at(-1).children.find(child => child.textContent === 'Replay cinematic').click();
  await finish(0);
  assert.deepEqual(events, ['pause', 'game-won']);
  assert.deepEqual(game.story?.beats.map(beat => beat.title), ['Home at the Villa', 'At Supper', 'Finis']);
  assert.deepEqual(captureProgress(game), before);
});

test('Settings groups Sound and Controls, accepts silence and returns one page at a time', async t => {
  const { menu, heading, content, events, finish, escape } = menuFixture(t, createGame({ legacy: false }), true);
  const buttons = () => content.children[0].children;
  menu.showMain();
  await finish(0);
  assert.deepEqual(buttons().map(b => b.textContent), ['New Game', 'Load Game', 'Settings']);
  buttons()[2].click();
  await finish(0);
  assert.deepEqual(buttons().map(b => b.textContent), ['Sound', 'Controls']);
  buttons()[0].click();
  await finish(0);
  const [label, output, slider] = buttons();
  assert.equal(label.htmlFor, slider.id);
  assert.equal(output.textContent, '40%');
  for (const value of ['0', '73', '100']) {
    slider.value = value;
    slider.dispatchEvent(new Event('input'));
    assert.equal(slider.attributes.get('aria-valuetext'), value + '%');
  }
  assert.deepEqual(events, [0, .73, 1]);
  escape();
  await finish(0);
  buttons()[1].click();
  await finish(0);
  assert.equal(heading.textContent, 'Controls');
  assert.doesNotMatch(content.textContent, /\b[QR]\b/);
  escape();
  await finish(0);
  assert.equal(heading.textContent, 'Settings');
});
