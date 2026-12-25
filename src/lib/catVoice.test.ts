// Tests for the office cat's meows: quiet, short, without clicks, and the second kind higher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { doubleMew, meow, sleepyMeow, VOICE_PEAK, VOICE_RATE } from './catVoice.ts';

const seconds = (sound: Float32Array) => sound.length / VOICE_RATE;
const loudest = (sound: Float32Array) => sound.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

/** The pitch of a stretch of sound, from how often it crosses zero on the way up. */
function pitchAt(sound: Float32Array, from: number, to: number): number {
  let ups = 0;
  for (let i = Math.round(from * VOICE_RATE); i < to * VOICE_RATE; i++) if (sound[i - 1]! < 0 && sound[i]! >= 0) ups += 1;
  return ups / (to - from);
}

test('the meows are short and quiet, and start and end without a click', () => {
  for (const sound of [meow(), doubleMew(), sleepyMeow()]) {
    assert.ok(seconds(sound) > 0.4 && seconds(sound) < 1.2, `${seconds(sound)} s`);
    assert.ok(sound.every(Number.isFinite));
    assert.ok(Math.abs(loudest(sound) - VOICE_PEAK) < 1e-6);
    assert.ok(Math.abs(sound[0]!) < 0.001 && Math.abs(sound.at(-1)!) < 0.001);
  }
});

test('the cat always sounds like itself', () => {
  assert.deepEqual(meow(), meow());
});

test('the sleepy meow is longer and lower', () => {
  assert.ok(seconds(sleepyMeow()) > seconds(meow()) + 0.2);
  assert.ok(pitchAt(sleepyMeow(), 0.25, 0.4) < pitchAt(meow(), 0.16, 0.3) - 100);
});

test('a double mew is two mews with a gap, the second one higher than a plain meow', () => {
  const sound = doubleMew();
  const part = (from: number, to: number) => loudest(sound.slice(from * VOICE_RATE, to * VOICE_RATE));
  assert.ok(part(0.05, 0.2) > part(0.31, 0.345) * 5, 'quiet between the two');
  assert.ok(part(0.5, 0.7) > part(0.05, 0.2), 'the second is louder');
  assert.ok(pitchAt(sound, 0.5, 0.65) > pitchAt(meow(), 0.16, 0.3) + 80);
});
