// 1024x576 world coordinates. Solids run left to right, with gaps wherever
// consecutive blocks don't meet. Each top is walkable and each side is a wall.
// Floating shelves end at bottom. Other walls extend below the screen.
// Backgrounds are { video, poster } or { image }, relative to the document.
// A reused painting can also be mirrored.
// Doors use bottom-centre coordinates, like entries and respawn points.
// A null door target marks a future route. Outer edges are 'wall', a
// static { level, entry } link or null to retrace travel history.
// Enemy lanes use a solid index for slimes, or { lane, tier } for any tier.
import M from './asset-manifest.js';
import { ABILITIES } from './items.js';
import { besideDoor, canStand, edgePoint } from './world.js';

export const W = 1024;
export const H = 576;
export const CHILD_SPRITES = ['kid-son', 'kid-daughter'];

const SCREEN_1 = {
  id: 'screen-1',
  background: M.background,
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
  introStory: {
    id: 'rome-intro',
    title: 'The Sack of Rome',
    text: 'The barbarians have sacked Rome and taken your family into slavery. You must find them and bring them home to safety.',
  },
  coins: [
    { x: 190, y: 376 },
    { x: 380, y: 376 },
    { x: 523, y: 282 }, // over the gap, on the jump arc
    { x: 662, y: 344 },
    { x: 700, y: 236 }, // above step 1, jump to reach
    { x: 792, y: 278 },
    { x: 930, y: 201 },
    { x: 975, y: 118 }, // high above step 3, jump to reach
  ],
  hearts: [{ id: 'valley', x: 523, y: 211 }],
  enemies: { max: 4, lanes: [0, 1, 2, 3] },
};

// Screen 2 geometry was measured from its background (docs/assets/bg2.*), see README.
const SCREEN_2 = {
  id: 'screen-2',
  background: M.backgrounds['screen-2'],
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
  doors: [{
    id: 'ostia-road', kind: 'sign', x: 190, y: 243, w: 60, h: 126,
    label: 'Via Ostiensis - to the Port of Ostia', target: { level: 'docks', entry: 'east' },
  }],
  coins: [
    { x: 120, y: 199 }, // over the left ledge
    { x: 312, y: 199 }, // over the left ledge
    { x: 417, y: 260 }, // over the gap, on the jump arc
    { x: 647, y: 348 }, // over step A
    { x: 778, y: 281 }, // over step B
    { x: 930, y: 199 }, // over step C
    { x: 300, y: 110 }, // high above the left ledge, jump to reach
  ],
  enemies: { max: 4, lanes: [0, 2, 4] }, // patrol the painted ledges, keeping the new step clear
};

// Keep respawns on the outer surfaces even when the two ends are at
// different elevations.
function screen(id, solids, coins, enemies, doors = [], hearts = [], background = M.backgrounds[id]) {
  return {
    id, background, solids, coins, enemies, doors, hearts,
    bounds: { left: 0, right: W },
    respawn: {
      left: { x: 90, y: solids[0].top, facing: 'right' },
      right: { x: W - 90, y: solids.at(-1).top, facing: 'left' },
    },
  };
}

const ROME_3 = screen('rome-3', [
  { x0: 0, x1: 281, top: 243 },
  { x0: 281, x1: 365, top: 324 },
  { x0: 365, x1: 449, top: 348 },
  { x0: 449, x1: 534, top: 389 },
  { x0: 534, x1: W, top: 444 },
], [
  { x: 155, y: 198 }, { x: 248, y: 123 }, { x: 335, y: 276 },
  { x: 462, y: 312 }, { x: 585, y: 396 }, { x: 950, y: 323 },
], { max: 2, lanes: [0, 1, 2] }, [{
  id: 'gate', x: 746, y: 444, w: 112, h: 144, embedded: true,
  label: 'Porta - to the Italian countryside', target: { level: 'fields', entry: 'west' },
}], [], M.backgrounds['rome-3-ruined-gate']);

const STAIRS_DOWN = {
  embedded: true,
  id: 'stairs-down', kind: 'stairs-down', x: 883, y: 243, w: 144, h: 111,
  label: 'Dungeons under Rome', target: { level: 'dungeon', entry: 'west' },
};

const ROME_4 = screen('rome-4', [
  { x0: 0, x1: 205, top: 444 },
  { x0: 205, x1: 356, top: 381, stoneBase: 444 },
  { x0: 356, x1: 490, top: 444 },
  { x0: 490, x1: 570, top: 396 },
  { x0: 570, x1: 642, top: 369 },
  { x0: 642, x1: 689, top: 344 },
  { x0: 689, x1: 720, top: 326 },
  { x0: 720, x1: 748, top: 306 },
  { x0: 748, x1: W, top: 243 },
], [
  { x: 148, y: 398 }, { x: 285, y: 331 }, { x: 419, y: 365 },
  { x: 538, y: 286 }, { x: 685, y: 267 }, { x: 812, y: 146 },
], { max: 3, lanes: [0, 1, 4] }, [STAIRS_DOWN]);
ROME_4.previousSolids = [
  ...ROME_4.solids.slice(0, 3),
  { x0: 490, x1: 575, top: 389 }, { x0: 575, x1: 659, top: 348 },
  { x0: 659, x1: 743, top: 324 }, { x0: 743, x1: W, top: 243 },
];

const ROME_5 = screen('rome-5', [
  { x0: 0, x1: 196, top: 243 },
  { x0: 196, x1: 352, top: 203, stoneBase: 243 },
  { x0: 466, x1: 608, top: 295, stoneBase: 392 },
  { x0: 608, x1: 720, top: 392 },
  { x0: 720, x1: 836, top: 325 },
  { x0: 836, x1: W, top: 243 },
], [
  { x: 145, y: 188 }, { x: 284, y: 150 }, { x: 405, y: 203 },
  { x: 564, y: 248 }, { x: 665, y: 315 }, { x: 903, y: 135 },
  { x: 973, y: 195 },
], { max: 3, lanes: [1, 2, 4, 5] }, [], [], { image: M.backgrounds['screen-2'].poster });
ROME_5.flag = { x: 970, y: 243 };

const FIELDS_1 = screen('fields-1', [
  { x0: 0, x1: 428, top: 333 },
  { x0: 428, x1: 715, top: 392 },
  { x0: 715, x1: W, top: 448 },
], [
  { x: 198, y: 287 }, { x: 342, y: 209 }, { x: 478, y: 291 },
  { x: 604, y: 345 }, { x: 780, y: 327 }, { x: 908, y: 401 },
], { max: 3, lanes: [0, 1, 2] }, [{
  ...embeddedPass('rome-return', 188, 333, 'Return to the Ruins of Rome', 'rome', 'gate'),
  w: 84, returnToOrigin: true,
}]);
FIELDS_1.stories = [{
  id: 'fields-northbound',
  title: 'The North Road',
  text: 'A farmer saw the raiders flee north along the road, driving their captives ahead of them.',
}];

const FIELDS_2 = screen('fields-2', [
  { x0: 0, x1: 682, top: 448 },
  { x0: 682, x1: 785, top: 382, stoneBase: 448 },
  { x0: 785, x1: W, top: 316 },
], [
  { x: 133, y: 402 }, { x: 246, y: 313 }, { x: 535, y: 402 },
  { x: 639, y: 307 }, { x: 737, y: 241 }, { x: 880, y: 270 },
], { max: 2, lanes: [0, 2] }, [{
  id: 'ostia-path', kind: 'sign', x: 410, y: 448, w: 60, h: 126,
  label: 'Path to the Port of Ostia', target: { level: 'docks', entry: 'west' },
}], [{ id: 'terrace', x: 737, y: 169 }]);

const FIELDS_3 = screen('fields-3', [
  { x0: 0, x1: 295, top: 316 },
  { x0: 295, x1: 503, top: 346 },
  { x0: 503, x1: 708, top: 381 },
  { x0: 708, x1: W, top: 442 },
], [
  { x: 178, y: 269 }, { x: 299, y: 203 }, { x: 411, y: 299 },
  { x: 573, y: 334 }, { x: 682, y: 249 }, { x: 774, y: 395 },
], { max: 3, lanes: [0, 1, 2] });

const FIELDS_4 = screen('fields-4', [
  { x0: 0, x1: 128, top: 442 },
  { x0: 128, x1: 220, top: 382, stoneBase: 442 },
  { x0: 220, x1: 316, top: 442 },
  { x0: 316, x1: 521, top: 381 },
  { x0: 521, x1: 729, top: 346 },
  { x0: 729, x1: W, top: 316 },
], [
  { x: 106, y: 394 }, { x: 190, y: 237 }, { x: 399, y: 333 },
  { x: 560, y: 291 }, { x: 690, y: 272 }, { x: 864, y: 221 },
], { max: 3, lanes: [1, 3, 4, 5] }, [], [], { ...M.backgrounds['fields-3'], mirrored: true });

const STAIRS_UP = {
  embedded: true,
  id: 'stairs-up', kind: 'stairs-up', x: 178, y: 316, w: 144, h: 143.5,
  label: 'Alpine Mountain Caves', target: { level: 'alps', entry: 'west' },
};

const FIELDS_5 = screen('fields-5', [
  { x0: 0, x1: 295, top: 316 },
  { x0: 295, x1: 503, top: 346 },
  { x0: 503, x1: 708, top: 381 },
  { x0: 708, x1: 842, top: 442 },
  { x0: 842, x1: W, top: 384, stoneBase: 442 },
], [
  { x: 182, y: 191 }, { x: 327, y: 293 }, { x: 459, y: 279 },
  { x: 566, y: 332 }, { x: 729, y: 301 }, { x: 812, y: 393 },
], { max: 3, lanes: [0, 1, 2, 3] }, [STAIRS_UP]);
FIELDS_5.flag = { x: 896, y: 384 };

const DOCKS_1 = screen('docks-1', [
  { x0: 0, x1: 448, top: 411 },
  { x0: 448, x1: 838, top: 338 },
  { x0: 838, x1: W, top: 411 },
], [
  { x: 391, y: 287 }, { x: 527, y: 291 }, { x: 641, y: 204 },
  { x: 758, y: 291 }, { x: 924, y: 364 },
], { max: 2, lanes: [1, 2] }, [{
  // Gangplank meets the walkway, hull ends 11 px above at the waterline.
  id: 'boat', kind: 'boat', x: 219, y: 411, w: 273, h: 188,
  label: 'Barge up the Tiber to Rome', target: { level: 'rome', entry: 'tiber' },
}]);

const OSTIA_SHIP = routeDoor('egypt-ship', 'ship', 345, 411, 174,
  'Sail to Alexandria', 'alexandria', 'ship');

const DOCKS_2 = screen('docks-2', [
  { x0: 0, x1: 442, top: 411 },
  { x0: 442, x1: 840, top: 338 },
  { x0: 840, x1: W, top: 411 },
], [
  { x: 151, y: 365 }, { x: 303, y: 292 }, { x: 431, y: 233 },
  { x: 570, y: 291 }, { x: 737, y: 204 }, { x: 908, y: 365 },
], { max: 3, lanes: [{ lane: 0, patrol: [0, 236] }, 1, 2] }, [OSTIA_SHIP]);
DOCKS_2.stories = [{
  id: 'ostia-alexandria-rumor',
  title: 'Sails for Alexandria',
  text: 'A dockhand saw some of the barbarians load their plunder aboard a ship. They sailed for Alexandria to carry their pillaging overseas.',
}];

const DOCKS_QUAY = screen('docks-quay', [
  { x0: 0, x1: 158, top: 411 },
  { x0: 158, x1: 325, top: 351, stoneBase: 411 },
  { x0: 325, x1: 448, top: 411 },
  { x0: 448, x1: 838, top: 338 },
  { x0: 838, x1: W, top: 411 },
], [
  { x: 121, y: 362 }, { x: 231, y: 273 }, { x: 372, y: 361 },
  { x: 516, y: 264 }, { x: 682, y: 291 }, { x: 896, y: 317 },
], { max: 3, lanes: [1, 2, 3] }, [], [], M.backgrounds['docks-1']);

const DOCKS_CRANES = screen('docks-cranes', [
  { x0: 0, x1: 442, top: 411 },
  { x0: 442, x1: 571, top: 338 },
  { x0: 571, x1: 718, top: 274, stoneBase: 338 },
  { x0: 718, x1: 840, top: 338 },
  { x0: 840, x1: W, top: 411 },
], [
  { x: 146, y: 362 }, { x: 340, y: 361 }, { x: 494, y: 238 },
  { x: 641, y: 219 }, { x: 766, y: 288 }, { x: 929, y: 361 },
], { max: 2, lanes: [{ lane: 0, patrol: [0, 166] }, 2, 4] });
const VAULT_SIGN = embeddedPass('stairs-down', 252, 411, 'Explore the Forgotten Legion Vault', 'vault', 'west');
DOCKS_CRANES.doors.push(VAULT_SIGN);

const DOCKS_3 = screen('docks-3', [
  { x0: 0, x1: 585, top: 411 },
  { x0: 585, x1: 908, top: 452 }, // paved approach, above the steps
  { x0: 908, x1: W, top: 411 },
], [
  { x: 148, y: 365 }, { x: 261, y: 289 }, { x: 377, y: 365 },
  { x: 534, y: 271 }, { x: 661, y: 405 }, { x: 815, y: 333 },
], { max: 2, lanes: [0, 1] }, [], [{ id: 'east-walkway', x: 965, y: 196 }]);
DOCKS_3.flag = { x: 972, y: 411 };
DOCKS_3.doors.push({
  ...roadSign('rome-road', 923, 411, 'Road back to Rome', { level: 'rome', entry: 'ostia-road' }),
  w: 30, painting: { y: 411, w: 46, h: 98 },
});

// The first three paintings share a run of stone steps. Beyond them the
// walkway passes in front of the flooded arches on the same floor line.
const DUNGEON_FLOOR = 448;
const DUNGEON_LEDGE = 287;
const DUNGEON_STEP = 344;
const DUNGEON_LOW_STEP = 393;
const DUNGEON_1 = screen('dungeon-1', [
  { x0: 0, x1: 190, top: DUNGEON_LEDGE },
  { x0: 190, x1: 362, top: DUNGEON_STEP },
  { x0: 362, x1: 488, top: DUNGEON_LOW_STEP },
  { x0: 488, x1: W, top: DUNGEON_FLOOR },
], [
  { x: 146, y: 242 }, { x: 280, y: 298 }, { x: 431, y: 348 },
  { x: 637, y: 402 }, { x: 864, y: 335 },
], { max: 2, lanes: [{ lane: 2, tier: 'skeleton' }, { lane: 3, tier: 'skeleton' }] }, [
  stairReturn('rome-return', 118, DUNGEON_LEDGE, 'Return to the Ruins of Rome', 'rome', 'stairs-down'),
]);

const DUNGEON_2 = screen('dungeon-2', [
  { x0: 0, x1: 595, top: DUNGEON_FLOOR },
  { x0: 595, x1: 741, top: DUNGEON_LOW_STEP },
  { x0: 741, x1: 883, top: DUNGEON_STEP },
  { x0: 883, x1: W, top: DUNGEON_LEDGE },
], [
  { x: 180, y: 401 }, { x: 480, y: 349 }, { x: 659, y: 348 },
  { x: 801, y: 295 }, { x: 959, y: 241 },
], { max: 2, lanes: [{ lane: 0, tier: 'skeleton' }, { lane: 1, tier: 'skeleton' }] },
[], [{ id: 'catacomb-ledge', x: 962, y: 86 }]);

const DUNGEON_3 = screen('dungeon-3', [
  { x0: 0, x1: 165, top: DUNGEON_LEDGE },
  { x0: 165, x1: 272, top: 350 },
  { x0: 272, x1: 344, top: 412 },
  { x0: 344, x1: W, top: DUNGEON_FLOOR },
], [
  { x: 113, y: 238 }, { x: 225, y: 299 }, { x: 306, y: 346 },
  { x: 522, y: 400 }, { x: 789, y: 326 }, { x: 929, y: 399 },
], { max: 2, lanes: [{ lane: 1, tier: 'skeleton' }, { lane: 3, tier: 'skeleton' }] });

const DUNGEON_4 = screen('dungeon-4', [{ x0: 0, x1: W, top: DUNGEON_FLOOR }], [
  { x: 139, y: 401 }, { x: 370, y: 313 }, { x: 612, y: 402 }, { x: 822, y: 348 },
], { max: 2, lanes: [{ lane: 0, tier: 'skeleton' }, { lane: 0, tier: 'skeleton-elite' }] });

const DUNGEON_5 = screen('dungeon-5', [{ x0: 0, x1: W, top: DUNGEON_FLOOR }], [
  { x: 172, y: 401 }, { x: 379, y: 351 }, { x: 629, y: 310 }, { x: 886, y: 401 },
], { max: 2, lanes: [{ lane: 0, tier: 'skeleton-elite' }] });

const CATACOMB_STAIRS = {
  embedded: true,
  id: 'stairs-down', kind: 'stairs-down', x: 836, y: DUNGEON_FLOOR, w: 144, h: 111,
  label: 'Deep Catacombs', target: { level: 'dungeon2', entry: 'west' },
};
const DUNGEON_6 = screen('dungeon-6', [{ x0: 0, x1: W, top: DUNGEON_FLOOR }], [
  { x: 132, y: 401 }, { x: 354, y: 325 }, { x: 578, y: 402 }, { x: 802, y: 337 },
], { max: 2, lanes: [
  { lane: 0, tier: 'skeleton', patrol: [0, 704] },
  { lane: 0, tier: 'skeleton-elite', patrol: [0, 704] },
] }, [CATACOMB_STAIRS]);
DUNGEON_6.flag = { x: 962, y: DUNGEON_FLOOR };

// Measured on the processed paintings. The shared heights are at room joins.
function deepRoom(id, solids, coins, lanes, doors = [], hearts = [], flag) {
  const abyss = id.startsWith('dungeon3-');
  const room = screen(id, solids, coins, {
    max: lanes.length, fixedRoster: true, speedScale: abyss ? 1.2 : 1, lanes,
  }, doors, hearts);
  room.darkness = abyss ? .48 : .27;
  room.flag = flag;
  return room;
}

const skeleton = (lane, patrol) => ({ lane, tier: 'skeleton', patrol });
const elite = (lane, patrol) => ({ lane, tier: 'skeleton-elite', patrol });
const ABYSS_STAIRS = {
  embedded: true,
  id: 'stairs-down', kind: 'stairs-down', x: 932, y: 380, w: 144, h: 111,
  label: 'The Abyss Crypts', target: { level: 'dungeon3', entry: 'west' },
};

const CATACOMBS = [
  deepRoom('dungeon2-1', [
    { x0: 0, x1: 502, top: 405 },
    { x0: 578, x1: 672, top: 349, bottom: 387 },
    { x0: 742, x1: W, top: 289 },
  ], [{ x: 623, y: 290 }, { x: 847, y: 237 }], [skeleton(0, [213, 502]), elite(0, [213, 502]), elite(2)], [
    stairReturn('dungeon-return', 171, 405, 'Return to the Dungeons under Rome', 'dungeon', 'stairs-down'),
  ]),
  deepRoom('dungeon2-2', [
    { x0: 0, x1: 366, top: 289 },
    { x0: 430, x1: 638, top: 291, bottom: 379 },
    { x0: 638, x1: 775, top: 371 },
    { x0: 775, x1: W, top: 449 },
  ], [{ x: 526, y: 235 }], [elite(0), skeleton(3), elite(3)]),
  deepRoom('dungeon2-3', [
    { x0: 0, x1: 295, top: 449 },
    { x0: 295, x1: 417, top: 375 },
    { x0: 417, x1: 571, top: 317 },
    { x0: 571, x1: 759, top: 253 },
    { x0: 825, x1: W, top: 209 },
  ], [{ x: 652, y: 200 }], [skeleton(0), elite(3), elite(4)]),
  deepRoom('dungeon2-4', [
    { x0: 0, x1: 254, top: 209 },
    { x0: 283, x1: 478, top: 257, bottom: 341 },
    { x0: 548, x1: 702, top: 317, bottom: 384 },
    { x0: 698, x1: W, top: 411 },
  ], [{ x: 624, y: 265 }], [elite(0), skeleton(3), elite(3)]),
  deepRoom('dungeon2-5', [
    { x0: 0, x1: 324, top: 411 },
    { x0: 324, x1: 479, top: 469 },
    { x0: 552, x1: 628, top: 469 },
    { x0: 628, x1: 726, top: 370 },
    { x0: 726, x1: 821, top: 298 },
    { x0: 821, x1: W, top: 236 },
  ], [{ x: 505, y: 376 }], [skeleton(0), elite(0), elite(5)]),
  deepRoom('dungeon2-6', [
    { x0: 0, x1: 290, top: 236 },
    { x0: 321, x1: 496, top: 311, bottom: 402 },
    { x0: 539, x1: W, top: 380 },
  ], [{ x: 412, y: 255 }], [skeleton(0), elite(0), elite(2, [539, 800])],
  [ABYSS_STAIRS], [{ id: 'catacombs-end', x: 704, y: 276 }], { x: 766, y: 380 }),
];

// The former 158px climb from the east now has a mid-height step.
CATACOMBS[1].previousSolids = [
  ...CATACOMBS[1].solids.slice(0, 2), { x0: 628, x1: W, top: 449 },
];

// Both caches grant the same pickup and Journal entry, including in old saves.
const bowKit = { id: 'bow-kit', story: ABILITIES.bow.story };
CATACOMBS[2].items = [{ ...bowKit, x: 491, y: 265 }];

const ABYSS_CRYPTS = [
  deepRoom('dungeon3-1', [
    { x0: 0, x1: 350, top: 364 },
    { x0: 475, x1: 636, top: 357, bottom: 428 },
    { x0: 734, x1: W, top: 333 },
  ], [{ x: 556, y: 303 }], [skeleton(0, [200, 350]), elite(0, [200, 350]), elite(2), elite(2)], [
    stairReturn('catacombs-return', 158, 364, 'Return to the Deep Catacombs', 'dungeon2', 'stairs-down'),
  ]),
  deepRoom('dungeon3-2', [
    { x0: 0, x1: 328, top: 333 },
    { x0: 366, x1: 486, top: 209, bottom: 280 },
    { x0: 540, x1: 667, top: 331, bottom: 404 },
    { x0: 648, x1: W, top: 451 },
  ], [{ x: 424, y: 153 }], [elite(0), elite(0), skeleton(3), elite(3)]),
  deepRoom('dungeon3-3', [
    { x0: 0, x1: 320, top: 451 },
    { x0: 326, x1: 441, top: 343, bottom: 416 },
    { x0: 480, x1: 618, top: 285, bottom: 374 },
    { x0: 660, x1: 770, top: 222, bottom: 285 },
    { x0: 805, x1: W, top: 268 },
  ], [{ x: 546, y: 230 }, { x: 713, y: 170 }], [skeleton(0), elite(0), elite(4), elite(4)]),
  deepRoom('dungeon3-4', [
    { x0: 0, x1: 314, top: 268 },
    { x0: 390, x1: 519, top: 341, bottom: 412 },
    { x0: 564, x1: 625, top: 356, bottom: 456 },
    { x0: 625, x1: 710, top: 287 },
    { x0: 710, x1: 808, top: 232 },
    { x0: 808, x1: W, top: 181 },
  ], [{ x: 459, y: 285 }], [elite(0), elite(0), skeleton(5), elite(5)]),
  deepRoom('dungeon3-5', [
    { x0: 0, x1: 253, top: 181 },
    { x0: 351, x1: 431, top: 267, bottom: 359, stoneBase: 309 },
    { x0: 555, x1: 609, top: 256, bottom: 308 },
    { x0: 660, x1: W, top: 337 },
  ], [{ x: 582, y: 200 }], [skeleton(0), elite(0), elite(3), elite(3)]),
  deepRoom('dungeon3-6', [{ x0: 0, x1: W, top: 337 }],
    [{ x: 739, y: 282 }], [],
    [], [{ id: 'abyss-end', x: 866, y: 229 }], { x: 967, y: 337 }),
];
ABYSS_CRYPTS.at(-1).items = [{
  id: 'holy-grail', x: 912, y: 156,
  story: {
    id: 'holy-grail-found',
    title: 'The Holy Grail!',
    text: 'Legends say a Roman general on the coast of Gaul seeks this relic. Perhaps he can help you find your family.',
  },
}];

