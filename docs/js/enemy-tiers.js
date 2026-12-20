import M from './asset-manifest.js';

export const DEFAULT_ENEMY_TIER = 'slime';
export const ENEMY_W = 46;
export const ENEMY_H = 34;

const slimeSprite = { kind: 'slime' };
const skeletonScale = 2 / 3;
const skeletonSize = {
  width: ENEMY_W * skeletonScale,
  height: ENEMY_H * skeletonScale,
  spriteScale: skeletonScale,
  woundChip: { color: '#f5e5ca', shape: 'bone' },
};
const guard = {
  ...skeletonSize,
  speed: [75, 95], hp: 2, contactDamage: 1, chaseRange: 160, chaseMultiplier: 1.25,
  score: 20, hitFlash: { duration: 0.12, color: '#f4f5ff' },
};
const elite = {
  ...skeletonSize,
  speed: [100, 125], hp: 3, contactDamage: 2, chaseRange: 260, chaseMultiplier: 1.5,
  score: 35, hitFlash: { duration: 0.12, color: '#fff0ca' },
};
const imageSprite = (meta, facing = 1) => ({ ...meta, kind: 'image', facing });
const botSprite = id => {
  const meta = M.bots[id];
  return imageSprite({ bodyH: meta.h, ...meta });
};
const mummy = {
  sprite: botSprite('mummy-bot'),
  damageSprites: M.enemyDamage['mummy-bot'].map(meta => imageSprite(meta)),
  woundChip: { color: '#dfc99a', shape: 'chip' },
};

function patrolBot(id, width, height, hp, contactDamage, speed, score, color) {
  return {
    id, sprite: botSprite(id), width, height, hp, contactDamage, speed, score,
    chaseRange: 240, chaseMultiplier: 1.38, hitFlash: { duration: .12, color },
  };
}

