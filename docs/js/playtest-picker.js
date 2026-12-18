import { animateDialog, resetAnimations } from './inventory.js';
import { highlights, rooms, scenario, stops } from './playtest.js';

const LOAD_TIMEOUT_MS = 15000;

export function createPicker({ pause, resume, prepare, start, reducedMotion }) {
  let dialog;
  function build() {
    const root = document.createElement('dialog');
    root.id = 'playtest';
    root.className = 'menu-overlay';
    root.setAttribute('aria-labelledby', 'pt-heading');
    root.innerHTML = `
      <section class="menu-panel">
        <header><h1 tabindex="-1" id="pt-heading">Playtest</h1>
          <span>Disposable session · Saves paused</span></header>
        <div class="pt-row">
          <select aria-label="Browse" id="pt-mode">
            <option value="story">Story</option>
            <option value="map">All levels</option>
            <option value="ten">Redesigned 10</option>
          </select>
          <input type="search" id="pt-search" aria-label="Search scenarios" placeholder="Search story or place" autocomplete="off">
        </div>
        <div class="pt-row">
          <select aria-label="Level" id="pt-level"></select>
          <select aria-label="Screen or story" id="pt-stop"></select>
          <select aria-label="Entry side" id="pt-side">
            <option value="left">From left</option>
            <option value="right">From right</option>
          </select>
          <select aria-label="Ending card" id="pt-card"></select>
        </div>
        <div id="pt-hint" role="status"></div>
        <footer>
          <button id="pt-back" class="quiet">Cancel</button>
          <button id="pt-next">Next beat</button>
          <button id="pt-start" class="primary">Start test</button>
        </footer>
      </section>`;
    const get = name => root.querySelector('#pt-' + name);
    const panel = root.querySelector('section');
    const mode = get('mode'), search = get('search'), level = get('level'), stop = get('stop');
    const side = get('side'), card = get('card'), hint = get('hint'), next = get('next');
    const go = get('start'), back = get('back');
    let animating = false;
    let pending;
    let startLabel;
    const isStory = () => mode.value === 'story';
    const selected = () => stops.find(s => s.id === stop.value);
    const label = id => {
      const { level, index } = rooms.get(id);
      return level.name + ' · ' + (index + 1);
    };
    function describe() {
      const entry = isStory() ? selected() : undefined;
      const room = entry?.screen.id ?? stop.value;
      const beats = entry?.story?.beats;
      card.hidden = !beats;
      if (beats) card.replaceChildren(new Option('Walk to table', 0),
        ...beats.map((b, i) => new Option(b.title ?? 'Game Won', i + 1)));
      go.textContent = startLabel;
      go.disabled = !room;
      next.hidden = !isStory();
      next.disabled = !entry || entry === stops.at(-1);
      hint.textContent = !room ? 'No matches. Try another place or story.' :
        label(room) + ' · ' + room + (entry ? ' — ' + entry.hint : '');
    }
    function filter(keepLevel = false) {
      const query = search.value.trim().toLowerCase();
      const match = text => text.toLowerCase().includes(query);
      const all = mode.value === 'map';
      level.hidden = !all;
      side.hidden = isStory();
      if (isStory()) {
        stop.replaceChildren(...stops.flatMap((s, i) =>
          match([i + 1, s.title, s.id, s.screen.id, s.level.name, s.story?.chapter, s.hint].join(' '))
            ? [new Option((i + 1) + '. ' + s.title, s.id)] : []));
      } else {
        let ids = (all ? [...rooms.keys()] : highlights).filter(id => match(label(id) + ' ' + id));
        if (all) {
          const levels = new Set(ids.map(id => rooms.get(id).level));
          if (!keepLevel) level.replaceChildren(...[...levels].map(l => new Option(l.name, l.id)));
          ids = ids.filter(id => rooms.get(id).level.id === level.value);
        }
        stop.replaceChildren(...ids.map(id => new Option(all ?
          'Screen ' + (rooms.get(id).index + 1) : label(id), id)));
      }
      describe();
    }
    // The image promises are shared with ordinary travel. Invalidate only
    // this launch, including when another attempt awaits the same image.
    function finishLoad() {
      if (!pending) return;
      clearTimeout(pending.timer);
      for (const control of pending.controls) control.disabled = false;
      back.textContent = pending.backLabel;
      pending = undefined;
    }
    function fail(attempt, message) {
      if (pending !== attempt) return;
      finishLoad();
      hint.textContent = message;
      go.textContent = 'Retry';
      go.focus();
    }
    async function close() {
      if (animating) return;
      animating = true;
      finishLoad();
      resetAnimations(await animateDialog(root, panel, reducedMotion, false));
      root.close();
      root.remove();
      animating = false;
      resume();
    }
    async function launch() {
      if (animating || pending || !stop.value) return;
      const choice = isStory() ? { stop: stop.value, card: card.hidden ? 0 : Number(card.value) } :
        { room: stop.value, side: side.value, mode: mode.value };
      const attempt = {
        controls: [mode, search, level, stop, side, card, next, go].filter(c => !c.disabled),
        backLabel: back.textContent,
      };
      pending = attempt;
      for (const control of attempt.controls) control.disabled = true;
      hint.textContent = 'Preparing scenario…';
      back.textContent = 'Cancel';
      back.focus();
      attempt.timer = setTimeout(() => fail(attempt, 'Loading timed out. Retry or choose another area.'), LOAD_TIMEOUT_MS);
      try {
        const game = scenario(choice);
        const ready = await prepare(game);
        if (pending !== attempt) return;
        if (!ready) return fail(attempt, 'This area could not load. Retry or choose another area.');
        start(game, choice);
        await close();
      } catch (err) {
        if (pending !== attempt) return;
        console.error(err);
        fail(attempt, 'This scenario could not start. Retry or choose another area.');
      }
    }
    root.oncancel = e => { e.preventDefault(); close(); };
    back.onclick = close;
    go.onclick = launch;
    next.onclick = () => {
      const following = stops[stops.indexOf(selected()) + 1];
      search.value = '';
      filter();
      stop.value = following.id;
      describe();
    };
    search.oninput = () => filter();
    search.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); launch(); } };
    mode.onchange = () => { search.value = ''; filter(); };
    level.onchange = () => filter(true);
    stop.onchange = describe;
    card.onchange = () => {
      hint.textContent = card.value === '0' ? selected().hint : 'Replay the ending from this card.';
    };
    async function open(current, reset) {
      if (animating || root.open) return;
      mode.value = current?.mode ?? 'story';
      search.value = '';
      side.value = current?.side ?? 'left';
      back.textContent = current ? 'Resume' : 'Cancel';
      startLabel = current ? 'Start fresh' : 'Start test';
      filter();
      if (current) {
        if (current.mode === 'map') {
          level.value = rooms.get(current.room).level.id;
          filter(true);
        }
        stop.value = current.stop ?? current.room;
        describe();
        if (!card.hidden) { card.value = current.card; card.onchange(); }
      }
      document.body.append(root);
      root.showModal();
      pause();
      panel.scrollTop = 0;
      get('heading').focus();
      if (reset) return launch();
      animating = true;
      resetAnimations(await animateDialog(root, panel, reducedMotion, true));
      animating = false;
    }
    return { root, open };
  }
  return {
    isOpen: () => !!dialog?.root.open,
    open(...args) { dialog ??= build(); return dialog.open(...args); },
  };
}
