import { ARROW_PRICE, MAX_ARROWS, COASTAL_PRICE, HEAL_PRICE, REPAIR_PRICE } from './game.js';
import { ABILITIES, ITEMS } from './items.js';

export function animateDialog(root, panel, reducedMotion, opening) {
  if (reducedMotion.matches || !panel.animate) return Promise.resolve();
  const fade = [{ opacity: 0 }, { opacity: 1 }];
  const lift = [{ transform: 'translateY(14px) scale(.96)' }, { transform: 'none' }];
  const options = { duration: opening ? 230 : 190, easing: opening ? 'ease-out' : 'ease-in', fill: 'both' };
  const animations = [
    root.animate(opening ? fade : fade.reverse(), options),
    panel.animate(opening ? lift : lift.reverse(), options),
  ];
  return Promise.all(animations.map(animation => animation.finished.catch(() => {})))
    .then(() => animations);
}

export function resetAnimations(animations) {
  animations?.forEach(animation => animation.cancel?.());
}

export function createInventoryDialog({ canOpen, items, pause, resume, reducedMotion, playtest }) {
  const root = document.getElementById('inventory');
  const panel = document.getElementById('inventory-panel');
  const heading = document.getElementById('inventory-heading');
  const list = document.getElementById('inventory-items');
  const empty = document.getElementById('inventory-empty');
  const done = document.getElementById('inventory-close');
  let opening;
  let closing = false;

  let taps = 0;
  function tapHeading() {
    if (playtest && !closing && !root.hidden && ++taps === 10) close(playtest);
  }
  heading.addEventListener('click', tapHeading);

  function open() {
    if (!root.hidden || !canOpen()) return false;
    taps = 0;
    list.replaceChildren();
    for (const id of items()) {
      if (!Object.hasOwn(ITEMS, id)) continue;
      const item = ITEMS[id];
      const row = document.createElement('li');
      const icon = document.createElement(item.sprite ? 'img' : 'canvas');
      icon.width = icon.height = 72;
      icon.setAttribute('aria-hidden', 'true');
      if (item.sprite) {
        icon.alt = '';
        icon.src = item.sprite.src;
      } else item.draw(icon.getContext('2d'), 36, 36, 64);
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
    opening = animateDialog(root, panel, reducedMotion, true).then(resetAnimations);
    return true;
  }

  async function close(after = resume) {
    if (root.hidden || closing) return;
    closing = true;
    await opening;
    const animations = await animateDialog(root, panel, reducedMotion, false);
    root.hidden = true;
    resetAnimations(animations);
    closing = false;
    after();
  }

  done.addEventListener('click', () => close());
  addEventListener('keydown', event => {
    const shortcut = event.code === 'KeyI' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (root.hidden) {
      if (!shortcut || event.repeat || !open()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    event.stopImmediatePropagation();
    if (event.target === heading && event.shiftKey && event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) tapHeading();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      done.focus();
    } else if (shortcut || event.key === 'Escape' || event.key === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) close();
    }
  }, true);

  return { open, isOpen: () => !root.hidden, isUnlocking: () => !root.hidden && taps === 10 };
}

export function createTradeDialog({ pause, resume, reducedMotion, actions }) {
  const get = id => document.getElementById(`trade-${id}`);
  const root = get('dialog'), panel = get('panel'), heading = get('heading');
  const description = get('description'), balance = get('balance');
  const arrow = get('arrow');
  const heal = get('heal'), repair = get('repair'), accept = get('accept'), done = get('close');
  const destinations = get('destinations');
  heal.textContent = `Restore a heart · ${HEAL_PRICE} coins`;
  repair.textContent = `Repair shield · ${REPAIR_PRICE} coins`;
  let interaction;
  let opening;
  let closing = false;

  function refresh() {
    const coins = actions.coins();
    balance.textContent = `${coins} ${coins === 1 ? 'coin' : 'coins'}`;
    arrow.hidden = interaction.kind !== 'shop' || !actions.ownsAbility('bow');
    if (!arrow.hidden) {
      arrow.disabled = !actions.canBuyArrow();
      arrow.textContent = `Buy 1 arrow · ${ARROW_PRICE} coins (${actions.arrows()}/${MAX_ARROWS})`;
    }
    heal.disabled = !actions.canHeal();
    repair.disabled = !actions.canRepair();
    accept.disabled = interaction.kind !== 'passage' || coins < interaction.passage.price;
    for (const button of destinations.children) {
      const id = button.dataset?.ability;
      if (!id) continue;
      const { name, price } = ABILITIES[id];
      button.disabled = !actions.canBuyAbility(id);
      button.firstChild.textContent = `${name} · ${actions.ownsAbility(id) ? 'Learned' : `${price} coins`}`;
    }
  }

  function show(next) {
    if (!root.hidden) return;
    interaction = next;
    const shop = next.kind === 'shop';
    const coastal = next.kind === 'coastal';
    const ports = coastal ? actions.destinations() : [];
    heading.textContent = shop ? next.name : coastal ? 'Coastal Passage' : 'Passage to Ostia';
    if (shop) description.textContent = next.repairOnly ? 'Repair one damaged shield.' :
      next.abilities?.length ? 'Restore a heart, repair a shield, or learn an ability.' :
        'Restore one heart or repair one damaged shield.';
    else if (coastal) {
      description.textContent = ports.length
        ? `Choose a discovered port. Each voyage costs ${COASTAL_PRICE} coins.`
        : 'Visit another port to add it to the sailing routes.';
    } else {
      description.textContent = `“I can take you to the Port of Ostia for ${next.passage.price} coins. Do we have a deal?”`;
    }
    destinations.replaceChildren();
    for (const port of ports) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = port.name;
      button.disabled = actions.coins() < COASTAL_PRICE;
      button.addEventListener('click', () => { if (!closing && actions.sail(port.level)) close(); });
      destinations.append(button);
    }
    for (const id of next.abilities ?? []) {
      const ability = ABILITIES[id];
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.ability = id;
      const title = document.createElement('strong');
      const details = document.createElement('small');
      details.textContent = `${ability.description} ${ability.recharge}s recharge.`;
      button.append(title, details);
      button.addEventListener('click', () => {
        if (!closing && actions.buyAbility(id)) {
          refresh();
          done.focus();
        }
      });
      destinations.append(button);
    }
    destinations.hidden = !destinations.children.length;
    heal.hidden = !shop || !!next.repairOnly;
    repair.hidden = !shop;
    accept.hidden = shop || coastal;
    done.textContent = shop ? 'Leave shop' : coastal ? 'Close' : 'Decline';
    refresh();
    root.hidden = false;
    pause();
    panel.scrollTop = 0;
    heading.focus({ preventScroll: true });
    opening = animateDialog(root, panel, reducedMotion, true).then(resetAnimations);
  }

  async function close() {
    if (root.hidden || closing) return;
    closing = true;
    actions.dismiss();
    await opening;
    const animations = await animateDialog(root, panel, reducedMotion, false);
    root.hidden = true;
    resetAnimations(animations);
    closing = false;
    resume();
  }

  for (const [button, service] of [[heal, 'heal'], [arrow, 'arrow'], [repair, 'repair']]) {
    button.addEventListener('click', () => {
      if (closing || !actions.buy(service)) return;
      refresh();
      if (button.disabled) done.focus();
    });
  }
  accept.addEventListener('click', () => { if (!closing && actions.accept()) close(); });
  done.addEventListener('click', close);
  addEventListener('keydown', event => {
    if (root.hidden) return;
    event.stopImmediatePropagation();
    if (event.key === 'Tab') {
      event.preventDefault();
      const available = [...destinations.children, heal, arrow, repair, accept, done]
        .filter(button => !button.hidden && !button.disabled);
      const index = available.indexOf(document.activeElement);
      const next = index < 0 ? (event.shiftKey ? available.length - 1 : 0) :
        (index + (event.shiftKey ? -1 : 1) + available.length) % available.length;
      available[next].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (closing || event.repeat) event.preventDefault();
  }, true);

  return { show, isOpen: () => !root.hidden };
}
