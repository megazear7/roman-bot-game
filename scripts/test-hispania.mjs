import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import M from '../docs/js/asset-manifest.js';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import {
  captureProgress, createGame, dismissStory, goToLevel, nearbyHoldTarget, reopenStory, restoreProgress,
  startGame, travelDoor, travelEdge, update,
} from '../docs/js/game.js';
import { LEVELS, screenAt } from '../docs/js/screens.js';
import { createSaveStore } from '../docs/js/saves.js';
import { journalEntries } from '../docs/js/story.js';
import { canStand, STEP } from '../docs/js/world.js';

const counts = {
  'slave-ship': 3, 'emerita-arena': 1, 'arena-cells-1': 3, 'arena-cells-2': 3,
  emerita: 5, 'iter-emerita': 5, pyrenaei: 5,
};
const tick = (g, input = {}) => update(g, STEP, { moveX: 0, ...input });
const alive = g => g.enemies.filter(enemy => enemy.alive);

function fresh(progress = {}) {
  const g = createGame({ legacy: false });
  restoreProgress(g, progress);
  g.reducedMotion = true;
  return g;
}

function quiet(g) {
  g.enemies = g.enemies.map(() => ({ alive: false }));
  g.spawnTimer = 1e6;
}

function settle(g) {
  for (let i = 0; i < 180 && (g.slide || g.fade); i++) tick(g);
  assert(!g.fade && !g.slide);
}

function stand(g, point, dir = 1) {
  assert(canStand(g.screen, point));
  Object.assign(g.player, { x: point.x, y: point.y, vx: 0, vy: 0, onGround: true, dir, invuln: 120 });
}

function hold(g, id) {
  const door = g.screen.doors.find(door => door.id === id);
  stand(g, door);
  assert.equal(nearbyHoldTarget(g), door);
  for (let i = 0; i < 122 && !g.fade && !g.story; i++) tick(g, { doorHeld: true });
  assert(g.fade, id);
  settle(g);
}

function edge(g, side, screen) {
  assert(travelEdge(g, side), `${g.screen.id} ${side}`);
  settle(g);
  assert.equal(g.screen.id, screen);
}

function read(g, id) {
  assert.equal(g.story?.id, id);
  assert(dismissStory(g));
}

function remember(g) {
  let data;
  const store = createSaveStore({ getItem: () => data ?? null, setItem: (_, value) => { data = value; } });
  const id = store.create(captureProgress(g));
  const sibling = store.create(captureProgress(g));
  g.onProgress = () => store.update(id, captureProgress(g));
  return { saved: () => store.load(id).progress, sibling: () => store.load(sibling).progress };
}

function waitForEnemies(g, count) {
  for (let i = 0; i < 12 / STEP && alive(g).length < count; i++) {
    const previouslyAlive = new Set(alive(g));
    tick(g);
    for (const enemy of alive(g).filter(e => !previouslyAlive.has(e))) {
      const width = ENEMY_TIERS[enemy.tier].width;
      assert(Math.hypot(enemy.x - g.player.x, enemy.y - g.player.y) > 230);
      assert(g.screen.solids.includes(enemy.lane) && enemy.lane.bottom == null);
      assert(enemy.x - width / 2 >= enemy.lane.x0 && enemy.x + width / 2 <= enemy.lane.x1);
      for (const door of g.screen.doors) assert(Math.abs(enemy.x - door.x) >= door.w / 2 + 60);
    }
  }
  assert.equal(alive(g).length, count);
}

function swing(g, enemy) {
  const offset = enemy.x > 140 ? -90 : 90;
  stand(g, { x: enemy.x + offset, y: enemy.y }, -Math.sign(offset));
  enemy.speed = 0;
  g.player.cooldown = 0;
  const hp = enemy.hp;
  tick(g, { attack: true });
  for (let i = 0; i < 32 && enemy.hp === hp; i++) tick(g);
  assert.equal(enemy.hp, hp - 2, 'the earlier Barrow Blade still deals two damage');
}

