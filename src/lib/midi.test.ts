// Tests the MIDI reader: small songs made by hand, damaged files, and the song the tower plays.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { parseMidi } from './midi.ts';

const HEAD = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 100];
const song = (...events: number[]) => {
  const body = [...events, 0, 0xff, 0x2f, 0];
  return new Uint8Array([...HEAD, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, body.length, ...body]);
};

test('reads notes with running status, a two-byte time and an instrument', () => {
  // Program 10; C4 on; 100 ticks later off by velocity 0; E4 with running status, 200 ticks long.
  const { notes, seconds } = parseMidi(song(0, 0xc0, 10, 0, 0x90, 60, 127, 100, 60, 0, 0, 64, 127, 0x81, 0x48, 64, 0));
  assert.deepEqual(notes, [
    { start: 0, seconds: 0.5, pitch: 60, velocity: 1, program: 10, drum: false },
    { start: 0.5, seconds: 1, pitch: 64, velocity: 1, program: 10, drum: false },
  ]);
  assert.equal(seconds, 1.5);
});

test('a tempo change counts from where it stands, and channel 10 is drums', () => {
  // One beat at half a second, then a second to a beat.
  const { notes } = parseMidi(song(100, 0xff, 0x51, 3, 0x0f, 0x42, 0x40, 0, 0x99, 36, 127, 100, 0x89, 36, 0));
  assert.deepEqual([notes[0]!.start, notes[0]!.seconds, notes[0]!.drum], [0.5, 1, true]);
});

test('refuses what it cannot read', () => {
  assert.throws(() => parseMidi(new Uint8Array([1, 2, 3])), /not a MIDI file/);
  assert.throws(() => parseMidi(new TextEncoder().encode('<!doctype html><title>x</title>')), /not a MIDI file/);
  assert.throws(() => parseMidi(song()), /no notes/);
  assert.throws(() => parseMidi(song(0, 0x90, 60)), /MIDI file/);
});

test('the tower’s song can be read and is a song', () => {
  const { notes, seconds } = parseMidi(fs.readFileSync(path.join(import.meta.dirname, '../../public/new-year.mid')));
  assert.ok(notes.length > 50);
  assert.ok(seconds > 20 && seconds < 600);
  assert.ok(notes.every((note) => note.seconds > 0 && note.pitch >= 20 && note.pitch <= 110));
});
