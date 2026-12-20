// Ordered walk through the story graph. Stops snapshot the state *before*
// an action. Journal prose, rewards, coordinates and gates belong to the map.
import { LEVELS, SCREENS, screenAt } from './screens.js';
import { ABILITIES } from './items.js';
import { beginIntro, createGame, reopenStory, restoreProgress } from './game.js';
import { canStand } from './world.js';

export const highlights = [
  'pyramid-d1-4', 'judaean-hills-3', 'pyramids-3', 'praetorium-prison-2-2',
  'hillfort-3', 'caesarea-3', 'dungeon-5', 'desert-3', 'slave-ship-2', 'silva-hercynia-4',
];

export const rooms = new Map(Object.values(LEVELS).flatMap(level =>
  level.screens.map((id, index) => [id, { level, index, screen: screenAt(level, index) }])));
const stories = new Map();
for (const screen of SCREENS) {
  for (const story of [screen.introStory, ...screen.stories ?? [], ...screen.items?.map(i => i.story) ?? []]) {
    if (story && !stories.has(story.id)) stories.set(story.id, { story, room: screen.id });
  }
}
for (const { story } of Object.values(ABILITIES)) {
  if (!stories.has(story.id)) stories.set(story.id, { story, room: 'alexandria-2' });
}

function itinerary() {
  const stops = [];
  const seen = new Set(), routes = new Set(), inventory = new Set(), collected = new Set();
  const abilities = new Set(), ports = new Set();
  let checkpoint = null;
  function add(id, options = {}) {
    const { story, room } = stories.get(id) ?? {};
    const { screen, level } = rooms.get(options.room ?? room);
    const target = options.hold === 'coastal-travel' ? screen.port :
      screen.doors.find(d => options.hold ? d.id === options.hold :
        story?.onTalk && [d.story, d.quest?.request, d.quest?.reward].includes(story));
    const pickup = screen.items?.find(item => options.pickup ? item.id === options.pickup : story && item.story === story);
    const hint = options.hint ?? (target ? 'Hold the ring or E. ' + target.label :
      pickup ? 'Collect the item ' + (pickup.x > 768 ? 'on the far right.' : pickup.x > 576 ? 'right of centre.' : 'near the centre.') : 'The scene starts on arrival.');
    const progress = {
      introDone: true, coinCount: 120, storiesSeen: [...seen], checkpoint,
      unlockedRoutes: [...routes], discoveredPorts: [...ports], collectedItems: [...collected],
      inventory: [...inventory], ownedAbilities: [...abilities],
      slottedAbility: [...abilities][0], secondSlottedAbility: [...abilities][1],
    };
    stops.push({ id, title: options.title ?? story.title, screen, level, story, hint, target, pickup,
      position: options.position ?? target, progress });
    if (screen.port) ports.add(screen.port.port);
    if (pickup && !options.alternate) {
      collected.add(pickup.id);
      if (!pickup.story?.awardsAbility) inventory.add(pickup.id);
    }
    if (!story) return;
    seen.add(id);
    if (story.unlocks) routes.add(story.unlocks);
    if (story.discovers) ports.add(story.discovers);
    if (story.consumes) inventory.delete(story.consumes);
    if (story.awards) inventory.add(story.awards);
    if (story.awardsAbility) abilities.add(story.awardsAbility);
    if (story.checkpoint) checkpoint = { level: level.id, screen: screen.id, ...screen.flag };
    if (screen.capture?.story === story) routes.add(screen.capture.completes);
    if (screen.storyTransfer?.after === id) routes.add(screen.storyTransfer.completes);
  }
  function locked(id, title, room, door, hint) {
    add(id, { title, room, position: rooms.get(room).screen.doors.find(d => d.id === door), hint });
  }
  function action(id, title, room, hold, hint) { add(id, { title, room, hold, hint }); }
  function boss(id, hint) {
    const { story } = stories.get(id);
    add(id + '-fight', { title: 'Fight · ' + story.title, room: stories.get(id).room, hint });
    routes.add(story.requires);
    add(id);
  }

  add('rome-intro', { hint: 'Watch or skip the opening. Walk left to pick up your gear.' });
  add('fields-northbound');
  add('ability-ward-learned');
  add('ostia-alexandria-rumor');
  action('egypt', 'Sail to Egypt', 'docks-2', 'egypt-ship');
  add('ability-draught-learned', { hold: 'merchant', hint: 'Hold at the merchant and buy Healing Draught.' });
  add('ability-fleet-foot-learned', { hold: 'merchant', hint: 'Hold at the merchant and buy Fleet Foot.' });
  add('alexandria-gaul-trail');
  add('carthage-britain-passage');
  add('armor', { title: 'Bronze armor', room: 'legion-forge-6', pickup: 'armor' });
  add('alpine-bow', { title: 'Bow & Arrow · Alpine alternative', room: 'alps-heights-6',
    pickup: 'bow-kit', alternate: true, hint: 'Walk right to the bow kit on the west shelf.' });
  add('gaul-captive-trail');
  add('barbed-arrow-found');
  add('gaul-general-passage');
  action('general-offer', 'The general’s offer', 'gaul-coast-5', 'roman-general', 'Hold at the general without the Grail for passage to Ostia.');
  locked('britain-locked', 'Locked trireme', 'gaul-coast-5', 'britain-ship',
    'Check the ship before giving the Grail to the general.');
  add('ability-bow-learned');
  add('holy-grail-found', { hint: 'Jump for the Grail above the east end of the crypt.' });
  add('ability-dash-learned', { hint: 'Cross the final chasm to the glowing helmet under the winged mask.' });
  action('grail-return', 'Hand over the Grail', 'gaul-coast-5', 'roman-general', 'Hold at the general to unlock the trireme.');
  inventory.delete('holy-grail');
  routes.add('britain-passage');
  action('britain', 'Board the trireme', 'gaul-coast-5', 'britain-ship');
  add('britain-captives-north');
  add('find-the-legion-standard');
  add('standard', { title: 'Recover the standard', room: 'hadrians-wall-2', pickup: 'legion-standard' });
  add('ability-standard-learned', { hint: 'Hold at the signifer to return the standard.' });
  add('wall-captives-beyond');
  add('magic-sword-found');
  add('chief-nemesis');
  add('egyptian-armor-found');
  boss('nemesis-defeated', 'Defeat the Northman at the east end of the burial depths.');
  add('chief-opens-village');
  add('wife-beyond-rhine', { position: { x: 630, y: 456 }, hint: 'Walk right to the cage to free your wife.' });
  add('voyage', { title: 'Voyage home', room: 'north-coast-4', position: { x: 883, y: 460 },
    hint: 'Walk right onto the jetty to sail to Ostia.' });
  ports.add('north-coast');
  routes.add('coastal-travel');
  routes.add('family-voyage-arrived');
  add('ostia-family-voyage');
  action('chief-passage', 'The chief’s passage', 'pict-village-1', 'chief');
  locked('forest-locked', 'Locked forest road', 'limes-rhine-3', 'hercynian-road',
    'Check the eastern road before crossing the Pyrenees.');
  add('rhine-deserter');
  action('caesarea-ship', 'Book passage to Caesarea', 'docks-2', 'coastal-travel', 'Hold at the port sign and choose Caesarea Maritima.');
  add('caesarea-arrival');
  add('masada-lorica', { hint: 'Jump for the lorica near the middle of the ruins.' });
  add('zenon-confession');
  add('praetorium-betrayal', { position: stops.at(-1).target });
  add('cistern-escape', { hint: 'Hold at the outlet to escape the cisterns.' });
  add('vandal-capture', { position: stops.at(-1).target });
  add('slave-ship');
  action('hatch', 'Leave the hold', 'slave-ship-3', 'ship-hatch');
  add('emerita-revived-games');
  const arena = 'emerita-arena-1';
  const lanes = rooms.get(arena).screen.enemies.lanes;
  action('wave-one', 'Arena · First gladiator', arena, null, 'Defeat the first gladiator.');
  routes.add(lanes[0].defeatUnlock);
  action('wave-two', 'Arena · The pair', arena, null, 'Defeat both gladiators.');
  for (const lane of lanes.slice(1, 3)) routes.add(lane.defeatUnlock);
  boss('arena-champion-defeated', 'Defeat the champion to earn the rudis.');
  add('emerita-rudis');
  action('arena-stairs', 'Escape the arena', arena, 'arena-stairs');
  action('drain', 'Exit the cells', 'arena-cells-2-3', 'arena-drain');
  add('emerita-cells-escape');
  add('emerita-streets');
  add('iter-emerita-road-north');
  add('pyrenaei-passes');
  add('hispania-complete', { hint: 'Climb to the east watch post.' });
  action('pass', 'Cross into Germania', 'pyrenaei-5', 'treverorum-pass');
  add('treverorum-arrival');
  add('fabrica-iron-request');
  add('limes-rhine-crossing');
  action('forest', 'Leave the Rhine', 'limes-rhine-3', 'hercynian-road');
  add('hercynian-forest');
  add('ore', { title: 'Mine the iron', room: 'mine-2-3', pickup: 'iron-ore' });
  add('fabrica-gilded-lorica', { hint: 'Hold at the smith to give him the ore.' });
  add('teutoburg-marshes');
  add('gibuld-hillfort');
  add('hillfort-pits');
  boss('gibuld-defeated', 'Defeat King Gibuld to free the children.');
  add('children-rescued');
  add('family-reunited');
  action('villa', 'Return to the villa', 'fields-3', 'villa-road');
  add('game-won', { position: { x: 365, y: 456 }, hint: 'Walk right to the supper table to start the finale.' });
  action('after', 'After Finis', 'villa-1', 'countryside-return');
  // Retired chapter-end parchment has no live trigger. Replay only.
  add('judaea-story-continues', { title: 'Archive · The Story Continues', hint: 'Read the retired Chapter I ending from the Journal.' });
  return stops;
}