test('old Caesarea saves keep their archive and can continue through the cistern outlet', () => {
  const location = { level: 'caesarea', screen: 'caesarea-1', x: 251, y: 432, facing: 'right' };
  const g = fresh({
    location, checkpoint: location,
    storiesSeen: ['caesarea-arrival', 'cistern-escape', 'vandal-capture', 'judaea-story-continues'],
    unlockedRoutes: ['judaea-complete'],
  });
  tick(g);
  assert(!g.story && !g.fade);
  assert.equal(reopenStory(g)?.id, 'judaea-story-continues');
  dismissStory(g);
  const sc = screenAt(LEVELS['praetorium-prison-2'], 2);
  assert(goToLevel(g, 'praetorium-prison-2', { screen: 2, ...sc.respawn.right }));
  quiet(g);
  hold(g, 'cistern-exit');
  assert.equal(g.screen.id, 'slave-ship-1');
  tick(g);
  read(g, 'slave-ship');
  assert.equal(g.checkpoint.screen, 'slave-ship-1');
  assert.equal([...g.storiesSeen].filter(id => id === 'vandal-capture').length, 1);
});

test('two ordered waves and the champion clear once per slot and award the rudis with the winning save', t => {
  let random = 1827;
  t.mock.method(Math, 'random', () => {
    random = (Math.imul(1664525, random) + 1013904223) >>> 0;
    return random / 2 ** 32;
  });
  const gear = ['armor', 'magic-sword', 'lorica-x-fretensis'];
  const g = fresh({ inventory: gear, shield: false });
  const { saved, sibling } = remember(g);
  assert(goToLevel(g, 'slave-ship', 'ship-hatch'));
  quiet(g);
  hold(g, 'ship-hatch');
  tick(g);
  assert.match(g.story.text, /barbarian warlords who hold Hispania have revived the gladiatorial games, which Honorius officially ended around AD 404/);
  assert.equal(journalEntries(g.storiesSeen).at(-1).text, g.story.text);
  assert(g.story.skippable);
  assert.equal(saved().checkpoint.screen, 'emerita-arena-1');
  assert(!travelDoor(g, 'arena-stairs'));
  read(g, 'emerita-revived-games');
  restoreProgress(g, saved());
  stand(g, g.screen.respawn.left);
  waitForEnemies(g, 1);
  assert.equal(alive(g)[0].tier, 'gladiator-bot');
  const first = alive(g)[0];
  swing(g, first);
  swing(g, first);
  assert(!first.alive);
  assert(!travelDoor(g, 'arena-stairs'));
  restoreProgress(g, saved());
  stand(g, g.screen.respawn.left);
  waitForEnemies(g, 2);
  assert.deepEqual(alive(g).map(e => e.tier), ['gladiator-bot', 'gladiator-bot']);

  const [left, right] = alive(g).sort((a, b) => a.x - b.x);
  swing(g, left);
  if (left.alive) swing(g, left);
  assert(!left.alive && right.alive);
  restoreProgress(g, saved());
  assert.equal(alive(g).length, 1);
  for (const enemy of alive(g)) while (enemy.alive) swing(g, enemy);
  assert(!travelDoor(g, 'arena-stairs'));
  stand(g, g.screen.respawn.left);
  waitForEnemies(g, 1);

  let champion = alive(g)[0];
  assert.equal(champion.tier, 'arena-champion');
  swing(g, champion);
  restoreProgress(g, captureProgress(g));
  champion = alive(g)[0];
  assert.equal(champion.hp, ENEMY_TIERS['arena-champion'].hp - 2);
  while (champion.alive) swing(g, champion);
  assert.equal(g.story?.id, 'arena-champion-defeated');
  assert.deepEqual(saved().inventory, [...gear, 'rudis']);
  assert.equal(saved().shield, false);
  assert(sibling().unlockedRoutes.length === 0 && !sibling().inventory.includes('rudis'));
  const winningScore = saved().score;

  restoreProgress(g, saved());
  tick(g);
  read(g, 'emerita-rudis');
  restoreProgress(g, saved());
  tick(g);
  assert(!g.story && !alive(g).length);
  assert.equal(g.score, winningScore);
  assert.equal(reopenStory(g)?.id, 'emerita-rudis');
  dismissStory(g);
  startGame(g);
  for (let i = 0; i < 720; i++) tick(g);
  assert(!alive(g).length && !g.story);
  assert.equal(g.inventory.size, gear.length + 1);
  assert(goToLevel(g, 'emerita-arena', 'west'));
  assert(!alive(g).length);
  hold(g, 'arena-stairs');
  assert.equal(g.screen.id, 'arena-cells-1-1');
  assert(saved().unlockedRoutes.includes('arena-champion-defeated'));
  assert(winningScore >= ENEMY_TIERS['arena-champion'].score);
  const other = fresh(sibling());
  assert(goToLevel(other, 'emerita-arena', 'west'));
  tick(other);
  assert.equal(other.story?.id, 'emerita-revived-games');
});

