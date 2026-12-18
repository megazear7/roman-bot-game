// Virtual joystick + tap-to-attack (multi-touch via Pointer Events) and keyboard.
import { canActivateAbility, cancelPlayerIdle, nearbyHoldTarget, holdPromptPosition, ringY, W } from './game.js';

const DEAD_ZONE = 0.18;
const JUMP_PULL = 0.5; // fraction of max travel upwards that triggers a jump
const TAP_MS = 180;
const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
const CONTROL_KEYS = [...GAME_KEYS, 'KeyA', 'KeyD', 'KeyW', 'KeyE', 'KeyS', 'KeyJ', 'KeyV'];

export function createInput(canvas, game, view, abilityButtons = []) {
  const joy = { cx: 0, cy: 0, r: 55, knobR: 24, max: 44, id: -1, dx: 0, dy: 0 };
  const state = {
    moveX: 0, jumpHeld: false, attack: false, active: false, joy, enabled: false,
    doorHeld: false, doorLead: 0, abilityPress: null, showKeys: matchMedia('(pointer: fine)').matches,
  };
  const keys = Object.create(null);
  let press = null;

  function releaseAbility() {
    const { pointer: id, slot } = state.abilityPress ?? {};
    const button = abilityButtons[slot];
    state.abilityPress = null;
    if (id != null && button?.hasPointerCapture?.(id)) button.releasePointerCapture(id);
  }

  function beginAbility(source) {
    if (state.enabled && !abilityButtons[source.slot]?.hidden && !state.abilityPress && canActivateAbility(game, source.slot)) {
      state.abilityPress = source;
      cancelPlayerIdle(game);
      return true;
    }
    return false;
  }

  function hitsHoldTarget(e, target, ring) {
    const x = (e.clientX - view.ox) / view.scale;
    const y = (e.clientY - view.oy) / view.scale;
    return x >= W / 2 || Math.hypot(x - ring.x, y - ring.y) <= 36 ||
      Math.hypot(x - target.x, y - ringY(target)) <= 36 ||
      (target.w != null && Math.abs(x - target.x) <= target.w * .7 &&
        Math.abs(y - target.y + target.h / 2) <= target.h * .7);
  }

  function reset() {
    releaseAbility();
    for (const k in keys) keys[k] = false;
    const pointers = [joy.id, press?.id];
    joy.id = -1;
    joy.dx = joy.dy = 0;
    press = null;
    state.active = state.doorHeld = state.attack = state.jumpHeld = false;
    state.doorLead = state.moveX = 0;
    for (const id of pointers) {
      if (id >= 0 && canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
    }
  }

  function setKnob(e) {
    let dx = e.clientX - joy.cx;
    let dy = e.clientY - joy.cy;
    const d = Math.hypot(dx, dy);
    if (d > joy.max) { dx *= joy.max / d; dy *= joy.max / d; }
    joy.dx = dx;
    joy.dy = dy;
  }

  function release(e) {
    if (press?.id === e.pointerId) {
      if (state.enabled && e.type === 'pointerup' && e.timeStamp - press.start < TAP_MS && !game.fade && !game.slide) {
        state.attack = true;
      }
      press = null;
    }
    if (e.pointerId !== joy.id) return;
    joy.id = -1;
    joy.dx = joy.dy = 0;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!state.enabled || game.fade || game.slide) return;
    cancelPlayerIdle(game);
    const onJoy = Math.hypot(e.clientX - joy.cx, e.clientY - joy.cy) <= joy.r * 1.4;
    // On small landscape screens the stick's extra hit area can cover a
    // nearby return ring. A press on the visible ring belongs to the hold.
    const target = nearbyHoldTarget(game);
    const ring = target && holdPromptPosition(target, view);
    const onRing = ring && Math.hypot(e.clientX - view.ox - ring.x * view.scale,
      e.clientY - view.oy - ring.y * view.scale) <= 26 * view.scale;
    if (onJoy && !onRing && joy.id === -1) {
      joy.id = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      setKnob(e);
    } else if (e.button === 0 || e.pointerType !== 'mouse') {
      if (target && hitsHoldTarget(e, target, ring)) {
        if (press) return;
        press = { id: e.pointerId, start: e.timeStamp, target };
        try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      } else state.attack = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) setKnob(e); });
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);

  abilityButtons.forEach((abilityButton, slot) => {
    abilityButton.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (e.button !== 0 || !beginAbility({ pointer: e.pointerId, slot })) return;
      try { abilityButton.setPointerCapture(e.pointerId); } catch { releaseAbility(); }
    });
    abilityButton.addEventListener('pointermove', e => {
      if (state.abilityPress?.pointer !== e.pointerId) return;
      const { left, right, top, bottom } = abilityButton.getBoundingClientRect();
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom + 18) releaseAbility();
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      abilityButton.addEventListener(event, e => {
        if (state.abilityPress?.pointer === e.pointerId) releaseAbility();
      });
    }
    abilityButton.addEventListener('contextmenu', e => e.preventDefault());
    abilityButton.addEventListener('blur', () => {
      if (state.abilityPress?.key && state.abilityPress.slot === slot) releaseAbility();
    });
  });

  addEventListener('keydown', (e) => {
    const slot = e.code === 'KeyQ' ? 0 : e.code === 'KeyR' ? 1 :
      ['Space', 'Enter'].includes(e.code) ? abilityButtons.indexOf(e.target) : -1;
    if (slot !== -1 && state.enabled && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) beginAbility({ key: e.code, slot });
      return;
    }
    if (!state.enabled || e.target?.closest?.('button')) return;
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    if (e.repeat || game.fade) return;
    keys[e.code] = true;
    if (CONTROL_KEYS.includes(e.code)) cancelPlayerIdle(game);
    if (e.code === 'KeyJ' || e.code === 'KeyV') state.attack = true;
  });
  addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (state.abilityPress?.key === e.code) releaseAbility();
  });
  addEventListener('blur', reset);

  return {
    state,
    useGame(next) { reset(); game = next; },
    layout(vw, vh, safe) {
      // Anchor the joystick inside the OS safe area (cutout / rounded corners).
      const s = safe || { top: 0, right: 0, bottom: 0, left: 0 };
      joy.cx = s.left + 24 + joy.r;
      joy.cy = vh - s.bottom - 24 - joy.r;
    },
    reset,
    poll() {
      if (!state.enabled || game.fade) { reset(); return; }
      if (game.slide || game.player.dead) releaseAbility();
      state.active = joy.id !== -1 || !!press || CONTROL_KEYS.some(code => keys[code]);
      // A pointer belongs to the target where it went down. It cannot
      // re-engage after a jump, knockback, slide or walk away.
      // Keep the pointer until release so a quick tap still attacks if
      // the joystick carries the player out of range between events.
      if (press?.target && nearbyHoldTarget(game) !== press.target) press.target = null;
      const longPress = press?.target && performance.now() - press.start >= TAP_MS;
      state.doorHeld = !!(longPress || keys.KeyE || keys.ArrowDown || keys.KeyS);
      state.doorLead = longPress ? TAP_MS / 1000 : 0;
      let mx = 0;
      if (joy.id !== -1) {
        const ax = joy.dx / joy.max;
        const a = Math.abs(ax);
        if (a > DEAD_ZONE) mx = Math.sign(ax) * (a - DEAD_ZONE) / (1 - DEAD_ZONE);
      }
      if (keys.KeyA || keys.ArrowLeft) mx -= 1;
      if (keys.KeyD || keys.ArrowRight) mx += 1;
      state.moveX = Math.max(-1, Math.min(1, mx));
      state.jumpHeld = (joy.id !== -1 && joy.dy < -joy.max * JUMP_PULL) ||
        !!(keys.KeyW || keys.ArrowUp || keys.Space);
    },
  };
}
