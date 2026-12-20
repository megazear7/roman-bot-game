import { mapArcs, mapArcByLevel, levels, screens, levelCodes, screenCodes, matchingScreens,
  storyArcs, storyArcByStop, thumbnail } from './campaign.js';
import { rooms, stops } from '../docs/js/playtest.js';
import { listenForShortcuts } from './shortcuts.js';

const $ = id => document.getElementById(id);
const desktop = matchMedia('(min-width: 1120px) and (min-height: 650px) and (any-pointer: fine)');
const levelRows = new Map();
const screenButtons = new Map();
const storyRows = new Map();
const storyButtons = new Map();
const screenIndex = new Map(screens.map(({ screen }, index) => [screen.id, index]));
const stopIndex = new Map(stops.map(({ id }, index) => [id, index]));
const initialChoice = { room: screens[0].screen.id, side: 'left' };

let frame, boot, runtime, scene, lastJump, retryChoice;
let pending, paused = false, built = false;
let activeBeat, activeCard, observedStory;

const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
function button(text, className, action) {
  const node = element('button', text, className);
  node.type = 'button';
  node.onclick = action;
  return node;
}

function buildCatalogs() {
  for (const arc of mapArcs) {
    const group = element('section');
    group.append(element('h3', arc.name, 'arc-title'));
    for (const level of arc.levels) {
      const row = element('details');
      const summary = element('summary', level.name + ' ');
      summary.prepend(element('strong', levelCodes[level.id] + ' · '));
      summary.append(element('span', level.screens.length + ' screens', 'summary-count'));
      const enter = button('Jump to level start', 'level-jump', () => jumpToRoom(level.screens[0]));
      const grid = element('div', '', 'level-grid');
      row.append(summary, enter, grid);
      for (const [index, id] of level.screens.entries()) {
        const { screen } = rooms.get(id);
        const code = screenCodes.get(id);
        const control = button(code + ' · Screen ' + (index + 1), 'screen', () => jumpToRoom(id));
        control.dataset.screen = id;
        control.setAttribute('aria-label', level.name + ', Screen ' + (index + 1) + ', ' + code);
        control.title = id;
        const image = element('img');
        image.src = thumbnail(screen);
        image.alt = '';
        image.loading = 'lazy';
        if (screen.background.mirrored) image.className = 'mirrored';
        control.prepend(image);
        screenButtons.set(id, control);
        grid.append(control);
      }
      levelRows.set(level.id, row);
      group.append(row);
    }
    $('level-catalog').append(group);
  }

  for (const arc of storyArcs) {
    const row = element('details');
    row.append(element('summary', arc.name + ' (' + arc.stops.length + ')'));
    for (const stop of arc.stops) {
      const entry = element('div');
      const control = button(stop.title, 'beat', () => jump({ stop: stop.id }));
      control.dataset.stop = stop.id;
      control.append(element('small', stop.hint));
      entry.append(control);
      const cards = stop.story?.beats ?? [];
      if (cards.length) {
        const group = element('div', '', 'cards');
        for (const [index, card] of cards.entries()) {
          const cardButton = button(card.title ?? 'Game Won · first card', 'beat',
            () => jump({ stop: stop.id, card: index + 1 }));
          cardButton.dataset.card = index + 1;
          group.append(cardButton);
        }
        entry.append(group);
      }
      row.append(entry);
      storyButtons.set(stop.id, control);
    }
    storyRows.set(arc.name, row);
    $('story-catalog').append(row);
  }
  storyRows.values().next().value.open = true;
}

function setupFilter(input, catalog, rows, applyFilter) {
  let previous;
  const empty = element('p', 'No matches.');
  empty.hidden = true;
  catalog.append(empty);
  input.addEventListener('input', () => {
    const query = input.value.trim();
    if (query && !previous) previous = new Map([...rows].map(([id, row]) => [id, row.open]));
    const found = applyFilter(query);
    for (const [id, row] of rows) {
      if (query) row.open = !row.hidden;
      else if (previous) row.open = previous.get(id) || row.hasAttribute('data-current');
    }
    if (!query) previous = undefined;
    empty.hidden = found;
  });
}

function filterLevels(query) {
  let found = false;
  for (const [index, arc] of mapArcs.entries()) {
    const group = $('level-catalog').children[index];
    for (const level of arc.levels) {
      const matches = matchingScreens(arc.name, level, query);
      for (const id of level.screens) {
        screenButtons.get(id).hidden = !matches.includes(id);
      }
      levelRows.get(level.id).hidden = !matches.length;
    }
    group.hidden = arc.levels.every(level => levelRows.get(level.id).hidden);
    found ||= !group.hidden;
  }
  return found;
}