// The snow-covered stone path and stairs form the foreground route.
const ALPS_FLOOR = 460;
const ALPS_UPPER_STAIRS = 322;
const ALPS_ICE_SHELF = 381;

function frostLanes(...lanes) {
  return { max: 2, lanes: lanes.map(lane => ({ lane, tier: 'frost-bot' })) };
}

const ALPS_1 = screen('alps-cave-1', [
  { x0: 0, x1: 143, top: 343 },
  { x0: 143, x1: 314, top: 396 },
  { x0: 314, x1: 391, top: 435 },
  { x0: 391, x1: W, top: ALPS_FLOOR },
], [
  { x: 111, y: 298 }, { x: 224, y: 350 }, { x: 359, y: 390 },
  { x: 528, y: 414 }, { x: 784, y: 353 },
], frostLanes(3), [
  stairReturn('fields-return', 95, 343, 'Return to the Italian Countryside', 'fields', 'stairs-up', 52),
]);

const ALPS_2 = screen('alps-cave-2', [
  { x0: 0, x1: 562, top: ALPS_FLOOR },
  { x0: 562, x1: 630, top: 435 },
  { x0: 630, x1: 758, top: 401 },
  { x0: 758, x1: 865, top: 365 },
  { x0: 865, x1: W, top: ALPS_UPPER_STAIRS },
], [
  { x: 193, y: 414 }, { x: 416, y: 352 }, { x: 593, y: 389 },
  { x: 694, y: 355 }, { x: 930, y: 276 },
], frostLanes(0, 4));

const ALPS_3 = screen('alps-cave-3', [
  { x0: 0, x1: 124, top: ALPS_UPPER_STAIRS },
  { x0: 124, x1: 226, top: 370 },
  { x0: 226, x1: 302, top: 414 },
  { x0: 302, x1: W, top: ALPS_FLOOR },
], [
  { x: 95, y: 276 }, { x: 177, y: 324 }, { x: 266, y: 368 },
  { x: 496, y: 413 }, { x: 827, y: 346 },
], frostLanes(1, 3));

const ALPS_4 = screen('alps-cave-4', [
  { x0: 0, x1: 878, top: ALPS_FLOOR },
  { x0: 878, x1: 953, top: 410 },
  { x0: 953, x1: W, top: ALPS_ICE_SHELF },
], [
  { x: 160, y: 413 }, { x: 424, y: 349 }, { x: 718, y: 413 },
  { x: 916, y: 366 }, { x: 973, y: 335 },
], frostLanes(0));
ALPS_4.respawn.right.x = 954; // the high shelf is only 71 px wide

const ALPS_5 = screen('alps-cave-5', [
  { x0: 0, x1: 186, top: ALPS_ICE_SHELF },
  { x0: 186, x1: 284, top: 416 },
  { x0: 284, x1: W, top: ALPS_FLOOR },
], [
  { x: 104, y: 335 }, { x: 236, y: 370 }, { x: 459, y: 415 },
  { x: 643, y: 352 }, { x: 887, y: 413 },
], frostLanes(2), [], [{ id: 'ice-shelf', x: 116, y: 167 }]);

const HEIGHTS_STAIRS = {
  embedded: true,
  id: 'stairs-up', kind: 'stairs-up', x: 704, y: ALPS_FLOOR, w: 144, h: 143.5,
  label: 'Alpine Heights', target: { level: 'alps-heights', entry: 'west' },
};
const ALPS_6 = screen('alps-cave-6', [
  { x0: 0, x1: 804, top: ALPS_FLOOR },
  { x0: 804, x1: 887, top: 377 },
  { x0: 887, x1: W, top: 334 },
], [
  { x: 146, y: 414 }, { x: 358, y: 348 }, { x: 625, y: 414 },
  { x: 840, y: 331 }, { x: 932, y: 288 },
], { max: 2, lanes: [
  { lane: 0, tier: 'frost-bot', patrol: [0, 570] },
  { lane: 2, tier: 'frost-bot' },
] }, [HEIGHTS_STAIRS]);
ALPS_6.flag = { x: 970, y: 334 };

function trailEnemies(tier, ...patrols) {
  const lanes = patrols.map(([lane, left, right]) => ({ lane, tier, patrol: [left, right] }));
  return { max: lanes.length, fixedRoster: true, lanes };
}

const frostPatrols = (...patrols) => trailEnemies('frost-bot', ...patrols);
const slimePatrols = (...patrols) => trailEnemies('slime', ...patrols);

// Match the stair landings and plank decks in the processed 960 x 540 art.
const HEIGHTS_1 = screen('alps-heights-1', [
  { x0: 0, x1: 294, top: 460 },
  { x0: 294, x1: 372, top: 404 },
  { x0: 372, x1: 464, top: 354 },
  { x0: 464, x1: 680, top: 330 },
  { x0: 680, x1: 761, top: 290 },
  { x0: 761, x1: 849, top: 257 },
  { x0: 849, x1: W, top: 186 },
], [
  { x: 220, y: 416 }, { x: 420, y: 305 }, { x: 598, y: 282 }, { x: 800, y: 211 },
], frostPatrols([3, 492, 649]));
const ARMOR_STAIRS = {
  embedded: true,
  id: 'armor-cave', kind: 'stairs-down', x: 944, y: 316, w: 54, h: 85,
  label: 'Enter the Hollow of the Lost Legion', target: { level: 'armor-cave', entry: 'stairs' },
};
HEIGHTS_1.doors.push(
  stairReturn('caves-return', 75, 460, 'Return to the Alpine Mountain Caves', 'alps', 'stairs-up', 36),
);

const ARMOR_CAVE_EXIT = {
  embedded: true,
  id: 'stairs-up', kind: 'stairs-up', x: 105, y: ALPS_UPPER_STAIRS, w: 44, h: 86,
  returnToOrigin: true,
  label: 'Climb back to Alpine Heights', target: { level: 'alps-heights', entry: 'armor-cave' },
};
const HEIGHTS_2 = screen('alps-heights-2', [
  { x0: 0, x1: 274, top: 186 },
  { x0: 274, x1: 370, top: 225 },
  { x0: 370, x1: 518, top: 309 },
  { x0: 518, x1: 794, top: 315, bottom: 340 }, // rope bridge
  { x0: 794, x1: 862, top: 305 },
  { x0: 862, x1: 922, top: 251 },
  { x0: 922, x1: W, top: 164 },
], [
  { x: 194, y: 143 }, { x: 436, y: 261 }, { x: 665, y: 267 }, { x: 889, y: 206 },
], frostPatrols([0, 158, 270], [2, 377, 508]));

const HEIGHTS_3 = screen('alps-heights-3', [
  { x0: 0, x1: 147, top: 164 },
  { x0: 147, x1: 266, top: 205 },
  { x0: 266, x1: 383, top: 261 },
  { x0: 383, x1: 524, top: 293 },
  { x0: 524, x1: 836, top: 304, bottom: 327 }, // plank bridge
  { x0: 836, x1: W, top: 316 },
], [
  { x: 196, y: 161 }, { x: 437, y: 248 }, { x: 610, y: 260 }, { x: 746, y: 259 },
], frostPatrols([2, 273, 376], [3, 393, 514]));

HEIGHTS_3.doors.push(ARMOR_STAIRS);

const HEIGHTS_4 = screen('alps-heights-4', [
  { x0: 0, x1: 174, top: 316 },
  { x0: 174, x1: 326, top: 398 },
  { x0: 326, x1: 568, top: 349 },
  { x0: 722, x1: W, top: 349 },
], [
  { x: 238, y: 354 }, { x: 469, y: 304 }, { x: 640, y: 244 }, { x: 865, y: 302 },
], frostPatrols([2, 346, 493], [3, 764, 908]), [], [
  { id: 'summit-chasm', x: 640, y: 145 },
]);

const HEIGHTS_5 = screen('alps-heights-5', [
  { x0: 0, x1: 451, top: 348 },
  { x0: 451, x1: 752, top: 350, bottom: 376 }, // rope bridge
  { x0: 752, x1: W, top: 350 },
], [
  { x: 195, y: 303 }, { x: 391, y: 302 }, { x: 608, y: 304 }, { x: 837, y: 306 },
], frostPatrols([0, 310, 439], [2, 763, 893]));

const HEIGHTS_6 = screen('alps-heights-6', [
  { x0: 0, x1: 757, top: 350 },
  { x0: 757, x1: 873, top: 393 },
  { x0: 873, x1: W, top: 458 },
], [
  { x: 269, y: 306 }, { x: 560, y: 304 }, { x: 800, y: 348 }, { x: 964, y: 413 },
], frostPatrols([0, 326, 492], [0, 532, 715]));
HEIGHTS_6.items = [{ ...bowKit, x: 155, y: 298 }];
HEIGHTS_6.flag = { x: 820, y: 393 };

const GAUL_1 = screen('gaul-pass-1', [
  { x0: 0, x1: 171, top: 458 },
  { x0: 171, x1: 275, top: 408 },
  { x0: 275, x1: 421, top: 331 },
  { x0: 421, x1: 581, top: 388 },
  { x0: 581, x1: 684, top: 427 },
  { x0: 684, x1: 863, top: 467 },
  { x0: 863, x1: W, top: 475 },
], [
  { x: 218, y: 364 }, { x: 351, y: 286 }, { x: 544, y: 342 }, { x: 733, y: 422 },
], frostPatrols([2, 284, 414], [3, 432, 568]));

const GAUL_2 = screen('gaul-pass-2', [
  { x0: 0, x1: 147, top: 475 },
  { x0: 147, x1: 258, top: 421 },
  { x0: 258, x1: 392, top: 378 },
  { x0: 392, x1: 717, top: 378, bottom: 400 }, // meadow rope bridge
  { x0: 717, x1: 883, top: 375 },
  { x0: 883, x1: W, top: 460 },
], [
  { x: 217, y: 377 }, { x: 335, y: 333 }, { x: 548, y: 332 }, { x: 942, y: 414 },
], slimePatrols([2, 267, 376], [4, 731, 847]));

GAUL_2.items = [{
  id: 'barbed-arrow', x: 668, y: 326,
  story: {
    id: 'barbed-arrow-found', title: 'Barbed Arrow',
    text: 'A hunter left a broad iron arrowhead at the mountain pass. You learn to cut its shape. Every arrow you fire now deals two damage and uses one arrow from your quiver.',
  },
}];

const GAUL_3 = screen('gaul-pass-3', [
  { x0: 0, x1: 156, top: 460 },
  { x0: 156, x1: 238, top: 403 },
  { x0: 238, x1: 379, top: 331 }, // ruined watch post
  { x0: 379, x1: 463, top: 360 },
  { x0: 463, x1: 626, top: 391 },
  { x0: 626, x1: 730, top: 433 },
  { x0: 730, x1: W, top: 474 },
], [
  { x: 196, y: 360 }, { x: 310, y: 287 }, { x: 520, y: 345 }, { x: 820, y: 430 },
], slimePatrols([2, 259, 371], [4, 482, 614], [6, 752, 879]));

const GAUL_4 = screen('gaul-pass-4', [
  { x0: 0, x1: 222, top: 474 },
  { x0: 222, x1: 333, top: 422 },
  { x0: 333, x1: 453, top: 373 },
  { x0: 453, x1: 775, top: 373, bottom: 396 }, // stream bridge
  { x0: 775, x1: 857, top: 357 },
  { x0: 857, x1: 920, top: 316 },
  { x0: 920, x1: W, top: 256 },
], [
  { x: 162, y: 428 }, { x: 375, y: 327 }, { x: 615, y: 328 }, { x: 894, y: 270 },
], slimePatrols([0, 110, 215], [2, 344, 443], [4, 780, 851]));

const GAUL_5 = screen('gaul-pass-5', [
  { x0: 0, x1: 144, top: 256 },
  { x0: 144, x1: 224, top: 317 },
  { x0: 224, x1: 329, top: 383 },
  { x0: 329, x1: 445, top: 358 },
  { x0: 445, x1: 542, top: 331 },
  { x0: 542, x1: 858, top: 336, bottom: 359 }, // stream bridge
  { x0: 858, x1: 922, top: 306 },
  { x0: 922, x1: W, top: 215 },
], [
  { x: 186, y: 271 }, { x: 386, y: 313 }, { x: 706, y: 291 }, { x: 898, y: 261 },
], slimePatrols([3, 337, 435], [4, 450, 535]));

const RHINE_SIGN = {
  id: 'rhine-trail', kind: 'sign', x: 765, y: 471, w: 56, h: 119,
  label: 'Trail to the Rhine Frontier', target: { level: 'rhine', entry: 'gaul-trail' },
};

const GAUL_6 = screen('gaul-pass-6', [
  { x0: 0, x1: 130, top: 215 },
  { x0: 130, x1: 196, top: 292 },
  { x0: 196, x1: 267, top: 354 },
  { x0: 267, x1: 341, top: 416 },
  { x0: 341, x1: 933, top: 471 },
], [
  { x: 236, y: 308 }, { x: 425, y: 425 }, { x: 743, y: 425 },
], slimePatrols([4, 360, 520], [4, 557, 702]), [RHINE_SIGN], [
  { id: 'gaul-forest', x: 530, y: 255 },
]);
GAUL_6.bounds.right = 933;
GAUL_6.respawn.right.x = 843;
GAUL_6.flag = { x: 848, y: 471 };
GAUL_6.palisade = true;

const HEIGHTS = [HEIGHTS_1, HEIGHTS_2, HEIGHTS_3, HEIGHTS_4, HEIGHTS_5, HEIGHTS_6];
const GAUL = [GAUL_1, GAUL_2, GAUL_3, GAUL_4, GAUL_5, GAUL_6];
const COAST_ROAD = {
  id: 'coast-road', kind: 'sign', x: 900, y: 471, w: 28, h: 119,
  painting: { y: 471, w: 56, h: 119 },
  label: 'Road to the Coast of Gaul', target: { level: 'gaul-coast', entry: 'mountain-road' },
};
GAUL_6.doors.push(COAST_ROAD);
GAUL_1.stories = [{
  id: 'gaul-captive-trail',
  title: 'Tracks in the Snow',
  text: 'A herder saw your family among the captives. The raiders drove them down from the mountains toward the coast of Gaul.',
}];

const GAUL_RETURN_SIGN = {
  id: 'gaul-trail', kind: 'sign', x: 225, y: 454, w: 56, h: 119,
  label: 'Trail to the Mountain Pass to Gaul', target: { level: 'gaul-pass', entry: 'rhine-trail' },
};

const RHINE_ENEMY_TIERS = { slime: 'slime', guard: 'rhine-bot' };

function rhinePatrols(...patrols) {
  const lanes = patrols.map(([role, lane, left, right]) =>
    ({ tier: RHINE_ENEMY_TIERS[role], lane, patrol: [left, right] }));
  return { max: lanes.length, fixedRoster: true, lanes };
}

const RHINE = [
  // Oak trail and fallen log.
  screen('rhine-1', [
    { x0: 0, x1: 350, top: 454 },
    { x0: 350, x1: 670, top: 390 },
    { x0: 670, x1: 884, top: 454 },
    { x0: 884, x1: W, top: 417 },
  ], [{ x: 310, y: 410 }, { x: 509, y: 346 }, { x: 785, y: 410 }],
  rhinePatrols(['slime', 1, 395, 633]), [GAUL_RETURN_SIGN]),
  // Stone bridge deck between the two banks.
  screen('rhine-2', [
    { x0: 0, x1: 140, top: 417 },
    { x0: 140, x1: 390, top: 380 },
    { x0: 390, x1: 675, top: 422, bottom: 456 },
    { x0: 675, x1: 884, top: 380 },
    { x0: 884, x1: W, top: 407 },
  ], [{ x: 267, y: 336 }, { x: 532, y: 378 }, { x: 778, y: 336 }],
  rhinePatrols(['slime', 1, 221, 374], ['slime', 3, 692, 858])),
  // The raised stone dais in front of the temple.
  screen('rhine-3', [
    { x0: 0, x1: 140, top: 407 },
    { x0: 140, x1: 340, top: 433 },
    { x0: 340, x1: 675, top: 409 },
    { x0: 675, x1: 884, top: 433 },
    { x0: 884, x1: W, top: 412 },
  ], [{ x: 241, y: 389 }, { x: 511, y: 365 }, { x: 787, y: 389 }],
  rhinePatrols(['slime', 1, 166, 323], ['guard', 2, 415, 615]), [],
  [{ id: 'rhine-temple', x: 511, y: 183 }]),
  // The recessed landing below the ruined hut.
  screen('rhine-4', [
    { x0: 0, x1: 140, top: 412 },
    { x0: 140, x1: 400, top: 390 },
    { x0: 400, x1: 650, top: 435 },
    { x0: 650, x1: 884, top: 390 },
    { x0: 884, x1: W, top: 421 },
  ], [{ x: 274, y: 346 }, { x: 524, y: 391 }, { x: 771, y: 346 }],
  rhinePatrols(['guard', 1, 195, 382], ['guard', 3, 675, 852])),
  // The lower stone crossing and the palisade at the frontier.
  screen('rhine-5', [
    { x0: 0, x1: 140, top: 421 },
    { x0: 140, x1: 370, top: 451 },
    { x0: 370, x1: 652, top: 482 },
    { x0: 652, x1: 960, top: 451 },
  ], [{ x: 268, y: 407 }, { x: 515, y: 438 }, { x: 775, y: 407 }],
  rhinePatrols(['slime', 1, 194, 352], ['guard', 3, 676, 817])),
];
const RHINE_END = RHINE.at(-1);
RHINE_END.bounds.right = 960;
RHINE_END.respawn.right.x = 870;
RHINE_END.flag = { x: 865, y: 451 };

// Foreground platforms measured in the 1024 × 576 world. Where a painting
// shows a bridge or a broken slab, its collision ends at the underside.
function routeDoor(id, kind, x, y, w, label, level, entry, painting) {
  const sprite = M.doors[kind];
  const aspect = sprite.h / sprite.w;
  const door = { id, kind, x, y, w, h: w * aspect, label, target: { level, entry } };
  // Align the visible arch with the one in the painting. The hold starts
  // below it, on the walkable part of the forecourt.
  if (painting) door.painting = { ...painting, h: painting.w * aspect };
  return door;
}

const ALEXANDRIA_SHIP = routeDoor('ship', 'ship', 700, 477, 202,
  'Sail to the Port of Ostia', 'docks', 'egypt-ship');
const ALEXANDRIA_CARTHAGE_SHIP = routeDoor('carthage-ship', 'ship', 545, 452, 150,
  'Sail to Carthage', 'carthage', 'ship');
const MERCHANT = {
  id: 'merchant', kind: 'merchant-bot', x: 505, y: 477, w: 140,
  h: 140 * M.doors['merchant-bot'].h / M.doors['merchant-bot'].w,
  label: 'Shop with the merchant', target: null,
  shop: { name: 'Alexandria Merchant', abilities: ['draught', 'fleet-foot'] },
};
const CARTHAGE_SHIP = routeDoor('ship', 'ship', 210, 432, 202,
  'Sail to Alexandria', 'alexandria', 'carthage-ship');
const PYRAMID_ENTRANCE = { ...routeDoor('entrance', 'pyramid-entrance', 746, 442, 146,
  'Enter the Great Pyramid', 'pyramid-d1', 'west'), embedded: true };
const TOMB_STAIRS = { ...routeDoor('stairs-down', 'stairs-down-sand', 730, 427, 138,
  'Descend to the Tomb Chambers', 'pyramid-d2', 'west'), embedded: true };
const BURIAL_STAIRS = { ...routeDoor('stairs-down', 'stairs-down-sand', 943, 373, 143,
  'Descend to the Burial Depths', 'pyramid-d3', 'west'), embedded: true };

const egyptEnemyTiers = {
  slime: 'slime', scarab: 'scarab-bot', guard: 'mummy-bot', elite: 'mummy-bot-elite', nemesis: 'nemesis-northman',
};

function terrainRooms(prefix, layouts, { tiers = egyptEnemyTiers, darkness = 0, speedScale = 1,
  doors = {}, hearts = {}, flag } = {}) {
  const rooms = layouts.map(([terrain, patrols, coins], i) => {
    const solids = terrain.map(([x0, x1, top, bottom]) =>
      bottom == null ? { x0, x1, top } : { x0, x1, top, bottom });
    const lanes = patrols.map(([role, lane, left, right]) =>
      ({ tier: tiers[role], lane, patrol: [left, right] }));
    const room = screen(`${prefix}-${i + 1}`, solids, coins.map(([x, y]) => ({ x, y })),
      { max: lanes.length, lanes, fixedRoster: true, speedScale }, doors[i], hearts[i]);
    room.darkness = darkness;
    return room;
  });
  if (flag) {
    const [x, y] = flag;
    rooms.at(-1).flag = { x, y };
  }
  return rooms;
}

const ALEXANDRIA = terrainRooms('alexandria', [
  [[[0, W, 477]],
    [['slime', 0, 160, 385], ['slime', 0, 856, 992]], [[288, 430], [476, 405]]],
  [[[0, W, 477]],
    [['slime', 0, 240, 430], ['slime', 0, 579, 788]], [[317, 430], [545, 371]]],
  [[[0, W, 475]],
    [['slime', 0, 169, 355], ['slime', 0, 470, 666], ['slime', 0, 760, 908]],
    [[238, 428], [517, 376], [835, 428]]],
  [[[0, 607, 474], [570, 681, 418, 460], [694, 898, 392, 426], [901, W, 410]],
    [['slime', 0, 157, 343], ['slime', 0, 397, 541]], [[318, 429], [797, 348]]],
  [[[0, 110, 410], [110, 633, 452], [688, 922, 369], [922, W, 354]],
    [['slime', 1, 238, 404], ['slime', 2, 734, 876]], [[482, 405], [815, 307]]],
  [[[0, 223, 354], [223, W, 450]],
    [['slime', 1, 356, 567], ['slime', 1, 665, 839]], [[368, 404], [782, 404]]],
], { doors: { 0: [ALEXANDRIA_SHIP], 1: [MERCHANT], 4: [ALEXANDRIA_CARTHAGE_SHIP] }, flag: [965, 450] });
ALEXANDRIA.at(-1).doors.push({
  ...embeddedPass('desert-gate', 860, 450, 'Take the road into the Egyptian desert', 'desert', 'west'),
  w: 32, h: 149,
});
ALEXANDRIA.at(-1).stories = [{
  id: 'alexandria-gaul-trail',
  title: 'Back Toward Gaul',
  text: 'A merchant saw the barbarians selling their plunder, but saw no captives among them. The raiders have since turned back north toward Gaul.',
}];

const CARTHAGE = terrainRooms('carthage', [
  // Harbor quay and raised parapet.
  [[[0, 365, 432], [365, 729, 354], [729, W, 432]],
    [['slime', 2, 766, 938]], [[482, 308], [839, 386]]],
  // Market road, crate and stall platform.
  [[[0, 382, 432], [382, 449, 389], [449, 746, 365], [746, W, 432]],
    [['slime', 0, 172, 351], ['slime', 3, 768, 946]], [[269, 386], [555, 319], [847, 386]]],
  // Coastal ruins and mosaic dais.
  [[[0, 356, 432], [356, 674, 383], [674, W, 432]],
    [['slime', 0, 175, 330], ['scarab', 2, 708, 919]], [[498, 337], [808, 386]]],
  // Foreground overlook. The aqueduct and stream sit in the distance.
  [[[0, 397, 432], [397, 643, 385], [643, W, 432]],
    [['scarab', 0, 178, 366], ['scarab', 2, 679, 923]], [[314, 386], [521, 338], [789, 386]]],
  // Desert ruins and the barricade at the end of the road.
  [[[0, 960, 432]],
    [['scarab', 0, 172, 378], ['scarab', 0, 492, 725]], [[272, 386], [586, 386], [808, 386]]],
], {
  doors: { 0: [CARTHAGE_SHIP] },
  hearts: { 3: [{ id: 'aqueduct-overlook', x: 521, y: 163 }] },
  flag: [866, 432],
});
const CARTHAGE_END = CARTHAGE.at(-1);
CARTHAGE[0].stories = [{
  id: 'carthage-britain-passage',
  title: 'Word on the Quay',
  text: 'A sailor speaks of a ship bound for Britain from the coast of Gaul. Only a Roman general there can grant passage, and he has a price.',
}];
CARTHAGE_END.bounds.right = 960;
CARTHAGE_END.respawn.right.x = 870;
CARTHAGE_END.palisade = true;

