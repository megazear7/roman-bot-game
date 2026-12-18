import M from './asset-manifest.js';

// Synthesized blips and recorded effects share one Web Audio context.
let ac = null;
let output;
let muted = false;
let volume = 1;
let paused = false;
const gainLife = { ...M.gainLife };
const title = { src: M.titleMusic };
let onTitle = false;
let titleSource = null;
const swordSwipes = M.swordSwipes.map(src => ({ src }));
let lastSwipe;

function syncVolume() {
  if (output) output.gain.value = muted || paused ? 0 : volume;
  if (onTitle) startTitleLoop();
}

export function setTitleMusic(active) {
  onTitle = active;
  if (active) startTitleLoop();
  else if (titleSource) {
    titleSource.stop();
    titleSource.disconnect();
    titleSource = null;
  }
}

async function startTitleLoop() {
  const context = ac;
  if (!onTitle || titleSource || context?.state !== 'running' || paused || muted || !volume) return;
  if (!title.buffer) await loadSample(context, title);
  // A fast New Game or Continue can leave the title before decoding finishes.
  if (!title.buffer || !onTitle || titleSource || context !== ac || paused || muted || !volume) return;
  titleSource = context.createBufferSource();
  titleSource.buffer = title.buffer;
  titleSource.loop = true;
  titleSource.connect(output);
  titleSource.start();
}

export function setVolume(value) {
  if (!Number.isFinite(value)) return;
  volume = Math.max(0, Math.min(1, value));
  syncVolume();
}

export function setMuted(value) {
  muted = value;
  syncVolume();
}

export function setAudioPaused(value) {
  paused = value;
  syncVolume();
}

function loadSample(context, sample) {
  if (sample.buffer) return;
  return sample.load ??= (async () => {
    try {
      const response = await fetch(sample.src);
      if (!response.ok) return;
      sample.buffer = await context.decodeAudioData(await response.arrayBuffer());
    } catch { /* retry on the next gesture or when the effect plays */ }
  })().finally(() => { sample.load = null; });
}

function playSample(context, sample) {
  if (!sample.buffer || context !== ac || context.state !== 'running' || muted || paused) return false;
  const source = context.createBufferSource();
  source.buffer = sample.buffer;
  source.connect(output);
  source.start();
  return true;
}

async function playGainLife() {
  const context = ac;
  if (!context || context.state === 'closed') return;
  if (!gainLife.buffer) await loadSample(context, gainLife);
  playSample(context, gainLife);
}

function availableSwipes() {
  return swordSwipes.filter(sample => sample.buffer && sample !== lastSwipe);
}

async function playSlash() {
  const context = ac;
  if (!context || context.state === 'closed') return;
  let choices = availableSwipes();
  if (!choices.length) {
    await Promise.all(swordSwipes.map(sample => loadSample(context, sample)));
    choices = availableSwipes();
  }
  if (!choices.length) return;
  const sample = choices[Math.floor(Math.random() * choices.length)];
  if (playSample(context, sample)) lastSwipe = sample;
}

export function unlockAudio() {
  if (!ac || ac.state === 'closed') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try { ac = new Ctx(); } catch { return; }
    titleSource = null;
    output = ac.createGain();
    output.connect(ac.destination);
    syncVolume();
    ac.onstatechange = () => {
      if (!document.hidden) resumeAudio();
    };
  }
  resumeAudio();
  loadSample(ac, gainLife);
  for (const sample of swordSwipes) loadSample(ac, sample);
}

// A foreground resume can be denied until the next trusted gesture.
export async function resumeAudio() {
  if (ac?.state === 'suspended' || ac?.state === 'interrupted') {
    try { await ac.resume(); } catch { /* retry on the next gesture */ }
  }
  if (onTitle) startTitleLoop();
}

function blip(freq, dur, type, vol, slideTo, delay = 0) {
  if (!ac || ac.state !== 'running' || muted || paused) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(output);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  jump: () => blip(330, 0.14, 'square', 0.035, 660),
  slash: playSlash,
  pop: () => blip(420, 0.13, 'triangle', 0.09, 1300),
  hurt: () => blip(240, 0.3, 'sawtooth', 0.06, 60),
  coin: () => { blip(988, 0.08, 'triangle', 0.07); blip(1480, 0.14, 'triangle', 0.07, 0, 0.07); },
  gainLife: playGainLife,
  cleared: () => { blip(784, 0.1, 'triangle', 0.06); blip(988, 0.1, 'triangle', 0.06, 0, 0.1); blip(1319, 0.2, 'triangle', 0.06, 0, 0.2); },
  over: () => blip(300, 0.6, 'triangle', 0.08, 80),
  slide: () => blip(520, 0.35, 'sine', 0.05, 220),
  door: () => { blip(523, 0.2, 'sine', 0.055); blip(784, 0.32, 'sine', 0.045, 0, 0.09); },
};
