// 1024x576 world coordinates. Solids run left to right, with gaps wherever
// consecutive blocks don't meet. Each top is walkable and each side is a wall.
// Backgrounds are { video, poster } or { image }, relative to the document.
// Doors use bottom-centre coordinates, like entries and respawn points.
// { id, kind, x, y, w, h, sprite?, label, target: { level, entry } }

export const W = 1024;
export const H = 576;

const SCREEN_1 = {
  id: 'screen-1',
  background: { video: './assets/bg.mp4', poster: './assets/bg.webp' },
  solids: [
    { x0: 0, x1: 467, top: 420 }, // left ledge
    { x0: 578, x1: 750, top: 388 }, // step 1
    { x0: 750, x1: 835, top: 322 }, // step 2
    { x0: 835, x1: W, top: 245 }, // step 3 (highest)
  ],
  bounds: { left: 0, right: W },
  respawn: {
    left: { x: 90, y: 420, facing: 'right' },
    right: { x: W - 90, y: 245, facing: 'left' },
  },
  doors: [],
  stars: [
    { x: 190, y: 376 },
    { x: 380, y: 376 },
    { x: 523, y: 282 }, // over the gap, on the jump arc
    { x: 662, y: 344 },
    { x: 700, y: 236 }, // above step 1, jump to reach
    { x: 792, y: 278 },
    { x: 930, y: 201 },
    { x: 975, y: 118 }, // high above step 3, jump to reach
  ],
  enemies: { max: 4, lanes: [0, 1, 2, 3] },
};

// Screen 2 geometry was measured from its background (docs/assets/bg2.*), see README.
const SCREEN_2 = {
  id: 'screen-2',
  background: { video: './assets/bg2.mp4', poster: './assets/bg2.webp' },
  solids: [
    { x0: 0, x1: 352, top: 243 }, // high left ledge (continues from screen 1's y 245 step)
    { x0: 483, x1: 575, top: 318, stoneBase: 392 }, // limestone step on A
    { x0: 575, x1: 720, top: 392 }, // step A
    { x0: 720, x1: 836, top: 325 }, // step B
    { x0: 836, x1: W, top: 243 }, // step C (touches the right edge)
  ],
  bounds: { left: 0, right: W },
  respawn: {
    left: { x: 90, y: 243, facing: 'right' },
    right: { x: W - 90, y: 243, facing: 'left' },
  },
  doors: [],
  stars: [
    { x: 120, y: 199 }, // over the left ledge
    { x: 280, y: 199 }, // over the left ledge
    { x: 417, y: 260 }, // over the gap, on the jump arc
    { x: 647, y: 348 }, // over step A
    { x: 778, y: 281 }, // over step B
    { x: 930, y: 199 }, // over step C
    { x: 176, y: 116 }, // high above the left ledge, jump to reach
  ],
  enemies: { max: 4, lanes: [0, 2, 4] }, // patrol the painted ledges, keeping the new step clear
};

export const SCREENS = [SCREEN_1, SCREEN_2];

export const LEVELS = {
  rome: {
    id: 'rome',
    name: 'Ruins of Rome',
    screens: [SCREEN_1.id, SCREEN_2.id],
    entries: {
      start: { screen: 0, ...SCREEN_1.respawn.left },
      east: { screen: 1, ...SCREEN_2.respawn.right },
    },
    edges: { left: null, right: null }, // static links use { level, entry }
  },
};

export const START = { level: 'rome', entry: 'start' };
export const screenAt = (level, index) => SCREENS.find(sc => sc.id === level.screens[index]);