const DESERT = terrainRooms('desert', [
  [[[0, 612, 450], [612, 669, 381], [745, 813, 378], [813, W, 460]],
    [['scarab', 0, 188, 378], ['scarab', 0, 411, 577]], [[341, 404], [781, 275]]],
  [[[0, 480, 460], [480, 518, 371], [650, 775, 355], [775, W, 463]],
    [['scarab', 0, 171, 358], ['scarab', 3, 800, 980]], [[320, 413], [714, 295]]],
  [[[0, 497, 463], [497, 542, 401], [670, 740, 401], [740, W, 457]],
    [['scarab', 0, 163, 365], ['scarab', 3, 770, 975]], [[337, 416], [617, 300]]],
  [[[0, 498, 457], [498, 598, 415], [598, 644, 379], [721, 774, 420], [774, W, 449]],
    [['scarab', 0, 162, 355], ['scarab', 4, 799, 962]], [[255, 410], [660, 309]]],
  [[[0, 495, 449], [495, 594, 413], [732, W, 445]],
    [['scarab', 0, 154, 292], ['scarab', 0, 322, 470], ['scarab', 2, 763, 970]],
    [[399, 403], [669, 334], [857, 398]]],
  [[[0, 466, 445], [466, 575, 382], [702, W, 442]],
    [['scarab', 0, 159, 313], ['scarab', 0, 330, 446], ['scarab', 2, 731, 886]],
    [[363, 398], [519, 336], [805, 393]]],
], { hearts: { 2: [{ id: 'oasis-crossing', x: 617, y: 229 }] }, flag: [967, 442] });

DESERT[0].doors.push(
  signedReturn('alexandria-return', 140, 450, 'Return to Alexandria', 'alexandria', 'east', 84),
);

const PYRAMIDS = terrainRooms('pyramids', [
  [[[0, 548, 442], [548, 589, 425], [727, W, 440]],
    [['scarab', 0, 155, 325], ['scarab', 2, 772, 963]], [[324, 396], [663, 323]]],
  [[[0, 543, 440], [543, 616, 395], [712, W, 438]],
    [['scarab', 0, 140, 306], ['scarab', 0, 332, 509], ['scarab', 2, 754, 970]],
    [[244, 394], [584, 347], [810, 391]]],
  [[[0, 499, 438], [499, 612, 402], [715, W, 444]],
    [['scarab', 0, 150, 327], ['scarab', 2, 747, 962]], [[351, 390], [665, 327]]],
  [[[0, 510, 444], [510, 585, 386], [674, 711, 395], [711, W, 438]],
    [['scarab', 0, 157, 298], ['scarab', 0, 330, 484], ['scarab', 3, 753, 949]],
    [[340, 398], [558, 339], [817, 391]]],
  [[[0, 485, 438], [485, 556, 399], [668, W, 442]],
    [['scarab', 0, 157, 295], ['scarab', 2, 703, 827], ['scarab', 2, 848, 989]],
    [[294, 393], [609, 310], [795, 395]]],
  [[[0, 458, 442], [458, 520, 417], [663, W, 442]],
    [['scarab', 0, 155, 315], ['scarab', 0, 327, 451]], [[339, 394], [572, 330]]],
], { doors: { 5: [PYRAMID_ENTRANCE] }, flag: [963, 442] });

const PYRAMID_D1 = terrainRooms('pyramid-d1', [
  [[[0, 495, 427], [495, 557, 396], [691, W, 427]],
    [['scarab', 0, 206, 455], ['guard', 2, 727, 966]], [[295, 381], [614, 319]]],
  [[[0, 475, 427], [475, 529, 405], [658, W, 425]],
    [['scarab', 0, 169, 406], ['guard', 2, 698, 968]], [[335, 382], [599, 316]]],
  [[[0, 435, 425], [435, 509, 404], [656, W, 427]],
    [['scarab', 0, 164, 393], ['guard', 2, 688, 967]], [[363, 381], [558, 313]]],
  [[[0, 477, 427], [477, 514, 402], [659, W, 427]],
    [['scarab', 0, 157, 389], ['guard', 2, 697, 975]], [[315, 381], [590, 310]]],
  [[[0, 440, 427], [440, 508, 402], [652, W, 427]],
    [['guard', 0, 151, 283], ['scarab', 0, 305, 431], ['scarab', 2, 700, 958]],
    [[302, 381], [558, 311], [769, 382]]],
  [[[0, 436, 427], [436, 509, 405], [650, W, 427]],
    [['scarab', 0, 151, 300], ['guard', 0, 313, 429]], [[354, 381], [569, 313]]],
], { darkness: .14, doors: {
  0: [stairReturn('surface-return', 152, 427, 'Return to the Pyramids', 'pyramids', 'entrance')],
  5: [TOMB_STAIRS],
}, flag: [968, 427] });

const PYRAMID_D2 = terrainRooms('pyramid-d2', [
  [[[0, 454, 432], [454, 540, 410], [540, 690, 383, 420], [740, 852, 349, 392], [852, W, 306]],
    [['scarab', 0, 201, 314], ['guard', 0, 329, 440], ['elite', 4, 877, 997]],
    [[486, 362], [799, 300]]],
  [[[0, 156, 306], [156, 259, 357, 412], [294, 358, 383, 418], [443, 574, 366, 421],
    [628, 698, 327, 356], [707, 865, 367, 420], [875, W, 386]],
    [['scarab', 0, 22, 147], ['elite', 6, 881, 997]], [[333, 338], [510, 320], [774, 321]]],
  [[[0, 175, 386], [175, 292, 352, 396], [320, 423, 396, 445], [476, 617, 352, 407],
    [675, 787, 395, 439], [815, W, 369]],
    [['scarab', 0, 18, 161], ['guard', 5, 826, 907], ['elite', 5, 919, 1000]],
    [[376, 347], [545, 307], [736, 350]]],
  [[[0, 192, 369], [281, 401, 428, 477], [405, 514, 391, 427], [518, 634, 345, 380],
    [656, 806, 380, 421], [827, W, 365]],
    [['scarab', 0, 22, 173], ['guard', 5, 836, 910], ['elite', 5, 926, 1003]],
    [[341, 382], [581, 299], [725, 335]]],
  [[[0, 180, 365], [234, 375, 392, 448], [390, 453, 349, 383], [480, 559, 320, 350],
    [596, 685, 348, 377], [690, 831, 391, 441], [831, W, 370]],
    [['scarab', 0, 19, 164], ['elite', 6, 838, 915], ['elite', 6, 929, 1001]],
    [[308, 344], [518, 272], [766, 344]]],
  [[[0, 186, 370], [213, 408, 392, 438], [417, 522, 427, 460], [575, 675, 385, 426],
    [751, 835, 404, 436], [835, W, 373]],
    [['scarab', 0, 18, 100], ['elite', 0, 106, 183]],
    [[339, 344], [620, 337], [794, 358]]],
], {
  darkness: .33, speedScale: 1.05, doors: {
    0: [stairReturn('upper-return', 162, 432, 'Climb to the upper pyramid', 'pyramid-d1', 'stairs-down', 76)],
    5: [BURIAL_STAIRS],
  },
  hearts: { 4: [{ id: 'tomb-shelf', x: 519, y: 113 }] }, flag: [90, 370],
});

const PYRAMID_D3 = terrainRooms('pyramid-d3', [
  [[[0, 185, 370], [265, 411, 402, 442], [461, 613, 368, 416], [752, 840, 398, 431], [840, W, 370]],
    [['scarab', 4, 848, 929], ['elite', 4, 940, 1013]], [[341, 356], [540, 321], [791, 352]]],
  [[[0, 188, 370], [258, 368, 401, 441], [481, 619, 368, 409], [640, 699, 345, 375],
    [736, 825, 409, 454], [844, W, 370]],
    [['elite', 0, 17, 92], ['scarab', 0, 102, 184], ['elite', 5, 867, 1004]],
    [[310, 354], [549, 320], [784, 360]]],
  [[[0, 188, 370], [247, 350, 344, 382], [421, 589, 371, 418], [638, 735, 405, 447],
    [753, 825, 344, 378], [831, W, 368]],
    [['elite', 0, 17, 95], ['scarab', 0, 106, 185], ['elite', 5, 854, 1000]],
    [[294, 299], [517, 324], [689, 357]]],
  [[[0, 194, 368], [224, 386, 398, 450], [494, 631, 385, 430], [710, 797, 386, 428], [834, W, 371]],
    [['elite', 0, 17, 90], ['scarab', 0, 103, 188], ['elite', 4, 845, 922], ['elite', 4, 932, 1008]],
    [[312, 351], [555, 339], [752, 340]]],
  [[[0, 179, 371], [215, 322, 365, 400], [330, 425, 391, 438], [480, 643, 376, 423],
    [758, 837, 398, 438], [837, W, 378]],
    [['elite', 0, 15, 91], ['scarab', 0, 98, 177], ['elite', 5, 851, 930], ['elite', 5, 940, 1008]],
    [[368, 345], [563, 328], [800, 350]]],
  [[[0, 145, 378], [145, 273, 420], [273, W, 452]],
    [['scarab', 2, 301, 466], ['elite', 2, 534, 705], ['nemesis', 2, 748, 960]],
    [[338, 408], [548, 334], [702, 407]]],
], { darkness: .55, doors: { 0: [stairReturn('middle-return', 108, 370, 'Climb to the middle pyramid', 'pyramid-d2', 'stairs-down')] }, speedScale: 1.15, flag: [956, 452] });

PYRAMID_D2[4].items = [{
  id: 'pyramid-armor', x: 518, y: 271,
  story: {
    id: 'egyptian-armor-found', title: 'Armor of the Pharaohs',
    text: 'With bronze armor, this golden armor shields your second-to-last heart. The merchant in Alexandria can repair it for five coins.',
  },
}];
PYRAMID_D3[5].stories = [{
  id: 'nemesis-defeated', requires: 'nemesis-defeated', title: 'The Northman Falls',
  text: 'The wild northman fell in the deepest burial chamber of the Great Pyramid. Return to the chief at the gates of the Pict Village.',
}];

const MOUNTAIN_ROAD = {
  id: 'mountain-road', kind: 'sign', x: 158, y: 436, w: 56, h: 119,
  label: 'Road to the Mountain Pass to Gaul', target: { level: 'gaul-pass', entry: 'coast-road' },
};
const BRITAIN_SHIP = {
  ...routeDoor('britain-ship', 'ship', 882, 441, 84, 'Sail to Britain', 'britain-coast', 'gaul-ship',
    { y: 441, w: 138 }),
  requires: 'britain-passage', lockedLabel: 'Passage requires the Holy Grail',
};
const GAUL_SHIP = {
  ...routeDoor('gaul-ship', 'ship', 225, 452, 104,
    'Sail back to the Coast of Gaul', 'gaul-coast', 'britain-ship', { y: 452, w: 138 }),
  embedded: true,
};
const GENERAL_STORY = {
  id: 'gaul-general-passage',
  title: 'The General’s Price',
  text: 'The Roman general stands beside his trireme. “I will grant passage to Britain to whoever brings me the Holy Grail. Bring it to me here, and my crew will take you across.”',
};
const OSTIA_PASSAGE = { price: 20, level: 'docks', entry: 'boat' };
const GENERAL = {
  id: 'roman-general', kind: 'roman-general-v2', x: 530, y: 468, w: 74,
  h: 74 * M.doors['roman-general-v2'].h / M.doors['roman-general-v2'].w,
  label: 'Talk to the Roman general', target: null, story: GENERAL_STORY,
  requestedItem: 'holy-grail', unlocks: BRITAIN_SHIP.requires,
  passage: OSTIA_PASSAGE,
};
const AVITUS = {
  id: 'avitus', kind: 'merchant-bot', x: 285, y: 441, w: 94,
  h: 94 * M.doors['merchant-bot'].h / M.doors['merchant-bot'].w,
  label: 'Shop with Avitus', target: null, shop: { name: 'Avitus' },
};
const NORTH_ROAD = {
  id: 'north-road', x: 691, y: 440, w: 108, h: 150, embedded: true,
  label: 'Road to the Pict Lands', target: { level: 'pict-lands', entry: 'wall-return' },
};
const PICT_WALL_RETURN = {
  id: 'wall-return', x: 164, y: 440, w: 110, h: 150, embedded: true, returnToOrigin: true,
  label: 'Return to Hadrian’s Wall', target: { level: 'hadrians-wall', entry: 'north-road' },
};

// The foreground banks and lower paths carry the route. The coastal ravine
// has no floor, and the stone lookout in Britain sits behind the path.
const GAUL_COAST = terrainRooms('gaul-coast', [
  [[[0, 368, 436], [368, 652, 474], [652, W, 434]],
    [['slime', 1, 407, 621]], [[305, 391], [521, 429], [791, 389]]],
  [[[0, 466, 434], [582, W, 437]],
    [['slime', 0, 214, 406], ['guard', 1, 655, 839]], [[306, 388], [522, 344], [734, 392]]],
  [[[0, 351, 437], [351, 658, 471], [658, W, 438]],
    [['slime', 0, 159, 319], ['guard', 1, 377, 618], ['slime', 2, 691, 857]],
    [[239, 392], [442, 426], [560, 398], [779, 393]]],
  [[[0, 260, 438], [260, 741, 471], [741, W, 441]],
    [['guard', 0, 151, 248], ['slime', 1, 325, 465], ['guard', 1, 540, 712]],
    [[211, 392], [396, 426], [631, 405], [835, 396]]],
  [[[0, 350, 441], [350, 661, 468], [661, W, 441]],
    [], []],
], {
  tiers: { slime: 'slime', guard: 'gaul-coast-bot' },
  doors: { 0: [MOUNTAIN_ROAD], 4: [GENERAL, BRITAIN_SHIP, AVITUS] },
  hearts: { 3: [{ id: 'gaul-harbour-road', x: 595, y: 278 }] },
  flag: [980, 441],
});
GAUL_COAST[4].stories = [GENERAL_STORY];
GAUL_COAST[4].soldiers = [{ x: 190, y: 441 }, { x: 396, y: 468 }, { x: 730, y: 441 }];

const WALL_GATE = {
  id: 'wall-gate', x: 848, y: 443, w: 112, h: 148, embedded: true,
  label: 'Pass through to Hadrian’s Wall', target: { level: 'hadrians-wall', entry: 'coast-gate' },
};
const COAST_GATE = {
  id: 'coast-gate', x: 205, y: 443, w: 112, h: 148, embedded: true, returnToOrigin: true,
  label: 'Pass through to the Coast of Britain', target: { level: 'britain-coast', entry: 'wall-gate' },
};

const BRITAIN_COAST = terrainRooms('britain-coast', [
  [[[0, 335, 452], [335, 500, 480], [586, 674, 462], [674, W, 449]],
    [['slime', 1, 388, 464]], [[382, 435], [545, 411], [784, 404]]],
  [[[0, 345, 449], [345, 692, 480], [500, 640, 365, 392], [692, W, 446]],
    [['slime', 0, 161, 314], ['guard', 3, 714, 864]], [[242, 404], [510, 326], [839, 400]]],
  [[[0, 230, 446], [230, 355, 398], [355, 491, 380], [491, 635, 434], [635, 752, 472],
    [752, 871, 418], [871, W, 442]],
    [['slime', 0, 100, 200], ['guard', 3, 525, 605], ['guard', 6, 895, 971]],
    [[202, 401], [414, 335], [568, 389], [788, 373]]],
  [[[0, 295, 442], [295, 460, 401], [553, 700, 467], [700, 857, 391], [857, W, 442]],
    [['guard', 0, 135, 272], ['slime', 1, 319, 424], ['guard', 2, 580, 666], ['slime', 3, 725, 833]],
    [[241, 397], [430, 356], [519, 360], [801, 346]]],
  [[[0, 290, 442], [290, 474, 478], [474, 665, 401], [665, W, 443]],
    [['guard', 0, 135, 251], ['guard', 1, 318, 440], ['slime', 2, 487, 561], ['guard', 2, 578, 654]],
    [[224, 397], [423, 433], [591, 356], [755, 398], [925, 398]]],
], {
  tiers: { slime: 'slime', guard: 'britain-bot' },
  doors: { 0: [GAUL_SHIP], 4: [WALL_GATE] },
  hearts: { 1: [{ id: 'britain-lookout', x: 598, y: 280 }] },
  flag: [960, 443],
});
// Keep saved positions on this coast when replacing the original shallow profiles.
BRITAIN_COAST[0].previousSolids = [
  { x0: 0, x1: 335, top: 452 }, { x0: 335, x1: 674, top: 479 }, { x0: 674, x1: W, top: 449 },
];
BRITAIN_COAST[1].previousSolids = [
  { x0: 0, x1: 339, top: 449 }, { x0: 339, x1: 669, top: 478 }, { x0: 669, x1: W, top: 446 },
];
for (const [index, spans] of [
  [2, [[0, 334, 446], [334, 675, 474], [675, W, 442]]],
  [3, [[0, 339, 442], [339, 671, 473], [671, W, 442]]],
  [4, [[0, 321, 442], [321, 682, 475], [682, W, 443]]],
]) {
  BRITAIN_COAST[index].previousSolids = spans.map(([x0, x1, top]) => ({ x0, x1, top }));
}
BRITAIN_COAST[0].stories = [{
  id: 'britain-captives-north',
  title: 'Toward the Great Wall',
  text: 'The people on the landing beach saw your family among the captives. The raiders drove them inland to the north, toward the great Wall.',
}];

const HADRIANS_WALL = terrainRooms('hadrians-wall', [
  [[[0, 331, 443], [331, 674, 476], [674, 820, 404], [820, W, 438]],
    [['guard', 1, 343, 441], ['guard', 2, 699, 787]],
    [[261, 398], [498, 430], [793, 359]]],
  [[[0, 270, 438], [270, 426, 410], [426, 673, 476], [673, 798, 373], [798, W, 439]],
    [['guard', 0, 145, 247], ['guard', 2, 449, 645], ['guard', 4, 826, 930]],
    [[222, 393], [378, 365], [577, 431], [749, 328]]],
  [[[0, 263, 439], [263, 388, 394], [388, 582, 365], [582, 720, 441], [720, 867, 401], [867, W, 440]],
    [['guard', 0, 123, 242], ['guard', 2, 406, 553], ['guard', 3, 602, 704], ['guard', 4, 736, 851]],
    [[224, 394], [410, 320], [651, 396], [798, 356]]],
  [[[0, 283, 440], [283, 448, 403], [556, 704, 452], [704, 853, 369], [853, W, 440]],
    [['guard', 0, 139, 259], ['guard', 1, 304, 430], ['guard', 2, 568, 686], ['guard', 3, 720, 835]],
    [[218, 395], [417, 358], [510, 342], [800, 324], [930, 395]]],
  [[[0, 265, 440], [265, 433, 398], [433, 646, 471], [646, W, 440]],
    [['guard', 0, 111, 248], ['guard', 1, 284, 419], ['guard', 2, 451, 530], ['guard', 2, 541, 621]],
    [[212, 395], [411, 353], [579, 426], [761, 395], [981, 395]]],
], {
  tiers: { guard: 'wall-bot' }, speedScale: 1.08,
  doors: { 0: [COAST_GATE], 4: [NORTH_ROAD] },
  hearts: { 2: [{ id: 'wall-watchtower', x: 477, y: 296 }] },
  flag: [864, 440],
});
// Gibuld’s Hillfort retains the profiles and pickups its original paintings show.
function roomModel(slabs, points) {
  return {
    solids: slabs.map(([x0, x1, top, bottom]) => ({ x0, x1, top, ...(bottom == null ? {} : { bottom }) })),
    coins: points.map(([x, y]) => ({ x, y })),
  };
}

const hillfortModels = [
  roomModel([[0, 331, 443], [331, 674, 476], [674, W, 438]], [[228, 398], [498, 430], [793, 393]]),
  roomModel([[0, 332, 438], [332, 673, 476], [673, W, 439]], [[222, 393], [425, 431], [577, 407], [798, 394]]),
  roomModel([[0, 319, 439], [319, 676, 475], [676, W, 440]], [[224, 394], [410, 430], [584, 404], [798, 395]]),
  roomModel([[0, 327, 440], [327, 677, 474], [677, W, 440]], [[218, 395], [417, 429], [590, 402], [800, 395], [930, 395]]),
  roomModel([[0, 317, 440], [317, 676, 473], [676, W, 440]], [[212, 395], [411, 427], [579, 400], [761, 395], [981, 395]]),
];
HADRIANS_WALL.forEach((room, i) => { room.previousSolids = hillfortModels[i].solids; });
HADRIANS_WALL[4].stories = [{
  id: 'wall-captives-beyond',
  title: 'Beyond the Wall',
  text: 'A sentry at the open north gate saw the raiders march your family through it. They took the captives beyond the Wall, into the hills of the Picts.',
}];

function roadSign(id, x, y, label, target = null) {
  return { id, kind: 'sign', x, y, w: 46, h: 98, label, target };
}

const MOUNDS_ENTRANCE = {
  id: 'mounds-entrance', x: 720, y: 452, w: 100, h: 120, embedded: true,
  label: 'Descend into the Burial Mounds', target: { level: 'burial-mounds-1', entry: 'heath-return' },
};
const MOUNDS_HEATH_RETURN = {
  id: 'heath-return', x: 172, y: 462, w: 98, h: 116, embedded: true, returnToOrigin: true,
  label: 'Climb out to the Pict Lands', target: { level: 'pict-lands', entry: 'mounds-entrance' },
};
const MOUNDS_D2_STAIRS = {
  id: 'stairs-down', x: 768, y: 462, w: 100, h: 126, embedded: true,
  label: 'Descend to the lower mounds', target: { level: 'burial-mounds-2', entry: 'stairs-up' },
};
const MOUNDS_D3_STAIRS = {
  id: 'stairs-down', x: 716, y: 461, w: 100, h: 126, embedded: true,
  label: 'Descend to the deepest mounds', target: { level: 'burial-mounds-3', entry: 'stairs-up' },
};
const MOUNDS_D2_RETURN = {
  id: 'stairs-up', x: 175, y: 461, w: 100, h: 126, embedded: true, returnToOrigin: true,
  label: 'Climb to the upper chambers', target: { level: 'burial-mounds-1', entry: 'stairs-down' },
};
const MOUNDS_D3_RETURN = {
  id: 'stairs-up', x: 220, y: 460, w: 100, h: 126, embedded: true, returnToOrigin: true,
  label: 'Climb to the lower chambers', target: { level: 'burial-mounds-2', entry: 'stairs-down' },
};
const VILLAGE_ROAD = embeddedPass('village-road', 739, 451, 'Road to the Pict Village', 'pict-village', 'coast-return');
const VILLAGE_COAST_RETURN = { ...embeddedPass('coast-return', 109, 456, 'Return to the North Coast', 'north-coast', 'village-road'), returnToOrigin: true };

function stairReturn(id, x, y, label, level, entry, w = 84) {
  return { ...embeddedPass(id, x, y, label, level, entry), w, h: 108, returnToOrigin: true };
}

function embeddedPass(id, x, y, label, level, entry) {
  return { id, x, y, w: 104, h: 145, embedded: true, label, target: { level, entry } };
}

const HIGHLANDS_PASS = embeddedPass('highlands-pass', 742, 473, 'Take the pass to the Highlands', 'highlands', 'pict-return');
const PICT_RETURN = { ...embeddedPass('pict-return', 162, 452, 'Return to the Pict Lands', 'pict-lands', 'highlands-pass'), returnToOrigin: true };
const MOUNTAINS_PASS = embeddedPass('mountains-pass', 792, 452, 'Take the pass into the Mountains', 'mountains', 'highlands-return');
const HIGHLANDS_RETURN = { ...embeddedPass('highlands-return', 170, 452, 'Return to the Highlands', 'highlands', 'mountains-pass'), returnToOrigin: true };
const NORTH_COAST_PASS = embeddedPass('coast-pass', 807, 460, 'Take the pass to the North Coast', 'north-coast', 'mountains-return');
const MOUNTAINS_RETURN = { ...embeddedPass('mountains-return', 170, 460, 'Return to the Mountains', 'mountains', 'coast-pass'), returnToOrigin: true };

