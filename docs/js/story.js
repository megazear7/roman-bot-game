import { SCREENS } from './screens.js';

const storiesById = new Map(SCREENS.flatMap(screen => [
  screen.introStory,
  ...(screen.stories ?? []),
  ...(screen.items ?? []).map(item => item.story),
]).filter(Boolean).map(story => [story.id, story]));

export function journalEntries(storiesSeen) {
  // Saves already store IDs in their first-opened order, including older slots.
  return [...storiesSeen].map(id => storiesById.get(id)).filter(Boolean);
}

export function createStoryDialog({ ready, pause, resume, dismiss, reopen, reducedMotion }) {
  const root = document.getElementById('story');
  const panel = document.getElementById('story-panel');
  const heading = document.getElementById('story-heading');
  const body = document.getElementById('story-text');
  const next = document.getElementById('story-next');
  const skip = document.getElementById('story-skip');
  const reopenButton = document.getElementById('story-reopen');
  let opening;
  let closing = false;

  function animate(el, frames, duration, easing) {
    if (reducedMotion.matches || !el.animate) return Promise.resolve();
    return el.animate(frames, { duration, easing }).finished.catch(() => {});
  }

  function show({ title, text }, canSkip) {
    heading.textContent = title;
    body.textContent = text;
    panel.scrollTop = 0;
    skip.hidden = !canSkip;
    root.hidden = false;
    pause();
    heading.focus({ preventScroll: true });
    opening = Promise.all([
      animate(root, [{ opacity: 0 }, { opacity: 1 }], 230, 'ease-out'),
      animate(panel, [{ transform: 'translateY(14px) scale(.96)' }, { transform: 'none' }], 230, 'ease-out'),
    ]);
  }

  async function close(skipping = false) {
    if (closing || root.hidden || !ready()) return;
    closing = true;
    await opening;
    await Promise.all([
      animate(root, [{ opacity: 1 }, { opacity: 0 }], 190, 'ease-in'),
      animate(panel, [{ transform: 'none' }, { transform: 'translateY(10px) scale(.97)' }], 190, 'ease-in'),
    ]);
    dismiss(skipping);
    root.hidden = true;
    closing = false;
    resume();
  }

  next.addEventListener('click', () => close());
  skip.addEventListener('click', () => close(true));
  reopenButton.addEventListener('click', () => {
    if (reopenButton.hidden || !root.hidden || !ready()) return;
    const story = reopen();
    if (story) show(story, false);
  });
  addEventListener('keydown', event => {
    if (root.hidden) return;
    event.stopImmediatePropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      const buttons = skip.hidden ? [next] : [next, skip];
      const index = buttons.indexOf(document.activeElement);
      const nextIndex = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
      buttons[nextIndex].focus();
    } else if (event.key === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) close(document.activeElement === skip);
    }
  }, true);

  return {
    show,
    isOpen: () => !root.hidden,
    syncReopen(available) {
      if (reopenButton.hidden !== !available) reopenButton.hidden = !available;
    },
  };
}