test('the ship, arena, both cell depths, streets, road and passes connect in both directions', () => {
  const g = fresh({ unlockedRoutes: ['arena-champion-defeated'], storiesSeen: ['emerita-revived-games',
    'arena-champion-defeated', 'emerita-rudis', 'emerita-cells-escape', 'emerita-streets',
    'iter-emerita-road-north', 'pyrenaei-passes'] });
  for (const [level, size] of Object.entries(counts)) assert.equal(LEVELS[level].screens.length, size, level);
  assert(goToLevel(g, 'slave-ship', 'hold'));
  edge(g, 'right', 'slave-ship-2');
  edge(g, 'right', 'slave-ship-3');
  quiet(g);
  hold(g, 'ship-hatch');
  assert(!travelEdge(g, 'left'));
  hold(g, 'ship-return');
  assert.equal(g.screen.id, 'slave-ship-3');
  quiet(g);
  hold(g, 'ship-hatch');
  hold(g, 'arena-stairs');
  assert(!travelEdge(g, 'left'));
  hold(g, 'arena-return');
  assert.equal(g.screen.id, 'emerita-arena-1');
  hold(g, 'arena-stairs');
  edge(g, 'right', 'arena-cells-1-2');
  edge(g, 'right', 'arena-cells-1-3');
  quiet(g);
  hold(g, 'cell-stairs');
  assert(!travelEdge(g, 'left'));
  hold(g, 'cells-return');
  assert.equal(g.screen.id, 'arena-cells-1-3');
  quiet(g);
  hold(g, 'cell-stairs');
  edge(g, 'right', 'arena-cells-2-2');
  edge(g, 'right', 'arena-cells-2-3');
  quiet(g);
  hold(g, 'arena-drain');
  assert(!travelEdge(g, 'left'));
  hold(g, 'drain-return');
  assert.equal(g.screen.id, 'arena-cells-2-3');
  quiet(g);
  hold(g, 'arena-drain');
  for (const prefix of ['emerita', 'iter-emerita', 'pyrenaei']) {
    for (let i = 2; i <= 5; i++) edge(g, 'right', `${prefix}-${i}`);
    if (prefix === 'emerita') {
      assert(!travelEdge(g, 'right'));
      hold(g, 'meseta-gate');
      assert.equal(g.screen.id, 'iter-emerita-1');
    } else if (prefix === 'iter-emerita') {
      assert(!travelEdge(g, 'right'));
      hold(g, 'pyrenaei-road');
      assert.equal(g.screen.id, 'pyrenaei-1');
    }
  }
  assert(!travelEdge(g, 'right'));
  for (const prefix of ['pyrenaei', 'iter-emerita', 'emerita']) {
    for (let i = 4; i >= 1; i--) edge(g, 'left', `${prefix}-${i}`);
    if (prefix === 'iter-emerita') {
      assert(!travelEdge(g, 'left'));
      hold(g, 'emerita-return');
      assert.equal(g.screen.id, 'emerita-5');
    } else if (prefix === 'pyrenaei') {
      assert(!travelEdge(g, 'left'));
      hold(g, 'meseta-return');
      assert.equal(g.screen.id, 'iter-emerita-5');
    }
  }
});