const PICT_LANDS = terrainRooms('pict-lands', [
  [[[0, 335, 440], [335, 493, 396], [493, 684, 464], [684, 846, 410], [846, W, 452]],
    [['bot', 2, 515, 662], ['bot', 3, 704, 829]], [[281, 395], [452, 351], [753, 365]]],
  [[[0, 285, 452], [285, 475, 411], [475, 646, 374], [646, 810, 442], [810, W, 452]],
    [['bot', 0, 156, 265], ['bot', 2, 495, 626], ['bot', 3, 666, 792]],
    [[246, 405], [528, 329], [895, 407]]],
  [[[0, 455, 452], [589, 753, 432], [753, W, 452]],
    [['bot', 0, 199, 430], ['bot', 2, 775, 908]], [[314, 405], [526, 344], [728, 387]]],
  [[[0, 245, 452], [245, 422, 410], [422, 625, 473], [625, 835, 452], [835, W, 412]],
    [['bot', 0, 137, 226], ['bot', 1, 270, 403], ['bot', 2, 449, 593]],
    [[272, 365], [506, 428], [907, 367]]],
  [[[0, 214, 412], [214, 382, 465], [382, 619, 419], [619, 810, 473], [810, W, 452]],
    [['bot', 0, 122, 200], ['bot', 2, 406, 490], ['bot', 2, 507, 606]],
    [[253, 420], [532, 374], [771, 428], [952, 407]]],
], {
  tiers: { bot: 'pict-lands-bot' }, doors: {
    0: [PICT_WALL_RETURN], 3: [MOUNDS_ENTRANCE], 4: [HIGHLANDS_PASS],
  },
  hearts: { 2: [{ id: 'pict-ravine-heart', x: 517, y: 278 }] }, flag: [902, 452],
});

// The Hercynian Forest is painted to the first version of the heath layout.
const pictForestModels = [
  roomModel([[0, 160, 440], [160, W, 452]], [[253, 405], [452, 405], [753, 405]]),
  roomModel([[0, W, 452]], [[277, 405], [528, 405], [835, 402]]),
  roomModel([[0, 455, 452], [589, W, 452]], [[314, 405], [526, 344], [718, 403]]),
  roomModel([[0, W, 452]], [[272, 406], [506, 406], [907, 406]]),
  roomModel([[0, W, 452]], [[253, 405], [532, 406], [771, 406], [952, 405]]),
];
PICT_LANDS.forEach((room, i) => { room.previousSolids = pictForestModels[i].solids; });

const HIGHLANDS = terrainRooms('highlands', [
  [[[0, 330, 452], [330, 520, 411], [520, 730, 371], [730, 890, 456], [890, W, 423]],
    [['bot', 1, 350, 501], ['bot', 2, 543, 705], ['bot', 3, 744, 870]], [[276, 407], [576, 326], [809, 411]]],
  [[[0, 245, 423], [245, 420, 385], [420, 615, 468], [615, 790, 429], [790, W, 405]],
    [['bot', 0, 132, 228], ['bot', 2, 437, 596], ['bot', 4, 811, 917]], [[238, 378], [506, 423], [843, 360]]],
  [[[0, 260, 405], [260, 420, 366], [420, 570, 443], [570, 740, 401], [740, 895, 367], [895, W, 452]],
    [['bot', 0, 130, 244], ['bot', 3, 587, 724], ['bot', 4, 759, 883]], [[219, 360], [622, 356], [861, 322]]],
  [[[0, 240, 452], [240, 420, 417], [535, 735, 463], [735, 883, 392], [883, W, 437]],
    [['bot', 0, 128, 222], ['bot', 2, 553, 713], ['bot', 3, 751, 862]], [[234, 407], [487, 366], [765, 347]]],
  [[[0, 255, 437], [255, 435, 474], [435, 646, 402], [646, W, 452]],
    [['bot', 0, 86, 170], ['bot', 0, 173, 255], ['bot', 1, 272, 416], ['bot', 2, 452, 628]], [[241, 392], [472, 357], [686, 407], [884, 407]]],
], {
  tiers: { bot: 'highlands-bot' },
  doors: { 0: [PICT_RETURN], 4: [MOUNTAINS_PASS] },
  hearts: { 2: [{ id: 'highland-rock-heart', x: 858, y: 218 }] }, flag: [940, 452],
});
const MOUNTAINS = terrainRooms('mountains', [
  [[[0, 342, 452], [342, 525, 412], [525, 713, 360], [713, 854, 457], [854, W, 417]],
    [['bot', 1, 362, 508], ['bot', 2, 544, 695], ['bot', 4, 868, 974]], [[265, 407], [585, 315], [821, 412]]],
  [[[0, 245, 417], [245, 424, 374], [424, 610, 331], [610, 802, 414], [802, W, 355]],
    [['bot', 0, 120, 226], ['bot', 2, 447, 594], ['bot', 3, 634, 782]], [[211, 372], [502, 286], [777, 369]]],
  [[[0, 229, 355], [229, 435, 317], [435, 569, 408], [683, 866, 390], [866, W, 363]],
    [['bot', 0, 112, 213], ['bot', 1, 247, 414], ['bot', 3, 701, 845]], [[252, 272], [528, 363], [789, 345]]],
  [[[0, 248, 363], [248, 448, 402], [448, 642, 473], [642, 856, 381], [856, W, 425]],
    [['bot', 0, 126, 231], ['bot', 1, 266, 429], ['bot', 2, 465, 626], ['bot', 3, 659, 836]], [[212, 318], [488, 428], [703, 336], [920, 380]]],
  [[[0, 223, 425], [223, 405, 380], [405, 589, 441], [589, 741, 399], [741, W, 460]],
    [['bot', 0, 115, 208], ['bot', 2, 428, 575], ['bot', 3, 607, 725]], [[197, 380], [479, 396], [637, 354], [929, 415]]],
], {
  tiers: { bot: 'mountain-bot' },
  doors: { 0: [HIGHLANDS_RETURN], 4: [NORTH_COAST_PASS] },
  hearts: { 2: [{ id: 'mountain-ice-heart', x: 784, y: 237 }] }, flag: [943, 460],
});

// Hispania and Judaea were painted to the original Highland profile.
const originalHighlands = [
  roomModel([[0, W, 452]], [[276, 406], [553, 405], [809, 406]]),
  roomModel([[0, W, 452]], [[238, 405], [506, 407], [795, 406]]),
  roomModel([[0, 782, 452], [782, 900, 411], [900, W, 452]], [[259, 404], [622, 406], [861, 365]]),
  roomModel([[0, W, 452]], [[234, 405], [487, 401], [752, 406]]),
  roomModel([[0, W, 452]], [[241, 405], [472, 406], [687, 404], [858, 405]]),
];
HIGHLANDS.forEach((room, i) => { room.previousSolids = originalHighlands[i].solids; });
MOUNTAINS.forEach((room, i) => {
  room.previousSolids = i === 0 ? [{ x0: 0, x1: 152, top: 452 }, { x0: 152, x1: W, top: 460 }]
    : i === 2 ? [{ x0: 0, x1: 732, top: 460 }, { x0: 732, x1: 847, top: 420 }, { x0: 847, x1: W, top: 460 }]
      : [{ x0: 0, x1: W, top: 460 }];
});

const NORTH_COAST = terrainRooms('north-coast', [
  [[[0, 329, 460], [329, 492, 409], [492, 685, 473], [685, 852, 419], [852, W, 451]],
    [['bot', 1, 351, 475], ['bot', 2, 512, 665], ['bot', 3, 705, 832]],
    [[269, 415], [579, 428], [806, 374]]],
  [[[0, 258, 451], [258, 422, 408], [422, 640, 471], [640, 835, 432], [835, W, 451]],
    [['bot', 0, 131, 235], ['bot', 2, 443, 621], ['bot', 3, 663, 815]],
    [[227, 405], [497, 426], [798, 387]]],
  [[[0, 310, 451], [310, 463, 419], [463, 649, 374], [649, 812, 466], [812, W, 451]],
    [['bot', 0, 152, 280], ['bot', 1, 330, 446], ['bot', 2, 486, 628], ['bot', 3, 673, 793]],
    [[248, 405], [430, 374], [595, 329], [900, 405]]],
  [[[0, 241, 451], [241, 414, 414], [414, 617, 473], [617, W, 451]],
    [['bot', 0, 130, 220], ['bot', 1, 263, 399], ['bot', 2, 435, 597]],
    [[219, 405], [521, 428], [681, 406]]],
  [[[0, 214, 451], [214, 371, 409], [371, 548, 473], [548, W, 451]],
    [], [[271, 364], [465, 428], [928, 405]]],
], {
  tiers: { bot: 'north-coast-bot' }, doors: {
    0: [MOUNTAINS_RETURN],
    3: [VILLAGE_ROAD, {
      ...roadSign('jetty-road', 955, 451, 'East to the jetty'), requires: 'wife-freed',
      lockedLabel: 'The Pict chief has closed the jetty',
    }],
  },
  hearts: { 2: [{ id: 'north-coast-heart', x: 555, y: 254 }] }, flag: [948, 451],
});
NORTH_COAST[0].previousSolids = [{ x0: 0, x1: 152, top: 460 }, { x0: 152, x1: W, top: 451 }];
NORTH_COAST.slice(1).forEach(room => { room.previousSolids = [{ x0: 0, x1: W, top: 451 }]; });
NORTH_COAST[3].rightRequires = 'wife-freed';

const moundTiers = { wight: 'barrow-wight-bot', guardian: 'barrow-guardian-bot' };
const MOUNDS_D1 = terrainRooms('burial-mounds-1', [
  [[[0, 330, 462], [330, 520, 414], [520, 710, 479], [710, W, 462]],
    [['wight', 1, 351, 496], ['wight', 2, 545, 683]], [[288, 415], [724, 414]]],
  [[[0, 246, 462], [246, 425, 417], [425, 637, 478], [637, 818, 403], [818, W, 462]],
    [['wight', 0, 112, 233], ['wight', 1, 269, 404], ['wight', 3, 660, 795]],
    [[293, 372], [607, 433], [861, 415]]],
  [[[0, 264, 462], [264, 444, 412], [444, 626, 477], [626, W, 462]],
    [['wight', 0, 137, 244], ['wight', 2, 463, 606]], [[245, 415], [571, 432], [931, 416]]],
], {
  tiers: moundTiers, darkness: .15, doors: {
    0: [MOUNDS_HEATH_RETURN],
    2: [MOUNDS_D2_STAIRS],
  }, flag: [940, 462],
});
const MOUNDS_D2 = terrainRooms('burial-mounds-2', [
  [[[0, 362, 461], [362, 532, 407], [532, 712, 474], [712, W, 461]],
    [['wight', 1, 385, 509], ['guardian', 2, 549, 697], ['wight', 3, 747, 909]],
    [[304, 415], [568, 429], [817, 415]]],
  [[[0, 258, 461], [258, 421, 438], [421, 612, 383], [612, 782, 478], [782, W, 461]],
    [['wight', 0, 129, 239], ['guardian', 2, 444, 592], ['wight', 4, 805, 928]],
    [[237, 415], [500, 338], [745, 433]]],
  [[[0, 255, 461], [255, 455, 410], [455, 644, 481], [644, W, 461]],
    [['wight', 0, 129, 238], ['guardian', 1, 276, 438], ['guardian', 2, 477, 624]],
    [[228, 416], [422, 365], [594, 436], [937, 415]]],
], {
  tiers: moundTiers, darkness: .24, speedScale: 1.06, doors: {
    0: [MOUNDS_D2_RETURN], 2: [MOUNDS_D3_STAIRS],
  },
  hearts: { 1: [{ id: 'green-vault-heart', x: 504, y: 259 }] }, flag: [940, 461],
});
const MOUNDS_D3 = terrainRooms('burial-mounds-3', [
  [[[0, 355, 460], [355, 518, 410], [518, 721, 483], [721, W, 460]],
    [['wight', 1, 377, 502], ['guardian', 2, 541, 698], ['guardian', 3, 741, 851], ['guardian', 3, 867, 978]],
    [[240, 412], [462, 365], [657, 438], [866, 412]]],
  [[[0, 454, 460], [562, 654, 424], [654, 810, 462], [810, W, 460]],
    [['guardian', 0, 170, 311], ['wight', 0, 319, 450], ['guardian', 2, 676, 792],
      ['guardian', 3, 828, 974]], [[248, 413], [401, 413], [508, 346], [744, 417], [927, 413]]],
  [[[0, 259, 460], [259, 440, 420], [440, 609, 391], [609, 795, 460], [795, W, 460]],
    [['guardian', 0, 122, 240], ['guardian', 1, 282, 419], ['guardian', 2, 462, 590],
      ['guardian', 4, 823, 934]], [[233, 414], [490, 346], [687, 411], [901, 414]]],
], {
  tiers: moundTiers, darkness: .36, speedScale: 1.12, doors: { 0: [MOUNDS_D3_RETURN] },
  hearts: { 2: [{ id: 'sarcophagus-heart', x: 547, y: 256 }] }, flag: [947, 460],
});

// Earlier chapter and side-quest paintings remain registered to their original chamber profiles.
const originalUpperMounds = [
  roomModel([[0, W, 462]], [[288, 415], [724, 414]]),
  roomModel([[0, W, 462]], [[293, 414], [610, 415], [862, 415]]),
  roomModel([[0, W, 462]], [[264, 415], [571, 416], [931, 416]]),
];
const originalLowerMounds = [
  roomModel([[0, W, 461]], [[286, 415], [543, 414], [818, 414]]),
  roomModel([[0, W, 461]], [[237, 415], [500, 413], [758, 415]]),
  roomModel([[0, W, 461]], [[228, 416], [422, 413], [594, 415], [937, 415]]),
];
const originalDeepMounds = [
  roomModel([[0, W, 460]], [[223, 412], [462, 413], [657, 411], [866, 412]]),
  roomModel([[0, 454, 460], [637, 704, 423, 449], [654, W, 460]], [[248, 413], [401, 413], [544, 346], [784, 413], [927, 413]]),
  roomModel([[0, W, 460]], [[233, 414], [490, 413], [687, 411], [902, 414]]),
];
MOUNDS_D1.forEach((room, i) => { room.previousSolids = originalUpperMounds[i].solids; });
MOUNDS_D2.forEach((room, i) => { room.previousSolids = originalLowerMounds[i].solids; });
MOUNDS_D3.forEach((room, i) => { room.previousSolids = originalDeepMounds[i].solids; });
MOUNDS_D3[2].items = [{
  id: 'magic-sword', x: 664, y: 314,
  story: {
    id: 'magic-sword-found', title: 'The Barrow Blade',
    text: 'The light in the old blade still burns. It replaces your gladius and deals two points of damage with every swing.',
  },
}];

const PICT_VILLAGE = terrainRooms('pict-village', [
  [[[0, W, 456]], [], []],
  [[[0, W, 456]], [], [[264, 408], [540, 408], [779, 407]]],
  [[[0, W, 456]], [], [[251, 408], [473, 408]]],
], { doors: {
  0: [VILLAGE_COAST_RETURN],
}, flag: [939, 456] });
PICT_VILLAGE[0].doors.push({
  id: 'chief', kind: 'pict-chief', x: 499, y: 456, w: 85, h: 99, target: null,
  label: 'Talk to the Pict chief', chief: true, passage: OSTIA_PASSAGE,
});
PICT_VILLAGE[0].rightRequires = 'village-open';
PICT_VILLAGE[0].gate = { x: 570, y: 391, requires: 'village-open' };
PICT_VILLAGE[0].villagers = [117, 196, 265, 391, 452].map(x => ({ x, y: 456 }));
PICT_VILLAGE[0].stories = [{
  id: 'chief-nemesis', title: 'The Chief’s Price',
  text: 'Five Picts surround you at the barred gate. Their chief steps forward. “Your wife is inside. I’ll open the gate when you kill the wild northman who looted our village. He sailed to a faraway land called Egypt to plunder the pyramids. Find him there.”',
}, {
  id: 'chief-opens-village', requires: 'nemesis-defeated', unlocks: 'village-open',
  title: 'The Gate Opens',
  text: '“The northman is dead. You’ve kept your word,” says the chief. “My people will open the gate. Your wife is by the cage past the chief’s hall.”',
}];
PICT_VILLAGE[1].villagers = [180, 516, 837].map(x => ({ x, y: 456 }));
PICT_VILLAGE[2].wife = { x: 811, y: 456 };
PICT_VILLAGE[2].stories = [{
  id: 'wife-beyond-rhine', unlocks: 'wife-freed', title: 'Beyond the Rhine',
  at: { x: 811, y: 456, radius: 96 },
  text: 'You free your wife by the chief’s hall. “They took our children beyond the Rhine,” she says. “The chief has opened the jetty. Let’s go down to the ship together.”',
}];

const COASTAL_VOYAGE_STORY = {
  id: 'ostia-family-voyage', title: 'Home to Ostia',
  text: 'You reach Ostia with your wife. “I’ll follow the children beyond the Rhine,” you tell her. “I’ll go home and start rebuilding,” she says. The captains now offer passage between discovered ports for fifty coins.',
};
DOCKS_2.stories.unshift({ ...COASTAL_VOYAGE_STORY, requires: 'family-voyage-arrived' });

const judaeaStory = (id, title, text, trigger = {}) =>
  ({ id, title, text, chapter: 'judaea', ...trigger });

const DESERTER_STORY = judaeaStory('rhine-deserter', 'The Deserter’s Testimony',
  'A Roman deserter shelters by the frontier palisade. “Your children were sold to Zenon of Tyre. He trades in slaves. I saw him take ship for Caesarea Maritima.” The coastal captains can now book passage to Caesarea.',
  { onTalk: true, unlocks: 'caesarea-passage', discovers: 'caesarea' });
const DESERTER = {
  id: 'roman-deserter', kind: 'roman-general-v2', x: 480, y: 482, w: 70, h: 93,
  label: 'Talk to the Roman deserter', target: null, story: DESERTER_STORY,
};
RHINE_END.doors.push(DESERTER, {
  ...signedPass('rhine-landing', 915, 451, 'Continue to the Rhine landing', 'limes-rhine', 'west'),
  w: 28, h: 113,
});
RHINE_END.stories = [DESERTER_STORY];

const CAESAREA_ARRIVAL = judaeaStory('caesarea-arrival', 'Herod’s Harbour',
  'You land at Caesarea Maritima, the harbour city built by Herod. A dockworker remembers Zenon of Tyre. “He left the harbour by the inland road. Ask for him in Hierosolyma.”');
const ZENON_CONFESSION = judaeaStory('zenon-confession', 'Zenon’s Confession',
  'Zenon of Tyre lowers his voice. “I sold your children to Gibuld, king of the Alamanni. They’re beyond the Rhine by now.” Zenon looks past you and signals to the city watch.',
  { onTalk: true });
const CITY_CAPTURE = judaeaStory('praetorium-betrayal', 'Betrayed at Hierosolyma',
  'City guards close ranks around you on Zenon’s signal. They march you into the Prison of the Praetorium and bolt the cell door. A loose grate in the wall opens onto the passage to the cisterns.');
const CISTERN_ESCAPE = judaeaStory('cistern-escape', 'Through the Cisterns',
  'The last passage leads out through the cisterns. You slip through the outlet and breathe the night air. Footsteps gather above you.',
  { onTalk: true });
const VANDAL_CAPTURE = judaeaStory('vandal-capture', 'Taken in chains to Hispania',
  'Vandal slavers waiting outside the cistern seize you. They bind your wrists and take you to their ship, bound for Hispania.');
const JUDAEA_EPILOGUE = judaeaStory('judaea-story-continues', 'The Story Continues',
  'Chapter I ends here. Your search will continue in Hispania in a later update. You can keep exploring from the docks of Caesarea Maritima.',
  { onTalk: true }); // Keep the original parchment available in older Journals.

const judaeaTiers = {
  slime: 'slime', harbour: 'caesarea-bot', hills: 'judaean-hills-bot', guard: 'city-guard-bot',
  prisoner: 'prison-bot', rat: 'cistern-rat-bot', wild: 'wilderness-bot', masada: 'masada-bot',
};

// The foreground lanes are continuous in the Judaea paintings. The old solids
// identify saved footing and set the original pickup heights above ground.
function judaeaRooms(prefix, name, floor, models, patrols, heart, { doors = {}, ...options } = {}) {
  const layouts = models.map(({ solids, coins }, i) => [
    [[0, W, floor]],
    patrols[i].map(([role, left, right]) => [role, 0, left, right]),
    coins.map(({ x, y }) => {
      const oldGround = solids.find(solid => solid.x0 <= x && x < solid.x1);
      const height = Math.max(40, Math.min(150, oldGround ? oldGround.top - y : 110));
      return [x, floor - height];
    }),
  ]);
  const [heartRoom, x, height] = heart;
  const rooms = terrainRooms(prefix, layouts, {
    ...options,
    tiers: judaeaTiers,
    doors: { ...doors, 0: [roadSign(`${prefix}-sign`, 130, floor, name), ...(doors[0] ?? [])] },
    hearts: { [heartRoom]: [{ id: `${prefix}-heart`, x, y: floor - height }] },
    flag: [943, floor],
  });
  for (const [i, room] of rooms.entries()) {
    room.legacySolids = models[i].solids;
  }
  return rooms;
}

const CAESAREA_FLOOR = 432;
const HILLS_FLOOR = 490;
const HIEROSOLYMA_FLOOR = 492;
const PRISON_UPPER_FLOOR = 515;
const PRISON_LOWER_FLOOR = 520;
const WILDERNESS_FLOOR = 506;
const MASADA_UPPER_FLOOR = 495;
const MASADA_LOWER_FLOOR = 523;

const CAESAREA = judaeaRooms('caesarea', 'Caesarea Maritima', CAESAREA_FLOOR, CARTHAGE, [
  [['slime', 766, 955]],
  [['slime', 172, 351], ['harbour', 768, 944]],
  [['harbour', 162, 327], ['slime', 390, 580], ['harbour', 708, 919]],
  [['harbour', 160, 366], ['slime', 421, 619], ['harbour', 679, 923]],
  [['harbour', 160, 328], ['slime', 352, 506], ['harbour', 530, 702], ['harbour', 730, 895]],
], [3, 521, 207]);
CAESAREA[0].stories = [CAESAREA_ARRIVAL, JUDAEA_EPILOGUE];
CAESAREA[0].flag = { x: 251, y: CAESAREA_FLOOR };

const JUDAEAN_HILLS = judaeaRooms('judaean-hills', 'The Judaean Hills', HILLS_FLOOR, originalHighlands, [
  [['hills', 261, 446], ['hills', 630, 876]],
  [['hills', 161, 347], ['hills', 402, 588], ['hills', 674, 896]],
  [['hills', 187, 420], ['hills', 543, 757], ['hills', 789, 898]],
  [['hills', 150, 333], ['hills', 373, 553], ['hills', 650, 867]],
  [['hills', 168, 328], ['hills', 374, 544], ['hills', 582, 750], ['hills', 779, 897]],
], [2, 858, 193], { speedScale: 1.06 });

const ZENON = {
  id: 'zenon-of-tyre', kind: 'zenon-trader', x: 498, y: HIEROSOLYMA_FLOOR, w: 77,
  h: 77 * M.doors['zenon-trader'].h / M.doors['zenon-trader'].w,
  label: 'Talk to Zenon of Tyre', target: null, story: ZENON_CONFESSION,
};
const PRAETORIUM_GATE = {
  embedded: true,
  ...routeDoor('praetorium-gate', 'stairs-down', 829, HIEROSOLYMA_FLOOR, 108,
    'Descend to the Prison of the Praetorium', 'praetorium-prison-1', 'cell'),
  requires: 'judaea-complete',
  lockedLabel: 'The praetorium is closed',
};
const HIEROSOLYMA = judaeaRooms('hierosolyma', 'Hierosolyma', HIEROSOLYMA_FLOOR, GAUL_COAST, [
  [['guard', 180, 340], ['guard', 420, 615]],
  [['guard', 183, 411], ['guard', 625, 874]],
  [['guard', 161, 330], ['guard', 373, 623], ['guard', 691, 904]],
  [['guard', 151, 247], ['guard', 306, 472], ['guard', 524, 714], ['guard', 779, 915]],
  [],
], [2, 561, 165], { doors: { 4: [ZENON, PRAETORIUM_GATE] } });
HIEROSOLYMA[4].stories = [ZENON_CONFESSION, CITY_CAPTURE];
HIEROSOLYMA[4].capture = {
  after: ZENON_CONFESSION.id, story: CITY_CAPTURE, completes: 'praetorium-entered',
  destination: PRAETORIUM_GATE.target, y: HIEROSOLYMA_FLOOR,
  sprite: M.bots['city-guard-bot'],
  actors: [[365, 404], [443, 450], [644, 601]],
};

