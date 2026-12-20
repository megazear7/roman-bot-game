import assert from 'node:assert/strict';
import test from 'node:test';
import { ENEMY_TIERS } from '../docs/js/enemy-tiers.js';
import { createGame, goToLevel, startGame, update, W, H } from '../docs/js/game.js';
import { render } from '../docs/js/render.js';
import { LEVELS, screenAt } from '../docs/js/screens.js';
import { STEP, edgePoint } from '../docs/js/world.js';

const tick = (g, input) => update(g, STEP, { moveX: 0, ...input });

function enter(g, depth, index, side) {
  const level = LEVELS[`dungeon${depth}`];
  assert(goToLevel(g, level.id, { screen: index, ...edgePoint(screenAt(level, index), side) }));
}

function peaceful(g) {
  for (const enemy of g.enemies) enemy.alive = false;
  g.spawnTimer = Infinity;
}

function fallByWalking(g, moveX) {
  const lives = g.lives;
  for (let i = 0; i < 4 / STEP && lives === g.lives; i++) tick(g, { moveX });
  assert.equal(g.lives, lives - 1, `${g.screen.id}: the fall should cost one heart`);
  if (g.lives) {
    assert.deepEqual([g.player.x, g.player.y], [g.respawn.x, g.respawn.y]);
    assert(g.player.onGround && g.player.invuln > 0);
  }
}

