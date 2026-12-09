// Screen definitions for level 1.
//
// Each entry describes one 1024x576 world-space screen:
//   id          unique string (used by the debug hook / analytics)
//   background  { video, poster } file names under ./assets/ (poster shows if the video can't play)
//   solids      walkable stone blocks: { x0, x1, top }. The top face is walkable and the
//               vertical faces at x0/x1 are solid walls (see moveBody in world.js).
//   gap         [x0, x1] horizontal span with NO floor (falling through costs a heart)
//   bounds      { left, right } horizontal world bounds. left < 0 makes that edge a wall
//               (blocks walking out); right > W leaves the edge open for a slide transition.
//   spawn       player entry/respawn point { x, y } (y is the ledge top the player stands on)
//   stars       star centre positions [{ x, y }]
//   enemies     { max, lanes: [solidIndex...] } slime setup: lanes pick which solids slimes
//               patrol (within the lane's own x-range only); max is the max simultaneously
//               alive. Respawn rules: one spawns every few seconds while below max, never
//               on top of the player.
//
// To add a screen 3 later: append an entry here and add its background files (video +
// poster) to the asset pipeline (scripts/build_bg2.py shows the recipe for a continuation
// background). No engine code needs to change.

export const W = 1024;
export const H = 576;
export const GRAVITY = 2300;
export const MAX_FALL = 1400;

const SCREEN_1 = {
  id: 'screen-1',
  background: { video: './assets/bg.mp4', poster: './assets/bg.webp' },
  solids: [
    { x0: 0, x1: 467, top: 420 }, // left ledge
    { x0: 578, x1: 750, top: 388 }, // step 1
    { x0: 750, x1: 835, top: 322 }, // step 2
    { x0: 835, x1: W, top: 245 }, // step 3 (highest)
  ],
  gap: [467, 578],
  bounds: { left: 0, right: W }, // right edge is open -> slide transition to screen 2
  spawn: { x: 90, y: 420 },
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
    { x0: 483, x1: 720, top: 392 }, // step A
    { x0: 720, x1: 836, top: 325 }, // step B
    { x0: 836, x1: W, top: 243 }, // step C (touches the right edge)
  ],
  gap: [352, 483],
  bounds: { left: 0, right: W }, // left edge is a wall; right edge open for a future screen 3
  spawn: { x: 90, y: 243 },
  stars: [
    { x: 120, y: 199 }, // over the left ledge
    { x: 280, y: 199 }, // over the left ledge
    { x: 417, y: 260 }, // over the gap, on the jump arc
    { x: 600, y: 348 }, // over step A
    { x: 778, y: 281 }, // over step B
    { x: 930, y: 199 }, // over step C
    { x: 176, y: 116 }, // high above the left ledge, jump to reach
  ],
  enemies: { max: 4, lanes: [0, 1, 3] }, // 2 on the left ledge (wide), 1 each on A and C
};

export const SCREENS = [SCREEN_1, SCREEN_2];