const PRISON_STAIRS = { ...routeDoor('cistern-stairs', 'stairs-down', 815, PRISON_UPPER_FLOOR, 104,
  'Descend to the cisterns', 'praetorium-prison-2', 'west'), embedded: true };
const PRISON_RETURN = {
  embedded: true,
  returnToOrigin: true,
  ...routeDoor('praetorium-return', 'stairs-up', 370, PRISON_UPPER_FLOOR, 82,
    'Climb to Hierosolyma', 'hierosolyma', 'praetorium-gate'),
  requires: 'judaea-complete',
  lockedLabel: 'The cell passage is locked. Find the cisterns.',
};
const PRISON_UPPER = judaeaRooms('praetorium-prison-1', 'Prison of the Praetorium · Cells', PRISON_UPPER_FLOOR, originalUpperMounds, [
  [['prisoner', 535, 716], ['guard', 751, 895]],
  [['prisoner', 164, 347], ['guard', 396, 605], ['prisoner', 664, 904]],
  [['guard', 152, 325], ['prisoner', 360, 536], ['guard', 576, 741]],
], [1, 610, 162], { darkness: .18, doors: { 0: [PRISON_RETURN], 2: [PRISON_STAIRS] } });
PRISON_UPPER[0].flag = { x: 243, y: PRISON_UPPER_FLOOR };

const CISTERN_EXIT = {
  embedded: true,
  id: 'cistern-exit', kind: 'gate', x: 797, y: PRISON_LOWER_FLOOR, w: 108, h: 98,
  label: 'Board the ship for Hispania', target: { level: 'slave-ship', entry: 'hold' },
  story: CISTERN_ESCAPE, requires: 'judaea-complete',
  lockedLabel: 'Slip out through the cistern outlet',
};
const PRISON_LOWER = judaeaRooms('praetorium-prison-2', 'Prison of the Praetorium · Cisterns', PRISON_LOWER_FLOOR, originalDeepMounds, [
  [['rat', 278, 376], ['prisoner', 382, 543], ['rat', 569, 732]],
  [['prisoner', 166, 315], ['rat', 340, 443], ['rat', 708, 839], ['guard', 859, 996]],
  [['rat', 169, 338], ['prisoner', 394, 553]],
], [1, 538, 190], { darkness: .34, doors: {
  0: [stairReturn('cells-return', 228, 520, 'Climb to the Praetorium cells', 'praetorium-prison-1', 'cistern-stairs')],
  2: [CISTERN_EXIT],
} });
PRISON_LOWER[2].stories = [CISTERN_ESCAPE, VANDAL_CAPTURE];
PRISON_LOWER[2].capture = {
  after: CISTERN_ESCAPE.id, story: VANDAL_CAPTURE, completes: 'judaea-complete',
  destination: CISTERN_EXIT.target, y: PRISON_LOWER_FLOOR,
  sprite: M.doors['vandal-slaver'],
  actors: [[575, 675], [965, 930], [1000, 983]],
};

const MASADA_ENTRANCE = { ...routeDoor('masada-entrance', 'stairs-down-sand', 881, WILDERNESS_FLOOR, 104,
  'Descend into the ruins of Masada', 'masada-1', 'west'), embedded: true };
const MASADA_STAIRS = { ...routeDoor('masada-stairs', 'stairs-down-sand', 919, MASADA_UPPER_FLOOR, 104,
  'Descend to the lower ruins', 'masada-2', 'west'), embedded: true };
const WILDERNESS = judaeaRooms('wilderness', 'The Wilderness of Judaea', WILDERNESS_FLOOR, DESERT.slice(0, 5), [
  [['wild', 206, 375], ['wild', 421, 579]],
  [['wild', 169, 363], ['wild', 797, 971]],
  [['wild', 168, 353], ['wild', 381, 477], ['wild', 767, 968]],
  [['wild', 165, 356], ['wild', 374, 483], ['wild', 801, 973]],
  [['wild', 152, 290], ['wild', 318, 473]],
], [2, 617, 190], { doors: { 4: [MASADA_ENTRANCE] } });

const MASADA_UPPER = judaeaRooms('masada-1', 'Masada · Upper Ruins', MASADA_UPPER_FLOOR, PYRAMID_D1.slice(0, 3), [
  [['masada', 208, 455], ['masada', 727, 966]],
  [['masada', 165, 410], ['masada', 698, 968]],
  [['masada', 160, 280], ['masada', 294, 415], ['masada', 690, 824]],
], [1, 596, 150], { darkness: .15, doors: {
  0: [stairReturn('wilderness-return', 189, 495, 'Return to the Wilderness', 'wilderness', 'masada-entrance', 36)],
  2: [MASADA_STAIRS],
} });
MASADA_UPPER[2].flag.x = 793;

const MASADA_LOWER = judaeaRooms('masada-2', 'Masada · Lower Ruins', MASADA_LOWER_FLOOR, PYRAMID_D2.slice(0, 3), [
  [['masada', 213, 437], ['masada', 869, 999]],
  [['masada', 21, 147], ['masada', 883, 1000]],
  [['masada', 17, 163], ['masada', 645, 813], ['masada', 830, 1008]],
], [1, 511, 148], { darkness: .30, speedScale: 1.09, doors: {
  0: [stairReturn('upper-return', 189, 523, 'Climb to the upper ruins', 'masada-1', 'masada-stairs', 36)],
} });
MASADA_LOWER[2].previousSolids = MASADA_LOWER[2].solids; // Rebind saved guards to the wider patrols.
MASADA_LOWER[2].items = [{
  id: 'lorica-x-fretensis', x: 550, y: MASADA_LOWER_FLOOR - 150,
  story: judaeaStory('masada-lorica', 'Lorica of Legio X Fretensis',
    'In the ruins you find the lorica of the legion that took Masada. It shields an additional heart. The merchant in Alexandria can repair it for five coins.'),
}];

// Match the walking surfaces and coin trails to the current placeholder paintings.
function paintedRooms(prefix, name, models, patrols, heart, { doors = {}, ...options } = {}) {
  const layouts = models.map(({ solids, coins }, i) => [
    solids.map(({ x0, x1, top, bottom }) => [x0, x1, top, bottom]),
    patrols[i],
    coins.map(({ x, y }) => [x, y]),
  ]);
  const [heartRoom, x, y] = heart;
  const [, , firstY] = layouts[0][0][0];
  const [last] = layouts.at(-1);
  const [, , lastY] = last.at(-1);
  return terrainRooms(prefix, layouts, {
    ...options,
    doors: { ...doors, 0: [roadSign(`${prefix}-sign`, 130, firstY, name), ...(doors[0] ?? [])] },
    hearts: { [heartRoom]: [{ id: `${prefix}-heart`, x, y }] },
    flag: [943, lastY],
  });
}

const hispaniaStory = (id, title, text, trigger = {}) =>
  ({ id, title, text, chapter: 'hispania', ...trigger });
const hispaniaTiers = {
  rat: 'ship-rat-bot', gladiator: 'gladiator-bot', champion: 'arena-champion',
  meseta: 'meseta-bot', mountain: 'pyrenees-bot',
};

const SHIP_HATCH = { ...routeDoor('ship-hatch', 'stairs-up', 907, 448, 104,
  'Go ashore with the slavers', 'emerita-arena', 'west'), embedded: true };
const SLAVE_SHIP = paintedRooms('slave-ship', 'Hold of the Slave Ship', [DUNGEON_4, DUNGEON_5, DUNGEON_6], [
  [['rat', 0, 505, 730]],
  [['rat', 0, 169, 380], ['rat', 0, 626, 873]],
  [['rat', 0, 184, 421], ['rat', 0, 497, 741]],
], [1, 480, 292], { tiers: hispaniaTiers, darkness: .4, doors: { 2: [SHIP_HATCH] } });
SLAVE_SHIP[0].flag = { x: 245, y: 448 };
SLAVE_SHIP[0].stories = [hispaniaStory('slave-ship', 'Below Deck',
  'The slavers unchain you to haul cargo below decks. Rats scatter between the crates. They mean to sell you inland at Augusta Emerita when the ship reaches Hispania.',
  { checkpoint: true })];
SLAVE_SHIP[2].flag.x = 773;

const ARENA_CHAMPION_DEFEATED = 'arena-champion-defeated';
const ARENA_CELLS_DOOR = {
  embedded: true,
  ...routeDoor('arena-stairs', 'stairs-down', 939, 475, 98,
    'Descend to the arena cells', 'arena-cells-1', 'west'),
  requires: ARENA_CHAMPION_DEFEATED,
  lockedLabel: 'Defeat the gladiators and the arena champion',
};
const EMERITA_ARENA = terrainRooms('emerita-arena', [
  [[[0, W, 475]], [
    ['gladiator', 0, 166, 847],
    ['gladiator', 0, 149, 847], ['gladiator', 0, 167, 852],
    ['champion', 0, 146, 852],
  ], [[270, 430], [513, 427], [756, 430]]],
], {
  tiers: hispaniaTiers, doors: { 0: [
    ARENA_CELLS_DOOR,
    stairReturn('ship-return', 52, 475, 'Return to the slave ship', 'slave-ship', 'ship-hatch', 32),
  ] },
  hearts: { 0: [{ id: 'emerita-arena-heart', x: 508, y: 320 }] }, flag: [107, 475],
});
const [arena] = EMERITA_ARENA;
const firstWave = 'emerita-first-gladiator-defeated';
const secondWave = ['emerita-second-gladiator-defeated', 'emerita-third-gladiator-defeated'];
Object.assign(arena.enemies.lanes[0], { defeatUnlock: firstWave });
for (const [index, defeatUnlock] of secondWave.entries()) {
  Object.assign(arena.enemies.lanes[index + 1], { requires: [firstWave], defeatUnlock });
}
arena.enemies.lanes.at(-1).requires = secondWave;
arena.stories = [
  hispaniaStory('emerita-revived-games', 'The Revived Games',
    'The barbarian warlords who hold Hispania have revived the gladiatorial games, which Honorius officially ended around AD 404. They drive you into the amphitheatre at Augusta Emerita. Survive two waves of gladiators to face their champion.',
    { checkpoint: true, skippable: true }),
  hispaniaStory(ARENA_CHAMPION_DEFEATED, 'The Arena Champion Falls',
    'The champion falls and the crowd calls for your release. The master of the games yields and places a wooden sword in your hands.',
    { requires: ARENA_CHAMPION_DEFEATED, awards: 'rudis' }),
  hispaniaStory('emerita-rudis', 'The Rudis',
    'The rudis is the wooden sword of freedom. The gaoler opens the stairs beneath the arena to let you out. Keep the rudis and find the passage to the streets.',
    { requires: ARENA_CHAMPION_DEFEATED }),
];

const ARENA_CELL_STAIRS = { ...routeDoor('cell-stairs', 'stairs-down', 835, 462, 100,
  'Descend to the lower cells', 'arena-cells-2', 'west'), embedded: true };
const ARENA_DRAIN = { ...routeDoor('arena-drain', 'stairs-up', 828, 460, 104,
  'Climb out to Augusta Emerita', 'emerita', 'west'), embedded: true };
const ARENA_CELLS_UPPER = paintedRooms('arena-cells-1', 'Arena Cells · Upper Chambers', originalUpperMounds, [
  [['gladiator', 0, 255, 423], ['gladiator', 0, 546, 835]],
  [['gladiator', 0, 169, 368], ['gladiator', 0, 414, 635], ['gladiator', 0, 704, 923]],
  [['gladiator', 0, 176, 404], ['gladiator', 0, 446, 703]],
], [1, 535, 305], { tiers: hispaniaTiers, darkness: .24, doors: {
  0: [stairReturn('arena-return', 205, 462, 'Return to the arena', 'emerita-arena', 'arena-stairs')],
  2: [ARENA_CELL_STAIRS],
} });
const ARENA_CELLS_LOWER = paintedRooms('arena-cells-2', 'Arena Cells · Lower Passage', originalDeepMounds, [
  [['rat', 0, 250, 375], ['gladiator', 0, 416, 618], ['rat', 0, 692, 881]],
  [['rat', 0, 173, 419], ['gladiator', 2, 693, 842], ['rat', 2, 857, 991]],
  [['gladiator', 0, 192, 423], ['gladiator', 0, 481, 711]],
], [1, 539, 270], { tiers: hispaniaTiers, darkness: .36, doors: {
  0: [stairReturn('cells-return', 205, 460, 'Climb to the upper cells', 'arena-cells-1', 'cell-stairs')],
  2: [ARENA_DRAIN],
} });

const EMERITA = paintedRooms('emerita', 'Augusta Emerita', ALEXANDRIA.slice(1), [
  [],
  [['gladiator', 0, 172, 400], ['gladiator', 0, 575, 836]],
  [['gladiator', 0, 170, 353], ['gladiator', 0, 398, 556]],
  [['gladiator', 1, 215, 421], ['gladiator', 1, 439, 599], ['gladiator', 2, 721, 909]],
  [['gladiator', 1, 314, 493], ['gladiator', 1, 531, 720], ['gladiator', 1, 757, 914]],
], [2, 782, 250], { tiers: hispaniaTiers, doors: {
  0: [stairReturn('drain-return', 205, 477, 'Return to the arena drain', 'arena-cells-2', 'arena-drain')],
} });
EMERITA[0].flag = { x: 90, y: 477 };
EMERITA.at(-1).doors.push({
  ...embeddedPass('meseta-gate', 739, 450, 'Take the north road to Asturica', 'iter-emerita', 'west'),
  w: 34, h: 118,
});
EMERITA[0].stories = [
  hispaniaStory('emerita-cells-escape', 'Out of the Arena Cells',
    'A passage beneath the cells brings you up into daylight. You have escaped the amphitheatre. Take a moment to rest before you cross the city.',
    { checkpoint: true }),
  hispaniaStory('emerita-streets', 'The Streets of Augusta Emerita',
    'A muleteer at the market points out the north road to Asturica. From the high plateau you can turn toward the passes into Gaul and follow the Rhine toward Gibuld’s country.'),
];

const ITER_EMERITA = paintedRooms('iter-emerita', 'Iter ab Emerita Asturicam', originalHighlands, [
  [['meseta', 0, 200, 398], ['meseta', 0, 565, 819]],
  [['meseta', 0, 164, 347], ['meseta', 0, 424, 617], ['meseta', 0, 690, 890]],
  [['meseta', 0, 174, 349], ['meseta', 0, 406, 582], ['meseta', 0, 611, 769]],
  [['meseta', 0, 159, 333], ['meseta', 0, 377, 558], ['meseta', 0, 652, 876]],
  [['meseta', 0, 164, 325], ['meseta', 0, 358, 519], ['meseta', 0, 564, 732], ['meseta', 0, 761, 919]],
], [2, 853, 231], { tiers: hispaniaTiers });
ITER_EMERITA[0].doors.push(
  signedReturn('emerita-return', 190, 452, 'Return to Augusta Emerita', 'emerita', 'east', 20),
);
ITER_EMERITA[0].stories = [hispaniaStory('iter-emerita-road-north', 'The Road North',
  'You follow the milestones of the Iter ab Emerita Asturicam across the high plateau. Traders warn that bands hold the roads ahead. Keep to the old road before turning toward the mountains.')];

const PYRENAEI = paintedRooms('pyrenaei', 'Pyrenaei Montes', GAUL.slice(0, 5), [
  [['mountain', 2, 280, 419], ['mountain', 3, 426, 573], ['mountain', 5, 690, 852]],
  [['mountain', 1, 151, 255], ['mountain', 2, 262, 383], ['mountain', 4, 722, 866]],
  [['mountain', 2, 246, 375], ['mountain', 4, 469, 619], ['mountain', 6, 744, 912]],
  [['mountain', 0, 141, 222], ['mountain', 2, 339, 451], ['mountain', 4, 775, 857]],
  [],
], [2, 550, 239], { tiers: hispaniaTiers, speedScale: 1.12 });
PYRENAEI[3].respawn.left.x = 72;
PYRENAEI[0].stories = [hispaniaStory('pyrenaei-passes', 'Pyrenaei Montes',
  'The climbing road narrows to ledges and bridges. Beyond the high pass lies Gaul. Cross before the snow seals the way.')];
const PYRENAEI_END = PYRENAEI.at(-1);
PYRENAEI_END.flag.x = 960;
PYRENAEI_END.doors.push({
  ...signedPass('treverorum-pass', 994, 215, 'Take the pass to Augusta Treverorum', 'treverorum', 'west'),
  w: 6, h: 86, requires: 'hispania-complete', lockedLabel: 'Follow the captives’ trail to the watch post',
});
PYRENAEI_END.stories = [
  hispaniaStory('hispania-complete', 'Across the Pyrenees',
    'You reach a quiet watch post on the Gaul side of the pass. Take the road east through Augusta Treverorum to the Rhine, where Gibuld took the children.',
    { at: { ...PYRENAEI_END.flag, radius: 46 }, unlocks: 'hispania-complete', checkpoint: true }),
];

const HISPANIA = [
  ...SLAVE_SHIP, ...EMERITA_ARENA, ...ARENA_CELLS_UPPER, ...ARENA_CELLS_LOWER, ...EMERITA, ...ITER_EMERITA, ...PYRENAEI,
];
for (const room of HISPANIA) room.chapter = 'hispania';

const germaniaStory = (id, title, text, trigger = {}) =>
  ({ id, title, text, chapter: 'germania', ...trigger });
const germaniaTiers = {
  warrior: 'alamanni-warrior-bot', forest: 'forest-bot', marsh: 'marsh-bot',
  guard: 'hillfort-guard-bot', king: 'king-gibuld',
};
const TREVERORUM = paintedRooms('treverorum', 'Augusta Treverorum', ALEXANDRIA.slice(1), [
  [],
  [['warrior', 0, 258, 451], ['warrior', 0, 641, 843]],
  [['warrior', 0, 178, 367], ['warrior', 0, 407, 566]],
  [['warrior', 1, 198, 398], ['warrior', 1, 442, 602], ['warrior', 2, 716, 899]],
  [['warrior', 1, 301, 495], ['warrior', 1, 534, 713], ['warrior', 1, 752, 922]],
], [2, 782, 250], { tiers: germaniaTiers });
TREVERORUM[0].flag = { x: 90, y: 477 };
TREVERORUM[0].doors.push({
  ...signedReturn('pyrenaei-return', 205, 477, 'Return to the Pyrenees', 'pyrenaei', 'east'),
  requires: 'hispania-complete', lockedLabel: 'Follow the captives’ trail through the Pyrenees first',
});
TREVERORUM[0].stories = [germaniaStory('treverorum-arrival', 'Augusta Treverorum',
  'In the imperial city of Augusta Treverorum, a ferryman says Gibuld’s men crossed the Rhine with captives. Follow the road east to the frontier and look for the landing beyond the palisade.',
  { requires: 'hispania-complete', checkpoint: true })];

// The existing Rhine Frontier ends at a palisade. Its temporary art is reused
// on the new roads with the last bank extended to the edge of the painting.
const RHINE_BANK = { ...RHINE_END, solids: RHINE_END.solids.map((solid, i) =>
  i === RHINE_END.solids.length - 1 ? { ...solid, x1: W } : solid) };
const LIMES_LANDING = { ...RHINE[3], solids: RHINE[3].solids.map((solid, i) =>
  i === 0 ? { ...solid, top: 407 } : solid) };
const LIMES_RHINE = paintedRooms('limes-rhine', 'The Rhine Crossing', [RHINE[1], LIMES_LANDING, RHINE_BANK], [
  [['warrior', 1, 181, 376], ['warrior', 3, 693, 870]],
  [['warrior', 1, 178, 380], ['warrior', 2, 419, 629], ['warrior', 3, 674, 875]],
  [['warrior', 1, 175, 348], ['warrior', 2, 399, 632], ['warrior', 3, 672, 850]],
], [1, 527, 240], { tiers: germaniaTiers });
Object.assign(LIMES_RHINE[0].doors[0], { x: 143, y: 380 });
LIMES_RHINE[0].doors.push(
  signedReturn('frontier-return', 55, 417, 'Return to the Rhine Frontier', 'rhine', 'east', 34),
);
LIMES_RHINE[0].stories = [germaniaStory('limes-rhine-crossing', 'Across the Rhine',
  'You reach the crossing at the Rhine limes. On the far bank, wagon ruts lead away from the water and into the Hercynian Forest.')];
LIMES_RHINE[2].doors.push({
  ...signedPass('hercynian-road', 875, 451, 'East to Silva Hercynia', 'silva-hercynia', 'west'),
  w: 42, h: 124,
  requires: 'hispania-complete', lockedLabel: 'Follow the captives’ trail through the Pyrenees first',
});

const SILVA_HERCYNIA = paintedRooms('silva-hercynia', 'Silva Hercynia', pictForestModels, [
  [['forest', 1, 188, 382], ['forest', 1, 428, 622], ['forest', 1, 684, 886]],
  [['forest', 0, 165, 358], ['forest', 0, 397, 568], ['forest', 0, 628, 806], ['warrior', 0, 838, 973]],
  [['forest', 0, 158, 295], ['forest', 0, 318, 443], ['warrior', 1, 616, 761], ['forest', 1, 790, 946]],
  [['forest', 0, 171, 347], ['warrior', 0, 383, 555], ['forest', 0, 594, 764], ['forest', 0, 797, 949]],
  [['forest', 0, 160, 334], ['forest', 0, 363, 535], ['warrior', 0, 575, 751], ['forest', 0, 783, 930]],
], [2, 517, 278], { tiers: germaniaTiers, speedScale: 1.06 });
SILVA_HERCYNIA[0].doors.push(
  signedReturn('rhine-return', 72, 440, 'Return to the Rhine Crossing', 'limes-rhine', 'east', 62),
);
SILVA_HERCYNIA[0].stories = [germaniaStory('hercynian-forest', 'The Hercynian Forest',
  'A charcoal burner saw two children on Gibuld’s wagon. The tracks are fresh. Follow them through the woods to the marshes of Saltus Teutoburgiensis.')];

const TEUTOBURG = paintedRooms('teutoburg', 'Saltus Teutoburgiensis', [...RHINE.slice(0, 4), RHINE_BANK], [
  [['marsh', 1, 373, 520], ['marsh', 1, 536, 657], ['forest', 2, 695, 866]],
  [['marsh', 1, 165, 280], ['marsh', 1, 284, 387], ['marsh', 3, 692, 880]],
  [['marsh', 1, 157, 329], ['marsh', 2, 354, 500], ['forest', 2, 518, 663], ['marsh', 3, 690, 869]],
  [['marsh', 1, 158, 382], ['forest', 2, 415, 631], ['marsh', 3, 663, 769], ['marsh', 3, 775, 881]],
  [['marsh', 1, 151, 349], ['marsh', 2, 387, 628], ['marsh', 3, 669, 780], ['guard', 3, 781, 930]],
], [2, 511, 183], { tiers: germaniaTiers, speedScale: 1.09 });
TEUTOBURG.at(-1).doors.push({
  ...signedPass('hillfort-road', 992, 451, 'Enter Gibuld’s Hillfort', 'hillfort', 'west'),
  w: 32, h: 124,
});
TEUTOBURG[0].stories = [germaniaStory('teutoburg-marshes', 'The Teutoburg Marshes',
  'The wagon tracks vanish under the reeds. A narrow causeway leads through the marshes to Gibuld’s palisade. Smoke rises from the hill beyond it.')];

const HILLFORT_ENTRANCE = { ...routeDoor('pits-entrance', 'stairs-down', 939, 440, 100,
  'Descend into the hillfort pits', 'hillfort-pits-1', 'west'), embedded: true };
const HILLFORT = paintedRooms('hillfort', 'Gibuld’s Hillfort', hillfortModels, [
  [['guard', 0, 162, 309], ['guard', 1, 358, 631], ['warrior', 2, 702, 882]],
  [['guard', 0, 149, 311], ['guard', 1, 357, 493], ['guard', 1, 511, 647], ['warrior', 2, 704, 885]],
  [['guard', 0, 148, 301], ['guard', 1, 343, 490], ['warrior', 1, 521, 655], ['guard', 2, 701, 893]],
  [['guard', 0, 154, 309], ['warrior', 1, 349, 490], ['guard', 1, 515, 653], ['guard', 2, 705, 895]],
  [['guard', 0, 158, 301], ['guard', 1, 338, 491], ['guard', 1, 509, 659], ['guard', 2, 689, 838]],
], [2, 477, 296], { tiers: germaniaTiers, speedScale: 1.12, doors: { 4: [HILLFORT_ENTRANCE] } });
HILLFORT[0].doors.push(
  signedReturn('marsh-return', 76, 443, 'Return to the Teutoburg Marshes', 'teutoburg', 'east', 76),
);
HILLFORT[0].stories = [germaniaStory('gibuld-hillfort', 'Gibuld’s Hillfort',
  'Alamannic guards patrol the ramparts. From below the last watchtower you hear a child call. The stairs there lead down into the hillfort pits.')];