export const stops = itinerary();

// A map jump uses the chapter state appropriate to the destination. Keep
// local pickups available, and leave gated bosses alive for the encounter.
const before = {
  rome: 'fields-northbound', fields: 'fields-northbound', docks: 'ostia-alexandria-rumor',
  dungeon: 'armor', dungeon2: 'armor', dungeon3: 'armor',
  vault: 'ostia-alexandria-rumor', aqueduct: 'ostia-alexandria-rumor',
  ossuary: 'ability-dash-learned', chasm: 'ability-dash-learned',
  alps: 'armor', 'alps-heights': 'armor', 'armor-cave': 'armor', 'ice-gallery': 'armor', 'legion-forge': 'armor', 'gaul-pass': 'gaul-captive-trail',
  rhine: 'rhine-deserter', 'gaul-coast': 'gaul-general-passage', 'britain-coast': 'britain-captives-north',
  'hadrians-wall': 'find-the-legion-standard', 'pict-lands': 'magic-sword-found',
  highlands: 'chief-nemesis', mountains: 'chief-nemesis', 'north-coast': 'chief-nemesis',
  'pict-village': 'chief-nemesis', alexandria: 'ability-draught-learned', carthage: 'carthage-britain-passage',
  desert: 'egyptian-armor-found', pyramids: 'egyptian-armor-found', caesarea: 'caesarea-arrival',
  'judaean-hills': 'masada-lorica', hierosolyma: 'zenon-confession', wilderness: 'masada-lorica',
  'slave-ship': 'slave-ship', 'emerita-arena': 'emerita-revived-games', emerita: 'emerita-cells-escape',
  'iter-emerita': 'iter-emerita-road-north', pyrenaei: 'pyrenaei-passes', treverorum: 'treverorum-arrival',
  'limes-rhine': 'limes-rhine-crossing', 'silva-hercynia': 'hercynian-forest', teutoburg: 'teutoburg-marshes',
  hillfort: 'gibuld-hillfort', villa: 'game-won', fabrica: 'fabrica-iron-request',
};
for (const [prefix, id] of Object.entries({
  'burial-mounds': 'magic-sword-found', 'pyramid-d': 'egyptian-armor-found', masada: 'masada-lorica',
  'praetorium-prison': 'cistern-escape', 'arena-cells': 'drain', 'hillfort-pits': 'hillfort-pits',
  'sibyl-cave': 'ability-ward-learned', mine: 'ore',
})) {
  for (const level of Object.keys(LEVELS)) if (level.startsWith(prefix)) before[level] = id;
}

