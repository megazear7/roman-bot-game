import { listenForShortcuts } from '/dev/shortcuts.js';

const frame = window.frameElement;
if (frame) {
  const notify = (name, detail) => frame.dispatchEvent(new CustomEvent(name, { detail }));
  listenForShortcuts(command => notify('game-shortcut', command));
  try {
    const { getLocalPlaytest } = await import('./js/main.js?local-playtest');
    const runtime = await getLocalPlaytest();
    if (runtime) notify('game-ready', runtime);
  } catch (error) {
    notify('game-ready', { error });
  }
}
