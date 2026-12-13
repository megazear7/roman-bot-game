// Virtual joystick + tap-to-attack (multi-touch via Pointer Events) and keyboard.
const DEAD_ZONE = 0.18;
const JUMP_PULL = 0.5; // fraction of max travel upwards that triggers a jump

export function createInput(canvas) {
  const joy = { cx: 0, cy: 0, r: 55, knobR: 24, max: 44, id: -1, dx: 0, dy: 0 };
  const state = { moveX: 0, jumpHeld: false, attack: false, joy, enabled: false };
  const keys = Object.create(null);

  function setKnob(e) {
    let dx = e.clientX - joy.cx;
    let dy = e.clientY - joy.cy;
    const d = Math.hypot(dx, dy);
    if (d > joy.max) { dx *= joy.max / d; dy *= joy.max / d; }
    joy.dx = dx;
    joy.dy = dy;
  }

  function release(e) {
    if (e.pointerId !== joy.id) return;
    joy.id = -1;
    joy.dx = joy.dy = 0;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!state.enabled) return;
    const onJoy = Math.hypot(e.clientX - joy.cx, e.clientY - joy.cy) <= joy.r * 1.4;
    if (onJoy && joy.id === -1) {
      joy.id = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      setKnob(e);
    } else if (e.button === 0 || e.pointerType !== 'mouse') {
      state.attack = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) setKnob(e); });
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('lostpointercapture', release);

  const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
  addEventListener('keydown', (e) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === 'KeyJ' && state.enabled) state.attack = true;
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  return {
    state,
    layout(vw, vh, safe) {
      // Anchor the joystick inside the OS safe area (cutout / rounded corners).
      const s = safe || { top: 0, right: 0, bottom: 0, left: 0 };
      joy.cx = s.left + 24 + joy.r;
      joy.cy = vh - s.bottom - 24 - joy.r;
    },
    reset() {
      joy.id = -1;
      joy.dx = joy.dy = 0;
      state.attack = false;
    },
    poll() {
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