function filterStory(query) {
  const term = query.toLowerCase();
  const match = text => text.toLowerCase().includes(term);
  for (const arc of storyArcs) {
    for (const stop of arc.stops) {
      const entry = storyButtons.get(stop.id).parentElement;
      entry.hidden = !match([arc.name, stop.title, stop.id, stop.level.name, stop.screen.id, stop.hint,
        ...Array.from(entry.querySelectorAll('[data-card]'), card => card.textContent)].join(' '));
    }
    storyRows.get(arc.name).hidden = arc.stops.every(stop => storyButtons.get(stop.id).parentElement.hidden);
  }
  return [...storyRows.values()].some(row => !row.hidden);
}

function createFrame() {
  frame?.remove();
  frame = element('iframe');
  frame.title = 'Last Legionary game';
  frame.src = '/docs/';
  frame.addEventListener('game-shortcut', event => runShortcut(event.detail));
  const instance = frame;
  boot = new Promise((resolve, reject) => {
    const timer = setTimeout(reject, 15000, new Error('Game startup timed out.'));
    instance.addEventListener('game-ready', ({ detail }) => {
      clearTimeout(timer);
      if (detail.error) reject(detail.error);
      else resolve(detail);
    }, { once: true });
  }).catch(error => {
    if (frame === instance) boot = undefined;
    throw error;
  });
  $('game-frame').replaceChildren(instance);
  return boot;
}

function setReadout(id, text) {
  const readout = $(id);
  readout.textContent = text;
  readout.title = text;
}

function setStatus(message, error = false) {
  setReadout('status', message);
  $('status').toggleAttribute('data-error', error);
}

async function jump(choice) {
  const attempt = { choice };
  pending = attempt;
  retryChoice = undefined;
  setStatus('Loading destination…');
  $('reset').disabled = false;
  $('reset').textContent = 'Reset last jump';
  let timer;
  try {
    // A fresh frame lets us discard an open story, menu or shop, including
    // its in-flight animation and callbacks, without applying it to the new run.
    if (runtime?.hasOpenOverlay()) {
      runtime = undefined;
      boot = undefined;
    }
    const target = runtime ?? await (boot ?? createFrame());
    if (pending !== attempt) return;
    runtime = target;
    const next = runtime.createScenario(choice);
    runtime.pause(true);
    const prepared = await Promise.race([runtime.prepare(next),
      new Promise(resolve => { timer = setTimeout(resolve, 15000, false); })]);
    if (pending !== attempt) return;
    if (!prepared) throw new Error('The destination assets did not load.');
    activeBeat = choice.stop;
    activeCard = choice.card;
    observedStory = undefined;
    runtime.start(next, choice, paused || !desktop.matches);
    lastJump = choice;
    pending = undefined;
    syncPosition(true);
  } catch (error) {
    if (pending !== attempt) return;
    console.error(error);
    pending = undefined;
    retryChoice = choice;
    runtime?.pause(paused || !desktop.matches);
    setStatus('Could not load the destination. Retry or choose another.', true);
    $('reset').textContent = 'Retry jump';
  } finally {
    clearTimeout(timer);
  }
}

function jumpToRoom(room) {
  return jump({ room, side: $('entry').value });
}

function storyAnchor(room) {
  if (activeBeat) return stopIndex.get(activeBeat);
  const nearby = stops.find(stop => stop.screen.id === room.screen.id) ??
    stops.find(stop => stop.level === room.level) ??
    storyArcs.find(arc => arc.name === mapArcByLevel.get(room.level.id))?.stops[0];
  return stopIndex.get(nearby?.id) ?? -1;
}

