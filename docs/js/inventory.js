import { ITEMS } from './items.js';

export function createInventoryDialog({ canOpen, items, pause, resume, reducedMotion }) {
  const root = document.getElementById('inventory');
  const panel = document.getElementById('inventory-panel');
  const heading = document.getElementById('inventory-heading');
  const list = document.getElementById('inventory-items');
  const empty = document.getElementById('inventory-empty');
  const done = document.getElementById('inventory-close');
  let opening;
  let closing = false;

  function animate(opening) {
    if (reducedMotion.matches || !panel.animate) return Promise.resolve();
    const fade = [{ opacity: 0 }, { opacity: 1 }];
    const lift = [{ transform: 'translateY(14px) scale(.96)' }, { transform: 'none' }];
    const options = { duration: opening ? 230 : 190, easing: opening ? 'ease-out' : 'ease-in' };
    return Promise.all([
      root.animate(opening ? fade : fade.reverse(), options).finished.catch(() => {}),
      panel.animate(opening ? lift : lift.reverse(), options).finished.catch(() => {}),
    ]);
  }

  function open() {
    if (!root.hidden || !canOpen()) return false;
    list.replaceChildren();
    for (const id of items()) {
      if (!Object.hasOwn(ITEMS, id)) continue;
      const item = ITEMS[id];
      const row = document.createElement('li');
      const icon = document.createElement('canvas');
      icon.width = icon.height = 72;
      icon.setAttribute('aria-hidden', 'true');
      item.draw(icon.getContext('2d'), 36, 36, 64);
      const details = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = item.name;
      const description = document.createElement('p');
      description.textContent = item.description;
      details.append(name, description);
      row.append(icon, details);
      list.append(row);
    }
    list.hidden = !list.childElementCount;
    empty.hidden = !list.hidden;
    root.hidden = false;
    pause();
    panel.scrollTop = 0;
    heading.focus({ preventScroll: true });
    opening = animate(true);
    return true;
  }

  async function close() {
    if (root.hidden || closing) return;
    closing = true;
    await opening;
    await animate(false);
    root.hidden = true;
    closing = false;
    resume();
  }

  done.addEventListener('click', close);
  addEventListener('keydown', event => {
    const shortcut = event.code === 'KeyI' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (root.hidden) {
      if (!shortcut || event.repeat || !open()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    event.stopImmediatePropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      done.focus();
    } else if (shortcut || event.key === 'Escape' || event.key === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) close();
    }
  }, true);

  return { open, isOpen: () => !root.hidden };
}