export function scenario({ room, stop, side = 'left', card = 0 }) {
  const selected = stops.find(s => s.id === stop);
  const { level, screen, index } = rooms.get(selected?.screen.id ?? room);
  let base = selected;
  if (!selected) {
    let id = before[level.id];
    if (level.id === 'pict-village' && (index > 0 || side === 'right')) id = 'wife-beyond-rhine';
    if (screen.id === 'north-coast-5') id = 'rhine-deserter';
    base = stops.find(s => s.id === id);
  }
  if (card > 0) base = stops.find(s => s.id === 'after');
  const { x, y, facing = 'right' } = selected?.position ?? screen.respawn[side];
  const location = { level: level.id, screen: screen.id, x, y, facing };
  if (!canStand(screen, location)) throw new Error('Unsafe playtest arrival: ' + screen.id);
  const game = createGame({ disposable: true });
  // Reproduce the same initial patrols on reset without seeding the campaign.
  let seed = 28;
  game.spawnRandom = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  restoreProgress(game, { ...base.progress, location, respawn: { x, y, facing } });
  if (game.screen !== screen) throw new Error('Invalid playtest room');
  if (stop === 'rome-intro') beginIntro(game);
  if (stop === 'judaea-story-continues' || card > 0) {
    game.startBeat = Math.max(0, card - 1);
    game.storiesSeen.add(stop);
    reopenStory(game, selected.story);
  }
  return game;
}
