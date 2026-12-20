import { SCREENS } from './screens.js';
import { ABILITIES } from './items.js';

const storiesById = new Map([
  ...Object.values(ABILITIES).map(ability => ability.story),
  ...SCREENS.flatMap(screen => [
    screen.introStory,
    ...(screen.stories ?? []),
    ...(screen.items ?? []).map(item => item.story),
  ]).filter(Boolean),
].map(story => [story.id, story]));

export function journalEntries(storiesSeen) {
  // Saves already store IDs in their first-opened order, including older slots.
  return [...storiesSeen].map(id => storiesById.get(id)).filter(Boolean);
}

export function createStoryDialog({ ready, pause, resume, dismiss, reopen, reread, reducedMotion, illustrate }) {
  const root = document.getElementById('story');
  const panel = document.getElementById('story-panel');
  const heading = document.getElementById('story-heading');
  const body = document.getElementById('story-text');
  const next = document.getElementById('story-next');
  const skip = document.getElementById('story-skip');
  const browse = document.getElementById('story-browse');
  const reopenButton = document.getElementById('story-reopen');
  let opening;
  let closing = false;
  let readings = [];
  let readingIndex = 0;
  let beatIndex = 0;
  let initialSkipLabel;

  function animate(el, frames, duration, easing) {
    if (reducedMotion.matches || !el.animate) return Promise.resolve();
    return el.animate(frames, { duration, easing }).finished.catch(() => {});
  }

  function read() {
    const story = readings[readingIndex];
    const beat = story.beats?.[beatIndex];
    let skipLabel = readingIndex === 0 ? initialSkipLabel : '';
    if (beat && story.skippable) skipLabel = 'Skip scene';
    root.dataset.tutorial = story.id === 'armor' ? 'armor' : '';
    heading.textContent = beat?.title ?? story.title;
    body.textContent = beat?.text ?? story.text;
    illustrate?.(beat?.illustration ?? story.illustration);
    next.textContent = beat && beatIndex === story.beats.length - 1 ? 'Keep playing' : 'Continue';
    skip.hidden = !skipLabel;
    if (skipLabel) skip.textContent = skipLabel;
    panel.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  function show(story, skipLabel = '', archive = [], startBeat = 0) {
    readings = [story, ...archive.filter(entry => entry !== story)];
    readingIndex = 0;
    beatIndex = startBeat;
    initialSkipLabel = skipLabel;
    browse.hidden = readings.length < 2;
    root.hidden = false;
    pause();
    read();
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

  function advance() {
    if (closing || root.hidden || !ready()) return;
    const beats = readings[readingIndex].beats;
    if (!beats || beatIndex + 1 === beats.length) return close();
    beatIndex++;
    read();
    opening = Promise.all([opening, animate(panel, [{ opacity: .35 }, { opacity: 1 }], 190, 'ease-out')]);
  }

  next.addEventListener('click', advance);
  skip.addEventListener('click', () => close(true));
  browse.addEventListener('click', () => {
    if (closing || !ready()) return;
    readingIndex = (readingIndex + 1) % readings.length;
    beatIndex = 0;
    read();
  });
  reopenButton.addEventListener('click', () => {
    if (reopenButton.hidden || !root.hidden || !ready()) return;
    const story = reopen();
    if (story) show(story, '', story.chapter ? reread(story.chapter) : []);
  });
  addEventListener('keydown', event => {
    if (root.hidden) return;
    event.stopImmediatePropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      const buttons = [next, browse, skip].filter(button => !button.hidden);
      const index = buttons.indexOf(document.activeElement);
      const nextIndex = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
      buttons[nextIndex].focus();
    } else if (event.key === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) {
        if (document.activeElement === browse) browse.click();
        else if (document.activeElement === skip) close(true);
        else advance();
      }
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
