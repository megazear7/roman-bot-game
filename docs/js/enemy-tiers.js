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
};

export const ENEMY_TIERS = {
  slime: {
    id: 'slime', sprite: slimeSprite,
    width: ENEMY_W, height: ENEMY_H,
    fill: '#7d3bc4', stroke: '#3d1466',
    speed: [38, 70], hp: 1, contactDamage: 1, chaseRange: 0, chaseMultiplier: 1,
    score: 10, hitFlash: { duration: 0.12, color: '#f3e3ff' },
  },
  skeleton: {
    id: 'skeleton', sprite: { ...M.skeletons['skeleton-2hp'], kind: 'sheet' },
    ...skeletonSize,
    speed: [75, 95], hp: 2, contactDamage: 1, chaseRange: 160, chaseMultiplier: 1.25,
    score: 20, hitFlash: { duration: 0.12, color: '#f4f5ff' },
  },
  'skeleton-elite': {
    id: 'skeleton-elite', sprite: { ...M.skeletons['skeleton-3hp'], kind: 'sheet' },
    ...skeletonSize,
    speed: [100, 125], hp: 3, contactDamage: 2, chaseRange: 260, chaseMultiplier: 1.5,
    score: 35, hitFlash: { duration: 0.12, color: '#fff0ca' },
  },
  'frost-bot': {
    id: 'frost-bot', sprite: { ...M.frostBot, kind: 'sheet' },
    width: 76, height: 96,
    speed: [50, 82], hp: 3, contactDamage: 1, chaseRange: 0, chaseMultiplier: 1,
    score: 30, hitFlash: { duration: 0.12, color: '#d9faff' },
  },
};

export function enemySpawn(entry) {
  if (typeof entry === 'number') return { lane: entry, tier: DEFAULT_ENEMY_TIER };
  const { lane, tier = DEFAULT_ENEMY_TIER } = entry ?? {};
  return { lane, tier };
}
