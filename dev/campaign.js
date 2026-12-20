import { LEVELS } from '../docs/js/screens.js';
import { rooms, stops } from '../docs/js/playtest.js';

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
