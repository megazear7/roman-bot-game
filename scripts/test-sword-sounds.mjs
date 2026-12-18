import assert from 'node:assert/strict';
import test from 'node:test';

const swipe = number => `./assets/sounds/sword-swipe-${number}.mp3`;

async function setupAudio(t, draws) {
  const contexts = [];
  const played = [];
  const loops = new Set();
  const fetch = t.mock.method(globalThis, 'fetch', async src => ({
    ok: true,
    arrayBuffer: async () => src,
  }));
  t.mock.method(Math, 'random', () => {
    assert(draws.length, 'unexpected random draw');
    return draws.shift();
  });
  globalThis.window = {
    AudioContext: class {
      state = 'running';
      destination = {};

      constructor() { contexts.push(this); }
      async resume() { this.state = 'running'; }
      async decodeAudioData(src) { return src; }
      createGain() {
        return this.output = { gain: { value: 1 }, connect: destination => assert.equal(destination, this.destination) };
      }
      createBufferSource() {
        return {
          connect: destination => assert.equal(destination, this.output),
          start() {
            if (this.loop) loops.add(this);
            played.push(this.buffer);
          },
          stop() { loops.delete(this); },
          disconnect() {},
        };
      }
    },
  };
  t.after(() => { delete globalThis.window; });

  // Give each test a fresh audio context, sample cache and last swipe.
  const audio = await import(`../docs/js/audio.js?${encodeURIComponent(t.name)}`);
  audio.unlockAudio();
  return { ...audio, contexts, fetch, played, loops };
}

test('title audio follows master volume and cannot start late or overlap another loop', async t => {
  const { setTitleMusic, unlockAudio, setVolume, contexts, played, loops } = await setupAudio(t, []);
  const decoded = () => new Promise(resolve => setImmediate(resolve));
  setTitleMusic(true);
  setTitleMusic(false);
  await decoded();
  assert.deepEqual(played, []);
  setVolume(0);
  setTitleMusic(true);
  await decoded();
  assert.equal(loops.size, 0);
  setVolume(.25);
  unlockAudio();
  setTitleMusic(true);
  await decoded();
  assert.equal(loops.size, 1);
  assert.equal(contexts[0].output.gain.value, .25);
  setTitleMusic(false);
  assert.equal(loops.size, 0);
  unlockAudio();
  assert.equal(played.length, 1);
});

test('swipes use all four sounds and exclude the last play from each draw', async t => {
  const { sfx, fetch, played } = await setupAudio(t, [0.99, 0.99, 0, 0, 0.5, 0.5]);
  // Start several attacks while the initial fetches are still being decoded.
  await Promise.all([sfx.slash(), sfx.slash(), sfx.slash()]);
  for (let i = 0; i < 3; i++) await sfx.slash();

  assert.deepEqual(played, [4, 3, 1, 2, 3, 2].map(swipe));
  assert.deepEqual(fetch.mock.calls.map(call => call.arguments[0]), [
    './assets/gain-life.mp3', ...[1, 2, 3, 4].map(swipe),
  ]);
});

test('swipes play without repeating after resume and context recreation', async t => {
  const { sfx, unlockAudio, resumeAudio, contexts, fetch, played } = await setupAudio(t, [0, 0, 0]);
  await sfx.slash();

  contexts[0].state = 'interrupted';
  await resumeAudio();
  await sfx.slash();

  contexts[0].state = 'closed';
  unlockAudio();
  await sfx.slash();
  await sfx.gainLife();

  assert.equal(contexts.length, 2);
  assert.equal(fetch.mock.callCount(), 5);
  assert.deepEqual(played, [swipe(1), swipe(2), swipe(1), './assets/gain-life.mp3']);
});

test('pausing and muting independently silence the shared audio output', async t => {
  const { sfx, setMuted, setAudioPaused, contexts, played } = await setupAudio(t, [0]);
  setAudioPaused(true);
  assert.equal(contexts[0].output.gain.value, 0);
  await sfx.gainLife();
  setMuted(true);
  setAudioPaused(false);
  assert.equal(contexts[0].output.gain.value, 0);
  await sfx.gainLife();
  assert.deepEqual(played, []);
  setMuted(false);
  assert.equal(contexts[0].output.gain.value, 1);
  await sfx.slash();
  assert.deepEqual(played, [swipe(1)]);
});

test('master gain follows volume, pause, zero and resume', async t => {
  const { setVolume, setAudioPaused, contexts } = await setupAudio(t, [0]);
  const gain = contexts[0].output.gain;
  setVolume(.37);
  assert.equal(gain.value, .37);
  setAudioPaused(true);
  assert.equal(gain.value, 0);
  setAudioPaused(false);
  assert.equal(gain.value, .37);
  setVolume(0);
  assert.equal(gain.value, 0);
});
