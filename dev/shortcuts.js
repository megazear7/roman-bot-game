export function listenForShortcuts(run) {
  const shortcuts = { BracketLeft: 'prev-screen', BracketRight: 'next-screen', KeyP: 'pause' };
  window.addEventListener('keydown', event => {
    const command = shortcuts[event.code];
    if (!command || event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || event.isComposing ||
        event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (run(command) === false) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