HILLFORT[4].flag.x = 845;

const PITS_STAIRS = { ...routeDoor('pits-stairs', 'stairs-down', 915, 461, 98,
  'Descend to the lower pits', 'hillfort-pits-2', 'west'), embedded: true };
const HILLFORT_PITS_UPPER = paintedRooms('hillfort-pits-1', 'Hillfort Pits · Upper Galleries', originalLowerMounds, [
  [['guard', 0, 266, 384], ['guard', 0, 405, 577], ['guard', 0, 617, 791], ['guard', 0, 824, 977]],
  [['guard', 0, 152, 335], ['guard', 0, 376, 550], ['guard', 0, 590, 767], ['guard', 0, 800, 963]],
  [['guard', 0, 156, 316], ['guard', 0, 355, 491], ['guard', 0, 518, 650], ['guard', 0, 680, 815]],
], [1, 504, 259], { tiers: germaniaTiers, darkness: .28, speedScale: 1.17, doors: {
  0: [stairReturn('hillfort-return', 220, 461, 'Return to Gibuld’s Hillfort', 'hillfort', 'pits-entrance')],
  2: [PITS_STAIRS],
} });
HILLFORT_PITS_UPPER[0].flag = { x: 90, y: 461 };
HILLFORT_PITS_UPPER[0].stories = [germaniaStory('hillfort-pits', 'Into the Hillfort Pits',
  'Iron rings and old chains mark the walls. The children are held below these galleries. Gibuld has gone down to the deepest chamber himself.',
  { checkpoint: true })];
HILLFORT_PITS_UPPER[2].flag.x = 816;

const HILLFORT_PITS_LOWER = paintedRooms('hillfort-pits-2', 'Hillfort Pits · Lower Chambers', originalDeepMounds, [
  [['guard', 0, 265, 343], ['guard', 0, 346, 486], ['guard', 0, 512, 655], ['guard', 0, 681, 824], ['guard', 0, 844, 982]],
  [['guard', 0, 159, 298], ['guard', 0, 316, 447], ['guard', 2, 692, 846], ['guard', 2, 858, 993]],
  [['king', 0, 235, 825]],
], [2, 547, 256], { tiers: germaniaTiers, darkness: .4, speedScale: 1.22, doors: {
  0: [stairReturn('upper-return', 205, 460, 'Climb to the upper pits', 'hillfort-pits-1', 'pits-stairs', 50)],
} });
const GIBULD_CHAMBER = HILLFORT_PITS_LOWER[2];
GIBULD_CHAMBER.stories = [
  germaniaStory('gibuld-defeated', 'King Gibuld Falls',
    'Gibuld falls in the deepest chamber. The key to the children’s cell hangs at his belt.',
    { requires: 'gibuld-defeated', checkpoint: true }),
  germaniaStory('children-rescued', 'The Children Are Free',
    'You unlock the cell. Your son and daughter scramble into your arms. You tell them their mother made it safely home through Ostia.',
    { requires: 'gibuld-defeated', unlocks: 'children-rescued', illustration: 'pits' }),
  germaniaStory('family-reunited', 'Over the Alps',
    'You lead the children over the Alpine passes and follow the old road down into Italy. Soon they will see their mother again.',
    { requires: 'children-rescued', illustration: 'alps', skippable: true }),
];
GIBULD_CHAMBER.children = { x: 887, y: 460 };
GIBULD_CHAMBER.storyTransfer = {
  after: 'family-reunited', completes: 'villa-arrived', destination: { level: 'villa', entry: 'homecoming' },
};

const VILLA_ROAD = {
  ...roadSign('villa-road', 842, 442, 'Road to the family villa', { level: 'villa', entry: 'west' }),
  requires: 'villa-arrived', hideUntilUnlocked: true,
};
FIELDS_3.doors.push(VILLA_ROAD);
const VILLA = terrainRooms('villa',
  PICT_VILLAGE.map(({ solids }) => [solids.map(({ x0, x1, top }) => [x0, x1, top]), [], []]));
VILLA[0].flag = { x: 90, y: 456 };
VILLA[2].meal = { x: 620, y: 456 };
VILLA[2].flag = { x: 856, y: 456 };
VILLA[2].stories = [germaniaStory('game-won', 'Game Won',
  'Your family is together again at the villa.',
  { requires: 'villa-arrived', at: { ...VILLA[2].meal, radius: 170 }, unlocks: 'game-won',
    checkpoint: true, skippable: true, beats: [
      { title: 'Home at the Villa', illustration: 'homecoming', text: 'The children run across the courtyard to their mother. She has kept a place for each of you.' },
      { title: 'At Supper', illustration: 'meal', text: 'By lamplight their mother passes the bread. The children tell her how far they have come.' },
      { title: 'Finis', text: 'Your family is safe. The road from the villa is yours to travel.' },
    ] })];
const GERMANIA = [
  ...TREVERORUM, ...LIMES_RHINE, ...SILVA_HERCYNIA, ...TEUTOBURG, ...HILLFORT,
  ...HILLFORT_PITS_UPPER, ...HILLFORT_PITS_LOWER, ...VILLA,
];
for (const room of GERMANIA) room.chapter = 'germania';

function questNpc(id, x, y, w, label, details) {
  const sprite = M.doors[id];
  return { id, kind: id, x, y, w, h: w * sprite.h / sprite.w, label, target: null, ...details };
}

function returnDoor(kind, x, y, w, label, level, entry) {
  return { ...routeDoor('return', kind, x, y, w, label, level, entry), embedded: true, returnToOrigin: true };
}

const CUMAE_ROAD = roadSign('cumae-road', 600, 448, 'Follow the road to Cumae',
  { level: 'sibyl-cave-1', entry: 'west' });
FIELDS_2.doors.push(CUMAE_ROAD);
const SIBYL_DESCENT = { ...routeDoor('sibyl-descent', 'stairs-down', 808, 462, 88,
  'Descend to the Sibyl’s chamber', 'sibyl-cave-2', 'west'), embedded: true };
const SIBYL = questNpc('sibyl-npc', 811, 461, 80, 'Speak with the Sibyl',
  { story: ABILITIES.ward.story });
const caveTiers = { cave: 'sibyl-cave-bot' };
const SIBYL_UPPER = paintedRooms('sibyl-cave-1', 'Cave of the Sibyl · Upper Galleries', originalUpperMounds, [
  [['cave', 0, 286, 479], ['cave', 0, 617, 848]],
  [['cave', 0, 160, 371], ['cave', 0, 420, 637], ['cave', 0, 709, 947]],
  [['cave', 0, 170, 383], ['cave', 0, 450, 663]],
], [1, 608, 280], { tiers: caveTiers, darkness: .18, doors: {
  0: [returnDoor('stairs-up', 240, 462, 76, 'Return to the countryside', 'fields', 'cumae-road')],
  2: [SIBYL_DESCENT],
} });
const SIBYL_LOWER = paintedRooms('sibyl-cave-2', 'Cave of the Sibyl · Lower Galleries', originalLowerMounds, [
  [['cave', 0, 325, 519], ['cave', 0, 650, 867]],
  [['cave', 0, 157, 360], ['cave', 0, 412, 608], ['cave', 0, 659, 904]],
  [],
], [1, 504, 259], { tiers: caveTiers, darkness: .29, speedScale: 1.1, doors: {
  0: [returnDoor('stairs-up', 240, 461, 76, 'Climb to the upper galleries', 'sibyl-cave-1', SIBYL_DESCENT.id)],
  2: [SIBYL],
} });
SIBYL_LOWER[2].stories = [SIBYL.story];

const FABRICA_GATE = { ...roadSign('fabrica-gate', 671, 477, 'Enter the imperial Fabrica', { level: 'fabrica', entry: 'west' }), embedded: true };
TREVERORUM[0].doors.push(FABRICA_GATE);
const SMITH_REQUEST = {
  id: 'fabrica-iron-request', title: 'Iron for the Fabrica', onTalk: true,
  text: '“I can make you a better lorica,” says the master smith. “Bring me iron from the lowest galleries of the old mine, just off the road through Silva Hercynia.”',
};
const SMITH_REWARD = {
  id: 'fabrica-gilded-lorica', title: 'The Gilded Lorica', onTalk: true,
  consumes: 'iron-ore', awards: 'gilded-lorica',
  text: 'The master smith takes the Hercynian ore and fits you with a gilded lorica from his bench. Its plates guard all three of your hearts. He offers to mend each damaged shield for five coins.',
};
const SMITH = questNpc('smith-npc', 653, 477, 100, 'Speak with the master smith', {
  quest: { request: SMITH_REQUEST, reward: SMITH_REWARD, turnInLabel: 'Hand over the Hercynian iron' },
  shop: { name: 'Imperial Fabrica', repairOnly: true },
});
const FABRICA = screen('fabrica-1', ALEXANDRIA[1].solids, [], { max: 0, lanes: [] }, [
  returnDoor('sign', 179, 477, 46, 'Return to Augusta Treverorum', 'treverorum', FABRICA_GATE.id),
  SMITH,
]);
FABRICA.stories = [SMITH_REQUEST, SMITH_REWARD];
FABRICA.flag = { x: 927, y: 477 };

const MINE_ROAD = { ...roadSign('mine-road', 598, 452, 'Enter the Hercynian iron mine', { level: 'mine-1', entry: 'west' }), embedded: true };
SILVA_HERCYNIA[1].doors.push(MINE_ROAD);
const MINE_DESCENT = { ...routeDoor('mine-descent', 'stairs-down', 815, 461, 92,
  'Descend to the iron seam', 'mine-2', 'west'), embedded: true };
const mineTiers = { miner: 'mine-bot' };
const MINE_UPPER = paintedRooms('mine-1', 'Hercynian Mine · Upper Workings', originalLowerMounds, [
  [['miner', 0, 319, 491], ['miner', 0, 523, 717], ['miner', 0, 763, 948]],
  [['miner', 0, 159, 343], ['miner', 0, 375, 563], ['miner', 0, 595, 774], ['miner', 0, 805, 986]],
  [['miner', 0, 161, 342], ['miner', 0, 375, 549], ['miner', 0, 580, 751]],
], [1, 504, 259], { tiers: mineTiers, darkness: .25, doors: {
  0: [returnDoor('stairs-up', 234, 461, 82, 'Return to Silva Hercynia', 'silva-hercynia', MINE_ROAD.id)],
  2: [MINE_DESCENT],
} });
const MINE_LOWER = paintedRooms('mine-2', 'Hercynian Mine · Lower Workings', originalDeepMounds, [
  [['miner', 0, 316, 500], ['miner', 0, 531, 726], ['miner', 0, 772, 963]],
  [['miner', 0, 157, 311], ['miner', 0, 319, 449], ['miner', 2, 709, 864], ['miner', 2, 872, 1009]],
  [['miner', 0, 162, 344], ['miner', 0, 387, 581], ['miner', 0, 620, 805]],
], [1, 547, 256], { tiers: mineTiers, darkness: .37, speedScale: 1.12, doors: {
  0: [returnDoor('stairs-up', 233, 460, 82, 'Climb to the upper workings', 'mine-1', MINE_DESCENT.id)],
} });
MINE_LOWER[2].items = [{ id: 'iron-ore', x: 875, y: 408 }];

const STANDARD_REQUEST = {
  id: 'find-the-legion-standard', title: 'The Missing Standard', onTalk: true,
  text: 'A signifer at Hadrian’s Wall lost his cohort’s standard when the road came under attack. Look for it in the next stretch of the Wall to the east.',
};
const STANDARD_REWARD = { ...ABILITIES.standard.story, consumes: 'legion-standard' };
HADRIANS_WALL[0].doors.push(questNpc('signifer-npc', 498, 476, 86, 'Speak with the signifer', {
  quest: { request: STANDARD_REQUEST, reward: STANDARD_REWARD, turnInLabel: 'Return the legion standard' },
}));
HADRIANS_WALL[0].stories = [STANDARD_REQUEST, STANDARD_REWARD];
HADRIANS_WALL[1].items = [{ id: 'legion-standard', x: 930, y: 387 }];

function terrainLevel(rooms, name, left, right, { arrivalDoors = {}, exitDoor } = {}) {
  const last = rooms.length - 1;
  const entries = {};
  const arrivals = Object.entries(arrivalDoors);
  if (!arrivals.length) entries.west = { screen: 0, ...rooms[0].respawn.left };
  for (const [screen, door] of arrivals) {
    entries[door.id] = { screen: Number(screen), ...besideDoor(rooms[screen], door, door.x) };
  }
  if (right !== 'wall') entries.east = { screen: last, ...rooms[last].respawn.right };
  if (exitDoor) entries[exitDoor.id] = { screen: last, ...besideDoor(rooms[last], exitDoor, exitDoor.x) };
  return {
    id: rooms[0].id.slice(0, -2), name, screens: rooms.map(room => room.id),
    entries, edges: { left, right },
  };
}

// A narrow path beside a flag can have a smaller interaction zone than
// the post itself. Keep the original approach and saved return coordinates.
function signedPass(id, x, y, label, level, entry) {
  return {
    ...roadSign(id, x, y, label, { level, entry }),
    w: 104, h: 145, painting: { y, w: 46, h: 98 },
  };
}

function signedReturn(id, x, y, label, level, entry, w = 84) {
  return { ...signedPass(id, x, y, label, level, entry), w, h: 108, returnToOrigin: true };
}

function roadPair(fromLevel, fromRoom, exit, toLevel, toRoom, back) {
  const [outId, x, y, width, outLabel] = exit;
  const [backId, backX, backY, backWidth, backLabel] = back;
  fromRoom.doors.push({
    ...signedPass(outId, x, y, outLabel, toLevel, 'west'),
    w: width,
  });
  toRoom.doors.push(signedReturn(backId, backX, backY, backLabel, fromLevel, 'east', backWidth));
}

roadPair('alps-heights', HEIGHTS.at(-1), ['gaul-passage', 956, 458, 28, 'Take the mountain pass to Gaul'],
  'gaul-pass', GAUL[0], ['alpine-return', 68, 458, 56, 'Return to the Alpine Heights']);
roadPair('treverorum', TREVERORUM.at(-1), ['frontier-road', 992, 450, 32, 'Take the road to the Rhine Frontier'],
  'rhine', RHINE[0], ['treverorum-return', 95, 454, 64, 'Return to Augusta Treverorum']);
roadPair('desert', DESERT.at(-1), ['giza-road', 910, 442, 44, 'Take the road to Giza'],
  'pyramids', PYRAMIDS[0], ['desert-return', 102, 442, 68, 'Return to the Egyptian desert']);
roadPair('caesarea', CAESAREA.at(-1), ['hills-road', 992, 432, 32, 'Take the road into the Judaean Hills'],
  'judaean-hills', JUDAEAN_HILLS[0], ['caesarea-return', 205, 490, 76, 'Return to Caesarea Maritima']);
roadPair('judaean-hills', JUDAEAN_HILLS.at(-1), ['city-road', 992, 490, 32, 'Take the road to Hierosolyma'],
  'hierosolyma', HIEROSOLYMA[0], ['hills-return', 67, 492, 64, 'Return to the Judaean Hills']);
roadPair('hierosolyma', HIEROSOLYMA.at(-1), ['wilderness-road', 992, 492, 32, 'Take the road into the wilderness'],
  'wilderness', WILDERNESS[0], ['city-return', 67, 506, 64, 'Return to Hierosolyma']);
roadPair('iter-emerita', ITER_EMERITA.at(-1), ['pyrenaei-road', 992, 452, 32, 'Take the mountain road to the Pyrenees'],
  'pyrenaei', PYRENAEI[0], ['meseta-return', 68, 458, 56, 'Return to the Meseta road']);
roadPair('silva-hercynia', SILVA_HERCYNIA.at(-1), ['marsh-road', 992, 452, 32, 'Follow the causeway into the Teutoburg Marshes'],
  'teutoburg', TEUTOBURG[0], ['forest-return', 67, 454, 66, 'Return to Silva Hercynia']);

DOCKS_1.doors.unshift({
  ...roadSign('countryside-road', 57, 411, 'Path to the Italian countryside', { level: 'fields', entry: 'ostia-path' }),
  w: 62,
});
VILLA[0].doors.push(
  signedReturn('countryside-return', 180, 456, 'Return to the Italian countryside', 'fields', 'villa-road', 70),
);

function addRoadMerchant(room, x, y, name) {
  room.doors.push({
    id: 'merchant', kind: 'merchant-bot', x, y, w: 94,
    h: 94 * M.doors['merchant-bot'].h / M.doors['merchant-bot'].w,
    label: `Shop with ${name}`, target: null, shop: { name },
  });
}

addRoadMerchant(FIELDS_3, 630, 381, 'Lucius');
addRoadMerchant(EMERITA[0], 750, 477, 'Flavia');

// Apply these after deriving the other rooms from their original models (the
// ship, for example, started with the dungeon floor). Keep pickup and roster
// order for saves. Set new arrival heights before building the level entries.
function reshapeRoom(room, terrain, patrols, coins, heart) {
  // Masada was derived from the early Sandstone Halls. Keep each room's
  // save geometry independent even when both paintings change together.
  room.legacySolids ??= room.previousSolids;
  room.previousSolids = room.solids.map(s => ({ ...s }));
  room.solids = terrain.map(([x0, x1, top, bottom]) =>
    bottom == null ? { x0, x1, top } : { x0, x1, top, bottom });
  const { lanes } = room.enemies;
  room.enemies.lanes = patrols.map(([lane, left, right], i) =>
    ({ ...(lanes[i] ?? lanes[0]), lane, patrol: [left, right] }));
  room.coins = coins.map(([x, y]) => ({ x, y }));
  if (heart) room.hearts = [{ ...room.hearts[0], x: heart[0], y: heart[1] }];
  for (const [side, ground] of [['left', room.solids[0]], ['right', room.solids.at(-1)]]) {
    const point = { ...room.respawn[side], y: ground.top };
    room.respawn[side] = canStand(room, point) ? point : edgePoint(room, side);
  }
}

// Loch shelves, moorland terraces and the two cuts in the Highland trail.
reshapeRoom(HIGHLANDS[0],
  [[0, 130, 431], [130, 316, 346], [316, 412, 427], [435, 473, 427],
   [473, 579, 395], [579, 791, 352], [791, W, 395]],
  [[1, 145, 300], [5, 594, 766], [6, 805, 949]],
  [[249, 295], [428, 354], [694, 305]]);
Object.assign(PICT_RETURN, { x: 91, y: 431, w: 54 });

reshapeRoom(HIGHLANDS[1],
  [[0, 145, 373], [145, 365, 306], [365, 508, 428], [508, 640, 374],
   [640, 837, 338], [837, 898, 365], [898, W, 399]],
  [[0, 38, 132], [2, 374, 500], [4, 649, 815]],
  [[267, 253], [437, 372], [756, 289]]);

reshapeRoom(HIGHLANDS[2],
  [[0, 132, 399], [132, 375, 318], [375, 456, 477], [456, 627, 395],
   [627, 854, 336], [854, W, 407]],
  [[0, 34, 127], [3, 469, 611], [4, 642, 825]],
  [[241, 271], [417, 422], [718, 289]], [766, 190]);

reshapeRoom(HIGHLANDS[3],
  [[0, 132, 418], [132, 184, 367], [184, 342, 318], [342, 388, 384],
   [388, 425, 430], [487, 537, 400], [599, 640, 404], [640, 688, 367],
   [688, 849, 320], [849, 899, 384], [899, W, 429]],
  [[0, 28, 128], [2, 193, 331], [8, 698, 839]],
  [[270, 273], [510, 350], [764, 275]]);

reshapeRoom(PICT_LANDS[1],
  [[0, 164, 452], [164, 266, 418], [266, 441, 350], [441, 670, 269],
   [670, 804, 336], [804, 880, 421], [880, W, 452]],
  [[0, 39, 155], [3, 465, 650], [4, 679, 797]],
  [[344, 301], [546, 215], [945, 404]]);

// The Wall gate, masonry terraces, watchtower and waterfall breach.
reshapeRoom(HADRIANS_WALL[0],
  [[0, 285, 408], [285, 407, 309], [407, 550, 422], [550, 657, 371],
   [657, 758, 331], [758, 862, 290], [862, W, 402]],
  [[1, 294, 399], [5, 767, 854]],
  [[240, 361], [484, 370], [807, 246]]);
Object.assign(COAST_GATE, { x: 150, y: 408 });
Object.assign(HADRIANS_WALL[0].doors.find(door => door.id === 'signifer-npc'), { x: 453, y: 422, w: 60 });

reshapeRoom(HADRIANS_WALL[1],
  [[0, 145, 402], [145, 297, 312], [297, 372, 349], [372, 427, 428],
   [427, 470, 359], [470, 522, 330], [522, 734, 265], [734, 819, 324],
   [819, 889, 375], [889, W, 415]],
  [[1, 153, 290], [6, 534, 719], [9, 897, 992]],
  [[215, 266], [399, 320], [636, 214], [858, 328]]);
Object.assign(HADRIANS_WALL[1].items[0], { x: 953, y: 367 });

reshapeRoom(HADRIANS_WALL[2],
  [[0, 166, 398], [166, 310, 320], [378, 482, 382], [482, 698, 300],
   [765, 862, 331], [862, 912, 381], [912, W, 402]],
  [[0, 33, 153], [1, 175, 300], [3, 495, 681], [4, 772, 857]],
  [[213, 268], [343, 287], [582, 252], [738, 266]], [601, 157]);

reshapeRoom(HADRIANS_WALL[3],
  [[0, 177, 402], [177, 268, 346], [268, 343, 310], [343, 428, 282],
   [428, 493, 377], [555, 600, 455], [641, 728, 321], [728, 804, 369],
   [804, W, 411]],
  [[0, 45, 160], [3, 351, 423], [6, 645, 720], [8, 814, 956]],
  [[240, 300], [380, 236], [475, 330], [689, 271], [943, 364]]);

reshapeRoom(BRITAIN_COAST[3],
  [[0, 140, 442], [140, 202, 411], [202, 251, 381], [251, 311, 366],
   [311, 348, 337], [348, 446, 300, 363], [407, 490, 382],
   [569, 670, 392], [670, 738, 309], [738, 785, 279],
   [785, 824, 322], [824, 863, 367], [863, 908, 408], [908, W, 442]],
  [[0, 35, 132], [6, 412, 485], [7, 575, 665], [13, 915, 1005]],
  [[281, 317], [394, 247], [533, 324], [773, 231]]);

// Sea stacks and cliff shelves lead to the headland and its rock arch.
reshapeRoom(NORTH_COAST[0],
  [[0, 261, 431], [261, 418, 376], [418, 577, 446], [658, 838, 353], [838, W, 432]],
  [[1, 272, 409], [2, 429, 565], [3, 673, 821]],
  [[326, 325], [525, 397], [736, 306]]);
Object.assign(MOUNTAINS_RETURN, { x: 150, y: 431 });

reshapeRoom(NORTH_COAST[1],
  [[0, 161, 452], [161, 362, 395], [386, 470, 458], [470, 652, 420],
   [652, 754, 473], [754, 853, 482], [853, W, 468]],
  [[0, 35, 150], [1, 171, 347], [3, 482, 636]],
  [[268, 344], [424, 406], [601, 373]]);

reshapeRoom(NORTH_COAST[2],
  [[0, 151, 450], [151, 305, 384], [305, 435, 348, 380], [435, 548, 302, 340],
   [548, 733, 244], [651, 802, 333, 382], [792, 873, 388],
   [435, 596, 422], [873, W, 451]],
  [[0, 36, 148], [1, 160, 293], [7, 443, 545], [4, 556, 713]],
  [[236, 338], [377, 301], [634, 198], [943, 404]], [637, 117]);

reshapeRoom(NORTH_COAST[3],
  [[0, 117, 451], [117, 146, 431], [146, 178, 406], [178, 201, 385],
   [201, 443, 377], [443, W, 460]],
  [[0, 11, 116], [4, 210, 319], [4, 328, 436]],
  [[205, 331], [522, 414], [815, 414]]);