export const ENEMY_TIERS = {
  'sibyl-cave-bot': patrolBot('sibyl-cave-bot', 52, 68, 2, 1, [70, 96], 30, '#b3e1db'),
  'mine-bot': patrolBot('mine-bot', 72, 90, 8, 2, [112, 144], 110, '#f0ba85'),
  'alamanni-warrior-bot': patrolBot('alamanni-warrior-bot', 68, 85, 6, 2, [113, 143], 85, '#e5bb91'),
  'forest-bot': patrolBot('forest-bot', 62, 79, 7, 2, [121, 151], 95, '#b8d9a5'),
  'marsh-bot': patrolBot('marsh-bot', 66, 83, 8, 2, [125, 155], 105, '#b9d7c9'),
  'hillfort-guard-bot': patrolBot('hillfort-guard-bot', 76, 95, 9, 2, [122, 154], 130, '#f6c79b'),
  'king-gibuld': {
    ...patrolBot('king-gibuld', 96, 121, 20, 2, [130, 158], 650, '#ffd982'),
    chaseRange: 400, chaseMultiplier: 1.55, defeatUnlock: 'gibuld-defeated', bossName: 'King Gibuld',
  },
  'arena-champion': {
    ...patrolBot('arena-champion', 90, 114, 14, 2, [110, 143], 400, '#ffe1a0'),
    chaseRange: 340, chaseMultiplier: 1.5, defeatUnlock: 'arena-champion-defeated',
  },
  'gladiator-bot': patrolBot('gladiator-bot', 64, 81, 4, 1, [95, 125], 55, '#fbb6a1'),
  'ship-rat-bot': patrolBot('ship-rat-bot', 46, 40, 2, 1, [113, 143], 28, '#afcada'),
  'meseta-bot': patrolBot('meseta-bot', 65, 81, 4, 1, [100, 131], 55, '#ffce9e'),
  'pyrenees-bot': patrolBot('pyrenees-bot', 66, 84, 6, 2, [109, 136], 80, '#a9eafa'),
  'caesarea-bot': patrolBot('caesarea-bot', 53, 68, 2, 1, [73, 94], 25, '#f9d693'),
  'judaean-hills-bot': patrolBot('judaean-hills-bot', 59, 73, 3, 1, [88, 112], 35, '#ffcf99'),
  'city-guard-bot': patrolBot('city-guard-bot', 64, 81, 4, 1, [98, 123], 50, '#fbb6a1'),
  'prison-bot': patrolBot('prison-bot', 62, 78, 4, 2, [92, 119], 55, '#ffce9e'),
  'cistern-rat-bot': patrolBot('cistern-rat-bot', 49, 45, 3, 1, [125, 154], 42, '#afcada'),
  'wilderness-bot': patrolBot('wilderness-bot', 64, 80, 5, 2, [100, 126], 65, '#ffd088'),
  'masada-bot': patrolBot('masada-bot', 74, 92, 6, 2, [105, 132], 85, '#f7cd91'),
  'pict-lands-bot': patrolBot('pict-lands-bot', 59, 73, 3, 1, [94, 118], 40, '#b3caff'),
  'barrow-wight-bot': patrolBot('barrow-wight-bot', 58, 77, 4, 1, [95, 122], 55, '#a5ffc9'),
  'barrow-guardian-bot': patrolBot('barrow-guardian-bot', 74, 92, 6, 2, [105, 132], 85, '#91ffbe'),
  'highlands-bot': patrolBot('highlands-bot', 67, 84, 4, 1, [104, 130], 50, '#ffce9e'),
  'mountain-bot': patrolBot('mountain-bot', 66, 84, 4, 2, [101, 126], 60, '#a9eafa'),
  'north-coast-bot': patrolBot('north-coast-bot', 68, 82, 5, 2, [112, 139], 65, '#afd9e8'),
  'nemesis-northman': {
    ...patrolBot('nemesis-northman', 90, 114, 12, 2, [117, 143], 350, '#ffbe83'),
    chaseRange: 340, chaseMultiplier: 1.5, defeatUnlock: 'nemesis-defeated', bossName: 'The Northman',
  },
  slime: {
    id: 'slime', sprite: slimeSprite,
    width: ENEMY_W, height: ENEMY_H,
    fill: '#7d3bc4', stroke: '#3d1466',
    speed: [38, 70], hp: 1, contactDamage: 1, chaseRange: 0, chaseMultiplier: 1,
    score: 10, hitFlash: { duration: 0.12, color: '#f3e3ff' },
  },
  skeleton: {
    id: 'skeleton', sprite: { ...M.skeletons['skeleton-2hp'], kind: 'sheet' },
    damageSprites: M.enemyDamage?.['skeleton-2hp'],
    ...guard,
  },
  'skeleton-elite': {
    id: 'skeleton-elite', sprite: { ...M.skeletons['skeleton-3hp'], kind: 'sheet' },
    damageSprites: M.enemyDamage?.['skeleton-3hp'],
    ...elite, contactDamage: 1,
  },
  'frost-bot': {
    id: 'frost-bot', sprite: { ...M.frostBot, kind: 'sheet' },
    damageSprites: M.enemyDamage?.['frost-bot'],
    woundChip: { color: '#a8eaff', shape: 'ice' },
    width: 76, height: 96,
    speed: [50, 82], hp: 3, contactDamage: 1, chaseRange: 0, chaseMultiplier: 1,
    score: 30, hitFlash: { duration: 0.12, color: '#d9faff' },
  },
  'scarab-bot': {
    id: 'scarab-bot', sprite: { ...M.scarabBot, kind: 'image', facing: 1 },
    damageSprites: M.enemyDamage['scarab-bot'].map(meta => imageSprite(meta)),
    width: 52, height: 59,
    speed: [126, 158], hp: 2, contactDamage: 1, chaseRange: 0, chaseMultiplier: 1,
    score: 25, hitFlash: { duration: 0.12, color: '#ffda84' },
  },
  'mummy-bot': {
    ...guard, ...mummy, id: 'mummy-bot', replacesTier: 'skeleton',
    damageSprites: mummy.damageSprites.slice(0, 1),
  },
  'mummy-bot-elite': {
    ...elite, ...mummy, id: 'mummy-bot-elite', replacesTier: 'skeleton-elite',
  },
  'rhine-bot': {
    ...guard, id: 'rhine-bot', replacesTier: 'skeleton',
    sprite: botSprite('rhine-bot'),
    woundChip: { color: '#a9b26b', shape: 'chip' },
  },
  'gaul-coast-bot': {
    id: 'gaul-coast-bot', sprite: botSprite('gaul-coast-bot'),
    width: 55, height: 69,
    speed: [72, 96], hp: 2, contactDamage: 1, chaseRange: 155, chaseMultiplier: 1.18,
    score: 25, hitFlash: { duration: 0.12, color: '#f9d693' },
  },
  'britain-bot': {
    id: 'britain-bot', sprite: botSprite('britain-bot'),
    width: 58, height: 66,
    speed: [88, 112], hp: 2, contactDamage: 1, chaseRange: 205, chaseMultiplier: 1.32,
    score: 30, hitFlash: { duration: 0.12, color: '#ffbb74' },
  },
  'wall-bot': {
    id: 'wall-bot', sprite: botSprite('wall-bot'),
    width: 62, height: 75,
    speed: [105, 132], hp: 3, contactDamage: 2, chaseRange: 260, chaseMultiplier: 1.45,
    score: 40, hitFlash: { duration: 0.12, color: '#dcc8f8' },
  },
};

export function enemyDamageState(tier, enemy) {
  const hp = enemy.hp ?? tier.hp;
  if (!enemy.alive || hp <= 0 || hp >= tier.hp) return null;
  const hitsTaken = tier.hp - hp;
  return { hitsTaken, sprite: tier.damageSprites?.[hitsTaken - 1] ?? null };
}

export function enemySpawn(entry) {
  if (typeof entry === 'number') return { lane: entry, tier: DEFAULT_ENEMY_TIER };
  const { lane, tier = DEFAULT_ENEMY_TIER } = entry ?? {};
  return { lane, tier };
}