function syncPosition(force = false) {
  if (pending || !lastJump || !runtime) return;
  const here = runtime.position();
  const changed = here.screen !== scene?.screen;
  if (here.story && here.story !== observedStory && stopIndex.has(here.story)) {
    activeBeat = here.story;
    activeCard = activeBeat === lastJump.stop ? lastJump.card : undefined;
    force = true;
  }
  observedStory = here.story;
  if (!force && !changed && here.over === scene?.over) return;
  scene = here;
  const room = rooms.get(here.screen);
  const index = screenIndex.get(here.screen);
  const levelIndex = levels.indexOf(room.level);
  const oldScreen = $('level-catalog').querySelector('.screen[aria-current]');
  oldScreen?.removeAttribute('aria-current');
  const currentScreen = screenButtons.get(here.screen);
  currentScreen.setAttribute('aria-current', 'true');
  $('level-catalog').querySelector('[data-current]')?.removeAttribute('data-current');
  const levelRow = levelRows.get(room.level.id);
  levelRow.setAttribute('data-current', '');
  if (changed || force) levelRow.open = true;
  if (changed && currentScreen.getClientRects().length) currentScreen.scrollIntoView({ block: 'nearest' });
  setReadout('position-count', `Screen ${index + 1} of ${screens.length} · Level ${levelIndex + 1} of ${levels.length}`);
  setReadout('position-level', `${levelCodes[room.level.id]} · ${room.level.name} · ${screenCodes.get(here.screen)}`);
  setReadout('position-arc', mapArcByLevel.get(room.level.id));
  $('story-catalog').querySelectorAll('[aria-current]').forEach(node => node.removeAttribute('aria-current'));
  $('story-catalog').querySelector('[data-current]')?.removeAttribute('data-current');
  if (activeBeat) {
    const beat = stops[stopIndex.get(activeBeat)];
    const arc = storyArcByStop.get(activeBeat);
    const control = storyButtons.get(activeBeat);
    setReadout('position-story', `Beat ${stopIndex.get(activeBeat) + 1} of ${stops.length} · ${arc} · ${beat.title}`);
    control.setAttribute('aria-current', 'true');
    if (activeCard) control.parentElement.querySelector(`[data-card="${activeCard}"]`).setAttribute('aria-current', 'true');
    const storyRow = storyRows.get(arc);
    storyRow.setAttribute('data-current', '');
    if (force) {
      storyRow.open = true;
      if (control.getClientRects().length) control.scrollIntoView({ block: 'nearest' });
    }
  } else {
    setReadout('position-story', '');
  }

  $('prev-screen').disabled = index === 0;
  $('next-screen').disabled = index === screens.length - 1;
  $('prev-level').disabled = levelIndex === 0;
  $('next-level').disabled = levelIndex === levels.length - 1;
  const anchor = storyAnchor(room);
  $('prev-beat').disabled = anchor <= 0;
  $('next-beat').disabled = anchor === stops.length - 1;
  $('pause').disabled = false;
  if (!retryChoice) {
    $('reset').textContent = 'Reset last jump';
    setStatus(here.over ? 'Game over. Reset last jump to retry.' : paused ? 'Paused' : 'Playing');
  }
}

function clearFilter(id) {
  const input = $(id);
  if (!input.value) return;
  input.value = '';
  input.dispatchEvent(new Event('input'));
}

for (const [label, offset] of [['prev', -1], ['next', 1]]) {
  $(label + '-screen').onclick = () => {
    const room = screens[screenIndex.get(scene.screen) + offset];
    if (!room) return;
    clearFilter('level-search');
    jumpToRoom(room.screen.id);
  };
  $(label + '-level').onclick = () => {
    const level = levels[levels.indexOf(rooms.get(scene.screen).level) + offset];
    if (!level) return;
    clearFilter('level-search');
    jumpToRoom(level.screens[0]);
  };
  $(label + '-beat').onclick = () => {
    const anchor = storyAnchor(rooms.get(scene.screen));
    const stop = stops[anchor + offset];
    if (!stop) return;
    clearFilter('story-search');
    jump({ stop: stop.id });
  };
}

$('pause').onclick = () => {
  paused = !paused;
  $('pause').textContent = paused ? 'Resume' : 'Pause';
  runtime?.pause(paused || !!pending || !desktop.matches);
  syncPosition(true);
};
$('reset').onclick = () => jump(retryChoice ?? pending?.choice ?? lastJump);

for (const mode of ['levels', 'story']) {
  $('browse-' + mode).onclick = () => {
    const story = mode === 'story';
    $('level-browser').hidden = story;
    $('story-browser').hidden = !story;
    $('browse-levels').setAttribute('aria-pressed', String(!story));
    $('browse-story').setAttribute('aria-pressed', String(story));
    const current = story ? storyButtons.get(activeBeat) : screenButtons.get(scene?.screen);
    if (current?.getClientRects().length) current.scrollIntoView({ block: 'nearest' });
  };
}

function runShortcut(command) {
  if (!desktop.matches || $(command).disabled) return false;
  $(command).click();
}
for (const [command, key] of [['prev-screen', '['], ['next-screen', ']'], ['pause', 'P']]) {
  $(command).title = 'Keyboard shortcut ' + key;
  $(command).setAttribute('aria-keyshortcuts', key);
}
listenForShortcuts(runShortcut);

function syncDesktop() {
  $('desktop-only').hidden = desktop.matches;
  $('desk').hidden = !desktop.matches;
  if (desktop.matches && !built) {
    built = true;
    buildCatalogs();
    setupFilter($('level-search'), $('level-catalog'), levelRows, filterLevels);
    setupFilter($('story-search'), $('story-catalog'), storyRows, filterStory);
    jump(initialChoice);
    setInterval(syncPosition, 120);
  } else runtime?.pause(paused || !!pending || !desktop.matches);
}
desktop.addEventListener('change', syncDesktop);
syncDesktop();
