import { listenForShortcuts } from '/dev/shortcuts.js';

const frame = window.frameElement;
if (frame) {
  const notify = (name, detail) => frame.dispatchEvent(new CustomEvent(name, { detail }));
  listenForShortcuts(command => notify('game-shortcut', command));
  try {
    const [{ getLocalPlaytest }, { scenario }] = await Promise.all([
      import('./js/main.js?local-playtest'),
      import('./js/playtest.js'),
    ]);
    const runtime = await getLocalPlaytest();
    // The loader and simulation use screen object identity. Build each run
    // with the game frame's own copies of the campaign modules.
    if (runtime) notify('game-ready', { ...runtime, createScenario: scenario });
  } catch (error) {
    notify('game-ready', { error });
  }
}
