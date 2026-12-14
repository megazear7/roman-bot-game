import M from './asset-manifest.js';

export const DEFAULT_ENEMY_TIER = 'slime';
export const ENEMY_W = 46;
export const ENEMY_H = 34;

const slimeSprite = { kind: 'slime' };
const skeletonSprite = { ...M.skeleton, kind: 'sheet', count: M.skeleton.cols, firstFrame: 0 };

export const ENEMY_TIERS = {
  slime: {
    id: 'slime', sprite: slimeSprite,
    fill: '#7d3bc4', stroke: '#3d1466',
    speed: [38, 70], hp: 1, contactDamage: 1, chaseRange: 0, chaseMultiplier: 1,
    score: 10, hitFlash: { duration: 0.12, color: '#f3e3ff' },
  },
  skeleton: {
    id: 'skeleton', sprite: skeletonSprite,
    speed: [75, 95], hp: 2, contactDamage: 1, chaseRange: 160, chaseMultiplier: 1.25,
    score: 20, hitFlash: { duration: 0.12, color: '#f4f5ff' },
  },
  'skeleton-elite': {
    id: 'skeleton-elite', sprite: { ...skeletonSprite, firstFrame: M.skeleton.cols },
    speed: [100, 125], hp: 3, contactDamage: 2, chaseRange: 260, chaseMultiplier: 1.5,
    score: 35, hitFlash: { duration: 0.12, color: '#fff0ca' },
  },
};

export function enemySpawn(entry) {
  if (typeof entry === 'number') return { lane: entry, tier: DEFAULT_ENEMY_TIER };
  const { lane, tier = DEFAULT_ENEMY_TIER } = entry ?? {};
  return { lane, tier };
}
