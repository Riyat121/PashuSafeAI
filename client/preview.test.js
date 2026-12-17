import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monitorPreview} from './src/utils/preview.js';

for (const scenario of ['rejection','disconnection','late playback','already ended','ended while starting']) {
  test('Camera preview handles ' + scenario, async () => {
    const track = new EventTarget();
    if (scenario === 'already ended') track.readyState = 'ended';
    const video = Object.assign(new EventTarget(), {
      pause() {},
      play: () => scenario === 'rejection' ? Promise.reject(Error()) : Promise.resolve(),
    });
    const events = [];
    const cleanup = monitorPreview(video, {getVideoTracks: () => [track]},
      () => events.push('ready'), () => events.push('failed'));
    if (scenario === 'late playback') cleanup();
    if (scenario === 'ended while starting') track.dispatchEvent(new Event('ended'));
    await Promise.resolve();
    if (scenario === 'disconnection') track.dispatchEvent(new Event('ended'));
    cleanup();
    track.dispatchEvent(new Event('ended'));
    assert.equal(video.srcObject, null);
    assert.deepEqual(events, scenario === 'late playback' ? [] :
      scenario === 'disconnection' ? ['ready','failed'] : ['failed']);
  });
}