Object.assign(VILLAGE_ROAD, { x: 652, y: 460 });
NORTH_COAST[3].doors[1].y = 460;

// The marsh causeway has two raised treads and a lower crossing between them.
reshapeRoom(TEUTOBURG[3],
  [[0, 100, 412], [100, 332, 389], [332, 681, 435],
   [681, 919, 390], [919, W, 421]],
  [[1, 112, 319], [2, 344, 500], [2, 514, 670], [3, 694, 909]],
  [[246, 343], [513, 389], [775, 344]]);

// Riverside stairs, raised arcades and broken riverbanks.
reshapeRoom(TREVERORUM[3],
  [[0, 150, 410], [150, 210, 384, 445], [210, 272, 354, 418], [272, 356, 319, 386],
   [249, 533, 471], [349, 434, 403, 447], [356, 571, 273, 385],
   [572, 892, 455, 501], [571, 844, 291, 318], [844, 906, 362], [906, W, 339]],
  [[0, 33, 144], [4, 290, 412], [10, 915, 1014]],
  [[318, 268], [730, 407]]);

reshapeRoom(LIMES_RHINE[1],
  [[0, 117, 416], [117, 185, 398], [185, 254, 369], [254, 374, 326],
   [374, 493, 257], [493, 575, 405], [641, 720, 371], [720, 789, 419],
   [789, 895, 343], [895, W, 421]],
  [[3, 274, 366], [4, 385, 480], [8, 797, 889]],
  [[315, 280], [540, 356], [838, 295]], [438, 123]);

// The cell floors continue under the raised galleries. The three drainage
// cuts stay open at the lower level, even where a higher walkway spans them.
reshapeRoom(PRISON_UPPER[0],
  [[0, 294, 493], [113, 171, 448, 480], [171, 233, 410, 449],
   [233, 305, 366, 413], [294, 470, 514], [305, 826, 326, 354],
   [330, 760, 175, 193], [470, 589, 475], [745, 813, 249, 279],
   [813, 872, 209, 239], [872, W, 175, 192], [754, W, 425, 483], [705, W, 493]],
  [[7, 477, 584], [4, 320, 457]],
  [[397, 279], [520, 427]]);
Object.assign(PRISON_UPPER[0].doors[0], { y: 493 });
Object.assign(PRISON_RETURN, { x: 959, y: 425 });
PRISON_UPPER[0].flag.y = 493;

reshapeRoom(PRISON_UPPER[1],
  [[0, 397, 493], [0, 65, 425, 450], [65, 133, 389, 420],
   [133, 365, 312, 336], [234, 314, 271, 301], [314, 392, 222, 257],
   [397, 508, 466], [386, 990, 178, 198], [386, 705, 346, 367],
   [646, 746, 468], [705, 771, 380, 412], [752, 817, 419, 452],
   [756, 961, 265, 287], [746, W, 493]],
  [[0, 153, 282], [0, 284, 387], [13, 840, 997]],
  [[197, 260], [593, 295], [857, 446]], [852, 123]);

reshapeRoom(PRISON_UPPER[2],
  [[0, 316, 493], [65, 120, 435, 467], [120, 182, 369, 403],
   [174, 355, 296, 320], [274, 324, 257, 284], [324, 384, 210, 241],
   [316, 404, 472], [387, 948, 201, 222], [443, 657, 322, 342],
   [500, 605, 471], [605, 769, 491], [712, 781, 407, 444],
   [781, 831, 442, 475], [831, 891, 473, 506], [769, W, 520]],
  [[0, 163, 286], [10, 610, 687], [9, 503, 602]],
  [[223, 246], [545, 274], [731, 442]]);
Object.assign(PRISON_STAIRS, { y: 520 });
PRISON_UPPER[2].flag.y = 520;

reshapeRoom(PYRAMID_D1[3],
  [[0, 226, 427], [304, 480, 369, 449], [548, 718, 335, 415], [798, W, 427]],
  [[0, 100, 226], [3, 798, 924]],
  [[390, 318], [633, 284]]);
reshapeRoom(JUDAEAN_HILLS[2],
  [[0, 145, 490], [145, 236, 428], [236, 360, 383], [360, 488, 339], [488, 664, 309],
   [664, 797, 372], [797, 889, 427], [889, W, 490]],
  [[2, 236, 360], [3, 360, 488], [5, 664, 797]],
  [[280, 333], [564, 258], [842, 377]], [577, 143]);
reshapeRoom(PYRAMIDS[2],
  [[0, 218, 438], [218, 336, 383], [336, 476, 270], [476, 598, 310], [598, 716, 349],
   [716, 830, 387], [830, W, 444]],
  [[0, 100, 218], [5, 716, 830]],
  [[402, 218], [657, 297]]);
reshapeRoom(PRISON_LOWER[1],
  [[0, 230, 520], [296, 470, 458], [558, 740, 504], [816, W, 520]],
  [[0, 102, 230], [1, 352, 470], [2, 558, 687], [3, 816, 929]],
  [[160, 470], [380, 408], [515, 330], [652, 454], [892, 470]], [380, 288]);
reshapeRoom(HILLFORT[2],
  [[0, 234, 439], [346, 538, 355], [538, 718, 403], [718, W, 440]],
  [[0, 96, 204], [1, 404, 538], [2, 538, 718], [3, 756, 914]],
  [[179, 389], [428, 305], [616, 353], [814, 390]], [473, 190]);
reshapeRoom(CAESAREA[2],
  [[0, 194, 432], [194, 348, 376], [348, 446, 432], [446, 588, 324], [588, 688, 432],
   [688, 836, 362], [836, W, 432]],
  [[1, 194, 348], [3, 446, 588], [5, 688, 836]],
  [[509, 274], [777, 312]]);
reshapeRoom(DUNGEON_5,
  [[0, 198, 448], [198, 320, 350], [320, 432, 276], [432, 620, 236], [620, 734, 308],
   [734, 879, 350], [879, W, 448]],
  [[1, 198, 320], [5, 734, 879]],
  [[149, 398], [376, 226], [529, 186], [807, 300]]);
reshapeRoom(DESERT[2],
  [[0, 380, 463], [484, 690, 395], [794, W, 457]],
  [[0, 163, 365], [2, 794, 928]],
  [[337, 416], [617, 300]]);
reshapeRoom(SLAVE_SHIP[1],
  [[0, 300, 448], [366, 650, 374, 405], [722, W, 448]],
  [[0, 169, 300], [2, 722, 873]],
  [[172, 401], [420, 324], [600, 324], [886, 401]]);
reshapeRoom(SILVA_HERCYNIA[3],
  [[0, 228, 452], [228, 366, 346], [366, 574, 452], [574, 712, 381], [712, 860, 334],
   [860, W, 452]],
  [[0, 97, 228], [1, 228, 366], [3, 574, 712], [4, 712, 860]],
  [[295, 296], [506, 402], [788, 284]]);

reshapeRoom(WILDERNESS[2],
  [[0, 152, 506], [152, 270, 420], [270, 416, 344], [494, 616, 434], [694, 850, 394],
   [850, W, 506]],
  [[1, 152, 270], [2, 270, 416], [4, 694, 850]],
  [[343, 294], [555, 384]], [555, 272]);
reshapeRoom(HILLFORT_PITS_UPPER[1],
  [[0, 202, 461], [202, 340, 509], [340, 464, 428], [464, 672, 372], [702, 856, 412],
   [856, W, 461]],
  [[1, 202, 340], [2, 340, 464], [3, 464, 672], [4, 702, 856]],
  [[271, 459], [568, 322], [779, 362]], [568, 210]);
reshapeRoom(ITER_EMERITA[3],
  [[0, 168, 452], [168, 304, 389], [304, 400, 452], [400, 576, 340], [576, 676, 452],
   [676, 826, 366], [826, W, 452]],
  [[1, 168, 304], [3, 400, 576], [5, 676, 826]],
  [[236, 339], [488, 290], [751, 316]]);
reshapeRoom(HIEROSOLYMA[2],
  [[0, 168, 492], [168, 302, 425], [302, 420, 368], [420, 608, 421], [608, 746, 328],
   [746, 882, 405], [882, W, 492]],
  [[1, 168, 302], [3, 420, 608], [5, 746, 882]],
  [[235, 375], [361, 318], [677, 278], [814, 355]], [677, 166]);
reshapeRoom(MASADA_UPPER[1],
  [[0, 146, 495], [146, 302, 413], [302, 420, 355], [498, 662, 443], [662, 820, 388],
   [820, W, 495]],
  [[1, 146, 302], [4, 662, 820]],
  [[361, 305], [580, 393]], [361, 193]);
reshapeRoom(ARENA_CELLS_UPPER[1],
  [[0, 174, 462], [174, 290, 505], [290, 424, 431], [424, 558, 364], [558, 678, 445],
   [678, 820, 389], [820, W, 462]],
  [[2, 290, 424], [3, 424, 558], [5, 678, 820]],
  [[232, 455], [491, 314], [749, 339]], [491, 202]);
reshapeRoom(SIBYL_UPPER[1],
  [[0, 210, 462], [288, 412, 395], [492, 620, 321], [698, 836, 395], [836, W, 462]],
  [[1, 288, 412], [2, 492, 620], [3, 698, 836]],
  [[350, 345], [556, 271], [767, 345]], [556, 159]);
reshapeRoom(MINE_UPPER[1],
  [[0, 188, 461], [188, 336, 393], [336, 686, 505], [376, 646, 305, 328], [686, 836, 393],
   [836, W, 461]],
  [[1, 188, 336], [2, 336, 497], [2, 525, 686], [4, 686, 836]],
  [[262, 343], [511, 455], [761, 343]], [511, 143]);
reshapeRoom(PYRAMID_D1[1],
  [[0, 178, 427], [178, 318, 365], [318, 418, 427], [418, 578, 335], [578, 690, 426],
   [690, 826, 364], [826, W, 425]],
  [[1, 178, 318], [5, 690, 826]],
  [[248, 315], [498, 285]]);
reshapeRoom(PYRAMIDS[4],
  [[0, 256, 438], [332, 620, 382], [746, W, 442]],
  [[0, 85, 256], [1, 332, 620], [2, 746, 939]],
  [[128, 388], [476, 332], [885, 392]]);

const OSTIA_RETURN = stairReturn('ostia-return', 98, 435, 'Climb to the Port of Ostia', 'docks', 'stairs-down');
const AQUEDUCT_DESCENT = embeddedPass('stairs-down', 828, 315, 'Descend to the Sunken Aqueduct', 'aqueduct', 'west');
const VAULT_RETURN = stairReturn('vault-return', 107, 431, 'Climb to the Forgotten Legion Vault', 'vault', 'stairs-down');
const legionTiers = { guard: 'skeleton', elite: 'skeleton-elite' };
const AQUEDUCT = terrainRooms('aqueduct', [
  [[[0, 310, 431], [310, 474, 355], [474, 646, 423], [718, W, 375]],
    [['elite', 1, 310, 474], ['elite', 2, 474, 646]], [[392, 305], [560, 373], [871, 325]]],
  [[[0, 226, 375], [292, 466, 427], [532, 718, 362], [786, W, 412]],
    [['elite', 1, 292, 466], ['guard', 2, 532, 718], ['elite', 3, 786, 939]], [[379, 377], [625, 312]]],
  [[[0, 192, 412], [192, 334, 356], [334, 460, 301], [460, 612, 357], [612, 796, 418],
   [796, W, 474]],
    [['guard', 1, 192, 334], ['elite', 3, 460, 612], ['elite', 4, 612, 796]], [[263, 306], [397, 251], [704, 368]]],
  [[[0, 200, 474], [200, 332, 398], [410, 542, 325], [620, 788, 373], [788, W, 441]],
    [['elite', 1, 200, 332], ['elite', 2, 410, 542], ['guard', 3, 620, 788]], [[266, 348], [476, 275], [704, 323]]],
  [[[0, 268, 441], [346, 578, 385], [578, 736, 322], [814, W, 427]],
    [['elite', 0, 85, 268], ['guard', 1, 346, 578], ['elite', 2, 578, 736]], [[462, 335], [657, 272]]],
  [[[0, 190, 427], [190, 312, 341], [312, 442, 401], [522, 646, 473], [646, W, 427]],
    [['guard', 1, 190, 312], ['elite', 3, 522, 646]], [[251, 291], [584, 423], [825, 319], [892, 281], [959, 319]]],
], {
  tiers: legionTiers, darkness: .12, speedScale: 1.2,
  doors: { 0: [VAULT_RETURN] },
  hearts: { 2: [{ id: 'waterwheel', x: 397, y: 143 }] },
  flag: [724, 427],
});

const VAULT = terrainRooms('vault', [
  [[[0, 328, 435], [328, 476, 365], [476, 642, 311], [642, 786, 365], [786, W, 408]],
    [['elite', 1, 328, 476], ['elite', 2, 476, 642], ['guard', 3, 642, 786]], [[402, 315], [559, 261], [714, 315]]],
  [[[0, 230, 408], [308, 438, 330], [520, 676, 408], [756, W, 458]],
    [['elite', 0, 85, 230], ['guard', 1, 308, 438], ['elite', 2, 520, 676], ['elite', 3, 756, 939]], [[373, 280], [598, 358]]],
  [[[0, 200, 458], [200, 346, 386], [346, 488, 454], [488, 634, 366], [634, 778, 306],
   [778, W, 380]],
    [['guard', 1, 200, 346], ['elite', 2, 346, 488], ['elite', 3, 488, 634], ['guard', 4, 634, 778]], [[273, 336], [561, 316], [706, 256]]],
  [[[0, 226, 380], [304, 424, 448], [504, 636, 370], [714, 834, 300], [834, W, 392]],
    [['elite', 1, 304, 424], ['elite', 2, 504, 636], ['elite', 3, 714, 834]], [[364, 398], [570, 320], [774, 250]]],
  [[[0, 242, 392], [242, 386, 324], [466, 612, 270], [692, 830, 330], [830, W, 416]],
    [['elite', 1, 242, 386], ['elite', 2, 466, 612], ['elite', 3, 692, 830]], [[314, 274], [539, 220], [761, 280]]],
  [[[0, 242, 416], [242, 392, 344], [392, 546, 424], [546, 682, 358], [682, W, 315]],
    // Append the eagle's cache after the two original pickup indices.
    [], [[317, 294], [614, 308], [755, 176], [828, 144], [901, 176]]],
], {
  tiers: legionTiers, darkness: .22, speedScale: 1.25,
  doors: { 0: [OSTIA_RETURN], 5: [AQUEDUCT_DESCENT] },
  hearts: { 2: [{ id: 'armoury', x: 561, y: 204 }] },
  flag: [956, 315],
});

const CRYPT_DESCENT = embeddedPass('stairs-down', 154, 337, 'Descend to the Ossuary of the Watch', 'ossuary', 'west');
ABYSS_CRYPTS.at(-1).doors.push(CRYPT_DESCENT);
const CRYPT_RETURN = stairReturn('crypt-return', 124, 400, 'Climb to the Abyss Crypts', 'dungeon3', 'stairs-down');
const CHASM_DESCENT = embeddedPass('stairs-down', 881, 461, 'Enter the Chasm of the Dead', 'chasm', 'west');
const OSSUARY_RETURN = stairReturn('ossuary-return', 133, 427, 'Climb to the ossuary', 'ossuary', 'stairs-down');
const undeadTiers = { ...legionTiers, wight: 'barrow-wight-bot', sentinel: 'barrow-guardian-bot' };
const OSSUARY = terrainRooms('ossuary', [
  [[[0, 287, 400], [287, 437, 319], [437, 597, 386], [682, 833, 455], [833, W, 362]],
    [['elite', 1, 287, 437], ['wight', 2, 437, 597], ['elite', 3, 682, 833], ['elite', 4, 833, 960]],
    [[362, 266], [517, 333], [757, 402]]],
  [[[0, 206, 362], [305, 474, 441], [562, 735, 355], [829, W, 424]],
    [['elite', 0, 64, 206], ['wight', 1, 305, 474], ['elite', 2, 562, 735], ['wight', 3, 829, 960]],
    [[103, 309], [389, 388], [648, 302], [926, 371]]],
  [[[0, 185, 424], [185, 317, 330], [317, 460, 259], [460, 630, 367], [630, 816, 443], [816, W, 359]],
    [['wight', 1, 185, 317], ['elite', 2, 317, 460], ['wight', 3, 460, 630], ['elite', 4, 630, 816]],
    [[251, 277], [388, 206], [723, 390]]],
  [[[0, 217, 359], [313, 463, 279], [551, 704, 363], [704, 831, 465], [831, W, 380]],
    [['elite', 0, 64, 217], ['wight', 1, 313, 463], ['elite', 2, 551, 704], ['wight', 3, 704, 831]],
    [[388, 226], [627, 310], [767, 412]]],
  [[[0, 213, 380], [213, 357, 466], [448, 584, 375], [674, 809, 287], [809, W, 392]],
    [['wight', 1, 213, 357], ['elite', 2, 448, 584], ['sentinel', 3, 674, 809], ['wight', 4, 809, 960]],
    [[285, 413], [516, 322], [741, 234]]],
  [[[0, 216, 392], [295, 449, 302], [449, 592, 397], [680, W, 461]],
    [['elite', 0, 64, 216], ['sentinel', 1, 295, 449], ['wight', 2, 449, 592]],
    [[372, 249], [520, 344], [738, 408]]],
], {
  tiers: undeadTiers, speedScale: 1.23, darkness: .24,
  doors: { 0: [CRYPT_RETURN], 5: [CHASM_DESCENT] },
  hearts: { 2: [{ id: 'watch-niche', x: 386, y: 105 }] },
  flag: [737, 461],
});

const CHASM = terrainRooms('chasm', [
  [[[0, 305, 427], [405, 543, 325], [630, 778, 412], [778, W, 319]],
    [['wight', 1, 405, 543], ['sentinel', 2, 630, 778], ['sentinel', 3, 778, 960]],
    [[474, 272], [704, 359], [901, 266]]],
  [[[0, 212, 319], [300, 447, 415], [544, 670, 309], [787, W, 400]],
    [['elite', 0, 64, 212], ['sentinel', 1, 300, 447], ['wight', 2, 544, 670], ['sentinel', 3, 787, 960]],
    [[373, 362], [607, 256]]],
  [[[0, 183, 400], [183, 307, 308], [391, 514, 224], [610, 741, 326], [741, 872, 424], [872, W, 340]],
    [['sentinel', 1, 183, 307], ['wight', 2, 391, 514], ['sentinel', 3, 610, 741], ['wight', 4, 741, 872]],
    [[245, 255], [452, 171], [675, 273], [806, 371]]],
  [[[0, 194, 340], [298, 421, 432], [512, 638, 329], [735, 861, 249], [861, W, 354]],
    [['elite', 0, 64, 194], ['sentinel', 1, 298, 421], ['sentinel', 2, 512, 638], ['wight', 3, 735, 861], ['elite', 4, 861, 960]],
    [[359, 379], [575, 276], [798, 196]]],
  [[[0, 205, 354], [205, 336, 259], [423, 558, 363], [651, 777, 455], [872, W, 349]],
    [['wight', 0, 64, 205], ['sentinel', 1, 205, 336], ['wight', 2, 423, 558], ['sentinel', 3, 651, 777], ['sentinel', 4, 872, 960]],
    [[270, 206], [490, 310], [714, 402], [948, 296]]],
  [[[0, 187, 349], [275, 407, 443], [494, 623, 355], [710, W, 281]],
    [['sentinel', 1, 275, 407], ['sentinel', 2, 494, 623]],
    [[341, 390], [558, 302]]],
], {
  tiers: undeadTiers, speedScale: 1.3, darkness: .29,
  doors: { 0: [OSSUARY_RETURN] },
  hearts: { 2: [{ id: 'chasm-lamp', x: 676, y: 168 }] },
  flag: [956, 281],
});
CHASM.at(-1).items = [{ id: 'spectral-helm', x: 847, y: 219, story: ABILITIES.dash.story }];


const ICE_DESCENT = embeddedPass('stairs-down', 889, 448, 'Enter the Gallery of Ice', 'ice-gallery', 'west');
const FORGE_DESCENT = { ...embeddedPass('stairs-down', 939, 415, 'Descend to the Legion Forge', 'legion-forge', 'west'), w: 52 };
const HOLLOW_RETURN = stairReturn('stairs-up', 115, 429, 'Climb to the Hollow of the Lost Legion', 'armor-cave', 'stairs-down');
const ICE_RETURN = stairReturn('stairs-up', 116, 395, 'Climb to the Gallery of Ice', 'ice-gallery', 'stairs-down');
const hollowTiers = { ...legionTiers, frost: 'frost-bot' };

const HOLLOW = terrainRooms('armor-cave', [
  [[[0, 280, 322], [280, 450, 393], [450, 635, 456], [635, 803, 377], [803, W, 324]],
    [['guard', 1, 280, 450], ['frost', 2, 450, 635]], [[365, 340], [542, 403], [719, 324]]],
  [[[0, 220, 324], [312, 420, 409], [420, 585, 342], [585, 790, 271], [790, W, 351]],
    [['frost', 2, 420, 585], ['guard', 3, 585, 790]], [[366, 356], [502, 289], [687, 218]]],
  [[[0, 194, 351], [194, 330, 267], [330, 530, 317], [530, 698, 406], [797, W, 472]],
    [['frost', 1, 194, 330], ['guard', 2, 330, 530]], [[262, 214], [430, 264], [614, 353]]],
  [[[0, 262, 472], [262, 465, 389], [540, 676, 308], [676, 825, 382], [825, W, 460]],
    [['guard', 1, 262, 465], ['frost', 2, 540, 676]], [[363, 336], [608, 255], [750, 329]]],
  [[[0, 220, 460], [295, 445, 401], [535, 693, 323], [793, W, 388]],
    [['frost', 1, 295, 445], ['frost', 2, 535, 693]], [[370, 348], [614, 270]]],
  [[[0, 207, 388], [207, 351, 308], [351, 514, 373], [609, W, 448]],
    [['frost', 1, 207, 351], ['guard', 2, 351, 514]], [[279, 255], [432, 320]]],
], {
  tiers: hollowTiers, speedScale: 1,
  doors: { 0: [ARMOR_CAVE_EXIT], 5: [ICE_DESCENT] },
  hearts: { 2: [{ id: 'armor-cave-heart', x: 430, y: 167 }] },
  flag: [737, 448],
});

const GALLERY = terrainRooms('ice-gallery', [
  [[[0, 283, 429], [283, 439, 342], [439, 594, 263], [681, 827, 336], [827, W, 415]],
    [['guard', 1, 283, 439], ['frost', 2, 439, 594], ['frost', 3, 681, 827]], [[361, 289], [516, 210], [754, 283]]],
  [[[0, 237, 415], [325, 441, 329], [441, 611, 419], [611, 799, 367], [799, W, 282]],
    [['frost', 2, 441, 611], ['guard', 3, 611, 799]], [[383, 276], [526, 366], [705, 314]]],
  [[[0, 195, 282], [195, 353, 349], [434, 582, 426], [670, 833, 347], [833, W, 263]],
    [['frost', 1, 195, 353], ['guard', 2, 434, 582], ['frost', 3, 670, 833]], [[274, 296], [508, 373], [751, 294]]],
  [[[0, 203, 263], [203, 367, 357], [367, 534, 453], [534, 691, 384], [691, 854, 303], [854, W, 390]],
    [['guard', 1, 203, 367], ['frost', 2, 367, 534], ['frost', 3, 534, 691]], [[285, 304], [450, 400], [612, 331], [772, 250]]],
  [[[0, 226, 390], [321, 453, 309], [550, 696, 398], [777, W, 461]],
    [['frost', 1, 321, 453], ['frost', 2, 550, 696]], [[387, 256], [623, 345]]],
  [[[0, 176, 461], [176, 355, 372], [447, 604, 285], [604, 711, 353], [711, W, 415]],
    [['frost', 1, 176, 355], ['guard', 2, 447, 604]], [[265, 319], [525, 232], [657, 300]]],
], {
  tiers: hollowTiers, speedScale: 1.08,
  doors: { 0: [HOLLOW_RETURN], 5: [FORGE_DESCENT] },
  hearts: { 2: [{ id: 'ice-gallery-heart', x: 508, y: 276 }] },
  flag: [835, 415],
});

