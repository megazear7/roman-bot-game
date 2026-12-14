import M from './asset-manifest.js';

// Synthesized blips and the collectible heart sound share one Web Audio context.
let ac = null;
let gainLifeBuffer;
let gainLifeLoad;

function loadGainLife(context) {
  return gainLifeLoad ??= (async () => {
    try {
      const response = await fetch(M.gainLife.src);
      if (!response.ok) return;
      gainLifeBuffer = await context.decodeAudioData(await response.arrayBuffer());
    } catch { /* retry on the next gesture or pickup */ }
  })().finally(() => { gainLifeLoad = null; });
}

async function playGainLife() {
  if (!ac || ac.state === 'closed') return;
  if (!gainLifeBuffer) await loadGainLife(ac);
  if (!gainLifeBuffer || ac.state !== 'running') return;
  const source = ac.createBufferSource();
  source.buffer = gainLifeBuffer;
  source.connect(ac.destination);
  source.start();
}

export function unlockAudio() {
  if (!ac || ac.state === 'closed') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try { ac = new Ctx(); } catch { return; }
    ac.onstatechange = () => {
      if (!document.hidden) resumeAudio();
    };
  }
  resumeAudio();
  if (!gainLifeBuffer) loadGainLife(ac);
}

// A foreground resume can be denied until the next trusted gesture.
export async function resumeAudio() {
  if (ac?.state !== 'suspended' && ac?.state !== 'interrupted') return;
  try { await ac.resume(); } catch { /* retry on the next gesture */ }
}

function blip(freq, dur, type, vol, slideTo, delay = 0) {
  if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  jump: () => blip(330, 0.14, 'square', 0.035, 660),
  slash: () => blip(1100, 0.09, 'sawtooth', 0.025, 260),
  pop: () => blip(420, 0.13, 'triangle', 0.09, 1300),
  hurt: () => blip(240, 0.3, 'sawtooth', 0.06, 60),
  star: () => { blip(988, 0.08, 'triangle', 0.07); blip(1480, 0.14, 'triangle', 0.07, 0, 0.07); },
  gainLife: playGainLife,
  cleared: () => { blip(784, 0.1, 'triangle', 0.06); blip(988, 0.1, 'triangle', 0.06, 0, 0.1); blip(1319, 0.2, 'triangle', 0.06, 0, 0.2); },
  over: () => blip(300, 0.6, 'triangle', 0.08, 80),
  slide: () => blip(520, 0.35, 'sine', 0.05, 220),
  door: () => { blip(523, 0.2, 'sine', 0.055); blip(784, 0.32, 'sine', 0.045, 0, 0.09); },
};
