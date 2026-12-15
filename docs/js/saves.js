export const SAVE_KEY = 'romanBot.saves.v1';

export const ADJECTIVES = [
  'Imperial', 'Gilded', 'Valiant', 'August', 'Triumphal', 'Laureled',
  'Consular', 'Praetorian', 'Patrician', 'Plebeian', 'Vestalian', 'Palatine',
  'Capitoline', 'Aventine', 'Tiberine', 'Sabine', 'Etruscan', 'Latian',
  'Tuscan', 'Hadrianic', 'Flavian', 'Antonine', 'Aurelian', 'Claudian',
  'Julian', 'Trajanic', 'Roman', 'Italic', 'Apollonian', 'Jovian',
  'Martial', 'Minervan', 'Neptunian', 'Dianic', 'Vulcanian', 'Saturnian',
  'Bronzed', 'Marbled', 'Mosaic', 'Crimson', 'Ivory', 'Tessellated',
  'Olive', 'Sacred', 'Stoic', 'Steadfast', 'Victorious', 'Crowned',
];

export const NOUNS = [
  'Legion', 'Aqueduct', 'Centurion', 'Gladius', 'Scutum', 'Pilum',
  'Denarius', 'Sestertius', 'Aureus', 'Forum', 'Basilica', 'Curia',
  'Temple', 'Portico', 'Colonnade', 'Obelisk', 'Villa', 'Atrium',
  'Fresco', 'Amphora', 'Bireme', 'Trireme', 'Galley', 'Harbor',
  'Tribune', 'Consul', 'Praetor', 'Quaestor', 'Senator', 'Vestal',
  'Gladiator', 'Charioteer', 'Augur', 'Lictor', 'Standard', 'Eagle',
  'Laurel', 'Wreath', 'Toga', 'Fasces', 'Cohort', 'Rampart',
  'Milestone', 'Causeway', 'Arch', 'Circus', 'Bathhouse', 'Triclinium',
];

export function pickSaveName(taken, random = Math.random) {
  const count = ADJECTIVES.length * NOUNS.length;
  const start = Math.floor(random() * count);
  const used = new Set(taken);
  for (let offset = 0; offset < count; offset++) {
    const i = (start + offset) % count;
    const name = `${ADJECTIVES[Math.floor(i / NOUNS.length)]} ${NOUNS[i % NOUNS.length]}`;
    if (!used.has(name)) return name;
  }
  return null;
}

export function createSaveStore(storage) {
  let persistent = true;
  let data = { nextId: 1, migrated: false, slots: [] };

  function read() {
    if (persistent) {
      try {
        const raw = storage.getItem(SAVE_KEY);
        if (raw === null) {
          data = { nextId: 1, migrated: false, slots: [] };
        } else {
          const saved = JSON.parse(raw);
          if (!Number.isSafeInteger(saved?.nextId) || saved.nextId < 1 ||
              !Array.isArray(saved.slots) || saved.slots.some(slot =>
                !Number.isSafeInteger(slot?.id) || slot.id < 1 || slot.id >= saved.nextId ||
                typeof slot.name !== 'string' || !slot.progress || typeof slot.progress !== 'object')) {
            throw new Error('Invalid save data');
          }
          data = saved;
        }
      } catch { persistent = false; }
    }
    return data;
  }

  function write(next) {
    if (persistent) {
      try { storage.setItem(SAVE_KEY, JSON.stringify(next)); }
      catch { persistent = false; }
    }
    data = next;
  }

  function add(current, progress) {
    const name = pickSaveName(current.slots.map(slot => slot.name));
    if (!name) return null;
    const slot = { id: current.nextId, name, progress: structuredClone(progress) };
    write({ ...current, nextId: slot.id + 1, slots: [slot, ...current.slots] });
    return slot.id;
  }

  return {
    get persistent() { return persistent; },
    list: () => structuredClone(read().slots),
    load: id => structuredClone(read().slots.find(slot => slot.id === id)),
    create: progress => add(read(), progress),
    update(id, progress) {
      const current = read();
      const existing = current.slots.find(slot => slot.id === id);
      if (!existing) return false;
      const slot = { ...existing, progress: structuredClone(progress) };
      write({ ...current, slots: [slot, ...current.slots.filter(item => item.id !== id)] });
      return true;
    },
    remove(id) {
      const current = read();
      const slots = current.slots.filter(slot => slot.id !== id);
      if (slots.length === current.slots.length) return false;
      write({ ...current, slots });
      return true;
    },
    migrate(progress) {
      const current = read();
      if (current.migrated) return;
      const next = { ...current, migrated: true };
      if (progress.checkpoint || progress.collectedHearts.length) add(next, progress);
      else write(next);
    },
  };
}