const FORGE = terrainRooms('legion-forge', [
  [[[0, 272, 395], [357, 488, 320], [488, 668, 395], [668, 807, 470], [807, W, 383]],
    [['elite', 1, 357, 488], ['frost', 2, 488, 668], ['guard', 3, 668, 807]], [[422, 267], [578, 342], [737, 417]]],
  [[[0, 216, 383], [216, 361, 298], [450, 591, 387], [689, 821, 469], [821, W, 379]],
    [['frost', 1, 216, 361], ['guard', 2, 450, 591], ['elite', 3, 689, 821]], [[288, 245], [520, 334], [755, 416]]],
  [[[0, 197, 379], [281, 406, 295], [406, 538, 223], [538, 694, 305], [777, W, 390]],
    [['guard', 1, 281, 406], ['elite', 2, 406, 538], ['frost', 3, 538, 694]], [[343, 242], [472, 170], [616, 252]]],
  [[[0, 184, 390], [184, 357, 461], [451, 591, 380], [679, 823, 301], [823, W, 390]],
    [['elite', 1, 184, 357], ['frost', 2, 451, 591], ['guard', 3, 679, 823]], [[270, 408], [521, 327], [751, 248]]],
  [[[0, 195, 390], [195, 339, 319], [339, 482, 409], [569, 703, 325], [804, W, 249]],
    [['frost', 1, 195, 339], ['guard', 2, 339, 482], ['elite', 3, 569, 703]], [[267, 266], [410, 356], [636, 272]]],
  [[[0, 201, 249], [201, 348, 336], [432, 579, 423], [579, 717, 357], [717, W, 282]],
    [['guard', 1, 201, 348], ['elite', 2, 432, 579]], [[274, 283], [505, 370], [648, 304]]],
], {
  tiers: hollowTiers, speedScale: 1.15,
  doors: { 0: [ICE_RETURN] },
  hearts: { 2: [{ id: 'legion-forge-heart', x: 472, y: 73 }] },
  flag: [957, 282],
});

// Original single-room saves used the third mountain cave's stair profile.
HOLLOW[0].previousSolids = ALPS_3.solids;
FORGE.at(-1).items = [{
  id: 'armor', x: 850, y: 230,
  story: {
    id: 'armor', title: 'Bronze armor',
    text: 'The shield on your first heart absorbs one point of damage before that heart is lost. A smith or merchant can repair it for 5 coins. It also returns when you restart after defeat.',
  },
}];

export const SCREENS = [
  SCREEN_1, SCREEN_2, ROME_3, ROME_4, ROME_5,
  FIELDS_1, FIELDS_2, FIELDS_3, FIELDS_4, FIELDS_5,
  DOCKS_1, DOCKS_2, DOCKS_QUAY, DOCKS_CRANES, DOCKS_3,
  DUNGEON_1, DUNGEON_2, DUNGEON_3, DUNGEON_4, DUNGEON_5, DUNGEON_6,
  ...CATACOMBS, ...ABYSS_CRYPTS,
  ALPS_1, ALPS_2, ALPS_3, ALPS_4, ALPS_5, ALPS_6,
  ...HOLLOW, ...GALLERY, ...FORGE,
  ...HEIGHTS, ...GAUL, ...RHINE, ...GAUL_COAST, ...BRITAIN_COAST, ...HADRIANS_WALL,
  ...PICT_LANDS, ...MOUNDS_D1, ...MOUNDS_D2, ...MOUNDS_D3, ...HIGHLANDS, ...MOUNTAINS, ...NORTH_COAST, ...PICT_VILLAGE,
  ...ALEXANDRIA, ...DESERT, ...PYRAMIDS, ...PYRAMID_D1, ...PYRAMID_D2, ...PYRAMID_D3, ...CARTHAGE,
  ...CAESAREA, ...JUDAEAN_HILLS, ...HIEROSOLYMA, ...PRISON_UPPER, ...PRISON_LOWER,
  ...WILDERNESS, ...MASADA_UPPER, ...MASADA_LOWER,
  ...HISPANIA, ...GERMANIA, ...SIBYL_UPPER, ...SIBYL_LOWER, FABRICA, ...MINE_UPPER, ...MINE_LOWER,
  ...VAULT, ...AQUEDUCT, ...OSSUARY, ...CHASM,
];

export const LEVELS = {
  rome: {
    id: 'rome', name: 'Ruins of Rome',
    screens: [SCREEN_1.id, SCREEN_2.id, ROME_3.id, ROME_4.id, ROME_5.id],
    entries: {
      start: { screen: 0, ...SCREEN_1.respawn.left },
      gate: { screen: 2, x: 890, y: 444, facing: 'right' },
      'stairs-down': { screen: 3, x: 777, y: STAIRS_DOWN.y, facing: 'left' },
      'ostia-road': { screen: 1, x: 260, y: 243, facing: 'right' },
      tiber: { screen: 0, x: 285, y: 420, facing: 'right' },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  fields: {
    id: 'fields', name: 'Italian Countryside',
    screens: [FIELDS_1.id, FIELDS_2.id, FIELDS_3.id, FIELDS_4.id, FIELDS_5.id],
    entries: {
      west: { screen: 0, x: 80, y: 333, facing: 'right' },
      'ostia-path': { screen: 1, x: 334, y: 448, facing: 'left', returnEdge: 'right' },
      'cumae-road': { screen: 1, ...besideDoor(FIELDS_2, CUMAE_ROAD, CUMAE_ROAD.x) },
      'stairs-up': { screen: 4, x: 72, y: STAIRS_UP.y, facing: 'left' },
      'villa-road': { screen: 2, ...besideDoor(FIELDS_3, VILLA_ROAD, VILLA_ROAD.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  docks: {
    id: 'docks', name: 'Port of Ostia',
    screens: [DOCKS_1.id, DOCKS_2.id, DOCKS_QUAY.id, DOCKS_CRANES.id, DOCKS_3.id],
    entries: {
      west: { screen: 0, x: 80, y: 411, facing: 'right' },
      east: { screen: 4, x: W - 80, y: 411, facing: 'left' },
      boat: { screen: 0, x: 389, y: 411, facing: 'right' },
      'stairs-down': { screen: 3, ...besideDoor(DOCKS_CRANES, VAULT_SIGN, VAULT_SIGN.x) },
      'egypt-ship': { screen: 1, ...besideDoor(DOCKS_2, OSTIA_SHIP, OSTIA_SHIP.x) },
    },
    edges: {
      left: 'wall',
      right: 'wall',
    },
  },
  dungeon: {
    id: 'dungeon', name: 'Dungeons under Rome',
    screens: [DUNGEON_1.id, DUNGEON_2.id, DUNGEON_3.id, DUNGEON_4.id, DUNGEON_5.id, DUNGEON_6.id],
    entries: {
      west: { screen: 0, ...DUNGEON_1.respawn.left },
      'stairs-down': { screen: 5, x: 730, y: CATACOMB_STAIRS.y, facing: 'left' },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  dungeon2: {
    id: 'dungeon2', name: 'Deep Catacombs',
    screens: CATACOMBS.map(room => room.id),
    entries: {
      west: { screen: 0, ...CATACOMBS[0].respawn.left },
      'stairs-down': { screen: 5, x: 826, y: ABYSS_STAIRS.y, facing: 'left' },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  dungeon3: {
    id: 'dungeon3', name: 'The Abyss Crypts',
    screens: ABYSS_CRYPTS.map(room => room.id),
    entries: {
      west: { screen: 0, ...ABYSS_CRYPTS[0].respawn.left },
      'stairs-down': { screen: 5, ...besideDoor(ABYSS_CRYPTS[5], CRYPT_DESCENT, CRYPT_DESCENT.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  ossuary: {
    id: 'ossuary', name: 'Ossuary of the Watch', screens: OSSUARY.map(room => room.id),
    entries: {
      west: { screen: 0, ...besideDoor(OSSUARY[0], CRYPT_RETURN, CRYPT_RETURN.x + 1) },
      'stairs-down': { screen: 5, ...besideDoor(OSSUARY[5], CHASM_DESCENT, CHASM_DESCENT.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  chasm: {
    id: 'chasm', name: 'Chasm of the Dead', screens: CHASM.map(room => room.id),
    entries: { west: { screen: 0, ...besideDoor(CHASM[0], OSSUARY_RETURN, OSSUARY_RETURN.x + 1) } },
    edges: { left: 'wall', right: 'wall' },
  },
  vault: {
    id: 'vault', name: 'Forgotten Legion Vault', screens: VAULT.map(room => room.id),
    entries: {
      west: { screen: 0, ...besideDoor(VAULT[0], OSTIA_RETURN, OSTIA_RETURN.x + 1) },
      'stairs-down': { screen: 5, ...besideDoor(VAULT[5], AQUEDUCT_DESCENT, AQUEDUCT_DESCENT.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  aqueduct: {
    id: 'aqueduct', name: 'Sunken Aqueduct', screens: AQUEDUCT.map(room => room.id),
    entries: { west: { screen: 0, ...besideDoor(AQUEDUCT[0], VAULT_RETURN, VAULT_RETURN.x + 1) } },
    edges: { left: 'wall', right: 'wall' },
  },
  alps: {
    id: 'alps', name: 'Alpine Mountain Caves',
    screens: [ALPS_1.id, ALPS_2.id, ALPS_3.id, ALPS_4.id, ALPS_5.id, ALPS_6.id],
    entries: {
      west: { screen: 0, ...ALPS_1.respawn.left },
      'stairs-up': { screen: 5, x: 598, y: HEIGHTS_STAIRS.y, facing: 'left' },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  'alps-heights': {
    id: 'alps-heights', name: 'Alpine Heights',
    screens: HEIGHTS.map(sc => sc.id),
    entries: {
      west: { screen: 0, ...HEIGHTS_1.respawn.left },
      east: { screen: 5, ...HEIGHTS_6.respawn.right },
      'armor-cave': { screen: 2, ...besideDoor(HEIGHTS_3, ARMOR_STAIRS, ARMOR_STAIRS.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  'armor-cave': {
    id: 'armor-cave', name: 'The Hollow of the Lost Legion', screens: HOLLOW.map(room => room.id),
    entries: {
      stairs: { screen: 0, ...besideDoor(HOLLOW[0], ARMOR_CAVE_EXIT, ARMOR_CAVE_EXIT.x + 1) },
      'stairs-down': { screen: 5, ...besideDoor(HOLLOW[5], ICE_DESCENT, ICE_DESCENT.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  'ice-gallery': {
    id: 'ice-gallery', name: 'Gallery of Ice', screens: GALLERY.map(room => room.id),
    entries: {
      west: { screen: 0, ...besideDoor(GALLERY[0], HOLLOW_RETURN, HOLLOW_RETURN.x + 1) },
      'stairs-down': { screen: 5, ...besideDoor(GALLERY[5], FORGE_DESCENT, FORGE_DESCENT.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  'legion-forge': {
    id: 'legion-forge', name: 'Legion Forge', screens: FORGE.map(room => room.id),
    entries: {
      west: { screen: 0, ...besideDoor(FORGE[0], ICE_RETURN, ICE_RETURN.x + 1) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  'gaul-pass': {
    id: 'gaul-pass', name: 'Mountain Pass to Gaul',
    screens: GAUL.map(sc => sc.id),
    entries: {
      west: { screen: 0, ...GAUL_1.respawn.left },
      'coast-road': { screen: 5, ...besideDoor(GAUL_6, COAST_ROAD, COAST_ROAD.x) },
      'rhine-trail': { screen: 5, ...besideDoor(GAUL_6, RHINE_SIGN, RHINE_SIGN.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  rhine: {
    id: 'rhine', name: 'Rhine Frontier',
    screens: RHINE.map(sc => sc.id),
    entries: {
      west: { screen: 0, ...RHINE[0].respawn.left },
      east: { screen: 4, ...RHINE_END.respawn.right },
      'gaul-trail': { screen: 0, ...besideDoor(RHINE[0], GAUL_RETURN_SIGN, GAUL_RETURN_SIGN.x) },
    },
    edges: { left: 'wall', right: 'wall' },
  },
  'gaul-coast': terrainLevel(GAUL_COAST, 'Coast of Gaul', 'wall', 'wall',
    { arrivalDoors: { 0: MOUNTAIN_ROAD }, exitDoor: BRITAIN_SHIP }),
  'britain-coast': terrainLevel(BRITAIN_COAST, 'Coast of Britain', 'wall', 'wall',
    { arrivalDoors: { 0: GAUL_SHIP }, exitDoor: WALL_GATE }),
  'hadrians-wall': terrainLevel(HADRIANS_WALL, 'Hadrian’s Wall', 'wall', 'wall',
    { exitDoor: NORTH_ROAD }),
  'pict-lands': terrainLevel(PICT_LANDS, 'The Pict Lands', 'wall', 'wall', { exitDoor: HIGHLANDS_PASS }),
  'burial-mounds-1': terrainLevel(MOUNDS_D1, 'Burial Mounds · Upper Chambers', 'wall', 'wall',
    { exitDoor: MOUNDS_D2_STAIRS }),
  'burial-mounds-2': terrainLevel(MOUNDS_D2, 'Burial Mounds · Lower Mounds', 'wall', 'wall',
    { exitDoor: MOUNDS_D3_STAIRS }),
  'burial-mounds-3': terrainLevel(MOUNDS_D3, 'Burial Mounds · Deepest Mounds', 'wall', 'wall'),
  highlands: terrainLevel(HIGHLANDS, 'The Highlands', 'wall', 'wall', { exitDoor: MOUNTAINS_PASS }),
  mountains: terrainLevel(MOUNTAINS, 'The Mountains', 'wall', 'wall', { exitDoor: NORTH_COAST_PASS }),
  'north-coast': terrainLevel(NORTH_COAST, 'The Pict North Coast', 'wall', 'wall'),
  'pict-village': terrainLevel(PICT_VILLAGE, 'The Pict Village', 'wall', 'wall'),
  alexandria: terrainLevel(ALEXANDRIA, 'Alexandria', 'wall', 'wall',
    { arrivalDoors: { 0: ALEXANDRIA_SHIP, 4: ALEXANDRIA_CARTHAGE_SHIP } }),
  carthage: terrainLevel(CARTHAGE, 'North Africa · Carthage', 'wall', 'wall',
    { arrivalDoors: { 0: CARTHAGE_SHIP } }),
  desert: terrainLevel(DESERT, 'Egyptian Desert', 'wall',
    'wall'),
  pyramids: terrainLevel(PYRAMIDS, 'Pyramids of Giza', 'wall', 'wall',
    { exitDoor: PYRAMID_ENTRANCE }),
  'pyramid-d1': terrainLevel(PYRAMID_D1, 'Pyramid D1 · Sandstone Halls',
    'wall', 'wall', { exitDoor: TOMB_STAIRS }),
  'pyramid-d2': terrainLevel(PYRAMID_D2, 'Pyramid D2 · Tomb Chambers',
    'wall', 'wall', { exitDoor: BURIAL_STAIRS }),
  'pyramid-d3': terrainLevel(PYRAMID_D3, 'Pyramid D3 · Burial Depths',
    'wall', 'wall'),
  caesarea: terrainLevel(CAESAREA, 'Caesarea Maritima', 'wall', 'wall'),
  'judaean-hills': terrainLevel(JUDAEAN_HILLS, 'The Judaean Hills',
    'wall', 'wall'),
  hierosolyma: terrainLevel(HIEROSOLYMA, 'Hierosolyma',
    'wall', 'wall',
    { exitDoor: PRAETORIUM_GATE }),
  'praetorium-prison-1': terrainLevel(PRISON_UPPER, 'Prison of the Praetorium · Cells',
    'wall', 'wall', { exitDoor: PRISON_STAIRS }),
  'praetorium-prison-2': terrainLevel(PRISON_LOWER, 'Prison of the Praetorium · Cisterns',
    'wall', 'wall'),
  wilderness: terrainLevel(WILDERNESS, 'The Wilderness of Judaea',
    'wall', 'wall', { exitDoor: MASADA_ENTRANCE }),
  'masada-1': terrainLevel(MASADA_UPPER, 'Masada · Upper Ruins',
    'wall', 'wall', { exitDoor: MASADA_STAIRS }),
  'masada-2': terrainLevel(MASADA_LOWER, 'Masada · Lower Ruins',
    'wall', 'wall'),
  'slave-ship': terrainLevel(SLAVE_SHIP, 'Hold of the Slave Ship', 'wall', 'wall', { exitDoor: SHIP_HATCH }),
  'emerita-arena': terrainLevel(EMERITA_ARENA, 'Amphitheatre of Augusta Emerita',
    'wall', 'wall', { exitDoor: ARENA_CELLS_DOOR }),
  'arena-cells-1': terrainLevel(ARENA_CELLS_UPPER, 'Arena Cells · Upper Chambers',
    'wall', 'wall', { exitDoor: ARENA_CELL_STAIRS }),
  'arena-cells-2': terrainLevel(ARENA_CELLS_LOWER, 'Arena Cells · Lower Passage',
    'wall', 'wall', { exitDoor: ARENA_DRAIN }),
  emerita: terrainLevel(EMERITA, 'Augusta Emerita',
    'wall', 'wall'),
  'iter-emerita': terrainLevel(ITER_EMERITA, 'Iter ab Emerita Asturicam',
    'wall', 'wall'),
  pyrenaei: terrainLevel(PYRENAEI, 'Pyrenaei Montes',
    'wall', 'wall'),
  treverorum: terrainLevel(TREVERORUM, 'Augusta Treverorum',
    'wall', 'wall'),
  'limes-rhine': terrainLevel(LIMES_RHINE, 'The Rhine Crossing',
    'wall', 'wall'),
  'silva-hercynia': terrainLevel(SILVA_HERCYNIA, 'Silva Hercynia',
    'wall', 'wall'),
  teutoburg: terrainLevel(TEUTOBURG, 'Saltus Teutoburgiensis',
    'wall', 'wall'),
  hillfort: terrainLevel(HILLFORT, 'Gibuld’s Hillfort', 'wall', 'wall',
    { exitDoor: HILLFORT_ENTRANCE }),
  'hillfort-pits-1': terrainLevel(HILLFORT_PITS_UPPER, 'Hillfort Pits · Upper Galleries',
    'wall', 'wall', { exitDoor: PITS_STAIRS }),
  'hillfort-pits-2': terrainLevel(HILLFORT_PITS_LOWER, 'Hillfort Pits · Lower Chambers',
    'wall', 'wall'),
  villa: terrainLevel(VILLA, 'The Family Villa', 'wall', 'wall'),
  'sibyl-cave-1': terrainLevel(SIBYL_UPPER, 'Cave of the Sibyl · Upper Galleries', 'wall', 'wall',
    { exitDoor: SIBYL_DESCENT }),
  'sibyl-cave-2': terrainLevel(SIBYL_LOWER, 'Cave of the Sibyl · Lower Galleries', 'wall', 'wall'),
  fabrica: terrainLevel([FABRICA], 'Imperial Fabrica', 'wall', 'wall'),
  'mine-1': terrainLevel(MINE_UPPER, 'Hercynian Mine · Upper Workings', 'wall', 'wall',
    { exitDoor: MINE_DESCENT }),
  'mine-2': terrainLevel(MINE_LOWER, 'Hercynian Mine · Lower Workings', 'wall', 'wall'),
};

// Keep legacy named arrivals and place new gate arrivals on the approach side.
for (const [id, rooms] of [
  ['pyrenaei', PYRENAEI], ['limes-rhine', LIMES_RHINE], ['teutoburg', TEUTOBURG],
  ['alexandria', ALEXANDRIA], ['emerita', EMERITA],
  ['treverorum', TREVERORUM], ['desert', DESERT], ['caesarea', CAESAREA],
  ['judaean-hills', JUDAEAN_HILLS], ['hierosolyma', HIEROSOLYMA],
  ['iter-emerita', ITER_EMERITA], ['silva-hercynia', SILVA_HERCYNIA],
]) {
  LEVELS[id].entries.east = { screen: rooms.length - 1, ...rooms.at(-1).respawn.right };
}

LEVELS['britain-coast'].entries.east = { screen: 4, ...BRITAIN_COAST[4].respawn.right };
LEVELS['hadrians-wall'].entries[COAST_GATE.id] = {
  screen: 0, ...besideDoor(HADRIANS_WALL[0], COAST_GATE, COAST_GATE.x + 1),
};
LEVELS['pict-lands'].entries[PICT_WALL_RETURN.id] = {
  screen: 0, ...besideDoor(PICT_LANDS[0], PICT_WALL_RETURN, PICT_WALL_RETURN.x + 1),
};
LEVELS['burial-mounds-1'].entries[MOUNDS_HEATH_RETURN.id] = {
  screen: 0, ...besideDoor(MOUNDS_D1[0], MOUNDS_HEATH_RETURN, MOUNDS_HEATH_RETURN.x + 1),
};
for (const [level, room, door] of [
  ['burial-mounds-2', MOUNDS_D2[0], MOUNDS_D2_RETURN],
  ['burial-mounds-3', MOUNDS_D3[0], MOUNDS_D3_RETURN],
]) {
  LEVELS[level].entries[door.id] = { screen: 0, ...besideDoor(room, door, door.x + 1) };
}
for (const [level, rooms, door] of [
  ['pict-lands', PICT_LANDS], ['highlands', HIGHLANDS, PICT_RETURN],
  ['mountains', MOUNTAINS, HIGHLANDS_RETURN], ['north-coast', NORTH_COAST, MOUNTAINS_RETURN],
]) {
  if (door) LEVELS[level].entries[door.id] = { screen: 0, ...besideDoor(rooms[0], door, door.x + 1) };
  if (level !== 'north-coast') LEVELS[level].entries.east = { screen: rooms.length - 1, ...rooms.at(-1).respawn.right };
}
LEVELS.villa.entries.homecoming = { screen: 0, ...VILLA[0].flag, facing: 'right' };
LEVELS['slave-ship'].entries.hold = { screen: 0, ...SLAVE_SHIP[0].flag, facing: 'right' };
LEVELS['praetorium-prison-1'].entries.cell = { screen: 0, ...PRISON_UPPER[0].flag, facing: 'right' };
LEVELS.caesarea.entries['chapter-end'] = { screen: 0, ...CAESAREA[0].flag, facing: 'right' };
for (const [level, index, door] of [
  ['pict-lands', 3, MOUNDS_ENTRANCE], ['north-coast', 3, VILLAGE_ROAD],
  ['treverorum', 0, FABRICA_GATE], ['silva-hercynia', 1, MINE_ROAD],
]) {
  const room = SCREENS.find(sc => sc.id === LEVELS[level].screens[index]);
  LEVELS[level].entries[door.id] = { screen: index, ...besideDoor(room, door, door.x) };
}
LEVELS['pict-village'].entries.west = { screen: 0, x: 328, y: 456, facing: 'right' };
LEVELS['pict-village'].entries[VILLAGE_COAST_RETURN.id] = LEVELS['pict-village'].entries.west;

export const PORTS = Object.fromEntries([
  ['docks', 1, DOCKS_2, 651, 338, 'Port of Ostia', 'ostia-alexandria-rumor'],
  ['alexandria', 0, ALEXANDRIA[0], 481, 477, 'Alexandria', 'alexandria-gaul-trail'],
  ['carthage', 0, CARTHAGE[0], 550, 354, 'Carthage', 'carthage-britain-passage'],
  ['gaul-coast', 4, GAUL_COAST[4], 748, 441, 'Coast of Gaul', 'gaul-general-passage'],
  ['britain-coast', 0, BRITAIN_COAST[0], 68, 452, 'Coast of Britain', 'britain-captives-north'],
  ['north-coast', 4, NORTH_COAST[4], 787, 451, 'Pict North Coast'],
  ['caesarea', 0, CAESAREA[0], 304, CAESAREA_FLOOR, 'Caesarea Maritima', 'caesarea-arrival', 'caesarea-passage'],
].map(([level, index, room, x, y, name, discoveryClue, requires]) => {
  const marker = { ...roadSign('coastal-travel', x, y, 'Book coastal passage'), port: level };
  room.port = marker;
  LEVELS[level].entries['coastal-travel'] = { screen: index, ...besideDoor(room, marker, x) };
  return [level, { level, entry: 'coastal-travel', name, discoveryClue, requires }];
}));

export const START = { level: 'rome', entry: 'start' };
export const screenAt = (level, index) => SCREENS.find(sc => sc.id === level.screens[index]);