test('dark rooms draw the shade without tracing collision surfaces', () => {
  const g = createGame();
  startGame(g);
  enter(g, 2, 0, 'left');
  assert(g.screen.darkness > 0);
  const shade = { addColorStop() {} };
  const fills = [];
  const ctx = new Proxy({
    canvas: { width: W, height: H },
    createRadialGradient: () => shade,
    fillRect(...rect) { fills.push({ rect, style: this.fillStyle }); },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const view = { dpr: 1, scale: 1, ox: 0, oy: 0, safe: { left: 0, top: 0 } };
  const joy = { id: -1, cx: 0, cy: 0, r: 0, dx: 0, dy: 0, knobR: 0 };
  render(ctx, g, {}, view, { joy });
  assert(fills.some(({ style }) => style === shade));
  for (const { x0, x1, top } of g.screen.solids) {
    assert(!fills.some(({ rect: [x, y, w, h] }) => x === x0 && y === top && w === x1 - x0 && h === 2));
  }
});

test('a real pit fall preserves the checkpoint, collected coin and current room', () => {
  const g = createGame();
  startGame(g);
  enter(g, 2, 5, 'left');
  peaceful(g);
  Object.assign(g.player, g.screen.flag);
  for (let i = 0; i < 1.1 / STEP; i++) tick(g, { doorHeld: true });
  assert.equal(g.checkpoint?.screen, 'dungeon2-6');
  const checkpoint = g.checkpoint;

  const first = screenAt(LEVELS.dungeon2, 0);
  const [coin] = first.coins;
  assert(goToLevel(g, 'dungeon2', { screen: 0, x: coin.x, y: first.solids[1].top, facing: 'left' }));
  peaceful(g);
  tick(g);
  assert.equal(g.coinCount, 1);
  assert(g.collectedCoins.has(g.coins[0].key));

  enter(g, 2, 0, 'left');
  peaceful(g);
  const { enemies, coins, screen } = g;
  const score = g.score;
  fallByWalking(g, 1);
  assert.equal(g.screen, screen);
  assert.equal(g.enemies, enemies);
  assert.equal(g.coins, coins);
  assert.equal(g.checkpoint, checkpoint);
  assert.equal(g.score, score);
  assert.equal(g.coinCount, 1);
  assert.equal(coins[0].alive, false);

  fallByWalking(g, 1);
  fallByWalking(g, 1);
  assert(g.player.dead);
  for (let i = 0; i < 1 / STEP; i++) tick(g);
  assert.equal(g.state, 'over');
  startGame(g);
  assert.equal(g.screen.id, checkpoint.screen);
});

test('the lower Catacombs pit and the Abyss chasm return the bot to the arrival bank', () => {
  const g = createGame();
  startGame(g);
  enter(g, 2, 4, 'left');
  peaceful(g);
  fallByWalking(g, 1);
  enter(g, 3, 0, 'right');
  peaceful(g);
  g.player.invuln = 10;
  fallByWalking(g, -1);
  assert.equal(g.respawn, g.screen.respawn.right);
});

test('deeper skeleton rosters spawn and patrol only on ground, clear of stairs', t => {
  let seed = 3;
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const g = createGame();
  startGame(g);
  for (const depth of [2, 3]) {
    const level = LEVELS[`dungeon${depth}`];
    for (const index of level.screens.keys()) {
      const sealedCrypt = level.screens[index] === 'dungeon3-6';
      const rosterSize = sealedCrypt ? 0 : depth + 1;
      const spawned = new Set();
      for (const side of ['left', 'right']) {
        enter(g, depth, index, side);
        const { enemies, screen } = g;
        assert.equal(enemies.length, rosterSize, screen.id);
        assert.equal(screen.enemies.lanes.filter(({ tier }) => tier === 'skeleton-elite').length,
          sealedCrypt ? 0 : depth, screen.id);
        for (const enemy of enemies.filter(e => e.alive)) {
          assert(Math.hypot(enemy.x - g.player.x, enemy.y - g.player.y) > 230);
        }
        // Wait for refills with the player outside the encounter ranges.
        for (let i = 0; i < 16 / STEP; i++) {
          g.player.y = -1000;
          tick(g);
          for (const [slot, enemy] of enemies.entries()) {
            if (!enemy.alive) continue;
            spawned.add(slot);
            const { lane, tier } = screen.enemies.lanes[slot];
            const ground = screen.solids[lane];
            const { width, hp, speed } = ENEMY_TIERS[tier];
            const rate = depth === 3 ? 1.2 : 1;
            assert.equal(enemy.tier, tier);
            assert.equal(enemy.hp, hp);
            assert(enemy.speed >= speed[0] * rate && enemy.speed <= speed[1] * rate);
            assert.equal(ground.bottom, undefined);
            assert.equal(enemy.y, ground.top);
            assert(enemy.x - width / 2 >= ground.x0 - .001);
            assert(enemy.x + width / 2 <= ground.x1 + .001);
            for (const door of screen.doors) {
              assert(Math.abs(enemy.x - door.x) >= (door.w + width) / 2);
            }
          }
        }
      }
      assert.equal(spawned.size, rosterSize, level.screens[index]);
    }
  }
});

test('optional Roman tiers have reversible falls and independently usable checkpoints', () => {
  for (const level of [LEVELS.aqueduct, LEVELS.vault, LEVELS.ossuary, LEVELS.chasm]) {
    assert.equal(level.screens.length, 6);
    const g = createGame({ legacy: false });
    startGame(g);
    const last = screenAt(level, 5);
    assert(goToLevel(g, level.id, { screen: 5, ...last.flag, facing: 'left' }));
    peaceful(g);
    for (let i = 0; i < 1.1 / STEP; i++) tick(g, { doorHeld: true });
    assert.equal(g.checkpoint?.screen, last.id);
    for (const side of ['left', 'right']) {
      const room = screenAt(level, 1);
      assert(goToLevel(g, level.id, { screen: 1, ...edgePoint(room, side) }));
      peaceful(g);
      fallByWalking(g, side === 'left' ? 1 : -1);
      assert.equal(g.respawn, room.respawn[side]);
      assert.equal(g.checkpoint.screen, last.id);
    }
    startGame(g);
    assert.equal(g.screen, last);
    assert.equal(g.player.x, last.flag.x);
  }
});

test('the optional descent escalates from skeletons to wights to sentinels without blocking return stairs', () => {
  const pressure = level => {
    let hp = 0;
    const tiers = new Set();
    for (const index of level.screens.keys()) {
      const room = screenAt(level, index);
      assert(room.enemies.fixedRoster);
      for (const { tier, lane, patrol } of room.enemies.lanes) {
        tiers.add(tier);
        hp += ENEMY_TIERS[tier].hp;
        const ground = room.solids[lane];
        const [left, right] = patrol ?? [ground.x0, ground.x1];
        assert(ground.x0 <= left && right <= ground.x1);
        for (const d of room.doors) assert(right <= d.x - d.w / 2 || left >= d.x + d.w / 2);
      }
    }
    return { hp, tiers };
  };
  const crypts = pressure(LEVELS.dungeon3);
  const watch = pressure(LEVELS.ossuary), chasm = pressure(LEVELS.chasm);
  assert(watch.hp > crypts.hp && chasm.hp > watch.hp);
  assert(watch.tiers.has('barrow-wight-bot') && chasm.tiers.has('barrow-guardian-bot'));
  const rewards = Object.values(LEVELS).flatMap(l => l.screens.map((id, i) => screenAt(l, i)))
    .filter(s => s.items?.some(item => item.story?.awardsAbility === 'dash'));
  assert.deepEqual(rewards.map(s => s.id), ['chasm-6']);
  assert.equal(rewards[0].items[0].id, 'spectral-helm');
});
