import { LEVELS } from './screens.js';

export function createMenu({ saves, actions }) {
  const root = document.getElementById('menu');
  const panel = document.getElementById('menu-panel');
  const heading = document.getElementById('menu-heading');
  const content = document.getElementById('menu-content');
  const status = document.getElementById('menu-status');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let mode = 'main';
  let page = 'home';
  let confirmation = null;
  let journalSelection = null;
  let busy = false;

  function notice(message = '') {
    status.textContent = [message, !saves.persistent && 'Device storage is unavailable. Changes last for this session.']
      .filter(Boolean).join(' ');
    status.hidden = !status.textContent;
  }

  function button(label, action, { primary, quiet, danger, disabled, ariaLabel } = {}) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.className = primary ? 'primary' : danger ? 'danger' : quiet ? 'quiet' : '';
    el.disabled = !!disabled;
    if (ariaLabel) el.setAttribute('aria-label', ariaLabel);
    el.addEventListener('click', () => { if (!busy) action(); });
    return el;
  }

  function text(tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    return el;
  }

  function group(className, ...children) {
    const el = document.createElement('div');
    el.className = className;
    el.append(...children);
    return el;
  }

  function load(slot) {
    launch(() => actions.load(slot.id), 'Loading saved game…');
  }

  function render() {
    root.dataset.mode = mode;
    root.dataset.page = page;
    content.replaceChildren();
    let focus = heading;
    let scrollTop = 0;
    if (page === 'home') {
      const testing = actions.testing?.();
      const latest = !testing && saves.list()[0];
      const main = mode === 'main';
      heading.textContent = main ? 'Last Legionary' : testing ? 'Playtest' : 'Game Menu';
      const newGame = button(main ? 'New Game' : 'Start a New Game',
        () => launch(actions.newGame), { primary: main && !latest });
      const loadGame = button('Load Game', () => change('saves'), { disabled: main && !latest });
      const settings = button('Settings', () => change('settings'));
      const buttons = testing ? [
        button('Resume', close, { primary: true }),
        ...(actions.externalPlaytest ? [] : [
          button('Choose scenario', () => close(actions.choose)),
          button('Reset scenario', () => close(actions.reset)),
          button('Exit playtest', () => close(actions.exit), { danger: true }),
        ]),
      ] : main
        ? [latest && button('Continue', () => load(latest), { primary: true }), newGame, loadGame, settings].filter(Boolean)
        : [button('Resume', close, { primary: true }), newGame, loadGame,
            button('Main Menu', () => change('home', () => {
              actions.main();
              mode = 'main';
            }))];
      const journal = !main && button('Journal', () => change('journal'));
      const abilities = !main && button('Abilities', () => change('abilities'));
      if (!main) {
        for (const rome of [false, true]) {
          const offer = actions.checkpoint?.(rome);
          buttons.push(button(rome ? 'Return to Rome' : 'Return to Checkpoint', () => change('recall', () => {
            confirmation = offer;
          }), { disabled: !offer }));
        }
        const { score, coins } = actions.stats();
        const stats = document.createElement('dl');
        stats.className = 'menu-score';
        stats.append(group('menu-score-stat', text('dt', 'Score'), text('dd', score)),
          group('menu-score-stat', text('dt', 'Coins'), text('dd', coins)));
        content.append(stats);
      }
      content.append(group('menu-actions', ...buttons));
      if (!main) content.append(group('menu-footer', journal, abilities, ...(testing ? [] : [settings])));
    } else if (page === 'recall') {
      const { level, entry, cost, rome } = confirmation;
      heading.textContent = rome ? 'Return to Rome?' : 'Return to Checkpoint?';
      const price = cost === 1 ? '1 coin' : `${cost} coins`;
      content.append(text('p', rome ? 'Spend all your coins and reset your checkpoint to the start of Rome?' :
        `Return to ${level.name}, screen ${entry.screen + 1}? This costs one third of your coins, rounded down.`),
        group('menu-footer', button('Cancel', () => change('home'), { quiet: true }),
          button(`Return for ${price}`, () => launch(() => actions.recall(confirmation), 'Loading destination…'),
            { primary: true })));
    } else if (page === 'settings') {
      heading.textContent = 'Settings';
      content.append(group('menu-actions', button('Sound', () => change('sound')),
        button('Controls', () => change('help'))),
        group('menu-footer', button('Back', () => change('home'), { quiet: true })));
    } else if (page === 'sound') {
      heading.textContent = 'Sound';
      const label = text('label', 'Volume');
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.id = label.htmlFor = 'sound-volume';
      slider.min = '0';
      slider.max = '100';
      slider.step = '1';
      slider.value = String(Math.round(actions.volume() * 100));
      const value = text('output', '');
      const showVolume = () => {
        value.textContent = `${slider.value}%`;
        slider.setAttribute('aria-valuetext', value.textContent);
      };
      showVolume();
      slider.addEventListener('input', () => {
        actions.setVolume(Number(slider.value) / 100);
        showVolume();
      });
      content.append(group('sound-level', label, value, slider),
        group('menu-footer', button('Back', () => change('settings'), { quiet: true })));
    } else if (page === 'abilities') {
      heading.textContent = 'Abilities';
      const list = group('ability-list');
      const abilities = actions.abilities();
      const showShortcuts = !navigator.maxTouchPoints && matchMedia('(pointer: fine)').matches &&
        !matchMedia('(any-pointer: coarse)').matches;
      const choices = [];
      const syncChoices = () => {
        const equipped = actions.abilities();
        for (const { id, name, slot, control } of choices) {
          const selected = equipped.some(ability => ability.id === id && ability.slot === slot);
          control.setAttribute('aria-pressed', String(selected));
          control.setAttribute('aria-label', `${selected ? 'Unequip' : 'Equip'} ${name} in slot ${slot + 1}`);
        }
      };
      for (const { id, name, description, recharge, icon } of abilities) {
        const image = document.createElement('img');
        image.src = icon.src;
        image.alt = '';
        const buttons = ['Q', 'R'].map((key, slot) => {
          const hint = showShortcuts ? ` · ${key}` : '';
          const control = button(`Slot ${slot + 1}${hint}`, () => {
            const selected = actions.abilities().some(ability => ability.id === id && ability.slot === slot);
            if (actions.slotAbility(selected ? null : id, slot)) syncChoices();
          });
          choices.push({ id, name, slot, control });
          return control;
        });
        list.append(group('ability-row', image, group('ability-details', text('strong', name),
          text('small', `${description} ${recharge}s recharge.`)), group('ability-choices', ...buttons)));
      }
      syncChoices();
      content.append(abilities.length ? text('p', 'Choose a slot for each ability. Select it again to clear it. Moving an ability swaps the slots.') :
        text('p', 'No abilities learned yet.'), list,
        group('menu-footer', button('Back', () => change('home'), { quiet: true })));
    } else if (page === 'journal') {
      heading.textContent = 'Journal';
      const list = document.createElement('ol');
      list.className = 'journal-list';
      list.setAttribute('role', 'list');
      for (const story of actions.journal()) {
        const row = document.createElement('li');
        const entry = button(story.title, () => {
          journalSelection = { story, scrollTop: panel.scrollTop };
          change('parchment');
        });
        if (story.id === journalSelection?.story.id) {
          focus = entry;
          scrollTop = journalSelection.scrollTop;
        }
        row.append(entry);
        list.append(row);
      }
      journalSelection = null;
      content.append(group('menu-footer', button('Back', () => change('home'), { quiet: true })),
        list.childElementCount ? list : text('p', 'No story clues found yet.'));
    } else if (page === 'parchment') {
      const { story } = journalSelection;
      heading.textContent = story.title;
      const parchment = text('p', story.text);
      parchment.className = 'story-text';
      content.append(parchment, group('menu-footer',
        ...(story.beats || story.illustration
          ? [button('Replay cinematic', () => close(() => actions.replay(story)))] : []),
        button('Back to Journal', () => change('journal'), { primary: true })));
    } else if (page === 'saves') {
      heading.textContent = 'Saved Games';
      const rows = saves.list().map(slot => {
        const details = slot.progress.location ?? slot.progress.checkpoint;
        const region = LEVELS[details?.level]?.name ?? 'Rome';
        const coins = slot.progress.coinCount ?? slot.progress.collectedCoins?.length ?? 0;
        const play = button(slot.name, () => load(slot), { ariaLabel: `Load ${slot.name}` });
        play.append(text('small', `${region} · ${coins} ${coins === 1 ? 'coin' : 'coins'}`));
        return group('save-row', play,
          button('Delete', () => change('confirm', () => { confirmation = slot; }),
            { danger: true, ariaLabel: `Delete ${slot.name}` }));
      });
      content.append(rows.length ? group('save-list', ...rows) : text('p', 'No saved games yet.'),
        group('menu-footer', button('Back', () => change('home'), { quiet: true })));
    } else if (page === 'confirm') {
      heading.textContent = 'Delete Save?';
      const active = confirmation.id === actions.activeId();
      content.append(text('p', `Delete ${confirmation.name} permanently?`));
      if (active) content.append(text('p', 'This will end the current game and return you to the main menu.'));
      content.append(group('menu-footer',
        button('Cancel', () => change('saves'), { primary: true }),
        button('Delete Save', () => change('saves', () => {
          saves.remove(confirmation.id);
          if (active) {
            actions.main();
            mode = 'main';
            page = 'home';
          }
        }), { danger: true })));
    } else {
      heading.textContent = 'Controls';
      content.append(
        text('p', 'On touch, drag the stick to move, pull it up to jump, and tap the playfield to slash.'),
        text('p', 'On keyboard, use A/D or ←/→ to move, W/↑/Space to jump, J/V to slash, I for inventory, and Escape for the menu.'),
        text('p', 'Hold a slotted ability button until the ring fills. Choose your slots in Menu → Abilities.'),
        text('p', 'At doors and flags, hold the target, its ring, or the right half of the playfield. On keyboard, hold E, S or ↓.'),
        group('menu-footer', button('Back', () => change('settings'), { quiet: true })));
    }
    notice();
    focus.focus({ preventScroll: true });
    panel.scrollTop = scrollTop;
  }

  function animate(el, frames, duration) {
    if (reducedMotion.matches || !el.animate) return Promise.resolve();
    return el.animate(frames, { duration, easing: 'ease-out' }).finished.catch(() => {});
  }

  // Keep the overlay modal until its last closing frame.
  async function close(afterClose = actions.resume) {
    if (busy) return;
    busy = true;
    await Promise.all([
      animate(root, [{ opacity: 1 }, { opacity: 0 }], 180),
      animate(panel, [{ transform: 'none' }, { transform: 'translateY(10px) scale(.98)' }], 180),
    ]);
    root.hidden = true;
    afterClose();
    busy = false;
  }

  async function launch(action, message) {
    busy = true;
    if (message) notice(message);
    let error;
    try { error = await action(); }
    catch (err) {
      console.error(err);
      error = 'Could not open this game. Please try again.';
    }
    busy = false;
    if (error) notice(error);
    else await close();
  }

  async function change(next, beforeRender) {
    busy = true;
    const abilityPage = page === 'abilities' || next === 'abilities';
    const fade = (from, to) => panel.animate?.([{ opacity: from }, { opacity: to }],
      { duration: 100, easing: 'ease-out' }).finished.catch(() => {});
    const fadeOnly = abilityPage && reducedMotion.matches;
    await (fadeOnly ? fade(1, 0) : animate(panel, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(6px)' }], 110));
    page = next;
    beforeRender?.();
    render();
    await (fadeOnly ? fade(0, 1) : enterPanel());
    busy = false;
  }

  function enterPanel() {
    return animate(panel, [{ opacity: 0, transform: 'translateY(14px) scale(.98)' },
      { opacity: 1, transform: 'none' }], 230);
  }

  async function openPause() {
    if (!root.hidden || busy) return;
    actions.pause();
    mode = 'pause';
    page = 'home';
    busy = true;
    root.hidden = false;
    render();
    await Promise.all([animate(root, [{ opacity: 0 }, { opacity: 1 }], 180), enterPanel()]);
    busy = false;
  }

  addEventListener('keydown', event => {
    if (event.key === 'Escape' && actions.ready()) {
      event.preventDefault();
      if (event.repeat || busy) return;
      if (root.hidden) openPause();
      else if (page === 'confirm') change('saves');
      else if (page === 'parchment') change('journal');
      else if (page === 'sound' || page === 'help') change('settings');
      else if (page !== 'home') change('home');
      else if (mode === 'pause') close();
    } else if (!root.hidden && event.key === 'Tab') {
      const buttons = [...content.querySelectorAll('button:not([disabled]), input:not([disabled])')];
      const index = buttons.indexOf(document.activeElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === buttons.length - 1)) {
        event.preventDefault();
        (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
      }
    }
  });

  return {
    openPause,
    async showMain() {
      busy = true;
      render();
      await enterPanel();
      busy = false;
    },
  };
}