test('the road and escape clues open once and the final parchment saves a quiet checkpoint before Trier', () => {
  const g = fresh();
  const { saved, sibling } = remember(g);
  assert(goToLevel(g, 'arena-cells-2', 'arena-drain'));
  quiet(g);
  hold(g, 'arena-drain');
  tick(g);
  read(g, 'emerita-cells-escape');
  assert.equal(saved().checkpoint.screen, 'emerita-1');
  restoreProgress(g, saved());
  tick(g);
  read(g, 'emerita-streets');
  edge(g, 'right', 'emerita-2');
  assert.equal(reopenStory(g)?.id, 'emerita-streets');
  dismissStory(g);

  for (const [level, story] of [['iter-emerita', 'iter-emerita-road-north'], ['pyrenaei', 'pyrenaei-passes']]) {
    assert(goToLevel(g, level, 'west'));
    tick(g);
    read(g, story);
    restoreProgress(g, saved());
    tick(g);
    assert(!g.story);
  }
  assert(goToLevel(g, 'pyrenaei', { screen: 4, ...screenAt(LEVELS.pyrenaei, 4).respawn.left }));
  tick(g);
  assert(!g.story, 'the crossing clue waits for the far side of the pass');
  stand(g, g.screen.flag);
  tick(g);
  assert.equal(g.story.id, 'hispania-complete');
  assert.deepEqual(saved().checkpoint, { level: 'pyrenaei', screen: 'pyrenaei-5', ...g.screen.flag });
  assert(saved().unlockedRoutes.includes('hispania-complete'));
  assert(!sibling().unlockedRoutes.includes('hispania-complete'));

  restoreProgress(g, saved());
  tick(g);
  assert(!g.story && !alive(g).length && canStand(g.screen, g.player));
  assert.equal(reopenStory(g)?.id, 'hispania-complete');
  dismissStory(g);
  assert.deepEqual(journalEntries(g.storiesSeen).map(({ id }) => id), [
    'emerita-cells-escape', 'emerita-streets', 'iter-emerita-road-north', 'pyrenaei-passes',
    'hispania-complete',
  ]);
  startGame(g);
  assert.equal(g.screen.id, 'pyrenaei-5');
  assert.equal(g.player.x, g.screen.flag.x);
  assert(!travelEdge(g, 'right'));
  hold(g, 'treverorum-pass');
  assert.equal(g.screen.id, 'treverorum-1');
  tick(g);
  read(g, 'treverorum-arrival');
  assert(!travelEdge(g, 'left'));
  hold(g, 'pyrenaei-return');
  assert.equal(g.screen.id, 'pyrenaei-5');
  edge(g, 'left', 'pyrenaei-4');
});

test('all 31 Hispania assets ship with final art at their expected paths and dimensions', () => {
  const rooms = Object.keys(counts).flatMap(level => LEVELS[level].screens);
  const bots = ['arena-champion', 'gladiator-bot', 'ship-rat-bot', 'meseta-bot', 'pyrenees-bot'];
  const names = [...rooms, ...bots, 'rudis'];
  assert.equal(rooms.length, 25);
  assert.equal(names.length, 31);
  const read = path => readFileSync(new URL(path, import.meta.url));
  const webp = name => read(`../docs/assets/${name}.webp`);
  const notes = read('../PLACEHOLDERS.md').toString().split('\n');
  for (const name of names) {
    assert(!Object.hasOwn(M.placeholderAssets, name), name);
    assert(!notes.some(line => line.startsWith(`| ${name}.webp |`)), name);
    const bytes = webp(name);
    const file = `./assets/${name}.webp`;
    if (rooms.includes(name)) {
      assert.equal(M.backgrounds[name].image, file);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8 ');
      assert.deepEqual([bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff], [960, 540]);
    } else {
      const sprite = M.bots[name] ?? M.equipment[name];
      assert.equal(sprite.src, file);
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X');
      assert(bytes[20] & 0x10, name);
      assert.deepEqual([bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1], [sprite.w, sprite.h], name);
    }
  }
});

test('the ship sling keeps its original heart and is distinct from the Roman colonnade', () => {
  const g = createGame({ legacy: false });
  startGame(g);
  assert(goToLevel(g, 'slave-ship', { screen: 1, x: 480, y: 374, facing: 'right' }));
  assert.deepEqual(g.screen.solids[1], { x0: 366, x1: 650, top: 374, bottom: 405 });
  assert.deepEqual(g.screen.hearts, [{ id: 'slave-ship-heart', x: 480, y: 292 }]);
  g.lives = 2;
  g.enemies.length = 0;
  g.spawnTimer = 100;
  for (let i = 0; i < 96; i++) update(g, STEP, { moveX: 0, jumpHeld: i === 0 });
  assert.equal(g.lives, 3);
  assert(g.collectedHearts.has(JSON.stringify(['slave-ship', 'slave-ship-2', 'slave-ship-heart'])));
  assert(goToLevel(g, 'dungeon', { screen: 4, x: 480, y: 236, facing: 'left' }));
  assert.equal(g.screen.solids.length, 7);
  assert(g.screen.solids.every(s => s.bottom == null));
});
