import { LEVELS } from '../docs/js/screens.js';
import { rooms, stops } from '../docs/js/playtest.js';

// Permanent review codes keyed by the existing level IDs. Keep assigned codes
// when editing titles or the review route.
export const levelCodes = Object.freeze({
  rome: 'RR',
  fields: 'IC',
  'sibyl-cave-1': 'SU',
  'sibyl-cave-2': 'SL',
  docks: 'PO',
  vault: 'FL',
  aqueduct: 'SA',
  alexandria: 'AX',
  carthage: 'NA',
  desert: 'ED',
  pyramids: 'PG',
  'pyramid-d1': 'PS',
  'pyramid-d2': 'PT',
  'pyramid-d3': 'PB',
  alps: 'AM',
  'alps-heights': 'AH',
  'armor-cave': 'HL',
  'ice-gallery': 'GI',
  'legion-forge': 'LF',
  'gaul-pass': 'MP',
  'gaul-coast': 'CG',
  dungeon: 'DR',
  dungeon2: 'DC',
  dungeon3: 'AC',
  ossuary: 'OW',
  chasm: 'CD',
  'britain-coast': 'CB',
  'hadrians-wall': 'HW',
  'pict-lands': 'PL',
  'burial-mounds-1': 'BU',
  'burial-mounds-2': 'BL',
  'burial-mounds-3': 'BD',
  highlands: 'HG',
  mountains: 'MT',
  'north-coast': 'PN',
  'pict-village': 'PV',
  rhine: 'RF',
  caesarea: 'CM',
  'judaean-hills': 'JH',
  wilderness: 'WJ',
  'masada-1': 'MU',
  'masada-2': 'ML',
  hierosolyma: 'HI',
  'praetorium-prison-1': 'PC',
  'praetorium-prison-2': 'PI',
  'slave-ship': 'HS',
  'emerita-arena': 'AA',
  'arena-cells-1': 'AU',
  'arena-cells-2': 'AL',
  emerita: 'AE',
  'iter-emerita': 'IA',
  pyrenaei: 'PM',
  treverorum: 'AT',
  fabrica: 'IF',
  'limes-rhine': 'RC',
  'silva-hercynia': 'SH',
  'mine-1': 'HU',
  'mine-2': 'HM',
  teutoburg: 'ST',
  hillfort: 'GH',
  'hillfort-pits-1': 'PU',
  'hillfort-pits-2': 'LP',
  villa: 'FV',
});

// Include optional branches near their point of departure. Egypt is grouped
// into one visit for screen review, even though the story returns there later.
const route = [
  ['Rome, Cumae & Ostia', ['rome', 'fields', 'sibyl-cave-1', 'sibyl-cave-2', 'docks', 'vault', 'aqueduct']],
  ['Egypt & Carthage', ['alexandria', 'carthage', 'desert', 'pyramids', 'pyramid-d1', 'pyramid-d2', 'pyramid-d3']],
  ['The Alps, Gaul & the Grail', ['alps', 'alps-heights', 'armor-cave', 'ice-gallery', 'legion-forge',
    'gaul-pass', 'gaul-coast', 'dungeon', 'dungeon2', 'dungeon3', 'ossuary', 'chasm']],
  ['Britain & the Pict Lands', ['britain-coast', 'hadrians-wall', 'pict-lands',
    'burial-mounds-1', 'burial-mounds-2', 'burial-mounds-3', 'highlands', 'mountains', 'north-coast', 'pict-village']],
  ['Chapter I · Judaea', ['rhine', 'caesarea', 'judaean-hills', 'wilderness', 'masada-1', 'masada-2',
    'hierosolyma', 'praetorium-prison-1', 'praetorium-prison-2']],
  ['Chapter II · Hispania', ['slave-ship', 'emerita-arena', 'arena-cells-1', 'arena-cells-2',
    'emerita', 'iter-emerita', 'pyrenaei']],
  ['Chapter III · Germania', ['treverorum', 'fabrica', 'limes-rhine', 'silva-hercynia', 'mine-1', 'mine-2',
    'teutoburg', 'hillfort', 'hillfort-pits-1', 'hillfort-pits-2']],
  ['Homecoming', ['villa']],
];

export const mapArcs = route.map(([name, ids]) => ({ name, levels: ids.map(id => LEVELS[id]) }));
export const levels = mapArcs.flatMap(arc => arc.levels);
export const screens = levels.flatMap(level => level.screens.map(id => rooms.get(id)));
export const mapArcByLevel = new Map(mapArcs.flatMap(arc => arc.levels.map(level => [level.id, arc.name])));

export const screenCodes = new Map(screens.map(({ level, screen, index }) =>
  [screen.id, levelCodes[level.id] + String(index + 1).padStart(2, '0')]));

export function matchingScreens(arcName, level, query) {
  const term = query.trim().toLowerCase();
  if ([arcName, level.name, level.id, levelCodes[level.id]].join(' ').toLowerCase().includes(term)) {
    return level.screens;
  }
  return level.screens.filter((id, index) =>
    `${id} screen ${index + 1} ${screenCodes.get(id)}`.toLowerCase().includes(term));
}

// Boundaries in the shared story itinerary. Keep its authored sequence,
// including return trips, boss variants, and prompts without a Journal entry.
const storyBoundaries = [
  ['Rome, Cumae & Ostia', 'rome-intro'],
  ['Egypt & Carthage', 'egypt'],
  ['The Alps, Gaul & the Grail', 'armor'],
  ['Britain & the Pict Lands', 'britain'],
  ['Chapter I · Judaea', 'forest-locked'],
  ['Chapter II · Hispania', 'slave-ship'],
  ['Chapter III · Germania', 'treverorum-arrival'],
  ['Homecoming', 'family-reunited'],
  ['Archive', 'judaea-story-continues'],
].map(([name, id]) => ({ name, index: stops.findIndex(stop => stop.id === id) }));

export const storyArcs = storyBoundaries.map(({ name, index }, i) => ({
  name, stops: stops.slice(index, storyBoundaries[i + 1]?.index ?? stops.length),
}));
export const storyArcByStop = new Map(storyArcs.flatMap(arc => arc.stops.map(stop => [stop.id, arc.name])));

export function thumbnail(screen) {
  return new URL(screen.background.poster ?? screen.background.image, new URL('/docs/', import.meta.url)).pathname;
}
